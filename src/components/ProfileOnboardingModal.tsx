import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  FileText,
  Layers,
  MapPin,
  Phone,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { USER_PROFILE_LIMITS, useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import type { AuthUser } from '../shared/types.ts';
import { compressAvatarToDataUrl, compressCoverToDataUrl } from '../utils/imageCompress.ts';
import { CoverAngularV } from './CoverAngularV.tsx';
import { OrbitalThreeDots } from './IconicPreloader.tsx';
import { getUserInitials } from './UserAvatarMenu.tsx';

interface ProfileOnboardingModalProps {
  user: AuthUser | null;
  forceOpenKey?: number;
  onCompletedOpenProfile: () => void;
}

type StepNumber = 1 | 2 | 3 | 4 | 5;

const ROLE_PRESETS = [
  'Operations Lead',
  'Supply Chain Analyst',
  'Optimization Engineer',
  'Business Owner / Founder',
  'Financial / Risk Analyst',
  'Researcher / Academic',
];

const POSITION_PRESETS = [
  'Founder / Director',
  'Senior Manager',
  'Lead Engineer',
  'Senior Analyst',
  'Consultant',
  'Specialist',
];

const CLASSIFICATION_PRESETS = [
  'Operations & Supply Chain',
  'Finance & Risk Analytics',
  'Manufacturing & Logistics',
  'Engineering & Technology',
  'Data & Decision Science',
  'Academic / Research',
];

const CONTRACT_PRESETS = [
  'Full-time',
  'Part-time',
  'Freelance / Contract',
  'Consulting',
  'Business Owner',
  'Research / Academic',
];

const SKILL_SUGGESTIONS = [
  'LP / MIP Modeling',
  'HiGHS Optimization',
  'Supply Chain',
  'Sensitivity Analysis',
  'Transportation & VAM',
  'Financial Modeling',
  'Excel Solver',
  'Decision Analytics',
];

const CERT_SUGGESTIONS = [
  'INFORMS CAP',
  'APICS CSCP',
  'PMP',
  'Six Sigma Black Belt',
  'CFA',
];

const COUNTDOWN_SECONDS = 10;

export function ProfileOnboardingModal({
  user,
  forceOpenKey = 0,
  onCompletedOpenProfile,
}: ProfileOnboardingModalProps) {
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const { updateProfile } = useAuth();

  const [launcherActive, setLauncherActive] = useState(false);
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState<StepNumber>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [saving, setSaving] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [dismissedUid, setDismissedUid] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [position, setPosition] = useState('');
  const [headline, setHeadline] = useState('');
  const [classification, setClassification] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [skillDraft, setSkillDraft] = useState('');
  const [certifications, setCertifications] = useState<string[]>([]);
  const [certDraft, setCertDraft] = useState('');
  const [ageInput, setAgeInput] = useState('');
  const [contractType, setContractType] = useState('');
  const [contact, setContact] = useState('');
  const [location, setLocation] = useState('');
  const [bio, setBio] = useState('');
  const [avatarDraft, setAvatarDraft] = useState<string | undefined>(undefined);
  const [coverDraft, setCoverDraft] = useState<string | undefined>(undefined);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const lastForceKeyRef = useRef(0);

  const hydrateFromUser = (u: AuthUser) => {
    setName(u.name ?? '');
    setOrganization(u.organization ?? '');
    setRoleTitle(u.roleTitle ?? '');
    setPosition(u.position ?? '');
    setHeadline(u.headline ?? '');
    setClassification(u.classification ?? '');
    setSkills(Array.isArray(u.skills) ? u.skills : []);
    setCertifications(Array.isArray(u.certifications) ? u.certifications : []);
    setAgeInput(typeof u.age === 'number' ? String(u.age) : '');
    setContractType(u.contractType ?? '');
    setContact(u.contact ?? '');
    setLocation(u.location ?? '');
    setBio(u.bio ?? '');
    setAvatarDraft(u.avatarDataUrl);
    setCoverDraft(u.coverDataUrl);
  };

  // Manual trigger from ProfileView ("Guided Setup")
  useEffect(() => {
    if (forceOpenKey > 0 && forceOpenKey !== lastForceKeyRef.current && user) {
      lastForceKeyRef.current = forceOpenKey;
      hydrateFromUser(user);
      setStep(1);
      setDirection(1);
      setCelebrating(false);
      setLauncherActive(false);
      setWizardOpen(true);
    }
  }, [forceOpenKey, user]);

  // Automatic 10-second onboarding launcher after Google Sign-In when onboardingCompleted === false
  useEffect(() => {
    if (!user) {
      setLauncherActive(false);
      setWizardOpen(false);
      setCelebrating(false);
      setDismissedUid(null);
      return;
    }

    if (user.onboardingCompleted === false && dismissedUid !== user.id && !wizardOpen) {
      hydrateFromUser(user);
      setCountdown(COUNTDOWN_SECONDS);
      setLauncherActive(true);
    } else if (user.onboardingCompleted === true) {
      setLauncherActive(false);
    }
  }, [user, dismissedUid, wizardOpen]);

  // Lock background scroll while full-screen onboarding studio is open
  useEffect(() => {
    if (!wizardOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [wizardOpen]);

  // 10-second live countdown -> auto-opens Full-Screen Studio at 0s
  useEffect(() => {
    if (!launcherActive || wizardOpen) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setLauncherActive(false);
          setStep(1);
          setDirection(1);
          setWizardOpen(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [launcherActive, wizardOpen]);

  if (!user) return null;

  const handleOpenWizardNow = () => {
    hydrateFromUser(user);
    setLauncherActive(false);
    setStep(1);
    setDirection(1);
    setCelebrating(false);
    setWizardOpen(true);
  };

  const handleSkipOnboarding = async () => {
    setDismissedUid(user.id);
    setLauncherActive(false);
    setWizardOpen(false);
    setCelebrating(false);
    try {
      await updateProfile({ onboardingCompleted: true });
    } catch {
      // Allow UI dismissal cleanly even on transient offline failure
    }
  };

  const addSkill = (raw: string) => {
    const clean = raw.trim().slice(0, USER_PROFILE_LIMITS.SKILL_ITEM_MAX);
    if (!clean) return;
    if (skills.length >= USER_PROFILE_LIMITS.SKILLS_MAX_ITEMS) {
      toast.error(
        isBn
          ? `সর্বোচ্চ ${USER_PROFILE_LIMITS.SKILLS_MAX_ITEMS}টি Skill যোগ করা যাবে।`
          : `Maximum ${USER_PROFILE_LIMITS.SKILLS_MAX_ITEMS} skills allowed.`,
      );
      return;
    }
    if (skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSkillDraft('');
      return;
    }
    setSkills((prev) => [...prev, clean]);
    setSkillDraft('');
  };

  const toggleSkillPreset = (preset: string) => {
    const exists = skills.some((s) => s.toLowerCase() === preset.toLowerCase());
    if (exists) {
      setSkills((prev) => prev.filter((s) => s.toLowerCase() !== preset.toLowerCase()));
    } else {
      addSkill(preset);
    }
  };

  const handleSkillKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addSkill(skillDraft);
    }
  };

  const addCertification = (raw: string) => {
    const clean = raw.trim().slice(0, USER_PROFILE_LIMITS.CERT_ITEM_MAX);
    if (!clean) return;
    if (certifications.length >= USER_PROFILE_LIMITS.CERTIFICATIONS_MAX_ITEMS) {
      toast.error(
        isBn
          ? `সর্বোচ্চ ${USER_PROFILE_LIMITS.CERTIFICATIONS_MAX_ITEMS}টি Certification যোগ করা যাবে।`
          : `Maximum ${USER_PROFILE_LIMITS.CERTIFICATIONS_MAX_ITEMS} certifications allowed.`,
      );
      return;
    }
    if (certifications.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setCertDraft('');
      return;
    }
    setCertifications((prev) => [...prev, clean]);
    setCertDraft('');
  };

  const handleCertKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCertification(certDraft);
    }
  };

  const handleSelectAvatar = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    try {
      const dataUrl = await compressAvatarToDataUrl(file);
      setAvatarDraft(dataUrl);
      toast.success(isBn ? 'প্রোফাইল ছবি প্রস্তুত' : 'Profile photo ready');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not process profile photo');
    } finally {
      setPhotoBusy(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleSelectCover = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    try {
      const dataUrl = await compressCoverToDataUrl(file);
      setCoverDraft(dataUrl);
      toast.success(isBn ? 'ব্যাকগ্রাউন্ড কভার প্রস্তুত' : 'Background cover ready');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not process background image');
    } finally {
      setPhotoBusy(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const goToStep = (target: StepNumber) => {
    setDirection(target > step ? 1 : -1);
    setStep(target);
  };

  const handleNextStep = () => {
    if (step === 1 && name.trim().length < 2) {
      toast.error(
        isBn
          ? 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।'
          : 'Please enter your full name (min 2 characters).',
      );
      return;
    }
    if (step === 3 && skillDraft.trim()) {
      addSkill(skillDraft);
    }
    if (step === 4) {
      if (certDraft.trim()) addCertification(certDraft);
      if (ageInput.trim().length > 0) {
        const parsed = Math.trunc(Number(ageInput.trim()));
        if (
          !Number.isFinite(parsed) ||
          parsed < USER_PROFILE_LIMITS.AGE_MIN ||
          parsed > USER_PROFILE_LIMITS.AGE_MAX
        ) {
          toast.error(
            isBn
              ? `বয়স ${USER_PROFILE_LIMITS.AGE_MIN} থেকে ${USER_PROFILE_LIMITS.AGE_MAX} এর মধ্যে হতে হবে।`
              : `Age must be between ${USER_PROFILE_LIMITS.AGE_MIN} and ${USER_PROFILE_LIMITS.AGE_MAX}.`,
          );
          return;
        }
      }
    }
    if (step < 5) {
      goToStep((step + 1) as StepNumber);
    }
  };

  const handleCompleteSetup = async () => {
    if (name.trim().length < 2) {
      goToStep(1);
      toast.error(isBn ? 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।' : 'Please enter your full name.');
      return;
    }

    let parsedAge: number | null = null;
    if (ageInput.trim().length > 0) {
      const n = Math.trunc(Number(ageInput.trim()));
      if (
        !Number.isFinite(n) ||
        n < USER_PROFILE_LIMITS.AGE_MIN ||
        n > USER_PROFILE_LIMITS.AGE_MAX
      ) {
        goToStep(4);
        toast.error(
          isBn
            ? `বয়স ${USER_PROFILE_LIMITS.AGE_MIN} থেকে ${USER_PROFILE_LIMITS.AGE_MAX} এর মধ্যে হতে হবে।`
            : `Age must be between ${USER_PROFILE_LIMITS.AGE_MIN} and ${USER_PROFILE_LIMITS.AGE_MAX}.`,
        );
        return;
      }
      parsedAge = n;
    }

    setSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        organization: organization.trim(),
        roleTitle: roleTitle.trim(),
        position: position.trim(),
        headline: headline.trim(),
        classification: classification.trim(),
        skills,
        certifications,
        age: parsedAge,
        contractType: contractType.trim(),
        contact: contact.trim(),
        location: location.trim(),
        bio: bio.trim(),
        avatarDataUrl: avatarDraft ?? null,
        coverDataUrl: coverDraft ?? null,
        onboardingCompleted: true,
      });

      setCelebrating(true);
      window.setTimeout(() => {
        setDismissedUid(user.id);
        setCelebrating(false);
        setWizardOpen(false);
        setLauncherActive(false);
        toast.success(
          isBn
            ? 'প্রোফাইল সেটআপ সফলভাবে সম্পন্ন হয়েছে!'
            : 'Profile setup completed successfully!',
        );
        onCompletedOpenProfile();
      }, 950);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  };

  // Real completion metrics (strictly derived from real filled fields — zero fabricated stats)
  const completedChecks = [
    name.trim().length >= 2,
    organization.trim().length > 0,
    roleTitle.trim().length > 0,
    position.trim().length > 0,
    classification.trim().length > 0,
    skills.length > 0,
    certifications.length > 0,
    ageInput.trim().length > 0,
    contractType.trim().length > 0,
    contact.trim().length > 0 || location.trim().length > 0,
    Boolean(coverDraft || avatarDraft),
  ];
  const filledCount = completedChecks.filter(Boolean).length;
  const totalCheckCount = completedChecks.length;
  const completionPct = Math.round((filledCount / totalCheckCount) * 100);

  const initials = getUserInitials(name || user.name);
  const ringCircumference = 2 * Math.PI * 16;
  const ringOffset = ringCircumference * (1 - countdown / COUNTDOWN_SECONDS);

  const milestones: Array<{
    id: StepNumber;
    title: string;
    subtitle: string;
    icon: typeof Building2;
    unlocked: boolean;
  }> = [
    {
      id: 1,
      title: isBn ? 'কোম্পানি ও পরিচয়' : 'Identity & Company',
      subtitle: isBn ? 'নাম, প্রতিষ্ঠান ও হেডলাইন' : 'Name, organization & headline',
      icon: Building2,
      unlocked: name.trim().length >= 2 && organization.trim().length > 0,
    },
    {
      id: 2,
      title: isBn ? 'Role ও Position' : 'Role & Position',
      subtitle: isBn ? 'ভূমিকা, পদবী ও লোকেশন' : 'Primary role, title & city',
      icon: Briefcase,
      unlocked: roleTitle.trim().length > 0 || position.trim().length > 0,
    },
    {
      id: 3,
      title: isBn ? 'Classification ও Skill' : 'Classification & Skills',
      subtitle: isBn ? 'বিভাগ ও মূল দক্ষতাসমূহ' : 'Domain track & skill stack',
      icon: Layers,
      unlocked: classification.trim().length > 0 || skills.length > 0,
    },
    {
      id: 4,
      title: isBn ? 'সনদ, কন্ট্রাক্ট ও বয়স' : 'Credentials & Contract',
      subtitle: isBn ? 'Certification, Age ও Contact' : 'Certifications, contract & bio',
      icon: Award,
      unlocked:
        certifications.length > 0 ||
        contractType.trim().length > 0 ||
        ageInput.trim().length > 0,
    },
    {
      id: 5,
      title: isBn ? 'কভার ও প্রোফাইল লঞ্চ' : 'Cover & Profile Launch',
      subtitle: isBn ? 'ব্যাকগ্রাউন্ড ও ছবি সেটআপ' : 'Cover banner & avatar setup',
      icon: Camera,
      unlocked: step === 5 || Boolean(coverDraft),
    },
  ];

  const unlockedMilestonesCount = milestones.filter((m) => m.unlocked).length;

  return (
    <>
      {/* Phase A: Sleek 10-Second Welcome Launcher (Positioned above floating UI layers) */}
      <AnimatePresence>
        {launcherActive && !wizardOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-4 left-4 right-4 sm:right-auto sm:left-5 sm:bottom-5 sm:w-[400px] max-h-[calc(100dvh-2rem)] overflow-y-auto z-[75] bg-slate-950 text-white border border-slate-800 rounded-2xl shadow-2xl shadow-slate-950/45 p-4"
          >
            <div className="flex items-start gap-3">
              <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
                <svg className="w-11 h-11 -rotate-90" viewBox="0 0 40 40" aria-hidden="true">
                  <circle
                    cx="20"
                    cy="20"
                    r="16"
                    fill="none"
                    stroke="rgba(148,163,184,0.22)"
                    strokeWidth="3"
                  />
                  <circle
                    cx="20"
                    cy="20"
                    r="16"
                    fill="none"
                    stroke="#2dd4bf"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset] duration-700 ease-linear"
                  />
                </svg>
                <span className="absolute text-xs font-mono font-bold text-teal-300 tabular-nums">
                  {countdown}s
                </span>
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                    <span>
                      {isBn
                        ? 'ফুল-স্ক্রিন প্রোফাইল সেটআপ শুরু হচ্ছে'
                        : 'Profile Setup Launching'}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleSkipOnboarding()}
                    aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
                    className="text-slate-400 hover:text-white p-1 -m-1 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-[11.5px] text-slate-300 leading-relaxed">
                  {isBn
                    ? `স্বাগতম ${user.name}! ${countdown} সেকেন্ডের মধ্যে কোম্পানি, Role, Position, Skill, Certification, Age ও Contract ধাপে ধাপে সাবমিট করতে পারবেন।`
                    : `Welcome ${user.name}! Guided full-screen setup starts in ${countdown}s for your company, role, position, skills, certifications, age & contract.`}
                </p>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleOpenWizardNow}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold transition-colors"
                  >
                    <span>{isBn ? 'এখনই শুরু করুন' : 'Start Setup Now'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSkipOnboarding()}
                    className="px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                  >
                    {isBn ? 'পরে করব' : 'Skip'}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Phase B: Full-Screen Interactive Gamified Onboarding Studio */}
      <AnimatePresence>
        {wizardOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[80] bg-slate-50 dark:bg-slate-950 flex flex-col overflow-hidden"
          >
            {/* Top Full-Width Progress Header */}
            <header className="h-14 sm:h-16 bg-slate-950 text-white border-b border-slate-800 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-3 sm:gap-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <OrbitalThreeDots
                  surface="dark"
                  stageSizeClass="w-8 h-8 shrink-0"
                  dotSizeClass="w-1.5 h-1.5"
                  restRadius={5}
                  peakRadius={9}
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold tracking-tight truncate">
                    {isBn ? 'প্রোফাইল সেটআপ স্টুডিও' : 'Profile Setup Studio'}
                  </p>
                  <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                    {isBn ? `ধাপ ${step} / ৫` : `Step ${step} of 5`} · {completionPct}%{' '}
                    {isBn ? 'সম্পন্ন' : 'complete'}
                  </p>
                </div>
              </div>

              {/* Horizontal Segmented Progress Bar (Desktop) */}
              <div className="hidden md:flex items-center gap-2 flex-1 max-w-md mx-4">
                {milestones.map((m) => {
                  const active = step === m.id;
                  const done = step > m.id || m.unlocked;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        if (m.id <= step || m.unlocked) goToStep(m.id);
                      }}
                      title={m.title}
                      className="flex-1 py-2 group focus:outline-none"
                    >
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <motion.div
                          initial={false}
                          animate={{
                            scaleX: active ? 1 : done ? 1 : 0,
                          }}
                          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                          style={{ transformOrigin: 'left' }}
                          className={`h-full w-full rounded-full ${
                            active
                              ? 'bg-teal-400'
                              : done
                                ? 'bg-emerald-500'
                                : 'bg-slate-700'
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => void handleSkipOnboarding()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <span>{isBn ? 'স্কিপ করুন' : 'Skip for now'}</span>
                <X className="w-3.5 h-3.5" />
              </button>
            </header>

            {/* Full-Screen Main Split Arena */}
            <div className="flex-1 overflow-y-auto">
              <div className="min-h-full w-full max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-6 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
                {/* Left Column: Animated Step Form Stage (8 cols) */}
                <div className="lg:col-span-8 flex flex-col justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-7 shadow-xs">
                  <AnimatePresence mode="wait" custom={direction}>
                    <motion.div
                      key={step}
                      custom={direction}
                      initial={{ opacity: 0, x: direction > 0 ? 28 : -28 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: direction > 0 ? -24 : 24 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-6"
                    >
                      {step === 1 && (
                        <>
                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 font-mono">
                              {isBn ? '০১ · পরিচয় ও কোম্পানি' : '01 · Identity & Company'}
                            </p>
                            <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                              {isBn
                                ? 'আপনার নাম ও কোম্পানির নাম লিখুন'
                                : 'Start with your name & company'}
                            </h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                              {isBn
                                ? 'প্রতিটি ধাপ সম্পন্ন করলে আপনার প্রোফাইল কার্ড রিয়েল-টাইমে আপডেট হবে।'
                                : 'Each milestone updates your live profile card on the right as you progress.'}
                            </p>
                          </div>

                          <div className="space-y-4">
                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {isBn ? 'পূর্ণ নাম *' : 'Full Name *'}
                              </label>
                              <input
                                type="text"
                                required
                                maxLength={USER_PROFILE_LIMITS.NAME_MAX}
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="w-full h-11 px-4 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600 transition-shadow"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                                <span>
                                  {isBn
                                    ? 'আপনার কোম্পানি / প্রতিষ্ঠান (Company)'
                                    : 'Company / Organization'}
                                </span>
                              </label>
                              <input
                                type="text"
                                maxLength={USER_PROFILE_LIMITS.ORGANIZATION_MAX}
                                value={organization}
                                onChange={(e) => setOrganization(e.target.value)}
                                placeholder={
                                  isBn ? 'যেমন: Afferent Tech BD' : 'e.g., Afferent Tech BD'
                                }
                                className="w-full h-11 px-4 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600 transition-shadow"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {isBn
                                  ? 'পেশাগত হেডলাইন (Headline)'
                                  : 'Professional Headline'}
                              </label>
                              <input
                                type="text"
                                maxLength={USER_PROFILE_LIMITS.HEADLINE_MAX}
                                value={headline}
                                onChange={(e) => setHeadline(e.target.value)}
                                placeholder={
                                  isBn
                                    ? 'যেমন: অপটিমাইজেশন, LP/MIP মডেলিং এবং ডিসিশন অ্যানালিটিক্স'
                                    : 'e.g., Optimization Modeling & Decision Analytics'
                                }
                                className="w-full h-11 px-4 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600 transition-shadow"
                              />
                            </div>
                          </div>
                        </>
                      )}

                      {step === 2 && (
                        <>
                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 font-mono">
                              {isBn ? '০২ · Role এবং Position' : '02 · Role & Position'}
                            </p>
                            <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                              {isBn
                                ? 'আপনার Role এবং Position নির্বাচন করুন'
                                : 'Define your Role & Position'}
                            </h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                              {isBn
                                ? 'প্রস্তুত অপশন থেকে বাছাই করুন অথবা নিজের মতো লিখে দিন।'
                                : 'Pick a quick preset or type your exact role and title.'}
                            </p>
                          </div>

                          <div className="space-y-5">
                            {/* Role Selection */}
                            <div className="space-y-2">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {isBn ? 'আপনার Role (ভূমিকা)' : 'Your Role'}
                              </label>
                              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-2">
                                {ROLE_PRESETS.map((preset) => {
                                  const selected = roleTitle === preset;
                                  return (
                                    <motion.button
                                      key={preset}
                                      type="button"
                                      whileHover={{ y: -1 }}
                                      whileTap={{ scale: 0.97 }}
                                      onClick={() => setRoleTitle(selected ? '' : preset)}
                                      className={`px-3 py-2.5 rounded-xl text-left text-xs font-semibold border transition-colors flex items-center justify-between gap-1.5 ${
                                        selected
                                          ? 'bg-teal-700 dark:bg-teal-600 border-teal-700 dark:border-teal-600 text-white shadow-xs'
                                          : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                      }`}
                                    >
                                      <span className="truncate">{preset}</span>
                                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                    </motion.button>
                                  );
                                })}
                              </div>
                              <input
                                type="text"
                                maxLength={USER_PROFILE_LIMITS.ROLE_TITLE_MAX}
                                value={roleTitle}
                                onChange={(e) => setRoleTitle(e.target.value)}
                                placeholder={
                                  isBn
                                    ? 'অথবা কাস্টম Role লিখুন...'
                                    : 'Or enter custom role...'
                                }
                                className="w-full h-11 px-4 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                              />
                            </div>

                            {/* Position Selection */}
                            <div className="space-y-2">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {isBn ? 'Position (পদবী)' : 'Position / Seniority'}
                              </label>
                              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-2">
                                {POSITION_PRESETS.map((preset) => {
                                  const selected = position === preset;
                                  return (
                                    <motion.button
                                      key={preset}
                                      type="button"
                                      whileHover={{ y: -1 }}
                                      whileTap={{ scale: 0.97 }}
                                      onClick={() => setPosition(selected ? '' : preset)}
                                      className={`px-3 py-2.5 rounded-xl text-left text-xs font-semibold border transition-colors flex items-center justify-between gap-1.5 ${
                                        selected
                                          ? 'bg-slate-900 dark:bg-teal-600 border-slate-900 dark:border-teal-600 text-white shadow-xs'
                                          : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                      }`}
                                    >
                                      <span className="truncate">{preset}</span>
                                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                    </motion.button>
                                  );
                                })}
                              </div>
                              <input
                                type="text"
                                maxLength={USER_PROFILE_LIMITS.POSITION_MAX}
                                value={position}
                                onChange={(e) => setPosition(e.target.value)}
                                placeholder={
                                  isBn
                                    ? 'অথবা কাস্টম Position লিখুন...'
                                    : 'Or enter custom position...'
                                }
                                className="w-full h-11 px-4 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                                <span>{isBn ? 'অবস্থান (Location)' : 'Location / City'}</span>
                              </label>
                              <input
                                type="text"
                                maxLength={USER_PROFILE_LIMITS.LOCATION_MAX}
                                value={location}
                                onChange={(e) => setLocation(e.target.value)}
                                placeholder={isBn ? 'যেমন: ঢাকা, বাংলাদেশ' : 'e.g., Dhaka, Bangladesh'}
                                className="w-full h-11 px-4 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                              />
                            </div>
                          </div>
                        </>
                      )}

                      {step === 3 && (
                        <>
                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 font-mono">
                              {isBn
                                ? '০৩ · Classification ও Skill'
                                : '03 · Classification & Skills'}
                            </p>
                            <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                              {isBn
                                ? 'আপনার Classification ও দক্ষতাসমূহ'
                                : 'Select Classification & Skills'}
                            </h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                              {isBn
                                ? 'আপনার কাজের ক্ষেত্র এবং দক্ষতাগুলোতে ট্যাপ করে যোগ করুন।'
                                : 'Tap to toggle your domain classification and core expertise tags.'}
                            </p>
                          </div>

                          <div className="space-y-5">
                            <div className="space-y-2">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                <Compass className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                                <span>
                                  {isBn ? 'Classification (শ্রেণিবিন্যাস)' : 'Classification'}
                                </span>
                              </label>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {CLASSIFICATION_PRESETS.map((preset) => {
                                  const selected = classification === preset;
                                  return (
                                    <motion.button
                                      key={preset}
                                      type="button"
                                      whileHover={{ y: -1 }}
                                      whileTap={{ scale: 0.97 }}
                                      onClick={() => setClassification(selected ? '' : preset)}
                                      className={`px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold border transition-colors flex items-center justify-between gap-2 ${
                                        selected
                                          ? 'bg-teal-700 dark:bg-teal-600 border-teal-700 dark:border-teal-600 text-white'
                                          : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                      }`}
                                    >
                                      <span className="truncate">{preset}</span>
                                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                    </motion.button>
                                  );
                                })}
                              </div>
                              <input
                                type="text"
                                maxLength={USER_PROFILE_LIMITS.CLASSIFICATION_MAX}
                                value={classification}
                                onChange={(e) => setClassification(e.target.value)}
                                placeholder={
                                  isBn
                                    ? 'অথবা কাস্টম Classification লিখুন...'
                                    : 'Or enter custom classification...'
                                }
                                className="w-full h-11 px-4 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                              />
                            </div>

                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                  {isBn ? 'Skill সমূহ' : 'Skills'}
                                </label>
                                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                  {skills.length} / {USER_PROFILE_LIMITS.SKILLS_MAX_ITEMS}
                                </span>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {SKILL_SUGGESTIONS.map((sug) => {
                                  const active = skills.some(
                                    (s) => s.toLowerCase() === sug.toLowerCase(),
                                  );
                                  return (
                                    <motion.button
                                      key={sug}
                                      type="button"
                                      whileTap={{ scale: 0.95 }}
                                      onClick={() => toggleSkillPreset(sug)}
                                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors inline-flex items-center gap-1.5 ${
                                        active
                                          ? 'bg-teal-700 dark:bg-teal-600 border-teal-700 dark:border-teal-600 text-white'
                                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-300 dark:hover:border-teal-700 hover:bg-teal-50/60 dark:hover:bg-teal-950/50'
                                      }`}
                                    >
                                      {active ? (
                                        <Check className="w-3.5 h-3.5" />
                                      ) : (
                                        <Plus className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                                      )}
                                      <span>{sug}</span>
                                    </motion.button>
                                  );
                                })}
                              </div>

                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  maxLength={USER_PROFILE_LIMITS.SKILL_ITEM_MAX}
                                  value={skillDraft}
                                  onChange={(e) => setSkillDraft(e.target.value)}
                                  onKeyDown={handleSkillKeyDown}
                                  placeholder={
                                    isBn
                                      ? 'নিজের Skill লিখে Enter চাপুন...'
                                      : 'Type custom skill & press Enter...'
                                  }
                                  className="min-w-0 flex-1 h-11 px-4 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => addSkill(skillDraft)}
                                  className="h-11 px-4 rounded-xl text-xs font-semibold dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 shrink-0"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>{isBn ? 'যোগ' : 'Add'}</span>
                                </Button>
                              </div>

                              {skills.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-1">
                                  {skills.map((sk) => (
                                    <motion.button
                                      key={sk}
                                      layout
                                      type="button"
                                      whileTap={{ scale: 0.94 }}
                                      onClick={() =>
                                        setSkills((prev) => prev.filter((item) => item !== sk))
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/50 hover:border-red-200 dark:hover:border-red-800 hover:text-red-700 dark:hover:text-red-400 transition-colors"
                                    >
                                      <span>{sk}</span>
                                      <X className="w-3.5 h-3.5" />
                                    </motion.button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </>
                      )}

                      {step === 4 && (
                        <>
                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 font-mono">
                              {isBn
                                ? '০৪ · Certification, Age ও Contract'
                                : '04 · Certifications, Age & Contract'}
                            </p>
                            <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                              {isBn
                                ? 'সার্টিফিকেশন, কন্ট্রাক্ট ও যোগাযোগ'
                                : 'Credentials, Contract & Details'}
                            </h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                              {isBn
                                ? 'আপনার Certification, Contract ধরন, বয়স ও যোগাযোগ তথ্য দিন।'
                                : 'Add certifications, contract type, age, contact handle, and a short bio.'}
                            </p>
                          </div>

                          <div className="space-y-5">
                            {/* Certifications */}
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                  <Award className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                                  <span>{isBn ? 'Certification সমূহ' : 'Certifications'}</span>
                                </label>
                                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                  {certifications.length} / {USER_PROFILE_LIMITS.CERTIFICATIONS_MAX_ITEMS}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {CERT_SUGGESTIONS.filter(
                                  (c) =>
                                    !certifications.some(
                                      (existing) => existing.toLowerCase() === c.toLowerCase(),
                                    ),
                                ).map((sug) => (
                                  <motion.button
                                    key={sug}
                                    type="button"
                                    whileTap={{ scale: 0.95 }}
                                    onClick={() => addCertification(sug)}
                                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-slate-700 dark:text-slate-200 hover:text-teal-800 dark:hover:text-teal-300 border border-slate-200 dark:border-slate-700 transition-colors"
                                  >
                                    + {sug}
                                  </motion.button>
                                ))}
                              </div>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  maxLength={USER_PROFILE_LIMITS.CERT_ITEM_MAX}
                                  value={certDraft}
                                  onChange={(e) => setCertDraft(e.target.value)}
                                  onKeyDown={handleCertKeyDown}
                                  placeholder={
                                    isBn
                                      ? 'সার্টিফিকেশনের নাম লিখুন ও Enter চাপুন...'
                                      : 'Type certification name & press Enter...'
                                  }
                                  className="min-w-0 flex-1 h-11 px-4 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => addCertification(certDraft)}
                                  className="h-11 px-4 rounded-xl text-xs font-semibold dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700 shrink-0"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>{isBn ? 'যোগ' : 'Add'}</span>
                                </Button>
                              </div>
                              {certifications.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {certifications.map((cert) => (
                                    <button
                                      key={cert}
                                      type="button"
                                      onClick={() =>
                                        setCertifications((prev) =>
                                          prev.filter((item) => item !== cert),
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-medium hover:bg-red-50 dark:hover:bg-red-950/50 hover:border-red-200 dark:hover:border-red-800 hover:text-red-700 dark:hover:text-red-400 transition-colors"
                                    >
                                      <Award className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                                      <span>{cert}</span>
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Contract Type */}
                            <div className="space-y-2">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                                <span>{isBn ? 'Contract ধরন (Contract Type)' : 'Contract Type'}</span>
                              </label>
                              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-2">
                                {CONTRACT_PRESETS.map((preset) => {
                                  const selected = contractType === preset;
                                  return (
                                    <motion.button
                                      key={preset}
                                      type="button"
                                      whileHover={{ y: -1 }}
                                      whileTap={{ scale: 0.97 }}
                                      onClick={() => setContractType(selected ? '' : preset)}
                                      className={`px-3 py-2.5 rounded-xl text-left text-xs font-semibold border transition-colors flex items-center justify-between gap-1.5 ${
                                        selected
                                          ? 'bg-slate-900 dark:bg-teal-600 border-slate-900 dark:border-teal-600 text-white'
                                          : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                      }`}
                                    >
                                      <span className="truncate">{preset}</span>
                                      {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                                    </motion.button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Age & Contact */}
                            <div className="grid sm:grid-cols-2 gap-3.5">
                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                  <UserCheck className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                                  <span>{isBn ? 'বয়স (Age)' : 'Age'}</span>
                                </label>
                                <input
                                  type="number"
                                  min={USER_PROFILE_LIMITS.AGE_MIN}
                                  max={USER_PROFILE_LIMITS.AGE_MAX}
                                  value={ageInput}
                                  onChange={(e) => setAgeInput(e.target.value)}
                                  placeholder="13 – 120"
                                  className="w-full h-11 px-4 text-sm font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                                />
                              </div>

                              <div className="space-y-1.5">
                                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                  <Phone className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                                  <span>{isBn ? 'যোগাযোগ (Contact)' : 'Contact'}</span>
                                </label>
                                <input
                                  type="text"
                                  maxLength={USER_PROFILE_LIMITS.CONTACT_MAX}
                                  value={contact}
                                  onChange={(e) => setContact(e.target.value)}
                                  placeholder={
                                    isBn ? '+880 1XXX-XXXXXX' : '+880 / WhatsApp / Handle'
                                  }
                                  className="w-full h-11 px-4 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                                />
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                {isBn ? 'সংক্ষিপ্ত পরিচিতি (Bio)' : 'Short Bio'}
                              </label>
                              <textarea
                                rows={2}
                                maxLength={USER_PROFILE_LIMITS.BIO_MAX}
                                value={bio}
                                onChange={(e) => setBio(e.target.value)}
                                placeholder={
                                  isBn
                                    ? 'আপনার অপটিমাইজেশন কাজের লক্ষ্য সংক্ষেপে লিখুন...'
                                    : 'Share a short summary about your work or optimization goals...'
                                }
                                className="w-full p-3.5 text-sm bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                              />
                            </div>
                          </div>
                        </>
                      )}

                      {step === 5 && (
                        <>
                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold text-teal-700 dark:text-teal-400 font-mono">
                              {isBn
                                ? '০৫ · ব্যাকগ্রাউন্ড ও প্রোফাইল লঞ্চ'
                                : '05 · Background Cover & Launch'}
                            </p>
                            <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                              {isBn
                                ? 'কভার ও প্রোফাইল ছবি সেট করে প্রোফাইল খুলুন'
                                : 'Customize cover & launch your profile'}
                            </h1>
                            <p className="text-sm text-slate-500 dark:text-slate-400">
                              {isBn
                                ? 'ব্যাকগ্রাউন্ড কভার বা প্রোফাইল ছবি পরিবর্তন করতে ক্যামেরা আইকনে ক্লিক করুন।'
                                : 'Use the camera buttons below to personalize your background banner and profile photo.'}
                            </p>
                          </div>

                          {/* Interactive Full-Width Mini Profile Banner */}
                          <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900 shadow-xs">
                            <div className="relative h-36 sm:h-44 bg-gradient-to-br from-slate-950 via-slate-900 to-teal-900 overflow-hidden">
                              {coverDraft && (
                                <img
                                  src={coverDraft}
                                  alt="Cover background preview"
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              )}
                              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/40 via-transparent to-transparent pointer-events-none" />

                              <CoverAngularV
                                avatarCenterClass="left-[68px]"
                                size="lg"
                                hasCustomImage={Boolean(coverDraft)}
                              />

                              <input
                                ref={coverInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={handleSelectCover}
                                className="hidden"
                              />

                              <div className="absolute bottom-5 right-3 flex items-center gap-2 z-10">
                                {coverDraft && (
                                  <button
                                    type="button"
                                    disabled={photoBusy}
                                    onClick={() => setCoverDraft(undefined)}
                                    title={isBn ? 'ব্যাকগ্রাউন্ড ছবি সরান' : 'Remove cover image'}
                                    className="w-9 h-9 rounded-full bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                                <motion.button
                                  type="button"
                                  whileHover={{ scale: 1.06 }}
                                  whileTap={{ scale: 0.94 }}
                                  disabled={photoBusy}
                                  onClick={() => coverInputRef.current?.click()}
                                  title={isBn ? 'ব্যাকগ্রাউন্ড ছবি পরিবর্তন করুন' : 'Change background image'}
                                  className="w-9 h-9 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400 hover:border-teal-300 dark:hover:border-teal-700 flex items-center justify-center transition-colors"
                                >
                                  <Camera className="w-4 h-4" />
                                </motion.button>
                              </div>
                            </div>

                            <div className="px-4 sm:px-5 pb-5">
                              <div className="flex flex-wrap items-end justify-between gap-2 -mt-12 mb-3">
                                <div className="relative z-10">
                                  <div className="w-24 h-24 rounded-full overflow-hidden ring-4 ring-white dark:ring-slate-900 bg-gradient-to-br from-slate-900 via-slate-800 to-teal-800 text-white flex items-center justify-center text-2xl font-bold shadow-lg">
                                    {avatarDraft ? (
                                      <img
                                        src={avatarDraft}
                                        alt={name || user.name}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <span>{initials}</span>
                                    )}
                                  </div>
                                  <input
                                    ref={avatarInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    onChange={handleSelectAvatar}
                                    className="hidden"
                                  />
                                  <motion.button
                                    type="button"
                                    whileHover={{ scale: 1.06 }}
                                    whileTap={{ scale: 0.94 }}
                                    disabled={photoBusy}
                                    onClick={() => avatarInputRef.current?.click()}
                                    title={isBn ? 'প্রোফাইল ছবি পরিবর্তন করুন' : 'Change profile photo'}
                                    className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400 flex items-center justify-center transition-colors"
                                  >
                                    <Camera className="w-4 h-4" />
                                  </motion.button>
                                </div>

                                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                                  {photoBusy
                                    ? isBn
                                      ? 'ছবি প্রসেস হচ্ছে...'
                                      : 'Processing image...'
                                    : isBn
                                      ? 'ক্যামেরা আইকনে ক্লিক করে ছবি বদলান'
                                      : 'Tap camera icons to upload'}
                                </span>
                              </div>

                              <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                                {name || user.name}
                              </p>
                              <p className="text-xs text-teal-800 dark:text-teal-400 font-medium mt-0.5">
                                {[roleTitle, position, organization].filter(Boolean).join(' · ') ||
                                  headline ||
                                  (isBn ? 'অপটিমাইজেশন প্রোফাইল' : 'Optimization Profile')}
                              </p>
                            </div>
                          </div>
                        </>
                      )}
                    </motion.div>
                  </AnimatePresence>

                  {/* Bottom Step Controls */}
                  <div className="pt-6 mt-6 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      {step > 1 ? (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => goToStep((step - 1) as StepNumber)}
                          className="h-11 px-4 rounded-xl text-xs font-semibold dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>{isBn ? 'আগের ধাপ' : 'Back'}</span>
                        </Button>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          {isBn ? 'সব তথ্য পরে এডিট করা যাবে' : 'Editable anytime later'}
                        </span>
                      )}
                    </div>

                    {step < 5 ? (
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={handleNextStep}
                        className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs sm:text-sm font-semibold transition-colors shadow-sm"
                      >
                        <span>{isBn ? 'পরবর্তী ধাপ' : 'Continue'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </motion.button>
                    ) : (
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.97 }}
                        disabled={saving || photoBusy || celebrating}
                        onClick={() => void handleCompleteSetup()}
                        className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors shadow-sm"
                      >
                        <Check className="w-4 h-4" />
                        <span>
                          {saving
                            ? isBn
                              ? 'সেভ হচ্ছে...'
                              : 'Saving...'
                            : isBn
                              ? 'প্রোফাইল সেটআপ সম্পন্ন করুন'
                              : 'Complete & Open Profile'}
                        </span>
                      </motion.button>
                    )}
                  </div>
                </div>

                {/* Right Column: Gamified Milestone Tracker & Live Profile Card (4 cols) */}
                <div className="lg:col-span-4 space-y-4">
                  {/* Live Profile Completion Card */}
                  <div className="bg-slate-950 text-white rounded-2xl p-5 sm:p-6 border border-slate-800 space-y-5">
                    <div className="flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-teal-300 flex items-center gap-1.5">
                          <Trophy className="w-3.5 h-3.5" />
                          <span>
                            {isBn ? 'প্রোফাইল প্রোগ্রেস' : 'Profile Milestones'}
                          </span>
                        </p>
                        <p className="text-2xl font-bold font-mono tabular-nums">
                          {completionPct}%
                        </p>
                        <p className="text-xs text-slate-400 font-mono tabular-nums">
                          {unlockedMilestonesCount}/5 {isBn ? 'টি ধাপ আনলকড' : 'milestones unlocked'}
                        </p>
                      </div>

                      {/* Animated Circular Completion Ring */}
                      <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                        <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64" aria-hidden="true">
                          <circle
                            cx="32"
                            cy="32"
                            r="26"
                            fill="none"
                            stroke="rgba(148,163,184,0.2)"
                            strokeWidth="5"
                          />
                          <motion.circle
                            cx="32"
                            cy="32"
                            r="26"
                            fill="none"
                            stroke="#14b8a6"
                            strokeWidth="5"
                            strokeLinecap="round"
                            strokeDasharray={2 * Math.PI * 26}
                            animate={{
                              strokeDashoffset:
                                2 * Math.PI * 26 * (1 - completionPct / 100),
                            }}
                            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                          />
                        </svg>
                        <span className="absolute text-xs font-mono font-bold text-white tabular-nums">
                          {filledCount}/{totalCheckCount}
                        </span>
                      </div>
                    </div>

                    {/* Interactive Milestone Quest Steps */}
                    <div className="space-y-2">
                      {milestones.map((m) => {
                        const Icon = m.icon;
                        const active = step === m.id;
                        return (
                          <motion.button
                            key={m.id}
                            type="button"
                            whileTap={{ scale: 0.985 }}
                            onClick={() => goToStep(m.id)}
                            className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left border transition-colors ${
                              active
                                ? 'bg-slate-900 border-teal-500/70 text-white'
                                : m.unlocked
                                  ? 'bg-slate-900/50 border-slate-800 text-slate-200 hover:border-slate-700'
                                  : 'bg-transparent border-slate-800/70 text-slate-400 hover:text-slate-200 hover:border-slate-800'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                                  m.unlocked
                                    ? 'bg-emerald-500/20 text-emerald-400'
                                    : active
                                      ? 'bg-teal-500/20 text-teal-300'
                                      : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {m.unlocked ? (
                                  <CheckCircle2 className="w-4 h-4" />
                                ) : (
                                  <Icon className="w-4 h-4" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate">{m.title}</p>
                                <p className="text-[11px] text-slate-400 truncate">{m.subtitle}</p>
                              </div>
                            </div>
                            <span className="text-[11px] font-mono text-slate-500 shrink-0 tabular-nums">
                              0{m.id}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Live Transforming Profile Summary Card */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                    <div className="relative h-20 bg-gradient-to-r from-slate-950 via-slate-900 to-teal-900 overflow-hidden">
                      {coverDraft && (
                        <img
                          src={coverDraft}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                      <CoverAngularV
                        avatarCenterClass="left-[48px]"
                        size="md"
                        hasCustomImage={Boolean(coverDraft)}
                      />
                    </div>
                    <div className="px-5 pb-5 -mt-8 space-y-3 relative z-10">
                      <div className="w-14 h-14 rounded-full overflow-hidden ring-4 ring-white dark:ring-slate-900 bg-gradient-to-br from-slate-900 via-slate-800 to-teal-800 text-white flex items-center justify-center text-lg font-bold shadow-md">
                        {avatarDraft ? (
                          <img
                            src={avatarDraft}
                            alt={name || user.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{initials}</span>
                        )}
                      </div>

                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {name || user.name}
                        </p>
                        <p className="text-xs text-teal-800 dark:text-teal-400 font-medium truncate">
                          {[roleTitle, position, organization].filter(Boolean).join(' · ') ||
                            (isBn ? 'কোম্পানি ও পদবী যোগ করুন' : 'Add company, role & position')}
                        </p>
                        {headline && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{headline}</p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-[11.5px] text-slate-600 dark:text-slate-400 space-y-1">
                        {(classification || contractType) && (
                          <p className="truncate">
                            {[classification, contractType].filter(Boolean).join(' · ')}
                          </p>
                        )}
                        {skills.length > 0 && (
                          <p className="text-slate-700 dark:text-slate-300 font-medium line-clamp-2">
                            {skills.join(' · ')}
                          </p>
                        )}
                        {(certifications.length > 0 || ageInput || contact) && (
                          <p className="text-slate-500 dark:text-slate-400 truncate">
                            {[
                              certifications.length > 0
                                ? `${certifications.length} ${isBn ? 'টি সনদ' : 'certifications'}`
                                : '',
                              ageInput ? `${isBn ? 'বয়স' : 'Age'} ${ageInput}` : '',
                              contact,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Celebration Overlay Burst when Profile Setup Completes */}
            <AnimatePresence>
              {celebrating && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[90] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6"
                >
                  <motion.div
                    initial={{ opacity: 0, scale: 0.85, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                    className="text-center text-white space-y-4 max-w-sm"
                  >
                    <motion.div
                      initial={{ scale: 0.6 }}
                      animate={{ scale: [0.6, 1.12, 1] }}
                      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      className="w-20 h-20 mx-auto rounded-full bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-300"
                    >
                      <CheckCircle2 className="w-10 h-10" />
                    </motion.div>
                    <div className="space-y-1">
                      <h2 className="text-xl font-bold tracking-tight">
                        {isBn ? 'প্রোফাইল প্রস্তুত!' : 'Profile Ready!'}
                      </h2>
                      <p className="text-xs text-slate-300">
                        {isBn
                          ? 'আপনার সম্পূর্ণ প্রোফাইল ওপেন হচ্ছে...'
                          : 'Opening your customized profile workspace...'}
                      </p>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
