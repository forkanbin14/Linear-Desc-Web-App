import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AdminProjectSummary,
  AuditLogEntry,
  AuthUser,
  ModelSpec,
  ModelVersion,
  NormalizedSolveResult,
  ProjectDetail,
  ProjectSummary,
  RunComparison,
  SolveRun,
  SolverParams,
  UserRole,
} from '../src/shared/types.ts';
import { validateModelSpec } from '../src/shared/validator.ts';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  emailVerified: boolean;
  headline?: string;
  organization?: string;
  location?: string;
  bio?: string;
  avatarDataUrl?: string;
  createdAt: string;
  lastLoginAt: string;
}

export interface StoredOtpChallenge {
  id: string;
  email: string;
  purpose: 'signup' | 'signin';
  otpHash: string;
  pendingName?: string;
  pendingPasswordHash?: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: string;
  lastSentAt: string;
}

export interface StoredSession {
  id: string;
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
}

interface StoreState {
  projects: Record<
    string,
    {
      id: string;
      name: string;
      domain: string;
      description: string;
      ownerUserId?: string;
      createdAt: string;
      updatedAt: string;
      versionIds: string[];
      runIds: string[];
    }
  >;
  versions: Record<string, ModelVersion>;
  runs: Record<string, SolveRun>;
  auditLog: AuditLogEntry[];
  users: Record<string, StoredUser>;
  otpChallenges: Record<string, StoredOtpChallenge>;
  sessions: Record<string, StoredSession>;
}

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), '.a2z-data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

export const DEFAULT_SOLVER_PARAMS: SolverParams = {
  solverId: 'highs-wasm',
  timeLimitSec: 60,
  mipRelGap: 1e-4,
  presolve: 'on',
  autoScale: true,
  computeRanging: true,
  computeIis: true,
};

function shortHash(obj: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex').slice(0, 10);
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}

class PlatformStore {
  private state: StoreState = {
    projects: {},
    versions: {},
    runs: {},
    auditLog: [],
    users: {},
    otpChallenges: {},
    sessions: {},
  };
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(STORE_FILE)) {
      try {
        const raw = fs.readFileSync(STORE_FILE, 'utf8');
        const parsed = JSON.parse(raw) as Partial<StoreState>;
        this.state = {
          projects: parsed.projects ?? {},
          versions: parsed.versions ?? {},
          runs: parsed.runs ?? {},
          auditLog: parsed.auditLog ?? [],
          users: parsed.users ?? {},
          otpChallenges: parsed.otpChallenges ?? {},
          sessions: parsed.sessions ?? {},
        };
        this.initialized = true;
        return;
      } catch {
        // Re-initialize empty store if corrupt
      }
    }

    this.state = {
      projects: {},
      versions: {},
      runs: {},
      auditLog: [],
      users: {},
      otpChallenges: {},
      sessions: {},
    };
    this.initialized = true;
    this.save();
  }

  private save(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_FILE, JSON.stringify(this.state, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to persist A2Z store:', err);
    }
  }

  toPublicUser(u: StoredUser): AuthUser {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      emailVerified: u.emailVerified,
      headline: u.headline,
      organization: u.organization,
      location: u.location,
      bio: u.bio,
      avatarDataUrl: u.avatarDataUrl,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
    };
  }

  getUserByEmail(email: string): StoredUser | null {
    const norm = email.trim().toLowerCase();
    return Object.values(this.state.users).find((u) => u.email === norm) ?? null;
  }

  getUserById(userId: string): StoredUser | null {
    return this.state.users[userId] ?? null;
  }

  upsertOtpChallenge(input: Omit<StoredOtpChallenge, 'id'>): StoredOtpChallenge {
    for (const [id, ch] of Object.entries(this.state.otpChallenges)) {
      if (ch.email === input.email && ch.purpose === input.purpose) {
        delete this.state.otpChallenges[id];
      }
    }
    const id = makeId('otp');
    const created: StoredOtpChallenge = { id, ...input };
    this.state.otpChallenges[id] = created;
    this.save();
    return created;
  }

  getOtpChallenge(email: string, purpose: 'signup' | 'signin'): StoredOtpChallenge | null {
    const norm = email.trim().toLowerCase();
    return (
      Object.values(this.state.otpChallenges).find(
        (c) => c.email === norm && c.purpose === purpose,
      ) ?? null
    );
  }

  incrementOtpAttempt(id: string): StoredOtpChallenge | null {
    const ch = this.state.otpChallenges[id];
    if (!ch) return null;
    ch.attempts += 1;
    this.save();
    return ch;
  }

  deleteOtpChallenge(id: string): void {
    if (this.state.otpChallenges[id]) {
      delete this.state.otpChallenges[id];
      this.save();
    }
  }

  createUser(input: {
    name: string;
    email: string;
    passwordHash: string;
    emailVerified?: boolean;
  }): StoredUser {
    const now = new Date().toISOString();
    const id = makeId('usr');
    const user: StoredUser = {
      id,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      emailVerified: input.emailVerified ?? true,
      createdAt: now,
      lastLoginAt: now,
    };
    this.state.users[id] = user;
    this.save();
    return user;
  }

  touchUserLogin(userId: string): StoredUser | null {
    const u = this.state.users[userId];
    if (!u) return null;
    u.lastLoginAt = new Date().toISOString();
    this.save();
    return u;
  }

  updateUserProfile(
    userId: string,
    patch: {
      name?: string;
      headline?: string;
      organization?: string;
      location?: string;
      bio?: string;
      avatarDataUrl?: string | null;
    },
  ): StoredUser | null {
    const u = this.state.users[userId];
    if (!u) return null;
    if (typeof patch.name === 'string' && patch.name.trim().length >= 2) {
      u.name = patch.name.trim();
    }
    if (typeof patch.headline === 'string') {
      u.headline = patch.headline.trim() || undefined;
    }
    if (typeof patch.organization === 'string') {
      u.organization = patch.organization.trim() || undefined;
    }
    if (typeof patch.location === 'string') {
      u.location = patch.location.trim() || undefined;
    }
    if (typeof patch.bio === 'string') {
      u.bio = patch.bio.trim() || undefined;
    }
    if (patch.avatarDataUrl === null) {
      u.avatarDataUrl = undefined;
    } else if (typeof patch.avatarDataUrl === 'string') {
      u.avatarDataUrl = patch.avatarDataUrl;
    }
    this.save();
    return u;
  }

  allocateSessionId(): string {
    return makeId('ses');
  }

  saveSession(session: StoredSession): void {
    const nowMs = Date.now();
    for (const [sid, s] of Object.entries(this.state.sessions)) {
      if (new Date(s.expiresAt).getTime() <= nowMs) {
        delete this.state.sessions[sid];
      }
    }
    this.state.sessions[session.id] = session;
    this.save();
  }

  getSession(sessionId: string): StoredSession | null {
    const ses = this.state.sessions[sessionId];
    if (!ses) return null;
    if (new Date(ses.expiresAt).getTime() <= Date.now()) {
      delete this.state.sessions[sessionId];
      this.save();
      return null;
    }
    return ses;
  }

  deleteSession(sessionId: string): void {
    if (this.state.sessions[sessionId]) {
      delete this.state.sessions[sessionId];
      this.save();
    }
  }

  canAccessProject(projectId: string, viewerUserId?: string | null): boolean {
    const p = this.state.projects[projectId];
    if (!p) return false;
    if (!p.ownerUserId) return true;
    return Boolean(viewerUserId && p.ownerUserId === viewerUserId);
  }

  deleteProject(projectId: string, viewerUserId?: string | null): boolean {
    const p = this.state.projects[projectId];
    if (!p) return false;
    if (p.ownerUserId && p.ownerUserId !== viewerUserId) return false;
    for (const vid of p.versionIds) delete this.state.versions[vid];
    for (const rid of p.runIds) delete this.state.runs[rid];
    delete this.state.projects[projectId];
    this.save();
    return true;
  }

  listProjects(viewerUserId?: string | null): ProjectSummary[] {
    return Object.values(this.state.projects)
      .filter((p) => !p.ownerUserId || (viewerUserId && p.ownerUserId === viewerUserId))
      .map((p) => {
        const latestVerId = p.versionIds[p.versionIds.length - 1];
        const latestVer = this.state.versions[latestVerId];
        return {
          id: p.id,
          name: p.name,
          domain: p.domain,
          description: p.description,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          latestVersionNumber: latestVer?.versionNumber ?? 1,
          latestVersionId: latestVerId,
          totalRuns: p.runIds.length,
        };
      });
  }

  listAllProjectsForAdmin(): AdminProjectSummary[] {
    return Object.values(this.state.projects)
      .map((p) => {
        const latestVerId = p.versionIds[p.versionIds.length - 1];
        const latestVer = this.state.versions[latestVerId];
        return {
          id: p.id,
          name: p.name,
          domain: p.domain,
          description: p.description,
          ownerUserId: p.ownerUserId ?? null,
          problemClass: latestVer?.validation.problemClass,
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          latestVersionNumber: latestVer?.versionNumber ?? 1,
          latestVersionId: latestVerId,
          totalRuns: p.runIds.length,
        };
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  deleteProjectAsAdmin(projectId: string, adminEmail: string): boolean {
    const p = this.state.projects[projectId];
    if (!p) return false;
    const projectName = p.name;
    for (const vid of p.versionIds) delete this.state.versions[vid];
    for (const rid of p.runIds) delete this.state.runs[rid];
    delete this.state.projects[projectId];
    this.state.auditLog.unshift({
      id: makeId('aud'),
      timestamp: new Date().toISOString(),
      actor: adminEmail,
      role: 'admin',
      action: 'MODEL_VERSIONED',
      projectId,
      projectName,
      details: `Admin removed project "${projectName}"`,
    });
    this.save();
    return true;
  }

  getAdminStats(): {
    totalProjects: number;
    totalVersions: number;
    totalRuns: number;
    totalAuditEvents: number;
  } {
    return {
      totalProjects: Object.keys(this.state.projects).length,
      totalVersions: Object.keys(this.state.versions).length,
      totalRuns: Object.keys(this.state.runs).length,
      totalAuditEvents: this.state.auditLog.length,
    };
  }

  getProject(projectId: string): ProjectDetail | null {
    const p = this.state.projects[projectId];
    if (!p) return null;
    const versions = p.versionIds.map((vid) => this.state.versions[vid]).filter(Boolean);
    const runs = p.runIds.map((rid) => this.state.runs[rid]).filter(Boolean);
    const latest = versions[versions.length - 1];
    return {
      id: p.id,
      name: p.name,
      domain: p.domain,
      description: p.description,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      latestVersionNumber: latest?.versionNumber ?? 1,
      latestVersionId: latest?.id ?? '',
      totalRuns: runs.length,
      versions,
      runs,
    };
  }

  createProject(input: {
    name: string;
    domain: string;
    description: string;
    spec: ModelSpec;
    actor: string;
    role: UserRole;
    actionType?: AuditLogEntry['action'];
    ownerUserId?: string;
  }): ProjectDetail {
    const now = new Date().toISOString();
    const projectId = makeId('proj');
    const versionId = makeId('ver');
    const validation = validateModelSpec(input.spec);

    this.state.projects[projectId] = {
      id: projectId,
      name: input.name,
      domain: input.domain || 'Custom',
      description: input.description || input.spec.description || 'Custom optimization project',
      ownerUserId: input.ownerUserId,
      createdAt: now,
      updatedAt: now,
      versionIds: [versionId],
      runIds: [],
    };

    this.state.versions[versionId] = {
      id: versionId,
      projectId,
      versionNumber: 1,
      hash: shortHash(input.spec),
      createdAt: now,
      createdBy: input.actor,
      role: input.role,
      commitMessage: 'Initial model version',
      spec: input.spec,
      validation,
    };

    this.state.auditLog.unshift({
      id: makeId('aud'),
      timestamp: now,
      actor: input.actor,
      role: input.role,
      action: input.actionType ?? 'MODEL_CREATED',
      projectId,
      projectName: input.name,
      modelVersionId: versionId,
      details: `Created project v1 (${validation.problemClass}, ${validation.numVars} vars, ${validation.numConstraints} constraints)`,
    });

    this.save();
    return this.getProject(projectId)!;
  }

  createVersion(input: {
    projectId: string;
    spec: ModelSpec;
    commitMessage: string;
    actor: string;
    role: UserRole;
    actionType?: AuditLogEntry['action'];
  }): ModelVersion {
    const proj = this.state.projects[input.projectId];
    if (!proj) throw new Error(`Project ${input.projectId} not found.`);

    const now = new Date().toISOString();
    const prevVerId = proj.versionIds[proj.versionIds.length - 1];
    const prevVer = this.state.versions[prevVerId];
    const versionNumber = (prevVer?.versionNumber ?? 0) + 1;
    const versionId = makeId('ver');
    const validation = validateModelSpec(input.spec);

    const ver: ModelVersion = {
      id: versionId,
      projectId: proj.id,
      versionNumber,
      hash: shortHash(input.spec),
      createdAt: now,
      createdBy: input.actor,
      role: input.role,
      commitMessage: input.commitMessage || `Update to v${versionNumber}`,
      spec: input.spec,
      validation,
    };

    this.state.versions[versionId] = ver;
    proj.versionIds.push(versionId);
    proj.updatedAt = now;

    this.state.auditLog.unshift({
      id: makeId('aud'),
      timestamp: now,
      actor: input.actor,
      role: input.role,
      action: input.actionType ?? 'MODEL_VERSIONED',
      projectId: proj.id,
      projectName: proj.name,
      modelVersionId: versionId,
      details: `Committed v${versionNumber} (${ver.hash}): ${ver.commitMessage}`,
    });

    this.save();
    return ver;
  }

  getVersion(versionId: string): ModelVersion | null {
    return this.state.versions[versionId] ?? null;
  }

  recordRun(input: {
    projectId: string;
    modelVersionId: string;
    params: SolverParams;
    result: NormalizedSolveResult;
    actor: string;
    role: UserRole;
  }): SolveRun {
    const proj = this.state.projects[input.projectId];
    const ver = this.state.versions[input.modelVersionId];
    if (!proj || !ver) throw new Error('Invalid project or model version.');

    const now = new Date().toISOString();
    const runId = makeId('run');
    const run: SolveRun = {
      id: runId,
      projectId: proj.id,
      modelVersionId: ver.id,
      versionNumber: ver.versionNumber,
      createdAt: now,
      triggeredBy: input.actor,
      role: input.role,
      params: input.params,
      result: input.result,
    };

    this.state.runs[runId] = run;
    proj.runIds.unshift(runId);
    proj.updatedAt = now;

    this.state.auditLog.unshift({
      id: makeId('aud'),
      timestamp: now,
      actor: input.actor,
      role: input.role,
      action: 'SOLVE_EXECUTED',
      projectId: proj.id,
      projectName: proj.name,
      modelVersionId: ver.id,
      runId,
      solverVersion: `HiGHS ${input.result.solverVersion}`,
      status: input.result.status,
      objective: input.result.objective,
      details: `Solved v${ver.versionNumber} (${input.result.problemClass}) -> ${input.result.status.toUpperCase()} in ${input.result.solveTimeMs}ms`,
    });

    this.save();
    return run;
  }

  attachAiExplanation(runId: string, explanation: string): void {
    const run = this.state.runs[runId];
    if (run) {
      run.aiExplanation = explanation;
      this.save();
    }
  }

  getRun(runId: string): SolveRun | null {
    return this.state.runs[runId] ?? null;
  }

  compareRuns(runAId: string, runBId: string): RunComparison | null {
    const runA = this.state.runs[runAId];
    const runB = this.state.runs[runBId];
    if (!runA || !runB) return null;

    const objA = runA.result.objective;
    const objB = runB.result.objective;
    const objectiveDelta = objA !== null && objB !== null ? objB - objA : null;
    const objectivePctDelta =
      objA !== null && objB !== null && Math.abs(objA) > 1e-9 ? ((objB - objA) / Math.abs(objA)) * 100 : null;

    const allVarNames = Array.from(
      new Set([...Object.keys(runA.result.values), ...Object.keys(runB.result.values)]),
    );
    const variableDeltas = allVarNames.map((name) => {
      const valueA = runA.result.values[name] ?? null;
      const valueB = runB.result.values[name] ?? null;
      return {
        name,
        valueA,
        valueB,
        delta: valueA !== null && valueB !== null ? valueB - valueA : null,
      };
    });

    const allConNames = Array.from(
      new Set([...Object.keys(runA.result.duals), ...Object.keys(runB.result.duals)]),
    );
    const shadowPriceDeltas = allConNames.map((name) => {
      const shadowA = runA.result.duals[name] ?? null;
      const shadowB = runB.result.duals[name] ?? null;
      return {
        name,
        shadowA,
        shadowB,
        delta: shadowA !== null && shadowB !== null ? shadowB - shadowA : null,
      };
    });

    return {
      runA,
      runB,
      objectiveDelta,
      objectivePctDelta,
      variableDeltas,
      shadowPriceDeltas,
    };
  }

  getAuditLog(limit = 100): AuditLogEntry[] {
    return this.state.auditLog.slice(0, limit);
  }

  recordAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): void {
    this.state.auditLog.unshift({
      ...entry,
      id: makeId('aud'),
      timestamp: new Date().toISOString(),
    });
    this.save();
  }
}

export const platformStore = new PlatformStore();
