import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';
import { DATA_DIR } from './storage.ts';

interface AuthConfig {
  enabled: boolean;
  salt: string;
  passcodeHash: string;
  cookieSecret: string;
  createdAt: number;
  updatedAt: number;
}

const AUTH_FILE = path.join(DATA_DIR, 'auth.json');
const INITIAL_PASSCODE_FILE = path.join(DATA_DIR, '.initial-passcode.txt');
const COOKIE_NAME = 'nocturne_auth';
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// Simple in-memory rate limit for failed login attempts
const failedAttempts = new Map<string, { count: number; lockedUntil: number }>();

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 32).toString('hex');
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  if (!fs.existsSync(path.dirname(filePath))) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
  }
  const tmp = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, filePath);
}

export function initAuth(): { config: AuthConfig; generatedPasscode: string | null } {
  if (fs.existsSync(AUTH_FILE)) {
    const existing = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8')) as AuthConfig;
    return { config: existing, generatedPasscode: null };
  }

  const generatedPasscode = String(crypto.randomInt(100000, 999999));
  const salt = crypto.randomBytes(16).toString('hex');
  const now = Date.now();
  const config: AuthConfig = {
    enabled: true,
    salt,
    passcodeHash: hashPasscode(generatedPasscode, salt),
    cookieSecret: crypto.randomBytes(32).toString('hex'),
    createdAt: now,
    updatedAt: now,
  };
  writeJsonAtomic(AUTH_FILE, config);
  fs.writeFileSync(INITIAL_PASSCODE_FILE, generatedPasscode, 'utf-8');
  return { config, generatedPasscode };
}

export function getAuthConfig(): AuthConfig {
  if (!fs.existsSync(AUTH_FILE)) {
    return initAuth().config;
  }
  return JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8')) as AuthConfig;
}

export function updatePasscode(newPasscode: string): void {
  const trimmed = newPasscode.trim();
  if (trimmed.length < 4) {
    throw new Error('비밀번호는 최소 4자리 이상이어야 합니다.');
  }
  const current = getAuthConfig();
  const salt = crypto.randomBytes(16).toString('hex');
  const next: AuthConfig = {
    ...current,
    enabled: true,
    salt,
    passcodeHash: hashPasscode(trimmed, salt),
    // Rotate cookie secret so old sessions must re-authenticate with the new passcode
    cookieSecret: crypto.randomBytes(32).toString('hex'),
    updatedAt: Date.now(),
  };
  writeJsonAtomic(AUTH_FILE, next);
  if (fs.existsSync(INITIAL_PASSCODE_FILE)) {
    try {
      fs.unlinkSync(INITIAL_PASSCODE_FILE);
    } catch {}
  }
}

export function verifyPasscode(passcode: string): boolean {
  const cfg = getAuthConfig();
  const candidate = Buffer.from(hashPasscode(passcode.trim(), cfg.salt), 'hex');
  const expected = Buffer.from(cfg.passcodeHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function parseCookies(header?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

export function createSessionToken(): string {
  const cfg = getAuthConfig();
  const exp = String(Date.now() + SESSION_MAX_AGE_MS);
  const sig = crypto.createHmac('sha256', cfg.cookieSecret).update(exp).digest('hex');
  return `${exp}.${sig}`;
}

export function verifySessionToken(token?: string): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [expStr, sigHex] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const cfg = getAuthConfig();
  const expectedHex = crypto.createHmac('sha256', cfg.cookieSecret).update(expStr).digest('hex');
  const a = Buffer.from(sigHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isDirectLocalhostRequest(req: Request): boolean {
  // If forwarded via Cloudflare Tunnel or any reverse proxy, treat as external!
  if (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.headers['cf-ray']) {
    return false;
  }
  const ip = req.socket.remoteAddress || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

export function getClientKey(req: Request): string {
  const cf = req.headers['cf-connecting-ip'];
  if (typeof cf === 'string' && cf) return cf;
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff) return xff.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

export function isRequestAuthenticated(req: Request): boolean {
  const cfg = getAuthConfig();
  if (!cfg.enabled) return true;
  if (isDirectLocalhostRequest(req)) return true;
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[COOKIE_NAME]);
}

export function setAuthCookie(res: Response, req: Request): void {
  const token = createSessionToken();
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean(req.headers['cf-visitor']?.toString().includes('https'));
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_MAX_AGE_MS / 1000)}`,
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearAuthCookie(res: Response): void {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export function checkRateLimit(clientKey: string): { allowed: boolean; retryAfterSec?: number } {
  const rec = failedAttempts.get(clientKey);
  if (!rec) return { allowed: true };
  if (Date.now() < rec.lockedUntil) {
    return { allowed: false, retryAfterSec: Math.ceil((rec.lockedUntil - Date.now()) / 1000) };
  }
  if (rec.lockedUntil > 0 && Date.now() >= rec.lockedUntil) {
    failedAttempts.delete(clientKey);
  }
  return { allowed: true };
}

export function recordFailedAttempt(clientKey: string): void {
  const rec = failedAttempts.get(clientKey) || { count: 0, lockedUntil: 0 };
  rec.count += 1;
  if (rec.count >= 5) {
    rec.lockedUntil = Date.now() + 60 * 1000; // 60s cooldown
    rec.count = 0;
  }
  failedAttempts.set(clientKey, rec);
}

export function clearFailedAttempts(clientKey: string): void {
  failedAttempts.delete(clientKey);
}

export function requireAuthMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (isRequestAuthenticated(req)) {
    next();
    return;
  }
  res.status(401).json({ error: '로그인이 필요합니다.', code: 'AUTH_REQUIRED' });
}
