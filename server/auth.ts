import fs from 'fs';
import path from 'path';
import type { Request } from 'express';
import { getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

export interface VerifiedFirebaseUser {
  id: string;
  email: string;
  name: string;
}

let cachedAdminAuth: Auth | null | undefined = undefined;

function getFirebaseProjectId(): string | null {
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
    return {
      id: decoded.uid,
      email: typeof decoded.email === 'string' ? decoded.email : '',
      name:
        typeof decoded.name === 'string' && decoded.name.trim().length > 0
          ? decoded.name
          : typeof decoded.email === 'string'
            ? decoded.email.split('@')[0]
            : 'User',
    };
  } catch {
    return null;
  }
}
