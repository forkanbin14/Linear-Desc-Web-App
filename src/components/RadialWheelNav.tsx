import { useEffect, useState, type WheelEvent } from 'react';
import {
  Activity,
  BookOpen,
  Calculator,
  ChevronDown,
  Coins,
  FolderKanban,
  GitCompare,
  Languages,
  Layers,
  LogOut,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { useLanguage, type AppCurrency } from '../i18n/LanguageContext.tsx';
import { isFeatureEnabled, isMenuEnabled } from '../shared/featureAccess.ts';
import type { AuthUser, ProjectSummary } from '../shared/types.ts';
import type { SidebarNavTab } from './Sidebar.tsx';
import { VerifiedBadgeTik } from './VerifiedBadgeTik.tsx';

interface RadialWheelNavProps {
  open: boolean;
  projects: ProjectSummary[];
  selectedProjectId: string | null;
  creatingProject: boolean;
  activeTab: SidebarNavTab;
  hasActiveModel: boolean;
  solving: boolean;
  onSelectTab: (tab: SidebarNavTab) => void;
  onSelectProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
  onOpenCreateProject: () => void;
  onOpenAiDraft: () => void;
  onOpenTemplates: () => void;
  onOpenShare: () => void;
  onOpenCalculator: () => void;
  onExecuteSolve: () => void;
  user?: AuthUser | null;
  onGoogleSignIn?: () => void;
  onOpenProfile?: () => void;
  onOpenAdminPanel?: () => void;
  onLogout?: () => void;
  onClose: () => void;
}

const WHEEL_ANGLES_DEG = [-90, -18, 54, 126, 198] as const;

export function RadialWheelNav({
  open,
  projects,
  selectedProjectId,
  creatingProject,
  activeTab,
  hasActiveModel,
  solving,
  onSelectTab,
  onSelectProject,
  onDeleteProject,
  onOpenCreateProject,
  onOpenAiDraft,
  onOpenTemplates,
  onOpenShare: _onOpenShare,
  onOpenCalculator,
  onExecuteSolve,
  user,
  onGoogleSignIn,
  onOpenProfile,
  onOpenAdminPanel,
  onLogout,
  onClose,
}: RadialWheelNavProps) {
  const { lang, setLang, currency, setCurrency, t } = useLanguage();
  const [hoveredTab, setHoveredTab] = useState<SidebarNavTab | null>(null);
  const [spinSteps, setSpinSteps] = useState(0);
  const [showProjectsTray, setShowProjectsTray] = useState(false);
  const [viewportSize, setViewportSize] = useState({ width: 1024, height: 800 });

  useEffect(() => {
    let orientTimer: number | null = null;
    const updateSize = () => {
      setViewportSize({ width: window.innerWidth, height: window.innerHeight });
    };
    const handleOrientation = () => {
      updateSize();
      if (orientTimer) window.clearTimeout(orientTimer);
      orientTimer = window.setTimeout(updateSize, 140);
    };
    updateSize();
    window.addEventListener('resize', updateSize, { passive: true });
    window.addEventListener('orientationchange', handleOrientation);
    return () => {
      if (orientTimer) window.clearTimeout(orientTimer);
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('orientationchange', handleOrientation);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setHoveredTab(null);
      setShowProjectsTray(false);
    }
  }, [open]);

  const allNavItems: Array<{
    id: SidebarNavTab;
    label: string;
    shortLabel: string;
    icon: typeof Layers;
    accentHex: string;
  }> = [
    {
      id: 'builder',
      label: t.nav.builder,
      shortLabel: lang === 'bn' ? 'স্টুডিও' : 'Studio',
      icon: Layers,
      accentHex: '#0f766e',
    },
    {
      id: 'solve',
      label: t.nav.solve,
      shortLabel: lang === 'bn' ? 'সমাধান' : 'Solve',
      icon: Activity,
      accentHex: '#0d9488',
    },
    {
      id: 'sensitivity',
      label: t.nav.sensitivity,
      shortLabel: lang === 'bn' ? 'সেন্সিটিভিটি' : 'Sensitivity',
      icon: Sliders,
      accentHex: '#0284c7',
    },
    {
      id: 'transport',
      label: t.nav.transport,
      shortLabel: lang === 'bn' ? 'ট্রান্সপোর্ট' : 'Transport',
      icon: Truck,
      accentHex: '#059669',
    },
    {
      id: 'compare',
      label: t.nav.compare,
      shortLabel: lang === 'bn' ? 'তুলনা' : 'Compare',
      icon: GitCompare,
      accentHex: '#4f46e5',
    },
  ];

  const navItems = allNavItems.filter((item) => isMenuEnabled(user, item.id));

  const canCreateProject = isFeatureEnabled(user, 'feature:create_project');
  const canAiDraft = isFeatureEnabled(user, 'feature:ai_draft');
  const canTemplates = isFeatureEnabled(user, 'feature:templates');
  const canCalculator = isFeatureEnabled(user, 'feature:calculator');
  const canSolveRun = isFeatureEnabled(user, 'feature:solve_run');

  const currentTab: SidebarNavTab = creatingProject ? 'builder' : activeTab;
  const focusedTab = hoveredTab && navItems.some((item) => item.id === hoveredTab)
    ? hoveredTab
    : navItems.some((item) => item.id === currentTab)
      ? currentTab
      : navItems[0]?.id ?? currentTab;
  const focusedIdx = Math.max(
    0,
    navItems.findIndex((item) => item.id === focusedTab)
  );
  const focusedItem = navItems[focusedIdx] ?? null;

  const isCompactWheel = viewportSize.width < 400 || viewportSize.height < 520;
  const isMediumWheel = !isCompactWheel && (viewportSize.width < 640 || viewportSize.height < 680);
  const wheelBoxSize = isCompactWheel ? 304 : isMediumWheel ? 352 : 420;
  const orbitRadius = Math.round(wheelBoxSize * (142 / 420));
  const orbSize = isCompactWheel ? 40 : isMediumWheel ? 46 : 52;
  const hubSize = isCompactWheel ? 92 : isMediumWheel ? 104 : 122;
  const closeBtnOffset = isCompactWheel ? 12 : isMediumWheel ? 20 : 28;
  const stepAngleDeg = navItems.length > 0 ? 360 / navItems.length : 72;

  const handleSpinBy = (delta: number) => {
    if (navItems.length === 0) return;
    setSpinSteps((prev) => prev + delta);
    const nextIdx = (focusedIdx + delta + navItems.length) % navItems.length;
    setHoveredTab(navItems[nextIdx].id);
  };

  const handleWheelScroll = (e: WheelEvent<HTMLDivElement>) => {
    if (navItems.length <= 1) return;
    if (Math.abs(e.deltaY) < 8 && Math.abs(e.deltaX) < 8) return;
    const dir = (e.deltaY || e.deltaX) > 0 ? 1 : -1;
    handleSpinBy(dir);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className={`fixed inset-0 z-50 flex flex-col items-center ${
            viewportSize.height < 640 ? 'justify-start' : 'justify-start sm:justify-center'
          } p-3 pt-4 sm:p-6 overflow-y-auto overscroll-contain`}
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'bn' ? 'সার্কুলার হুইল নেভিগেশন মেনু' : 'Circular Wheel Navigation Menu'}
        >
          {/* Backdrop Scrim (avoid heavy blur on mobile GPUs) */}
          <motion.div
            key="radial-wheel-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.1 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/65 sm:backdrop-blur-sm"
          />

          {/* CapCut / Filmora Style Rotary Circle Wheel */}
          <motion.div
            key="radial-wheel-stage"
            initial={{ scale: 0.82, rotate: -18, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            exit={{ scale: 0.86, rotate: 14, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onWheel={handleWheelScroll}
            style={{ width: wheelBoxSize, height: wheelBoxSize }}
            className="relative z-10 flex items-center justify-center select-none shrink-0 will-change-transform"
          >
            {/* Close Button anchored close to the wheel */}
            <button
              type="button"
              onClick={onClose}
              aria-label={lang === 'bn' ? 'মেনু বন্ধ করুন' : 'Close menu'}
              style={{ top: closeBtnOffset, right: closeBtnOffset }}
              className="group absolute z-40 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center shadow-lg transition-colors active:scale-95 touch-manipulation"
            >
              <X className="w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90" />
            </button>

            {/* Outer Glossy Ring Frame */}
            <div className="absolute inset-1.5 sm:inset-2 rounded-full bg-slate-900/95 border border-white/15 shadow-2xl shadow-teal-950/50" />

            {/* SVG Precision Dial Rings and Tick Marks */}
            <svg
              viewBox="0 0 420 420"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >

              {/* Concentric studio dial tracks */}
              <circle cx="210" cy="210" r="196" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              <circle
                cx="210"
                cy="210"
                r="142"
                fill="none"
                stroke="rgba(45,212,191,0.22)"
                strokeWidth="1.25"
                strokeDasharray="4 6"
              />
              <circle cx="210" cy="210" r="76" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.25" />

              {/* 60 Precision Perimeter Ticks */}
              {Array.from({ length: 60 }).map((_, idx) => {
                const deg = idx * 6;
                const isMajor = idx % 12 === 0;
                const rad = ((deg - 90) * Math.PI) / 180;
                const rOuter = 186;
                const rInner = isMajor ? 174 : 180;
                return (
                  <line
                    key={idx}
                    x1={210 + Math.cos(rad) * rInner}
                    y1={210 + Math.sin(rad) * rInner}
                    x2={210 + Math.cos(rad) * rOuter}
                    y2={210 + Math.sin(rad) * rOuter}
                    stroke={isMajor ? 'rgba(45,212,191,0.75)' : 'rgba(255,255,255,0.22)'}
                    strokeWidth={isMajor ? 2 : 1}
                    strokeLinecap="round"
                  />
                );
              })}

            </svg>

            {/* Orbital Circular Wheel Nodes */}
            {navItems.map((item, idx) => {
              const Icon = item.icon;
              const baseAngle = navItems.length === WHEEL_ANGLES_DEG.length
                ? WHEEL_ANGLES_DEG[idx]
                : -90 + idx * stepAngleDeg;
              const angleDeg = baseAngle + spinSteps * stepAngleDeg;
              const rad = (angleDeg * Math.PI) / 180;
              const x = Math.cos(rad) * orbitRadius;
              const y = Math.sin(rad) * orbitRadius;
              const isSelected = currentTab === item.id;
              const isFocused = focusedTab === item.id;

              return (
                <motion.div
                  key={item.id}
                  initial={{ x: x * 0.55, y: y * 0.55, scale: 0.65, opacity: 0 }}
                  animate={{ x, y, scale: 1, opacity: 1 }}
                  exit={{ x: 0, y: 0, scale: 0.55, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  style={{ width: orbSize, height: orbSize }}
                  className="absolute z-20 flex items-center justify-center"
                >
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.08 }}
                    whileTap={{ scale: 0.94 }}
                    transition={{ duration: 0.1 }}
                    onMouseEnter={() => setHoveredTab(item.id)}
                    onFocus={() => setHoveredTab(item.id)}
                    onClick={() => {
                      onSelectTab(item.id);
                      onClose();
                    }}
                    aria-label={item.label}
                    style={{ width: orbSize, height: orbSize }}
                    className="group relative flex items-center justify-center focus:outline-none"
                  >
                    <span
                      className={`w-full h-full rounded-full flex items-center justify-center border-2 transition-all duration-100 shadow-lg ${
                        isSelected
                          ? 'bg-teal-500 border-white text-slate-950 shadow-teal-500/40 ring-4 ring-teal-400/30'
                          : isFocused
                          ? 'bg-slate-800 border-teal-400 text-teal-300 shadow-teal-500/25'
                          : 'bg-slate-900/95 border-slate-600/80 text-slate-200 hover:border-teal-400/80 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                    </span>

                    <span
                      className={`absolute top-full mt-1 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[9.5px] sm:text-[10.5px] font-semibold whitespace-nowrap shadow-md transition-colors pointer-events-none ${
                        isSelected
                          ? 'bg-teal-400 text-slate-950'
                          : isFocused
                          ? 'bg-white text-slate-900'
                          : 'bg-slate-900/95 text-slate-100 border border-white/15'
                      }`}
                    >
                      {item.shortLabel}
                    </span>
                  </motion.button>
                </motion.div>
              );
            })}

            {/* Center Hub Core */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              transition={{ duration: 0.1 }}
              onClick={() => {
                if (focusedItem) {
                  onSelectTab(focusedItem.id);
                }
                onClose();
              }}
              style={{ width: hubSize, height: hubSize }}
              className="relative z-30 rounded-full bg-gradient-to-br from-slate-900 via-slate-900 to-teal-950 border-2 border-teal-400/60 shadow-2xl shadow-black/60 flex flex-col items-center justify-center text-center px-2 group focus-visible:outline-2 focus-visible:outline-teal-400"
            >
              {focusedItem ? (
                <motion.span
                  key={focusedItem.id}
                  initial={{ scale: 0.84, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.09 }}
                  className="flex flex-col items-center gap-0.5 sm:gap-1"
                >
                  {(() => {
                    const FocusedIcon = focusedItem.icon;
                    return <FocusedIcon className="w-4.5 h-4.5 sm:w-5.5 sm:h-5.5 text-teal-300" />;
                  })()}
                  <span className="text-[10px] sm:text-[11px] font-bold text-white leading-tight line-clamp-2">
                    {focusedItem.label}
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-mono text-teal-300/90 tabular-nums">
                    {currency === 'BDT' ? '৳ BDT' : '$ USD'}
                  </span>
                </motion.span>
              ) : (
                <span className="text-[10px] sm:text-[11px] font-semibold text-slate-300 leading-tight px-1">
                  {lang === 'bn' ? 'মেনু সীমাবদ্ধ' : 'Restricted'}
                </span>
              )}
            </motion.button>
          </motion.div>

          {/* Bottom Utility Control Dock (Wheel Spin, EN/বাংলা, ৳ BDT/$ USD, Quick Actions & Projects) */}
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.12, delay: 0.015, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 mt-1.5 sm:mt-3 w-full max-w-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/90 rounded-2xl shadow-2xl p-2.5 sm:p-3 space-y-2 sm:space-y-2.5 shrink-0"
          >
            {/* Controls Row 1: Wheel Spin + Language + Capital Currency */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Wheel Spin Controls */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => handleSpinBy(-1)}
                  title={lang === 'bn' ? 'বামে ঘোরান' : 'Rotate Left'}
                  className="p-1.5 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  {lang === 'bn' ? 'হুইল ঘোরান' : 'Spin Wheel'}
                </span>
                <button
                  type="button"
                  onClick={() => handleSpinBy(1)}
                  title={lang === 'bn' ? 'ডানে ঘোরান' : 'Rotate Right'}
                  className="p-1.5 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Bilingual Switch + Currency Switch */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <Languages className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 mx-1.5" />
                  {(['en', 'bn'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLang(code)}
                      className={`px-2 py-1 text-[11px] font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        lang === code
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {code === 'en' ? 'EN' : 'বাংলা'}
                    </button>
                  ))}
                </div>

                <div className="flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-xl">
                  <Coins className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 mx-1.5" />
                  {(['BDT', 'USD'] as AppCurrency[]).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setCurrency(cur)}
                      className={`px-2 py-1 text-[11px] font-semibold font-mono rounded-lg transition-colors whitespace-nowrap ${
                        currency === cur
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {cur === 'BDT' ? '৳ BDT' : '$ USD'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Controls Row 2: Quick Workspace Actions */}
            <div className="flex flex-wrap items-center gap-1.5">
              {canCreateProject && (
                <Button
                  type="button"
                  onClick={() => {
                    onOpenCreateProject();
                    onClose();
                  }}
                  className="h-8.5 flex-1 min-w-[110px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.actions.newProject}
                </Button>
              )}

              {canAiDraft && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    onOpenAiDraft();
                    onClose();
                  }}
                  className="h-8.5 flex-1 min-w-[100px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium"
                >
                  <Sparkles className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  {t.actions.aiDraft}
                </Button>
              )}

              {canTemplates && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    onOpenTemplates();
                    onClose();
                  }}
                  className="h-8.5 flex-1 min-w-[100px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium"
                >
                  <BookOpen className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                  {t.actions.examples}
                </Button>
              )}

              {canCalculator && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    onOpenCalculator();
                    onClose();
                  }}
                  className="h-8.5 flex-1 min-w-[100px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-medium"
                >
                  <Calculator className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>{lang === 'bn' ? 'ক্যালকুলেটর' : 'Calculator'}</span>
                </Button>
              )}

              {hasActiveModel && !creatingProject && canSolveRun ? (
                <button
                  type="button"
                  disabled={solving}
                  onClick={() => {
                    onExecuteSolve();
                    onClose();
                  }}
                  className="h-8.5 flex-1 min-w-[110px] px-3 rounded-full bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold disabled:opacity-60 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{solving ? t.actions.solving : t.actions.solveModel}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowProjectsTray((prev) => !prev)}
                  className="flex-1 min-w-[120px] flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-xl transition-colors whitespace-nowrap"
                >
                  <FolderKanban className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                  <span>{t.sidebar.yourProjects}</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">({projects.length})</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showProjectsTray ? 'rotate-180' : ''}`}
                  />
                </button>
              )}
            </div>

            {/* Expandable Projects Switcher when Active Model exists & Solve button is shown */}
            {(hasActiveModel && !creatingProject && canSolveRun) && (
              <button
                type="button"
                onClick={() => setShowProjectsTray((prev) => !prev)}
                className="w-full flex items-center justify-between px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-xl transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <FolderKanban className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  {t.sidebar.yourProjects} ({projects.length})
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showProjectsTray ? 'rotate-180' : ''}`}
                />
              </button>
            )}

            {/* Account Bar (Google Sign-In Only / Profile) */}
            {onGoogleSignIn && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                {user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenProfile?.();
                        onClose();
                      }}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left rounded-xl p-1 -ml-1 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      <span className="w-8 h-8 rounded-full overflow-hidden bg-gradient-to-br from-slate-900 to-teal-800 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                        {user.avatarDataUrl ? (
                          <img
                            src={user.avatarDataUrl}
                            alt={user.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          user.name
                            .trim()
                            .split(/\s+/)
                            .slice(0, 2)
                            .map((w) => w[0]?.toUpperCase() || '')
                            .join('') || 'U'
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{user.name}</p>
                          {user.verifiedBadge && (
                            <VerifiedBadgeTik size="sm" isBn={lang === 'bn'} />
                          )}
                        </div>
                        <p className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
                      </div>
                    </button>
                    {user.isAdmin && onOpenAdminPanel && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenAdminPanel();
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 transition-colors shrink-0"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
                        <span>{lang === 'bn' ? 'অ্যাডমিন' : 'Admin'}</span>
                      </button>
                    )}
                    {onLogout && (
                      <button
                        type="button"
                        onClick={() => {
                          onLogout();
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:text-red-700 dark:hover:text-red-400 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors shrink-0"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'সাইন আউট' : 'Sign Out'}</span>
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onGoogleSignIn();
                    }}
                    className="inline-flex items-center justify-center gap-2 w-full h-9 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs font-semibold transition-colors shadow-2xs"
                  >
                    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span>{lang === 'bn' ? 'Google দিয়ে সাইন ইন করুন' : 'Continue with Google'}</span>
                  </button>
                )}
              </div>
            )}

            <AnimatePresence>
              {showProjectsTray && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.1 }}
                  className="max-h-40 overflow-y-auto border-t border-slate-200 dark:border-slate-700 pt-2 space-y-1"
                >
                  {projects.length === 0 ? (
                    <div className="py-3 text-center text-xs text-slate-500 dark:text-slate-400">
                      {t.sidebar.noProjectsTitle} — {t.sidebar.noProjectsDesc}
                    </div>
                  ) : (
                    projects.map((p) => {
                      const active = !creatingProject && p.id === selectedProjectId;
                      return (
                        <div
                          key={p.id}
                          className={`group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border transition-colors ${
                            active
                              ? 'bg-teal-50/80 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800 text-slate-900 dark:text-white'
                              : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectProject(p.id);
                              onClose();
                            }}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left"
                          >
                            <FolderKanban
                              className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'}`}
                            />
                            <span className="text-xs font-medium truncate">{p.name}</span>
                            <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                              v{p.latestVersionNumber}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProject(p.id)}
                            aria-label={`Delete ${p.name}`}
                            className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
