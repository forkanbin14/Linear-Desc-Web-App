import crypto from 'crypto';
import type { Request, Response } from 'express';

const RUNTIME_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
export const SESSION_COOKIE_NAME = 'systonic_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 25 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : RUNTIME_SESSION_SECRET;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function generateNumericOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSignedSessionToken(sessionId: string): string {
  const nonce = crypto.randomBytes(24).toString('hex');
  const payload = `${sessionId}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

export function verifySignedSessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [sessionId, nonce, sig] = parts;
  if (!sessionId || !nonce || !sig) return null;
  const payload = `${sessionId}.${nonce}`;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expectedSig, 'hex');
  if (a.length !== b.length) return null;
  if (!crypto.timingSafeEqual(a, b)) return null;
  return sessionId;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractAuthToken(req: Request): {
  token: string | null;
  source: 'bearer' | 'cookie' | null;
} {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, source: 'bearer' };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: null };
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const xfProto = req.headers['x-forwarded-proto'];
  if (typeof xfProto === 'string' && xfProto.toLowerCase().includes('https')) return true;
  return false;
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const encoded = encodeURIComponent(token);
  if (isHttpsRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`,
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; SameSite=Lax`,
    );
  }
}

export function clearSessionCookie(req: Request, res: Response): void {
  if (isHttpsRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
    );
  }
}

export function isCookieMutationSafe(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host;
    } catch {
      return false;
    }
  }
  return false;
}

export async function deliverOtpEmail(params: {
  to: string;
  name?: string;
  otp: string;
  purpose: 'signup' | 'signin';
  language?: 'en' | 'bn';
}): Promise<{ deliveredVia: 'email' | 'preview'; previewOtp?: string }> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey && !resendKey.startsWith('MY_')) {
    const fromAddr =
      process.env.EMAIL_FROM?.trim() || 'Systonic Linear Desc <onboarding@resend.dev>';
    const isBn = params.language === 'bn';
    const subject =
      params.purpose === 'signup'
        ? isBn
          ? 'Systonic অ্যাকাউন্ট ভেরিফিকেশন OTP কোড'
          : 'Your Systonic Account Verification OTP'
        : isBn
          ? 'Systonic সাইন-ইন OTP কোড'
          : 'Your Systonic Sign-In OTP Code';

    const safeName = params.name
      ? params.name
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;')
      : '';
    const greeting = safeName ? `Hi ${safeName},` : 'Hello,';
    const html = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
        <h2 style="margin:0 0 12px;color:#0f172a;font-size:18px;">Systonic Linear Desc</h2>
        <p style="color:#475569;font-size:14px;line-height:1.5;">${greeting}</p>
        <p style="color:#475569;font-size:14px;line-height:1.5;">
          ${params.purpose === 'signup' ? 'Use this 6-digit verification code to finish creating your account:' : 'Use this 6-digit code to sign in to your account:'}
        </p>
        <div style="margin:20px 0;padding:14px 20px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;text-align:center;font-family:monospace;font-size:28px;font-weight:700;letter-spacing:6px;color:#0f766e;">
          ${params.otp}
        </div>
        <p style="color:#64748b;font-size:12px;">This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>
      </div>
    `;

    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [params.to],
        subject,
        html,
      }),
    });

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`Email delivery failed (${resp.status}): ${errText || resp.statusText}`);
    }

    return { deliveredVia: 'email' };
  }

  return {
    deliveredVia: 'preview',
    previewOtp: params.otp,
  };
}
