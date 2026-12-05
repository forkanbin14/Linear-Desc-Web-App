import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  onSnapshot,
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
import {
  areFeatureArraysEqual,
  sanitizeDisabledFeatures,
} from '../shared/featureAccess.ts';
import type { AuthUser } from '../shared/types.ts';

export const ADMIN_EMAIL = 'forkanbin14@gmail.com';

export function isAdminEmail(
  email: string | null | undefined,
  emailVerified?: boolean,
): boolean {
  return Boolean(emailVerified && email && email.trim().toLowerCase() === ADMIN_EMAIL);
}

export const USER_PROFILE_LIMITS = {
  NAME_MAX: 120,
  HEADLINE_MAX: 140,
  ORGANIZATION_MAX: 100,
  ROLE_TITLE_MAX: 100,
  POSITION_MAX: 100,
  CLASSIFICATION_MAX: 80,
  CONTRACT_TYPE_MAX: 60,
  CONTACT_MAX: 120,
  LOCATION_MAX: 100,
  BIO_MAX: 600,
  AVATAR_MAX: 320000,
  COVER_MAX: 350000,
  SKILLS_MAX_ITEMS: 15,
  SKILL_ITEM_MAX: 40,
  CERTIFICATIONS_MAX_ITEMS: 10,
  CERT_ITEM_MAX: 80,
  AGE_MIN: 13,
  AGE_MAX: 120,
} as const;

export interface ProfileUpdateInput {
  name?: string;
  headline?: string;
  organization?: string;
  roleTitle?: string;
  position?: string;
  classification?: string;
  contractType?: string;
  skills?: string[];
  certifications?: string[];
  age?: number | null;
  contact?: string;
  location?: string;
  bio?: string;
  avatarDataUrl?: string | null;
  coverDataUrl?: string | null;
  onboardingCompleted?: boolean;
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

function optionalString(val: unknown, maxLen?: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return maxLen ? trimmed.slice(0, maxLen) : trimmed;
}

function sanitizeStringArray(val: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(val)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of val) {
    if (typeof item !== 'string') continue;
    const clean = item.trim().slice(0, maxItemLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeAge(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.trunc(num);
  if (rounded < USER_PROFILE_LIMITS.AGE_MIN || rounded > USER_PROFILE_LIMITS.AGE_MAX) {
    return null;
  }
  return rounded;
}

function buildFallbackAuthUser(fbUser: FirebaseUser): AuthUser {
  const nowIso = new Date().toISOString();
  const email = clampString(fbUser.email, 254);
  return {
    id: fbUser.uid,
    name: clampString(fbUser.displayName || fbUser.email?.split('@')[0] || 'User', USER_PROFILE_LIMITS.NAME_MAX) || 'User',
    email,
    emailVerified: fbUser.emailVerified,
    isAdmin: isAdminEmail(email, fbUser.emailVerified),
    disabledFeatures: [],
    avatarDataUrl: fbUser.photoURL ? fbUser.photoURL.slice(0, USER_PROFILE_LIMITS.AVATAR_MAX) : undefined,
    createdAt: fbUser.metadata.creationTime || nowIso,
    lastLoginAt: fbUser.metadata.lastSignInTime || nowIso,
  };
}

interface AuthContextValue {
  user: AuthUser | null;
  authLoading: boolean;
  authBusy: boolean;
  signInWithGoogle: () => Promise<AuthUser | null>;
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
              roleTitle: '',
              position: '',
              classification: '',
              contractType: '',
              skills: [],
              certifications: [],
              age: null,
              contact: '',
              location: '',
              bio: '',
              avatarDataUrl: initialAvatar,
              coverDataUrl: '',
              onboardingCompleted: false,
              verifiedBadge: false,
              disabledFeatures: [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            return {
              ...fallback,
              verifiedBadge: false,
              disabledFeatures: [],
              avatarDataUrl: initialAvatar || undefined,
              skills: [],
              certifications: [],
              age: null,
              onboardingCompleted: false,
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
          const storedCover =
            typeof data.coverDataUrl === 'string' && data.coverDataUrl.length > 0
              ? data.coverDataUrl
              : undefined;

          const resolvedEmail =
            typeof data.email === 'string' && data.email.length > 0 ? data.email : fallback.email;
          const resolvedVerified =
            typeof data.emailVerified === 'boolean' ? data.emailVerified : fbUser.emailVerified;

          return {
            id: fbUser.uid,
            name:
              typeof data.name === 'string' && data.name.trim().length > 0
                ? data.name
                : fallback.name,
            email: resolvedEmail,
            emailVerified: resolvedVerified,
            verifiedBadge: Boolean(data.verifiedBadge),
            isAdmin: isAdminEmail(resolvedEmail, resolvedVerified),
            disabledFeatures: sanitizeDisabledFeatures(data.disabledFeatures),
            headline: optionalString(data.headline, USER_PROFILE_LIMITS.HEADLINE_MAX),
            organization: optionalString(data.organization, USER_PROFILE_LIMITS.ORGANIZATION_MAX),
            roleTitle: optionalString(data.roleTitle, USER_PROFILE_LIMITS.ROLE_TITLE_MAX),
            position: optionalString(data.position, USER_PROFILE_LIMITS.POSITION_MAX),
            classification: optionalString(data.classification, USER_PROFILE_LIMITS.CLASSIFICATION_MAX),
            contractType: optionalString(data.contractType, USER_PROFILE_LIMITS.CONTRACT_TYPE_MAX),
            skills: sanitizeStringArray(
              data.skills,
              USER_PROFILE_LIMITS.SKILLS_MAX_ITEMS,
              USER_PROFILE_LIMITS.SKILL_ITEM_MAX,
            ),
            certifications: sanitizeStringArray(
              data.certifications,
              USER_PROFILE_LIMITS.CERTIFICATIONS_MAX_ITEMS,
              USER_PROFILE_LIMITS.CERT_ITEM_MAX,
            ),
            age: sanitizeAge(data.age),
            contact: optionalString(data.contact, USER_PROFILE_LIMITS.CONTACT_MAX),
            location: optionalString(data.location, USER_PROFILE_LIMITS.LOCATION_MAX),
            bio: optionalString(data.bio, USER_PROFILE_LIMITS.BIO_MAX),
            avatarDataUrl: storedAvatar,
            coverDataUrl: storedCover,
            onboardingCompleted:
              typeof data.onboardingCompleted === 'boolean' ? data.onboardingCompleted : false,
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

  useEffect(() => {
    const uid = user?.id;
    if (!uid || !user?.emailVerified) return;
    const profilePath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);
    const unsub = onSnapshot(
      userRef,
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Record<string, unknown>;
        const nextBadge = Boolean(data.verifiedBadge);
        const nextDisabledFeatures = sanitizeDisabledFeatures(data.disabledFeatures);
        setUser((prev) => {
          if (!prev || prev.id !== uid) return prev;
          const badgeChanged = prev.verifiedBadge !== nextBadge;
          const accessChanged = !areFeatureArraysEqual(prev.disabledFeatures, nextDisabledFeatures);
          if (!badgeChanged && !accessChanged) return prev;
          return {
            ...prev,
            verifiedBadge: nextBadge,
            disabledFeatures: nextDisabledFeatures,
          };
        });
      },
      (err) => {
        console.error(`Firestore live sync warning (${profilePath}):`, err);
      },
    );
    return () => unsub();
  }, [user?.id, user?.emailVerified]);

  const signInWithGoogle = useCallback(async (): Promise<AuthUser | null> => {
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        const synced = await syncUserProfile(cred.user);
        setUser(synced);
        return synced;
      }
      return null;
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return null;
      }
      if (code === 'auth/popup-blocked') {
        toast.error('Browser blocked the Google Sign-In popup. Please allow popups and try again.');
        return null;
      }
      toast.error(err instanceof Error ? err.message : 'Google Sign-In failed');
      return null;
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
      if (typeof patch.roleTitle === 'string') {
        const val = clampString(patch.roleTitle, USER_PROFILE_LIMITS.ROLE_TITLE_MAX);
        updatePayload.roleTitle = val;
        nextUser.roleTitle = val || undefined;
      }
      if (typeof patch.position === 'string') {
        const val = clampString(patch.position, USER_PROFILE_LIMITS.POSITION_MAX);
        updatePayload.position = val;
        nextUser.position = val || undefined;
      }
      if (typeof patch.classification === 'string') {
        const val = clampString(patch.classification, USER_PROFILE_LIMITS.CLASSIFICATION_MAX);
        updatePayload.classification = val;
        nextUser.classification = val || undefined;
      }
      if (typeof patch.contractType === 'string') {
        const val = clampString(patch.contractType, USER_PROFILE_LIMITS.CONTRACT_TYPE_MAX);
        updatePayload.contractType = val;
        nextUser.contractType = val || undefined;
      }
      if (Array.isArray(patch.skills)) {
        const cleanSkills = sanitizeStringArray(
          patch.skills,
          USER_PROFILE_LIMITS.SKILLS_MAX_ITEMS,
          USER_PROFILE_LIMITS.SKILL_ITEM_MAX,
        );
        updatePayload.skills = cleanSkills;
        nextUser.skills = cleanSkills;
      }
      if (Array.isArray(patch.certifications)) {
        const cleanCerts = sanitizeStringArray(
          patch.certifications,
          USER_PROFILE_LIMITS.CERTIFICATIONS_MAX_ITEMS,
          USER_PROFILE_LIMITS.CERT_ITEM_MAX,
        );
        updatePayload.certifications = cleanCerts;
        nextUser.certifications = cleanCerts;
      }
      if (patch.age !== undefined) {
        if (patch.age === null) {
          updatePayload.age = null;
          nextUser.age = null;
        } else {
          const rounded = Math.trunc(patch.age);
          if (
            !Number.isFinite(rounded) ||
            rounded < USER_PROFILE_LIMITS.AGE_MIN ||
            rounded > USER_PROFILE_LIMITS.AGE_MAX
          ) {
            throw new Error(
              `Age must be between ${USER_PROFILE_LIMITS.AGE_MIN} and ${USER_PROFILE_LIMITS.AGE_MAX}.`,
            );
          }
          updatePayload.age = rounded;
          nextUser.age = rounded;
        }
      }
      if (typeof patch.contact === 'string') {
        const val = clampString(patch.contact, USER_PROFILE_LIMITS.CONTACT_MAX);
        updatePayload.contact = val;
        nextUser.contact = val || undefined;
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
      if (patch.coverDataUrl === null) {
        updatePayload.coverDataUrl = '';
        nextUser.coverDataUrl = undefined;
      } else if (typeof patch.coverDataUrl === 'string') {
        if (patch.coverDataUrl.length > USER_PROFILE_LIMITS.COVER_MAX) {
          throw new Error('Background cover image exceeds size limit.');
        }
        updatePayload.coverDataUrl = patch.coverDataUrl;
        nextUser.coverDataUrl = patch.coverDataUrl || undefined;
      }
      if (typeof patch.onboardingCompleted === 'boolean') {
        updatePayload.onboardingCompleted = patch.onboardingCompleted;
        nextUser.onboardingCompleted = patch.onboardingCompleted;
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
