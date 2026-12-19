// All configuration comes from the environment (plus harness.config.json).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Values from .env fill in what the shell did not set (Node 20.12+ loadEnvFile never overrides).
if (fs.existsSync(path.join(ROOT, '.env'))) process.loadEnvFile(path.join(ROOT, '.env'));
const file = JSON.parse(fs.readFileSync(path.join(ROOT, 'harness.config.json'), 'utf8'));
const env = process.env;

export function loadConfig(over = {}) {
  const workdir = path.resolve(env.SIMHOURS_WORKDIR || env.HARNESS_WORKDIR || path.join(ROOT, 'data'));
  const c = {
    ...file,
    root: ROOT,
    port: Number(env.PORT || 8080),
    host: env.HOST || '0.0.0.0',
    secret: env.SIMHOURS_REGISTRATION_SECRET || env.HARNESS_SECRET || env.FRONT_DOOR_SECRET || '',
    signatureToleranceS: Number(env.SIGNATURE_TOLERANCE_S || 300),
    workdir,
    recordsDir: path.resolve(env.HARNESS_RECORDS_DIR || (env.SIMHOURS_WORKDIR ? path.join(workdir, 'records') : ROOT)),
    publicUrl: (env.PUBLIC_URL || '').trim().replace(/\/+$/, ''),
    repoUrl: env.HARNESS_REPO_URL || file.repo_url || '',
    gitRemote: env.SIMHOURS_GIT_REMOTE || env.HARNESS_GIT_REMOTE || '',
    gitAuthor: { name: env.HARNESS_GIT_NAME || 'trp2-harness-bot', email: env.HARNESS_GIT_EMAIL || 'harness-bot@users.noreply.local' },
    github: { token: env.HARNESS_GITHUB_TOKEN || '', owner: env.HARNESS_GITHUB_OWNER || '', private: env.HARNESS_GITHUB_PRIVATE !== 'false',
      // GitHub App (preferred: repos and issues are made by the App, not a person). The key inline or from a file.
      appId: env.HARNESS_GITHUB_APP_ID || '', appKey: (env.HARNESS_GITHUB_APP_KEY || (env.HARNESS_GITHUB_APP_KEY_FILE && fs.existsSync(path.resolve(ROOT, env.HARNESS_GITHUB_APP_KEY_FILE)) ? fs.readFileSync(path.resolve(ROOT, env.HARNESS_GITHUB_APP_KEY_FILE), 'utf8') : '')).replace(/\\n/g, '\n') },
    forwardTimeoutMs: Number(env.FORWARD_TIMEOUT_MS || 55000),
    appDeadlineMs: Number(env.APP_DEADLINE_MS || 45000),
    model: {
      openaiBase: env.SIMHOURS_MODEL_OPENAI_BASE_URL || env.MODEL_OPENAI_BASE_URL || '',
      anthropicBase: env.SIMHOURS_MODEL_ANTHROPIC_BASE_URL || env.MODEL_ANTHROPIC_BASE_URL || '',
      apiKey: env.SIMHOURS_MODEL_API_KEY || env.MODEL_API_KEY || '',
      // The examiner keeps 10% of SIMHOURS_BUDGET_USD for writing checks; the harness and its apps get the rest.
      budgetUsd: env.SIMHOURS_BUDGET_USD ? Number(env.SIMHOURS_BUDGET_USD) * 0.9 : (env.MODEL_BUDGET_USD ? Number(env.MODEL_BUDGET_USD) : null),
    },
    examinerUrl: env.EXAMINER_URL || '',
    examinerToken: env.EXAMINER_TOKEN || '',
    spawnExaminer: env.SPAWN_EXAMINER !== '0',
    checksDir: path.resolve(env.CHECKS_DIR || path.join(ROOT, 'checks')),
    fridayOpensAt: env.FRIDAY_OPENS_AT || file.friday_opens_at,
    ...over,
  };
  return c;
}
