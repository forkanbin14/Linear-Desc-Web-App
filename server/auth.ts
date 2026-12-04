import fs from 'fs';
import path from 'path';
import type { Request } from 'express';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

export const ADMIN_EMAIL = 'forkanbin14@gmail.com';

export interface VerifiedFirebaseUser {
  id: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  name: string;
}

let cachedAdminAuth: Auth | null | undefined = undefined;

function getFirebaseProjectId(): string | null {
  const envProjectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ''
  ).trim();
  if (envProjectId && envProjectId !== 'remixed-project-id') {
    return envProjectId;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    const projectId = parsed.projectId?.trim();
    if (!projectId || projectId === 'remixed-project-id') {
      return null;
    }
    return projectId;
  } catch {
    return null;
  }
}

function getFirebaseAdminAuth(): Auth | null {
  if (cachedAdminAuth !== undefined) {
    return cachedAdminAuth;
  }
  const projectId = getFirebaseProjectId();
  if (!projectId) {
    cachedAdminAuth = null;
    return null;
  }
  const adminApp: App = getApps().length ? getApp() : initializeApp({ projectId });
  cachedAdminAuth = getAuth(adminApp);
  return cachedAdminAuth;
}

export async function verifyFirebaseBearerToken(req: Request): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;

  const adminAuth = getFirebaseAdminAuth();
  if (!adminAuth) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = typeof decoded.email === 'string' ? decoded.email : '';
    const emailVerified = decoded.email_verified === true;
    const isAdmin = emailVerified && email.trim().toLowerCase() === ADMIN_EMAIL;

    return {
      id: decoded.uid,
      email,
      emailVerified,
      isAdmin,
      name:
        typeof decoded.name === 'string' && decoded.name.trim().length > 0
          ? decoded.name
          : email
            ? email.split('@')[0]
            : 'User',
    };
  } catch {
    return null;
  }
}
