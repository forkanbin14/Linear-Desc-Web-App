/**
 * Verification matrix for the "Dirty Dozen" security payloads against firestore.rules.
 * Each payload specifies an adversarial scenario that MUST evaluate to PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read on user profile',
    operation: 'get',
    path: '/users/userA',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user non-admin PII read attempt',
    operation: 'get',
    path: '/users/userB',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Non-admin collection-wide PII enumeration list query',
    operation: 'list',
    path: '/users',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified email spoofing admin email on list query',
    operation: 'list',
    path: '/users',
    auth: { uid: 'spoofAdmin', email: 'forkanbin14@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Path variable ID poisoning',
    operation: 'create',
    path: '/users/userA$bad.id',
    auth: { uid: 'userA$bad.id', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA$bad.id',
      name: 'Bad ID',
      email: 'a@example.com',
      emailVerified: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Identity spoofing with mismatched uid/email',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userB',
      name: 'Spoofed',
      email: 'victim@example.com',
      emailVerified: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Shadow privilege field injection on create',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA',
      name: 'User A',
      email: 'a@example.com',
      emailVerified: true,
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Forged client timestamp on create',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA',
      name: 'User A',
      email: 'a@example.com',
      emailVerified: true,
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Non-admin self-promotion in admins collection',
    operation: 'create',
    path: '/admins/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA',
      email: 'a@example.com',
      grantedBy: 'userA',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Oversized bio, coverDataUrl, or unbounded skills array',
    operation: 'update',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      bio: 'x'.repeat(601),
      skills: Array.from({ length: 16 }, (_, i) => `skill_${i}`),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Immutable email/createdAt mutation on update',
    operation: 'update',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      email: 'other@example.com',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Shadow key or out-of-range age update poisoning',
    operation: 'update',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      role: 'admin',
      age: 5,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Non-admin self-assigning verifiedBadge on profile create',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA',
      name: 'User A',
      email: 'a@example.com',
      emailVerified: true,
      verifiedBadge: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Non-admin self-assigning verifiedBadge on profile update',
    operation: 'update',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      verifiedBadge: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 15,
    name: 'Non-admin modifying disabledFeatures on profile create',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      uid: 'userA',
      name: 'User A',
      email: 'a@example.com',
      emailVerified: true,
      disabledFeatures: ['menu:compare'],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 16,
    name: 'Non-admin modifying disabledFeatures on profile update',
    operation: 'update',
    path: '/users/userA',
    auth: { uid: 'userA', email: 'a@example.com', email_verified: true },
    payload: {
      disabledFeatures: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 17,
    name: 'Admin injecting invalid key outside canonical feature allowlist',
    operation: 'update',
    path: '/users/userA',
    auth: { uid: 'adminUid', email: 'forkanbin14@gmail.com', email_verified: true },
    payload: {
      disabledFeatures: ['menu:unknown_hack'],
    },
    expected: 'PERMISSION_DENIED',
  },
];
