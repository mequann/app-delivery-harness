// A git repository per product, created and written by the harness under its
// own identity. Issues live in issues/NNNN-*.md (and on GitHub when a token is
// configured). Every commit names its issue, the run and the ledger entry.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { slug } from '../core/util.js';
const run = promisify(execFile);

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
    // Reuse a repository only if it is this folder's own. A product folder inside
    // the harness's clone (./data is) would otherwise commit into the harness repo.
    try { if (await sameDir(await this.git('rev-parse', '--show-toplevel'), this.dir)) return; } catch {}
    await this.git('init', '-q', '-b', 'main');
    await this.git('config', 'user.name', this.author.name);
    await this.git('config', 'user.email', this.author.email);
    await this.git('config', 'commit.gpgsign', 'false');
    await fs.writeFile(path.join(this.dir, '.gitignore'), 'node_modules/\n.state/\n*.log\n');
  }

  remoteUrl() {
    if (!this.remote) return '';
    if (this.remote.includes('{repo}')) return this.remote.replace('{repo}', this.productId);
    if (/\.git$/.test(this.remote)) return this.remote;
    return `${this.remote.replace(/\/+$/, '')}/${this.productId}.git`;
  }
  /** Public address of the repo (credentials removed). */
  publicUrl() {
    const u = this.remoteUrl();
    if (!u) return `file://${this.dir}`;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(u)) return u; // a plain path, such as C:\repos\x.git on Windows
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
    if (this.github.token && this.github.owner) {
      try {
        if (!this.githubReady) { await this.ensureGithubRepo(); this.githubReady = true; }
        const r = await fetch(`https://api.github.com/repos/${this.github.owner}/${this.productId}/issues`, { method: 'POST', headers: { authorization: `Bearer ${this.github.token}`, accept: 'application/vnd.github+json' }, body: JSON.stringify({ title, body: `${body}\n\nRun: ${runId}`, labels }) });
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
    const url = this.remoteUrl();
    if (!url) return { pushed: false, reason: 'no git remote configured' };
    if (this.github.token && this.github.owner && /github\.com/.test(url)) await this.ensureGithubRepo();
    try { await this.git('push', '-q', url, 'HEAD:refs/heads/main'); return { pushed: true, url: this.publicUrl() }; }
    catch (e) {
      // Node's error message repeats the command line, which holds the remote URL and its token.
      const msg = e.message.replace(/\/\/[^@\s/]+@/g, '//***@');
      this.log({ ev: 'push_failed', error: msg.slice(0, 300) }); return { pushed: false, reason: msg.slice(0, 200) };
    }
  }

  async ensureGithubRepo() {
    const h = { authorization: `Bearer ${this.github.token}`, accept: 'application/vnd.github+json' };
    const r = await fetch(`https://api.github.com/repos/${this.github.owner}/${this.productId}`, { headers: h });
    if (r.ok) return;
    await fetch('https://api.github.com/user/repos', { method: 'POST', headers: h, body: JSON.stringify({ name: this.productId, private: true }) });
  }

  async exportTo(dest) {
    await fs.rm(dest, { recursive: true, force: true });
    await fs.cp(this.dir, dest, { recursive: true, filter: (src) => !src.split(path.sep).includes('.git') && !src.endsWith(`${path.sep}node_modules`) });
  }
}

async function sameDir(a, b) {
  const real = async (p) => { try { return await fs.realpath(p); } catch { return path.resolve(p); } };
  const [x, y] = [await real(a), await real(b)];
  return process.platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y;
}
