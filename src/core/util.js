import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
export { Store } from '../../kits/runtime/lib/store.js';

export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export const sha = (s, n = 12) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, n);
export const slug = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'product';
export const nowIso = () => new Date().toISOString();
export const id = (p = '') => `${p}${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;

export async function appendJsonl(file, obj) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.appendFile(file, JSON.stringify(obj) + '\n');
}
export async function readJsonl(file) {
  try { return (await fs.readFile(file, 'utf8')).split('\n').filter(Boolean).map(l => JSON.parse(l)); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
}
export async function writeJson(file, obj) { await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, JSON.stringify(obj, null, 2) + '\n'); }
export async function readJson(file, dflt) { try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return dflt; throw e; } }

export function makeLogger(file) {
  return (o) => {
    const line = JSON.stringify({ t: nowIso(), ...o });
    if (process.env.LOG_QUIET !== '1') process.stdout.write(line + '\n');
    if (file) fs.mkdir(path.dirname(file), { recursive: true }).then(() => fs.appendFile(file, line + '\n')).catch(() => {});
  };
}
