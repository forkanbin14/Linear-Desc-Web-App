import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { toast } from 'sonner';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase.ts';
import type { AuthUser } from '../shared/types.ts';

export const USER_PROFILE_LIMITS = {
  NAME_MAX: 120,
  HEADLINE_MAX: 140,
  ORGANIZATION_MAX: 100,
  LOCATION_MAX: 100,
  BIO_MAX: 600,
  AVATAR_MAX: 320000,
} as const;

export interface ProfileUpdateInput {
  name?: string;
  headline?: string;
  organization?: string;
  location?: string;
  bio?: string;
  avatarDataUrl?: string | null;
}

export async function getAuthRequestHeaders(extraHeaders?: HeadersInit): Promise<Headers> {
  const headers = new Headers(extraHeaders);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (auth.currentUser && !headers.has('Authorization')) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        headers.set('Authorization', `Bearer ${idToken}`);
      }
    } catch {
      // Proceed without token if refresh fails transiently
    }
  }
  return headers;
}

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = await getAuthRequestHeaders(init.headers);
  return fetch(input, {
    ...init,
    credentials: init.credentials ?? 'same-origin',
    headers,
  });
}

function timestampToIso(val: unknown, fallbackIso: string): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return fallbackIso;
}

function clampString(val: string | null | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function buildFallbackAuthUser(fbUser: FirebaseUser): AuthUser {
  const nowIso = new Date().toISOString();
  return {
    id: fbUser.uid,
    name: clampString(fbUser.displayName || fbUser.email?.split('@')[0] || 'User', USER_PROFILE_LIMITS.NAME_MAX) || 'User',
    email: clampString(fbUser.email, 254),
    emailVerified: fbUser.emailVerified,
    avatarDataUrl: fbUser.photoURL ? fbUser.photoURL.slice(0, USER_PROFILE_LIMITS.AVATAR_MAX) : undefined,
    createdAt: fbUser.metadata.creationTime || nowIso,
    lastLoginAt: fbUser.metadata.lastSignInTime || nowIso,
  };
}

interface AuthContextValue {
  user: AuthUser | null;
  authLoading: boolean;
  authBusy: boolean;
  signInWithGoogle: () => Promise<void>;
  updateProfile: (patch: ProfileUpdateInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const inFlightSyncRef = useRef<Map<string, Promise<AuthUser>>>(new Map());

  const syncUserProfile = useCallback(async (fbUser: FirebaseUser): Promise<AuthUser> => {
    const existingPromise = inFlightSyncRef.current.get(fbUser.uid);
    if (existingPromise) {
      return existingPromise;
    }

    const syncPromise = (async (): Promise<AuthUser> => {
      const profilePath = `users/${fbUser.uid}`;
      const userRef = doc(db, 'users', fbUser.uid);
      const fallback = buildFallbackAuthUser(fbUser);

      if (!fbUser.email || !fbUser.emailVerified) {
        return fallback;
      }

      let opType: OperationType = OperationType.GET;
      try {
        return await runTransaction(db, async (tx) => {
          const snap = await tx.get(userRef);

          if (!snap.exists()) {
            opType = OperationType.CREATE;
            const initialAvatar = fbUser.photoURL
              ? fbUser.photoURL.slice(0, USER_PROFILE_LIMITS.AVATAR_MAX)
              : '';
            tx.set(userRef, {
              uid: fbUser.uid,
              name: fallback.name,
              email: fallback.email,
              emailVerified: true,
              headline: '',
              organization: '',
              location: '',
              bio: '',
              avatarDataUrl: initialAvatar,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            return {
              ...fallback,
              avatarDataUrl: initialAvatar || undefined,
            };
          }

          opType = OperationType.UPDATE;
          const data = snap.data() as Record<string, unknown>;
          tx.update(userRef, {
            updatedAt: serverTimestamp(),
          });

          const storedAvatar =
            typeof data.avatarDataUrl === 'string' && data.avatarDataUrl.length > 0
              ? data.avatarDataUrl
              : undefined;

          return {
            id: fbUser.uid,
            name:
              typeof data.name === 'string' && data.name.trim().length > 0
                ? data.name
                : fallback.name,
            email:
              typeof data.email === 'string' && data.email.length > 0
                ? data.email
                : fallback.email,
            emailVerified:
              typeof data.emailVerified === 'boolean' ? data.emailVerified : fbUser.emailVerified,
            headline:
              typeof data.headline === 'string' && data.headline.length > 0
                ? data.headline
                : undefined,
            organization:
              typeof data.organization === 'string' && data.organization.length > 0
                ? data.organization
                : undefined,
            location:
              typeof data.location === 'string' && data.location.length > 0
                ? data.location
                : undefined,
            bio:
              typeof data.bio === 'string' && data.bio.length > 0 ? data.bio : undefined,
            avatarDataUrl: storedAvatar,
            createdAt: timestampToIso(data.createdAt, fallback.createdAt),
            lastLoginAt: new Date().toISOString(),
          };
        });
      } catch (err) {
        handleFirestoreError(err, opType, profilePath);
      }
    })();

    inFlightSyncRef.current.set(fbUser.uid, syncPromise);
    try {
      return await syncPromise;
    } finally {
      if (inFlightSyncRef.current.get(fbUser.uid) === syncPromise) {
        inFlightSyncRef.current.delete(fbUser.uid);
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setUser(null);
        setAuthLoading(false);
        return;
      }

      setUser((prev) => (prev && prev.id === fbUser.uid ? prev : buildFallbackAuthUser(fbUser)));
      try {
        const synced = await syncUserProfile(fbUser);
        setUser(synced);
      } catch (err) {
        console.error('Could not sync Firestore user profile:', err);
      } finally {
        setAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, [syncUserProfile]);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        const synced = await syncUserProfile(cred.user);
        setUser(synced);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        toast.error('Browser blocked the Google Sign-In popup. Please allow popups and try again.');
        return;
      }
      toast.error(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setAuthBusy(false);
    }
  }, [syncUserProfile]);

  const updateProfile = useCallback(
    async (patch: ProfileUpdateInput): Promise<AuthUser> => {
      const fbUser = auth.currentUser;
      if (!fbUser || !user) {
        throw new Error('Authentication required.');
      }

      const profilePath = `users/${fbUser.uid}`;
      const userRef = doc(db, 'users', fbUser.uid);

      const updatePayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      const nextUser: AuthUser = {
        ...user,
        lastLoginAt: new Date().toISOString(),
      };

      if (typeof patch.name === 'string') {
        const cleanName = clampString(patch.name, USER_PROFILE_LIMITS.NAME_MAX);
        if (cleanName.length < 2) {
          throw new Error('Name must be at least 2 characters.');
        }
        updatePayload.name = cleanName;
        nextUser.name = cleanName;
      }
      if (typeof patch.headline === 'string') {
        const val = clampString(patch.headline, USER_PROFILE_LIMITS.HEADLINE_MAX);
        updatePayload.headline = val;
        nextUser.headline = val || undefined;
      }
      if (typeof patch.organization === 'string') {
        const val = clampString(patch.organization, USER_PROFILE_LIMITS.ORGANIZATION_MAX);
        updatePayload.organization = val;
        nextUser.organization = val || undefined;
      }
      if (typeof patch.location === 'string') {
        const val = clampString(patch.location, USER_PROFILE_LIMITS.LOCATION_MAX);
        updatePayload.location = val;
        nextUser.location = val || undefined;
      }
      if (typeof patch.bio === 'string') {
        const val = clampString(patch.bio, USER_PROFILE_LIMITS.BIO_MAX);
        updatePayload.bio = val;
        nextUser.bio = val || undefined;
      }
      if (patch.avatarDataUrl === null) {
        updatePayload.avatarDataUrl = '';
        nextUser.avatarDataUrl = undefined;
      } else if (typeof patch.avatarDataUrl === 'string') {
        if (patch.avatarDataUrl.length > USER_PROFILE_LIMITS.AVATAR_MAX) {
          throw new Error('Profile photo exceeds size limit.');
        }
        updatePayload.avatarDataUrl = patch.avatarDataUrl;
        nextUser.avatarDataUrl = patch.avatarDataUrl || undefined;
      }

      try {
        await updateDoc(userRef, updatePayload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, profilePath);
      }

      setUser(nextUser);
      return nextUser;
    },
    [user],
  );

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        authBusy,
        signInWithGoogle,
        updateProfile,
        logout,
        authFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
