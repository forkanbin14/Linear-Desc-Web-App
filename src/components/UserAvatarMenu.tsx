import { useEffect, useRef, useState } from 'react';
import {
  FolderKanban,
  LogOut,
  Pencil,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import type { AuthUser } from '../shared/types.ts';
import { CoverAngularV } from './CoverAngularV.tsx';
import { VerifiedBadgeTik } from './VerifiedBadgeTik.tsx';

export function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface UserAvatarMenuProps {
  user: AuthUser;
  projectCount: number;
  onOpenProfile: (editMode?: boolean) => void;
  onOpenAdminPanel?: () => void;
  onLogout: () => void;
}

export function UserAvatarMenu({
  user,
  projectCount,
  onOpenProfile,
  onOpenAdminPanel,
  onLogout,
}: UserAvatarMenuProps) {
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const [hoverOpen, setHoverOpen] = useState(false);
  const closeTimerRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const initials = getUserInitials(user.name);

  const clearCloseTimer = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearCloseTimer();
  }, []);

  useEffect(() => {
    if (!hoverOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setHoverOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHoverOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [hoverOpen]);

  const handleMouseEnter = () => {
    if (
      typeof window !== 'undefined' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    clearCloseTimer();
    setHoverOpen(true);
  };

  const handleMouseLeave = () => {
    if (
      typeof window !== 'undefined' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      setHoverOpen(false);
    }, 160);
  };

  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [user.avatarDataUrl]);

  const renderAvatarCircle = (sizeClass: string, textClass: string) => (
    <span
      className={`${sizeClass} rounded-full overflow-hidden flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-teal-800 text-white font-bold tracking-tight select-none shrink-0 ${textClass}`}
    >
      {user.avatarDataUrl && !imgError ? (
        <img
          src={user.avatarDataUrl}
          alt={user.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </span>
  );

  return (
    <div
      ref={containerRef}
      className="relative shrink-0"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* LinkedIn-style Circular Profile Trigger */}
      <motion.button
        type="button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.94 }}
        transition={{ duration: 0.12 }}
        onClick={() => {
          setHoverOpen(false);
          onOpenProfile(false);
        }}
        aria-label={isBn ? `${user.name} — প্রোফাইল দেখুন` : `${user.name} — View Profile`}
        aria-expanded={hoverOpen}
        title={isBn ? `${user.name} · প্রোফাইল` : `${user.name} · Profile`}
        className={`relative w-9 h-9 rounded-full p-0.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
          hoverOpen
            ? 'ring-2 ring-teal-600 ring-offset-2 ring-offset-white dark:ring-offset-slate-900'
            : 'ring-1 ring-slate-200 dark:ring-slate-700 hover:ring-2 hover:ring-teal-500/70'
        }`}
      >
        {renderAvatarCircle('w-full h-full', 'text-xs')}
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
        />
      </motion.button>

      {/* LinkedIn-style Hover Profile Card */}
      <AnimatePresence>
        {hoverOpen && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="fixed right-2.5 top-[60px] w-[min(18rem,calc(100vw-20px))] max-h-[calc(100dvh-72px)] overflow-y-auto sm:overflow-visible sm:max-h-none sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-72 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl shadow-slate-900/15 dark:shadow-black/50 overflow-hidden z-50"
          >
            {/* Mini Cover + Header */}
            <div className="relative h-14 bg-gradient-to-r from-slate-900 via-slate-800 to-teal-800 overflow-hidden">
              {user.coverDataUrl && (
                <img
                  src={user.coverDataUrl}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
              <CoverAngularV
                avatarCenterClass="left-[40px]"
                size="sm"
                hasCustomImage={Boolean(user.coverDataUrl)}
              />
            </div>
            <div className="px-4 pb-3 -mt-6 relative z-10">
              <div className="flex items-end justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setHoverOpen(false);
                    onOpenProfile(false);
                  }}
                  className="rounded-full ring-3 ring-white dark:ring-slate-900 shadow-md hover:opacity-95 transition-opacity"
                >
                  {renderAvatarCircle('w-12 h-12', 'text-sm')}
                </button>
                {user.isAdmin && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/80 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 mb-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>{isBn ? 'অ্যাডমিন' : 'Admin'}</span>
                  </span>
                )}
              </div>

              <div className="mt-2 space-y-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{user.name}</p>
                  {user.verifiedBadge && <VerifiedBadgeTik size="sm" isBn={isBn} />}
                </div>
                <p className="text-[11.5px] text-slate-600 dark:text-slate-300 line-clamp-1">
                  {user.headline ||
                    [user.roleTitle, user.position, user.organization].filter(Boolean).join(' · ') ||
                    (isBn
                      ? 'অপটিমাইজেশন ও ডিসিশন অ্যানালিটিক্স'
                      : 'Optimization & Decision Analytics')}
                </p>
                <p className="text-[11px] font-mono text-slate-400 truncate">{user.email}</p>
              </div>

              {/* LinkedIn-style View Profile Outlined CTA */}
              <button
                type="button"
                onClick={() => {
                  setHoverOpen(false);
                  onOpenProfile(false);
                }}
                className="mt-3 w-full py-1.5 px-3 rounded-full border border-teal-700 dark:border-teal-500 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/60 text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
              >
                <UserIcon className="w-3.5 h-3.5" />
                <span>{isBn ? 'প্রোফাইল দেখুন' : 'View Profile'}</span>
              </button>
            </div>

            {/* Quick Menu Actions */}
            <div className="border-t border-slate-100 dark:border-slate-800 py-1.5 px-2 space-y-0.5 text-xs">
              {user.isAdmin && onOpenAdminPanel && (
                <button
                  type="button"
                  onClick={() => {
                    setHoverOpen(false);
                    onOpenAdminPanel();
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-teal-800 dark:text-teal-300 bg-teal-50/60 dark:bg-teal-950/50 hover:bg-teal-100/70 dark:hover:bg-teal-900/60 transition-colors"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                    <span>{isBn ? 'অ্যাডমিন প্যানেল' : 'Admin Panel'}</span>
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setHoverOpen(false);
                  onOpenProfile(true);
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Pencil className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>{isBn ? 'প্রোফাইল এডিট করুন' : 'Edit Profile'}</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setHoverOpen(false);
                  onOpenProfile(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-950 dark:hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2 font-medium">
                  <FolderKanban className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>{isBn ? 'আপনার প্রজেক্টসমূহ' : 'Your Projects'}</span>
                </span>
                <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                  {projectCount}
                </span>
              </button>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 p-2">
              <button
                type="button"
                onClick={() => {
                  setHoverOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isBn ? 'সাইন আউট' : 'Sign Out'}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
