import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Award,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  Eye,
  FolderKanban,
  Layers,
  Lock,
  MapPin,
  Phone,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Unlock,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ADMIN_EMAIL, useAuth } from '../context/AuthContext.tsx';
import { db, handleFirestoreError, OperationType } from '../firebase.ts';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import {
  ALL_FEATURE_ACCESS_KEYS,
  areFeatureArraysEqual,
  FEATURE_ONLY_ACCESS_ITEMS,
  MENU_ACCESS_ITEMS,
  sanitizeDisabledFeatures,
  type FeatureAccessKey,
} from '../shared/featureAccess.ts';
import type {
  AdminOverviewResponse,
  AuthUser,
  ProjectDetail,
} from '../shared/types.ts';
import { fmtDate } from '../utils/format.ts';
import { getUserInitials } from './UserAvatarMenu.tsx';
import { VerifiedBadgeTik } from './VerifiedBadgeTik.tsx';

type AdminTab = 'users' | 'projects' | 'audit';

interface FirestoreUserRecord {
  uid: string;
  name: string;
  email: string;
  emailVerified: boolean;
  headline?: string;
  organization?: string;
  roleTitle?: string;
  position?: string;
  classification?: string;
  contractType?: string;
  skills: string[];
  certifications: string[];
  age: number | null;
  contact?: string;
  location?: string;
  bio?: string;
  avatarDataUrl?: string;
  coverDataUrl?: string;
  onboardingCompleted: boolean;
  verifiedBadge: boolean;
  disabledFeatures: FeatureAccessKey[];
  createdAt: string;
  updatedAt: string;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

function mapDocToUserRecord(id: string, data: Record<string, unknown>): FirestoreUserRecord {
  return {
    uid: typeof data.uid === 'string' && data.uid ? data.uid : id,
    name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : 'User',
    email: typeof data.email === 'string' ? data.email : '',
    emailVerified: Boolean(data.emailVerified),
    headline: typeof data.headline === 'string' && data.headline.trim() ? data.headline.trim() : undefined,
    organization:
      typeof data.organization === 'string' && data.organization.trim()
        ? data.organization.trim()
        : undefined,
    roleTitle:
      typeof data.roleTitle === 'string' && data.roleTitle.trim() ? data.roleTitle.trim() : undefined,
    position:
      typeof data.position === 'string' && data.position.trim() ? data.position.trim() : undefined,
    classification:
      typeof data.classification === 'string' && data.classification.trim()
        ? data.classification.trim()
        : undefined,
    contractType:
      typeof data.contractType === 'string' && data.contractType.trim()
        ? data.contractType.trim()
        : undefined,
    skills: Array.isArray(data.skills)
      ? data.skills.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : [],
    certifications: Array.isArray(data.certifications)
      ? data.certifications.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
      : [],
    age: typeof data.age === 'number' && Number.isFinite(data.age) ? data.age : null,
    contact: typeof data.contact === 'string' && data.contact.trim() ? data.contact.trim() : undefined,
    location:
      typeof data.location === 'string' && data.location.trim() ? data.location.trim() : undefined,
    bio: typeof data.bio === 'string' && data.bio.trim() ? data.bio.trim() : undefined,
    avatarDataUrl:
      typeof data.avatarDataUrl === 'string' && data.avatarDataUrl.length > 0
        ? data.avatarDataUrl
        : undefined,
    coverDataUrl:
      typeof data.coverDataUrl === 'string' && data.coverDataUrl.length > 0
        ? data.coverDataUrl
        : undefined,
    onboardingCompleted: Boolean(data.onboardingCompleted),
    verifiedBadge: Boolean(data.verifiedBadge),
    disabledFeatures: sanitizeDisabledFeatures(data.disabledFeatures),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

interface AdminPanelViewProps {
  adminUser: AuthUser;
  onBackToWorkspace: () => void;
  onOpenProjectAsAdmin: (project: ProjectDetail) => void;
}

export function AdminPanelView({
  adminUser,
  onBackToWorkspace,
  onOpenProjectAsAdmin,
}: AdminPanelViewProps) {
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const { authFetch } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [searchQuery, setSearchQuery] = useState('');

  const [users, setUsers] = useState<FirestoreUserRecord[]>([]);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<FirestoreUserRecord | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [togglingBadgeUserId, setTogglingBadgeUserId] = useState<string | null>(null);
  const [draftDisabledFeatures, setDraftDisabledFeatures] = useState<FeatureAccessKey[]>([]);
  const [savingAccessUserId, setSavingAccessUserId] = useState<string | null>(null);
  const accessSectionRef = useRef<HTMLDivElement | null>(null);
  const detailCardRef = useRef<HTMLDivElement | null>(null);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [confirmDeleteProjectId, setConfirmDeleteProjectId] = useState<string | null>(null);
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null);
  const [openingProjectId, setOpeningProjectId] = useState<string | null>(null);

  useEffect(() => {
    setDraftDisabledFeatures(selectedUser?.disabledFeatures ?? []);
  }, [selectedUser?.uid, selectedUser?.disabledFeatures]);

  const loadAdminData = useCallback(async () => {
    if (!adminUser.isAdmin) return;

    setUsersLoading(true);
    setUsersError(null);
    setOverviewLoading(true);
    setOverviewError(null);

    const loadUsersPromise = (async () => {
      try {
        const usersQuery = query(
          collection(db, 'users'),
          orderBy('createdAt', 'desc'),
          limit(100),
        );
        const snap = await getDocs(usersQuery);
        const mapped = snap.docs.map((d) =>
          mapDocToUserRecord(d.id, d.data() as Record<string, unknown>),
        );
        setUsers(mapped);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, 'users');
        } catch {
          // Structured error logged via handleFirestoreError
        }
        setUsersError(
          err instanceof Error
            ? err.message
            : isBn
              ? 'Firestore ইউজার তালিকা লোড করা যায়নি।'
              : 'Unable to load Firestore users directory.',
        );
      } finally {
        setUsersLoading(false);
      }
    })();

    const loadOverviewPromise = (async () => {
      try {
        const res = await authFetch('/api/admin/overview');
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Admin overview request failed');
        }
        setOverview(data as AdminOverviewResponse);
      } catch (err) {
        setOverviewError(
          err instanceof Error
            ? err.message
            : isBn
              ? 'অ্যাডমিন সার্ভার ডেটা লোড করা যায়নি।'
              : 'Unable to load backend admin overview.',
        );
      } finally {
        setOverviewLoading(false);
      }
    })();

    await Promise.all([loadUsersPromise, loadOverviewPromise]);
  }, [adminUser.isAdmin, authFetch, isBn]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const userLookupById = useMemo(() => {
    const map = new Map<string, FirestoreUserRecord>();
    for (const u of users) {
      map.set(u.uid, u);
    }
    return map;
  }, [users]);

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const filteredUsers = useMemo(() => {
    if (!normalizedSearch) return users;
    return users.filter((u) => {
      const haystack = [
        u.name,
        u.email,
        u.organization ?? '',
        u.roleTitle ?? '',
        u.position ?? '',
        u.classification ?? '',
        u.location ?? '',
        ...u.skills,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [users, normalizedSearch]);

  const filteredProjects = useMemo(() => {
    const all = overview?.projects ?? [];
    if (!normalizedSearch) return all;
    return all.filter((p) => {
      const owner = p.ownerUserId ? userLookupById.get(p.ownerUserId) : null;
      const haystack = [
        p.name,
        p.id,
        p.domain,
        p.problemClass ?? '',
        p.description,
        p.ownerUserId ?? 'guest',
        owner?.name ?? '',
        owner?.email ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [overview?.projects, normalizedSearch, userLookupById]);

  const filteredAudit = useMemo(() => {
    const all = overview?.auditLog ?? [];
    if (!normalizedSearch) return all;
    return all.filter((item) => {
      const haystack = [
        item.actor,
        item.action,
        item.projectName,
        item.status ?? '',
        item.details,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [overview?.auditLog, normalizedSearch]);

  const handleDeleteUser = async (target: FirestoreUserRecord) => {
    if (target.uid === adminUser.id || target.email.toLowerCase() === ADMIN_EMAIL) {
      toast.error(
        isBn ? 'অ্যাডমিন অ্যাকাউন্ট মুছে ফেলা যাবে না।' : 'Cannot remove the active admin account.',
      );
      return;
    }
    setDeletingUserId(target.uid);
    try {
      await deleteDoc(doc(db, 'users', target.uid));
      setUsers((prev) => prev.filter((u) => u.uid !== target.uid));
      if (selectedUser?.uid === target.uid) {
        setSelectedUser(null);
      }
      setConfirmDeleteUserId(null);
      toast.success(
        isBn
          ? `${target.name} এর প্রোফাইল সরানো হয়েছে।`
          : `Removed user profile for ${target.name}.`,
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `users/${target.uid}`);
      } catch {
        // Structured error logged
      }
      toast.error(err instanceof Error ? err.message : 'Failed to delete user document');
    } finally {
      setDeletingUserId(null);
    }
  };

  const handleToggleVerifiedBadge = async (target: FirestoreUserRecord) => {
    const nextValue = !target.verifiedBadge;
    setTogglingBadgeUserId(target.uid);
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        verifiedBadge: nextValue,
        updatedAt: serverTimestamp(),
      });
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, verifiedBadge: nextValue } : u)),
      );
      setSelectedUser((prev) =>
        prev && prev.uid === target.uid ? { ...prev, verifiedBadge: nextValue } : prev,
      );
      toast.success(
        nextValue
          ? isBn
            ? `${target.name}-কে ভেরিফিকেশন টিক ব্যাজ দেওয়া হয়েছে।`
            : `Granted verification badge to ${target.name}.`
          : isBn
            ? `${target.name}-এর ভেরিফিকেশন টিক ব্যাজ সরানো হয়েছে।`
            : `Removed verification badge from ${target.name}.`,
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
      } catch {
        // Structured error logged
      }
      toast.error(err instanceof Error ? err.message : 'Failed to update verification badge');
    } finally {
      setTogglingBadgeUserId(null);
    }
  };

  const handleOpenUserAccessPanel = (target: FirestoreUserRecord, scrollToAccess = false) => {
    setSelectedUser(target);
    window.setTimeout(() => {
      const el = scrollToAccess ? accessSectionRef.current : detailCardRef.current;
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleToggleAccessKey = (key: FeatureAccessKey) => {
    setDraftDisabledFeatures((prev) => {
      const exists = prev.includes(key);
      const next = exists ? prev.filter((k) => k !== key) : [...prev, key];
      return sanitizeDisabledFeatures(next);
    });
  };

  const handleSaveUserAccess = async (target: FirestoreUserRecord, overrideList?: FeatureAccessKey[]) => {
    if (target.uid === adminUser.id || target.email.toLowerCase() === ADMIN_EMAIL) {
      toast.error(
        isBn
          ? 'অ্যাডমিন অ্যাকাউন্টের ফিচার বন্ধ করা যাবে না।'
          : 'Cannot restrict features on the admin account.',
      );
      return;
    }
    const cleanNext = sanitizeDisabledFeatures(overrideList ?? draftDisabledFeatures);
    setSavingAccessUserId(target.uid);
    try {
      await updateDoc(doc(db, 'users', target.uid), {
        disabledFeatures: cleanNext,
        updatedAt: serverTimestamp(),
      });
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, disabledFeatures: cleanNext } : u)),
      );
      setSelectedUser((prev) =>
        prev && prev.uid === target.uid ? { ...prev, disabledFeatures: cleanNext } : prev,
      );
      setDraftDisabledFeatures(cleanNext);
      toast.success(
        cleanNext.length === 0
          ? isBn
            ? `${target.name}-এর সকল মেনু ও ফিচার চালু করা হয়েছে।`
            : `All menus and features enabled for ${target.name}.`
          : isBn
            ? `${target.name}-এর জন্য ${cleanNext.length}টি মেনু/ফিচার সীমাবদ্ধ করা হয়েছে।`
            : `Updated access for ${target.name} (${cleanNext.length} disabled).`,
      );
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `users/${target.uid}`);
      } catch {
        // Structured error logged
      }
      toast.error(err instanceof Error ? err.message : 'Failed to update user access controls');
    } finally {
      setSavingAccessUserId(null);
    }
  };

  const handleOpenAdminProject = async (projectId: string) => {
    setOpeningProjectId(projectId);
    try {
      const res = await authFetch(`/api/admin/projects/${projectId}`);
      const data = await res.json();
      if (!res.ok || !data.project) {
        throw new Error(data.error || 'Failed to open project');
      }
      onOpenProjectAsAdmin(data.project as ProjectDetail);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to open project');
    } finally {
      setOpeningProjectId(null);
    }
  };

  const handleDeleteAdminProject = async (projectId: string, projectName: string) => {
    setDeletingProjectId(projectId);
    try {
      const res = await authFetch(`/api/admin/projects/${projectId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete project');
      }
      setConfirmDeleteProjectId(null);
      toast.success(
        isBn ? `"${projectName}" ডিলিট করা হয়েছে।` : `Deleted project "${projectName}".`,
      );
      await loadAdminData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Project deletion failed');
    } finally {
      setDeletingProjectId(null);
    }
  };

  if (!adminUser.isAdmin) {
    return (
      <Card className="bg-white dark:bg-slate-900 border-red-200 dark:border-red-900/60 rounded-2xl p-6 sm:p-10 max-w-2xl mx-auto text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isBn ? 'অ্যাডমিন অনুমোদন নেই' : 'Admin Access Restricted'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isBn
              ? `এই প্যানেলটি শুধুমাত্র নির্ধারিত অ্যাডমিন (${ADMIN_EMAIL}) এর জন্য সংরক্ষিত।`
              : `This control panel is restricted exclusively to the verified administrator (${ADMIN_EMAIL}).`}
          </p>
        </div>
        <Button
          type="button"
          onClick={onBackToWorkspace}
          className="h-9 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isBn ? 'ওয়ার্কস্পেসে ফিরুন' : 'Back to Workspace'}</span>
        </Button>
      </Card>
    );
  }

  const isRefreshing = usersLoading || overviewLoading;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-4 sm:space-y-5 w-full max-w-[1220px] mx-auto"
    >
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToWorkspace}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
          <span>{isBn ? 'ওয়ার্কস্পেসে ফিরুন' : 'Back to Workspace'}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => void loadAdminData()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-teal-700 dark:text-teal-400 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Architectural Obsidian Admin Banner */}
      <Card className="bg-slate-950 border-slate-800 rounded-2xl p-5 sm:p-6 text-white ring-0 shadow-sm relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-teal-500/10 pointer-events-none"
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-teal-400 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>{isBn ? 'ভেরিফায়েড সিস্টেম অ্যাডমিন' : 'Verified System Administrator'}</span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight">
              {isBn ? 'অ্যাডমিন কন্ট্রোল প্যানেল' : 'Admin Control Panel'}
            </h1>
            <p className="text-xs text-slate-300 max-w-2xl">
              {isBn
                ? 'সকল নিবন্ধিত ইউজার, প্রজেক্ট এবং অডিট লগ সরাসরি পর্যবেক্ষণ ও পরিচালনা করুন।'
                : 'Monitor and manage all registered member profiles, optimization projects, and solver audit events across the platform.'}
            </p>
          </div>

          <div className="bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 shrink-0 space-y-0.5">
            <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              {isBn ? 'অ্যাডমিন ইমেইল' : 'Admin Identity'}
            </p>
            <p className="text-xs font-mono text-teal-300 font-semibold">{adminUser.email}</p>
          </div>
        </div>
      </Card>

      {/* 4 Real KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl p-4 ring-0 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{isBn ? 'মোট ইউজার' : 'Total Users'}</span>
            <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-950 dark:text-slate-100">
            {usersLoading ? '—' : users.length}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
            {isBn
              ? `${users.filter((u) => u.verifiedBadge).length} টিক ভেরিফায়েড`
              : `${users.filter((u) => u.verifiedBadge).length} badge verified`}
          </p>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl p-4 ring-0 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{isBn ? 'মোট প্রজেক্ট' : 'Workspace Projects'}</span>
            <FolderKanban className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-950 dark:text-slate-100">
            {overviewLoading ? '—' : (overview?.stats.totalProjects ?? 0)}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 font-mono tabular-nums">
            {overviewLoading
              ? '...'
              : `${overview?.stats.totalVersions ?? 0} ${isBn ? 'ভার্সন' : 'versions'}`}
          </p>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl p-4 ring-0 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{isBn ? 'সমাধান রান' : 'Solve Runs'}</span>
            <Activity className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-950 dark:text-slate-100">
            {overviewLoading ? '—' : (overview?.stats.totalRuns ?? 0)}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">HiGHS WASM Engine</p>
        </Card>

        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl p-4 ring-0 shadow-2xs space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{isBn ? 'অডিট ইভেন্ট' : 'Audit Events'}</span>
            <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          </div>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-950 dark:text-slate-100">
            {overviewLoading ? '—' : (overview?.stats.totalAuditEvents ?? 0)}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            {isBn ? 'সবশেষ কার্যকলাপ লগ' : 'Platform activity trace'}
          </p>
        </Card>
      </div>

      {/* Sub-Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full sm:w-fit overflow-x-auto no-scrollbar text-xs">
          {(
            [
              {
                id: 'users',
                label: isBn ? `ইউজার (${users.length})` : `Users (${users.length})`,
                icon: Users,
              },
              {
                id: 'projects',
                label: isBn
                  ? `প্রজেক্ট (${overview?.projects.length ?? 0})`
                  : `Projects (${overview?.projects.length ?? 0})`,
                icon: FolderKanban,
              },
              {
                id: 'audit',
                label: isBn
                  ? `অডিট লগ (${overview?.auditLog.length ?? 0})`
                  : `Audit Log (${overview?.auditLog.length ?? 0})`,
                icon: Layers,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 dark:bg-teal-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isBn ? 'নাম, ইমেইল বা প্রজেক্ট খুঁজুন...' : 'Search users, projects, or logs...'
            }
            className="w-full h-9 pl-8 pr-8 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* USERS TAB */}
      {activeTab === 'users' && (
        <div className="space-y-4">
          {usersError && (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3 text-xs text-red-800 dark:text-red-300 flex items-center justify-between gap-2">
              <span>{usersError}</span>
              <button
                type="button"
                onClick={() => void loadAdminData()}
                className="font-semibold underline shrink-0"
              >
                {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
              </button>
            </div>
          )}

          {selectedUser && (
            <div ref={detailCardRef}>
              <Card className="bg-white dark:bg-slate-900 border-teal-200 dark:border-teal-800/70 rounded-2xl p-4 sm:p-5 space-y-4 ring-0 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-br from-slate-900 to-teal-800 text-white font-bold text-sm flex items-center justify-center shrink-0">
                    {selectedUser.avatarDataUrl ? (
                      <img
                        src={selectedUser.avatarDataUrl}
                        alt={selectedUser.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span>{getUserInitials(selectedUser.name)}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {selectedUser.name}
                      </h3>
                      {selectedUser.verifiedBadge && <VerifiedBadgeTik size="md" isBn={isBn} />}
                      {selectedUser.email.toLowerCase() === ADMIN_EMAIL && (
                        <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                          · Admin
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                      {selectedUser.email}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={togglingBadgeUserId === selectedUser.uid}
                    onClick={() => void handleToggleVerifiedBadge(selectedUser)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap disabled:opacity-60 ${
                      selectedUser.verifiedBadge
                        ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 hover:bg-red-50 dark:hover:bg-red-950/50 hover:border-red-200 dark:hover:border-red-800 hover:text-red-700 dark:hover:text-red-400'
                        : 'bg-sky-600 border-sky-600 text-white hover:bg-sky-700'
                    }`}
                  >
                    <BadgeCheck className="w-3.5 h-3.5" />
                    <span>
                      {togglingBadgeUserId === selectedUser.uid
                        ? '...'
                        : selectedUser.verifiedBadge
                          ? isBn
                            ? 'টিক সরান'
                            : 'Remove Tik'
                          : isBn
                            ? 'ভেরিফিকেশন টিক দিন'
                            : 'Grant Tik Badge'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedUser(null)}
                    className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label="Close details"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {selectedUser.coverDataUrl && (
                <div className="h-24 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
                  <img
                    src={selectedUser.coverDataUrl}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs bg-slate-50 dark:bg-slate-950/60 rounded-xl p-3.5 border border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px]">
                    {isBn ? 'কোম্পানি' : 'Company'}
                  </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedUser.organization || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px]">Role</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedUser.roleTitle || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px]">Position</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedUser.position || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px]">Classification</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedUser.classification || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px]">Contract</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedUser.contractType || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px]">
                    {isBn ? 'বয়স (Age)' : 'Age'}
                  </span>
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                    {typeof selectedUser.age === 'number' ? selectedUser.age : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px]">
                    <Phone className="w-3 h-3 inline mr-1" />
                    {isBn ? 'যোগাযোগ' : 'Contact'}
                  </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedUser.contact || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px]">
                    <MapPin className="w-3 h-3 inline mr-1" />
                    {isBn ? 'অবস্থান' : 'Location'}
                  </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedUser.location || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 dark:text-slate-500 block text-[11px]">
                    {isBn ? 'যুক্ত হয়েছেন' : 'Created'}
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {fmtDate(selectedUser.createdAt)}
                  </span>
                </div>
              </div>

              {selectedUser.headline && (
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  <strong className="text-slate-900 dark:text-slate-100">Headline:</strong> {selectedUser.headline}
                </p>
              )}
              {selectedUser.bio && (
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed whitespace-pre-line">
                  {selectedUser.bio}
                </p>
              )}
              <div className="grid sm:grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 block mb-1">
                    Skills ({selectedUser.skills.length})
                  </span>
                  <p className="text-slate-800 dark:text-slate-200">
                    {selectedUser.skills.length > 0 ? selectedUser.skills.join(' · ') : '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 block mb-1">
                    Certifications ({selectedUser.certifications.length})
                  </span>
                  {selectedUser.certifications.length > 0 ? (
                    <ul className="space-y-1">
                      {selectedUser.certifications.map((c) => (
                        <li key={c} className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                          <Award className="w-3 h-3 text-teal-700 dark:text-teal-400 shrink-0" />
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">—</span>
                  )}
                </div>
              </div>

              {/* Per-User Selective Menu & Feature Access Controls */}
              <div
                ref={accessSectionRef}
                className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4"
              >
                {(() => {
                  const isTargetAdmin =
                    selectedUser.uid === adminUser.id ||
                    selectedUser.email.toLowerCase() === ADMIN_EMAIL;
                  const hasAccessChanges = !areFeatureArraysEqual(
                    selectedUser.disabledFeatures,
                    draftDisabledFeatures,
                  );
                  const isSavingAccess = savingAccessUserId === selectedUser.uid;
                  const enabledCount = ALL_FEATURE_ACCESS_KEYS.length - draftDisabledFeatures.length;

                  return (
                    <>
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <SlidersHorizontal className="w-4 h-4 text-teal-700 dark:text-teal-400" />
                            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {isBn
                                ? 'মেনু ও ফিচার অ্যাক্সেস নিয়ন্ত্রণ'
                                : 'Menu & Feature Access Control'}
                            </h4>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
                              {enabledCount}/{ALL_FEATURE_ACCESS_KEYS.length}{' '}
                              {isBn ? 'সচল' : 'enabled'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {isTargetAdmin
                              ? isBn
                                ? 'অ্যাডমিন অ্যাকাউন্টের সকল মেনু ও ফিচার সর্বদা সচল থাকে।'
                                : 'The system administrator account retains full unrestricted access.'
                              : isBn
                                ? 'যে মেনু বা ফিচারগুলো বন্ধ রাখতে চান সেগুলোতে ক্লিক করে সেভ করুন — ইউজারের স্ক্রিনে সাথে সাথে আপডেট হবে।'
                                : 'Toggle individual navigation menus and tools on or off for this user. Changes apply in real time upon save.'}
                          </p>
                        </div>

                        {!isTargetAdmin && (
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={isSavingAccess || draftDisabledFeatures.length === 0}
                              onClick={() => setDraftDisabledFeatures([])}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-300 disabled:opacity-50 transition-colors"
                            >
                              <Unlock className="w-3 h-3" />
                              <span>{isBn ? 'সব চালু করুন' : 'Enable All'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={
                                isSavingAccess ||
                                draftDisabledFeatures.length === ALL_FEATURE_ACCESS_KEYS.length
                              }
                              onClick={() => setDraftDisabledFeatures([...ALL_FEATURE_ACCESS_KEYS])}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-700 dark:text-slate-200 hover:text-rose-700 dark:hover:text-rose-300 disabled:opacity-50 transition-colors"
                            >
                              <Lock className="w-3 h-3" />
                              <span>{isBn ? 'সব বন্ধ করুন' : 'Disable All'}</span>
                            </button>
                            {hasAccessChanges && (
                              <button
                                type="button"
                                disabled={isSavingAccess}
                                onClick={() =>
                                  setDraftDisabledFeatures(selectedUser.disabledFeatures)
                                }
                                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              >
                                {isBn ? 'রিসেট' : 'Reset'}
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isSavingAccess || !hasAccessChanges}
                              onClick={() => void handleSaveUserAccess(selectedUser)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-50 transition-colors shadow-2xs"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>
                                {isSavingAccess
                                  ? isBn
                                    ? 'সেভ হচ্ছে...'
                                    : 'Saving...'
                                  : isBn
                                    ? 'পরিবর্তন সেভ করুন'
                                    : 'Save Permissions'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Section A: Top-Level Navigation Menus (5) */}
                      <div className="space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {isBn
                            ? `টপ নেভিগেশন মেনুসমূহ (${MENU_ACCESS_ITEMS.length}টি)`
                            : `Workspace Navigation Menus (${MENU_ACCESS_ITEMS.length})`}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {MENU_ACCESS_ITEMS.map((item) => {
                            const disabled =
                              !isTargetAdmin && draftDisabledFeatures.includes(item.key);
                            return (
                              <button
                                key={item.key}
                                type="button"
                                disabled={isTargetAdmin || isSavingAccess}
                                onClick={() => handleToggleAccessKey(item.key)}
                                aria-pressed={!disabled}
                                className={`flex items-start justify-between gap-2.5 p-2.5 rounded-xl border text-left transition-colors disabled:opacity-70 ${
                                  disabled
                                    ? 'border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/25'
                                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-teal-300 dark:hover:border-teal-700'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div
                                    className={`text-xs font-semibold truncate ${
                                      disabled
                                        ? 'text-rose-800 dark:text-rose-300 line-through'
                                        : 'text-slate-900 dark:text-slate-100'
                                    }`}
                                  >
                                    {isBn ? item.labelBn : item.labelEn}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                                    {isBn ? item.descBn : item.descEn}
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                                    disabled
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-emerald-600 text-white'
                                  }`}
                                >
                                  {disabled ? (isBn ? 'বন্ধ' : 'OFF') : isBn ? 'চালু' : 'ON'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Section B: Workspace Features (11) */}
                      <div className="space-y-2">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          {isBn
                            ? `ওয়ার্কস্পেস ফিচার ও টুলস (${FEATURE_ONLY_ACCESS_ITEMS.length}টি)`
                            : `Workspace Features & Tools (${FEATURE_ONLY_ACCESS_ITEMS.length})`}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {FEATURE_ONLY_ACCESS_ITEMS.map((item) => {
                            const disabled =
                              !isTargetAdmin && draftDisabledFeatures.includes(item.key);
                            return (
                              <button
                                key={item.key}
                                type="button"
                                disabled={isTargetAdmin || isSavingAccess}
                                onClick={() => handleToggleAccessKey(item.key)}
                                aria-pressed={!disabled}
                                className={`flex items-start justify-between gap-2.5 p-2.5 rounded-xl border text-left transition-colors disabled:opacity-70 ${
                                  disabled
                                    ? 'border-rose-200 dark:border-rose-900/60 bg-rose-50/60 dark:bg-rose-950/25'
                                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-teal-300 dark:hover:border-teal-700'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div
                                    className={`text-xs font-semibold truncate ${
                                      disabled
                                        ? 'text-rose-800 dark:text-rose-300 line-through'
                                        : 'text-slate-900 dark:text-slate-100'
                                    }`}
                                  >
                                    {isBn ? item.labelBn : item.labelEn}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                                    {isBn ? item.descBn : item.descEn}
                                  </div>
                                </div>
                                <span
                                  className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${
                                    disabled
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-emerald-600 text-white'
                                  }`}
                                >
                                  {disabled ? (isBn ? 'বন্ধ' : 'OFF') : isBn ? 'চালু' : 'ON'}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
              </Card>
            </div>
          )}

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden ring-0 shadow-2xs">
            {usersLoading ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {isBn ? 'ইউজার তথ্য লোড হচ্ছে...' : 'Loading Firestore user directory...'}
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {isBn ? 'কোনো ইউজার পাওয়া যায়নি।' : 'No matching users found.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4 font-semibold">{isBn ? 'ইউজার' : 'User'}</th>
                      <th className="py-3 px-4 font-semibold">
                        {isBn ? 'কোম্পানি / পদ' : 'Company & Role'}
                      </th>
                      <th className="py-3 px-4 font-semibold">
                        {isBn ? 'সেটআপ' : 'Onboarding'}
                      </th>
                      <th className="py-3 px-4 font-semibold">{isBn ? 'যুক্ত' : 'Joined'}</th>
                      <th className="py-3 px-4 font-semibold text-right">
                        {isBn ? 'অ্যাকশন' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredUsers.map((u) => {
                      const isSelfAdmin =
                        u.uid === adminUser.id || u.email.toLowerCase() === ADMIN_EMAIL;
                      const isConfirming = confirmDeleteUserId === u.uid;
                      return (
                        <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-8 h-8 rounded-full overflow-hidden bg-gradient-to-br from-slate-900 to-teal-800 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                                {u.avatarDataUrl ? (
                                  <img
                                    src={u.avatarDataUrl}
                                    alt={u.name}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <span>{getUserInitials(u.name)}</span>
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[170px]">
                                    {u.name}
                                  </span>
                                  {u.verifiedBadge && <VerifiedBadgeTik size="sm" isBn={isBn} />}
                                  {isSelfAdmin && (
                                    <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                                      Admin
                                    </span>
                                  )}
                                </div>
                                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                                  {u.email}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                            <div className="space-y-0.5 max-w-[240px]">
                              <p className="font-medium truncate">
                                {[u.roleTitle, u.position].filter(Boolean).join(' · ') || '—'}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {[u.organization, u.classification].filter(Boolean).join(' · ') ||
                                  (isBn ? 'তথ্য নেই' : 'No company set')}
                              </p>
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {u.onboardingCompleted ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>{isBn ? 'সম্পূর্ণ' : 'Complete'}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400 font-medium">
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>{isBn ? 'অসম্পূর্ণ' : 'Pending'}</span>
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                            {fmtDate(u.createdAt)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={togglingBadgeUserId === u.uid}
                                onClick={() => void handleToggleVerifiedBadge(u)}
                                title={
                                  u.verifiedBadge
                                    ? isBn
                                      ? 'ভেরিফিকেশন টিক সরান'
                                      : 'Remove verification badge'
                                    : isBn
                                      ? 'ভেরিফিকেশন টিক দিন'
                                      : 'Grant verification badge'
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold transition-colors disabled:opacity-60 ${
                                  u.verifiedBadge
                                    ? 'border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 hover:bg-red-50 dark:hover:bg-red-950/50 hover:border-red-200 dark:hover:border-red-800 hover:text-red-700 dark:hover:text-red-400'
                                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-sky-300 dark:hover:border-sky-700 hover:bg-sky-50 dark:hover:bg-sky-950/50 text-slate-700 dark:text-slate-200 hover:text-sky-800 dark:hover:text-sky-300'
                                }`}
                              >
                                <BadgeCheck
                                  className={`w-3.5 h-3.5 ${u.verifiedBadge ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400 dark:text-slate-500'}`}
                                />
                                <span>
                                  {togglingBadgeUserId === u.uid
                                    ? '...'
                                    : u.verifiedBadge
                                      ? isBn
                                        ? 'ভেরিফায়েড'
                                        : 'Verified'
                                      : isBn
                                        ? 'টিক দিন'
                                        : 'Verify'}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenUserAccessPanel(u, false)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold transition-colors"
                              >
                                <Eye className="w-3 h-3 text-teal-700 dark:text-teal-400" />
                                <span>{isBn ? 'বিস্তারিত' : 'Inspect'}</span>
                              </button>

                              {!isSelfAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenUserAccessPanel(u, true)}
                                  title={
                                    isBn
                                      ? 'মেনু ও ফিচার চালু/বন্ধ করুন'
                                      : 'Manage user menu & feature access'
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold transition-colors ${
                                    u.disabledFeatures.length > 0
                                      ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  <SlidersHorizontal className="w-3 h-3 text-teal-700 dark:text-teal-400" />
                                  <span>
                                    {u.disabledFeatures.length > 0
                                      ? isBn
                                        ? `অ্যাক্সেস (${u.disabledFeatures.length} বন্ধ)`
                                        : `Access (${u.disabledFeatures.length} off)`
                                      : isBn
                                        ? 'ফিচার নিয়ন্ত্রণ'
                                        : 'Access'}
                                  </span>
                                </button>
                              )}

                              {!isSelfAdmin &&
                                (isConfirming ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={deletingUserId === u.uid}
                                      onClick={() => void handleDeleteUser(u)}
                                      className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors disabled:opacity-60"
                                    >
                                      {deletingUserId === u.uid
                                        ? '...'
                                        : isBn
                                          ? 'নিশ্চিত'
                                          : 'Confirm'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserId(null)}
                                      className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                                    >
                                      {isBn ? 'না' : 'Cancel'}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUserId(u.uid)}
                                    title={isBn ? 'ইউজার প্রোফাইল সরান' : 'Remove user profile'}
                                    className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ))}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* PROJECTS TAB */}
      {activeTab === 'projects' && (
        <div className="space-y-4">
          {overviewError && (
            <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3 text-xs text-red-800 dark:text-red-300 flex items-center justify-between gap-2">
              <span>{overviewError}</span>
              <button
                type="button"
                onClick={() => void loadAdminData()}
                className="font-semibold underline shrink-0"
              >
                {isBn ? 'আবার চেষ্টা করুন' : 'Retry'}
              </button>
            </div>
          )}

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden ring-0 shadow-2xs">
            {overviewLoading ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {isBn ? 'প্রজেক্ট তালিকা লোড হচ্ছে...' : 'Loading all workspace projects...'}
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {isBn ? 'কোনো প্রজেক্ট পাওয়া যায়নি।' : 'No matching projects found.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4 font-semibold">{isBn ? 'প্রজেক্ট' : 'Project'}</th>
                      <th className="py-3 px-4 font-semibold">
                        {isBn ? 'ডোমেইন / ধরন' : 'Domain & Class'}
                      </th>
                      <th className="py-3 px-4 font-semibold">{isBn ? 'মালিক' : 'Owner'}</th>
                      <th className="py-3 px-4 font-semibold text-right">
                        {isBn ? 'ভার্সন / রান' : 'Versions / Runs'}
                      </th>
                      <th className="py-3 px-4 font-semibold">{isBn ? 'আপডেট' : 'Updated'}</th>
                      <th className="py-3 px-4 font-semibold text-right">
                        {isBn ? 'অ্যাকশন' : 'Actions'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredProjects.map((p) => {
                      const owner = p.ownerUserId ? userLookupById.get(p.ownerUserId) : null;
                      const isConfirming = confirmDeleteProjectId === p.id;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="py-3 px-4">
                            <div className="max-w-[260px]">
                              <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{p.name}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {p.description || p.id}
                              </p>
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="font-medium text-slate-800 dark:text-slate-200">{p.domain}</span>
                            {p.problemClass && (
                              <span className="ml-1.5 font-mono text-[11px] text-teal-700 dark:text-teal-400">
                                · {p.problemClass}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {owner ? (
                              <div className="max-w-[200px]">
                                <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{owner.name}</p>
                                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {owner.email}
                                </p>
                              </div>
                            ) : p.ownerUserId ? (
                              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400">
                                {p.ownerUserId.slice(0, 12)}…
                              </span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">
                                {isBn ? 'পাবলিক / গেস্ট' : 'Public / Guest'}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-300">
                            v{p.latestVersionNumber} · {p.totalRuns}{' '}
                            {isBn ? 'রান' : 'runs'}
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                            {fmtDate(p.updatedAt)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={openingProjectId === p.id}
                                onClick={() => void handleOpenAdminProject(p.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-teal-800 dark:text-teal-300 font-semibold transition-colors disabled:opacity-60"
                              >
                                <Briefcase className="w-3 h-3" />
                                <span>
                                  {openingProjectId === p.id
                                    ? '...'
                                    : isBn
                                      ? 'খুলুন'
                                      : 'Open'}
                                </span>
                              </button>

                              {isConfirming ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={deletingProjectId === p.id}
                                    onClick={() => void handleDeleteAdminProject(p.id, p.name)}
                                    className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors disabled:opacity-60"
                                  >
                                    {deletingProjectId === p.id
                                      ? '...'
                                      : isBn
                                        ? 'নিশ্চিত'
                                        : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteProjectId(null)}
                                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                                  >
                                    {isBn ? 'না' : 'Cancel'}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteProjectId(p.id)}
                                  title={isBn ? 'প্রজেক্ট ডিলিট করুন' : 'Delete project'}
                                  className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* AUDIT LOG TAB */}
      {activeTab === 'audit' && (
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden ring-0 shadow-2xs">
          {overviewLoading ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {isBn ? 'অডিট লগ লোড হচ্ছে...' : 'Loading platform audit log...'}
            </div>
          ) : filteredAudit.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {isBn ? 'কোনো অডিট ইভেন্ট পাওয়া যায়নি।' : 'No matching audit events found.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 font-semibold">{isBn ? 'সময়' : 'Timestamp'}</th>
                    <th className="py-3 px-4 font-semibold">{isBn ? 'অ্যাক্টর' : 'Actor'}</th>
                    <th className="py-3 px-4 font-semibold">{isBn ? 'অ্যাকশন' : 'Action'}</th>
                    <th className="py-3 px-4 font-semibold">{isBn ? 'প্রজেক্ট' : 'Project'}</th>
                    <th className="py-3 px-4 font-semibold">{isBn ? 'বিস্তারিত' : 'Details'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAudit.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                        {fmtDate(entry.timestamp)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-700 dark:text-slate-300 max-w-[190px] truncate">
                        {entry.actor}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-mono text-[11px] font-semibold text-teal-800 dark:text-teal-400">
                          {entry.action}
                        </span>
                        {entry.status && (
                          <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            · {entry.status}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 max-w-[180px] truncate">
                        {entry.projectName}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400 max-w-[320px]">
                        <p className="truncate" title={entry.details}>
                          {entry.details}
                        </p>
                        {typeof entry.objective === 'number' && (
                          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            Obj: {entry.objective.toLocaleString()}
                          </p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </motion.div>
  );
}
