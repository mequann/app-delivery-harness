// A git repository per product, created and written by the harness under its
// own identity. Issues live in issues/NNNN-*.md (and on GitHub when a token is
// configured). Every commit names its issue, the run and the ledger entry.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import crypto from 'node:crypto';
import { slug } from '../core/util.js';
const run = promisify(execFile);

// GitHub App sign-in, so repos, issues and pushes are made by the App ("<app>[bot]"), not a person:
// a JWT signed with the App's private key buys a one-hour installation token for the owner.
const tokenCache = new Map();
const b64u = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
export function appJwt(appId, privateKey, now = Math.floor(Date.now() / 1000)) {
  const head = b64u({ alg: 'RS256', typ: 'JWT' }), body = b64u({ iat: now - 60, exp: now + 540, iss: String(appId) });
  return `${head}.${body}.${crypto.createSign('RSA-SHA256').update(`${head}.${body}`).sign(privateKey).toString('base64url')}`;
}
export async function githubToken(github) {
  if (!github.appId) return github.token || '';
  if (!/BEGIN [A-Z ]*PRIVATE KEY/.test(github.appKey || '')) throw new Error('GitHub App private key not found: check HARNESS_GITHUB_APP_KEY_FILE points to the downloaded .pem');
  const hit = tokenCache.get(github.owner);
  if (hit && hit.exp - Date.now() > 5 * 60000) return hit.token;
  const h = { authorization: `Bearer ${appJwt(github.appId, github.appKey)}`, accept: 'application/vnd.github+json' };
  let inst = await fetch(`https://api.github.com/orgs/${github.owner}/installation`, { headers: h });
  if (inst.status === 404) inst = await fetch(`https://api.github.com/users/${github.owner}/installation`, { headers: h });
  if (!inst.ok) throw new Error(`GitHub App is not installed on ${github.owner} (${inst.status})`);
  const t = await fetch(`https://api.github.com/app/installations/${(await inst.json()).id}/access_tokens`, { method: 'POST', headers: h });
  if (!t.ok) throw new Error(`GitHub App token refused (${t.status})`);
  const j = await t.json();
  tokenCache.set(github.owner, { token: j.token, exp: Date.parse(j.expires_at) });
  return j.token;
}

export class ProductRepo {
  constructor({ dir, productId, author, remote = '', github = {}, log = () => {} }) {
    Object.assign(this, { dir, productId, author, remote, github, log });
  }

  async git(...args) {
    const env = { ...process.env, GIT_AUTHOR_NAME: this.author.name, GIT_AUTHOR_EMAIL: this.author.email, GIT_COMMITTER_NAME: this.author.name, GIT_COMMITTER_EMAIL: this.author.email, GIT_TERMINAL_PROMPT: '0' };
    const { stdout } = await run('git', args, { cwd: this.dir, env, maxBuffer: 20 * 1024 * 1024 });
    return stdout.trim();
  }

  async init() {
    await fs.mkdir(this.dir, { recursive: true });
    // Its own .git only: under the harness checkout, rev-parse would find the harness repo and commit there.
    try { await fs.access(path.join(this.dir, '.git')); return; } catch {}
    await this.git('init', '-q', '-b', 'main');
    await this.git('config', 'user.name', this.author.name);
    await this.git('config', 'user.email', this.author.email);
    await this.git('config', 'commit.gpgsign', 'false');
    await fs.writeFile(path.join(this.dir, '.gitignore'), 'node_modules/\n.state/\n*.log\n');
  }

  hasGithub() { return !!((this.github.token || this.github.appId) && this.github.owner); }
  remoteUrl(token = this.github.token || (this.github.appId ? 'app' : '')) {
    // With GitHub access (token or App) and no remote set, each product pushes to github.com/<owner>/<product id>.
    if (!this.remote && this.hasGithub()) return `https://x-access-token:${token}@github.com/${this.github.owner}/${this.productId}.git`;
    if (!this.remote) return '';
    if (this.remote.includes('{repo}')) return this.remote.replace('{repo}', this.productId);
    if (/\.git$/.test(this.remote)) return this.remote;
    return `${this.remote.replace(/\/+$/, '')}/${this.productId}.git`;
  }
  /** Public address of the repo (credentials removed). */
  publicUrl() {
    const u = this.remoteUrl();
    if (!u) return `file://${this.dir}`;
    try { const x = new URL(u); x.username = ''; x.password = ''; return x.toString().replace(/\.git$/, ''); } catch { return u; }
  }

  async nextIssueNumber() {
    try { const names = await fs.readdir(path.join(this.dir, 'issues')); return names.filter(n => /^\d{4}-/.test(n)).length + 1; } catch { return 1; }
  }

  async openIssue({ title, body, runId, labels = [] }) {
    const n = await this.nextIssueNumber();
    const file = path.join(this.dir, 'issues', `${String(n).padStart(4, '0')}-${slug(title)}.md`);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, `---\nnumber: ${n}\ntitle: ${JSON.stringify(title)}\nstate: open\nopened_by: ${this.author.name}\nrun: ${runId}\nlabels: ${JSON.stringify(labels)}\n---\n\n${body}\n`);
    let github = null;
    if (this.hasGithub()) {
      try {
        if (!this.githubReady) { await this.ensureGithubRepo(); this.githubReady = true; }
        const r = await fetch(`https://api.github.com/repos/${this.github.owner}/${this.productId}/issues`, { method: 'POST', headers: { authorization: `Bearer ${await githubToken(this.github)}`, accept: 'application/vnd.github+json' }, body: JSON.stringify({ title, body: `${body}\n\nRun: ${runId}`, labels }) });
        if (r.ok) github = (await r.json()).html_url;
      } catch (e) { this.log({ ev: 'github_issue_failed', error: e.message }); }
    }
    return { number: n, file: path.relative(this.dir, file), github };
  }

  async closeIssue(n, note) {
    const dir = path.join(this.dir, 'issues');
    const name = (await fs.readdir(dir)).find(x => x.startsWith(String(n).padStart(4, '0') + '-'));
    if (!name) return;
    const f = path.join(dir, name);
    const s = await fs.readFile(f, 'utf8');
    await fs.writeFile(f, s.replace(/^state: open$/m, 'state: closed') + `\n\nClosed: ${note}\n`);
  }

  /** Commit everything. Message names the issue, the run and the ledger entry. */
  async commit({ title, issue, runId, ledgerId, stage }) {
    await this.git('add', '-A');
    const msg = `${title} (#${issue}, run ${runId})\n\nIssue: #${issue}\nRun: ${runId}\nStage: ${stage}\nLedger: ${ledgerId}\n`;
    await this.git('commit', '-q', '--allow-empty', '-m', msg);
    return this.git('rev-parse', 'HEAD');
  }

  async push() {
    let url = this.remoteUrl();
    if (!url) return { pushed: false, reason: 'no git remote configured' };
    try {
      if (this.hasGithub() && /github\.com/.test(url)) { await this.ensureGithubRepo(); if (!this.remote) url = this.remoteUrl(await githubToken(this.github)); }
    } catch (e) { this.log({ ev: 'github_auth_failed', error: e.message }); return { pushed: false, reason: e.message }; }
    try { await this.git('push', '-q', url, 'HEAD:refs/heads/main'); return { pushed: true, url: this.publicUrl() }; }
    catch (e) {
      // Node's error message repeats the command line, which holds the remote URL and its token.
      const msg = e.message.replace(/\/\/[^@\s/]+@/g, '//***@');
      this.log({ ev: 'push_failed', error: msg.slice(0, 300) }); return { pushed: false, reason: msg.slice(0, 200) };
    }
  }

  async ensureGithubRepo() {
    const h = { authorization: `Bearer ${await githubToken(this.github)}`, accept: 'application/vnd.github+json' };
    const r = await fetch(`https://api.github.com/repos/${this.github.owner}/${this.productId}`, { headers: h });
    if (r.ok) return;
    const body = JSON.stringify({ name: this.productId, private: this.github.private !== false, description: `Built by the TRP2 delivery harness (${this.productId})` });
    // The owner may be an organisation or the token's own user account.
    let c = await fetch(`https://api.github.com/orgs/${this.github.owner}/repos`, { method: 'POST', headers: h, body });
    // An App cannot create repos in a personal account; only a token can.
    if (c.status === 404 && !this.github.appId) c = await fetch('https://api.github.com/user/repos', { method: 'POST', headers: h, body });
    if (!c.ok && c.status !== 422) this.log({ ev: 'github_repo_create_failed', status: c.status, error: (await c.text()).slice(0, 200) });
  }

  async exportTo(dest) {
    await fs.rm(dest, { recursive: true, force: true });
    await fs.cp(this.dir, dest, { recursive: true, filter: (src) => !src.split(path.sep).includes('.git') && !src.endsWith(`${path.sep}node_modules`) });
  }
}
