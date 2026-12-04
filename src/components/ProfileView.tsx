import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowLeft,
  Award,
  Briefcase,
  Building2,
  Calendar,
  Camera,
  Check,
  FileText,
  FolderKanban,
  Layers,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  Phone,
  PlayCircle,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { USER_PROFILE_LIMITS, useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import type { AuthUser, ProjectSummary } from '../shared/types.ts';
import { fmtDate } from '../utils/format.ts';
import { compressAvatarToDataUrl, compressCoverToDataUrl } from '../utils/imageCompress.ts';
import { CoverAngularV } from './CoverAngularV.tsx';
import { getUserInitials } from './UserAvatarMenu.tsx';
import { VerifiedBadgeTik } from './VerifiedBadgeTik.tsx';

interface ProfileViewProps {
  user: AuthUser;
  projects: ProjectSummary[];
  initialEditMode?: boolean;
  onBackToWorkspace: () => void;
  onSelectProject: (projectId: string) => void;
  onOpenGuidedSetup?: () => void;
  onOpenAdminPanel?: () => void;
  onLogout: () => void;
}

export function ProfileView({
  user,
  projects,
  initialEditMode = false,
  onBackToWorkspace,
  onSelectProject,
  onOpenGuidedSetup,
  onOpenAdminPanel,
  onLogout,
}: ProfileViewProps) {
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const { updateProfile } = useAuth();

  const [editing, setEditing] = useState(initialEditMode);
  const [name, setName] = useState(user.name);
  const [headline, setHeadline] = useState(user.headline ?? '');
  const [organization, setOrganization] = useState(user.organization ?? '');
  const [roleTitle, setRoleTitle] = useState(user.roleTitle ?? '');
  const [position, setPosition] = useState(user.position ?? '');
  const [classification, setClassification] = useState(user.classification ?? '');
  const [contractType, setContractType] = useState(user.contractType ?? '');
  const [ageInput, setAgeInput] = useState(typeof user.age === 'number' ? String(user.age) : '');
  const [contact, setContact] = useState(user.contact ?? '');
  const [location, setLocation] = useState(user.location ?? '');
  const [skills, setSkills] = useState<string[]>(user.skills ?? []);
  const [skillDraft, setSkillDraft] = useState('');
  const [certifications, setCertifications] = useState<string[]>(user.certifications ?? []);
  const [certDraft, setCertDraft] = useState('');
  const [bio, setBio] = useState(user.bio ?? '');

  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setEditing(initialEditMode);
  }, [initialEditMode]);

  useEffect(() => {
    setName(user.name);
    setHeadline(user.headline ?? '');
    setOrganization(user.organization ?? '');
    setRoleTitle(user.roleTitle ?? '');
    setPosition(user.position ?? '');
    setClassification(user.classification ?? '');
    setContractType(user.contractType ?? '');
    setAgeInput(typeof user.age === 'number' ? String(user.age) : '');
    setContact(user.contact ?? '');
    setLocation(user.location ?? '');
    setSkills(user.skills ?? []);
    setCertifications(user.certifications ?? []);
    setBio(user.bio ?? '');
  }, [user]);

  const totalRuns = projects.reduce((sum, p) => sum + (p.totalRuns || 0), 0);
  const totalVersions = projects.reduce((sum, p) => sum + (p.latestVersionNumber || 1), 0);
  const initials = getUserInitials(user.name);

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

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error(isBn ? 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।' : 'Name must be at least 2 characters.');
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
        toast.error(
          isBn
            ? `বয়স ${USER_PROFILE_LIMITS.AGE_MIN} থেকে ${USER_PROFILE_LIMITS.AGE_MAX} এর মধ্যে হতে হবে।`
            : `Age must be between ${USER_PROFILE_LIMITS.AGE_MIN} and ${USER_PROFILE_LIMITS.AGE_MAX}.`,
        );
        return;
      }
      parsedAge = n;
    }

    const nextSkills = skillDraft.trim()
      ? [...skills, skillDraft.trim().slice(0, USER_PROFILE_LIMITS.SKILL_ITEM_MAX)]
      : skills;
    const nextCerts = certDraft.trim()
      ? [...certifications, certDraft.trim().slice(0, USER_PROFILE_LIMITS.CERT_ITEM_MAX)]
      : certifications;

    setSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        headline: headline.trim(),
        organization: organization.trim(),
        roleTitle: roleTitle.trim(),
        position: position.trim(),
        classification: classification.trim(),
        contractType: contractType.trim(),
        age: parsedAge,
        contact: contact.trim(),
        location: location.trim(),
        skills: nextSkills,
        certifications: nextCerts,
        bio: bio.trim(),
        onboardingCompleted: true,
      });
      setSkillDraft('');
      setCertDraft('');
      setEditing(false);
      toast.success(isBn ? 'প্রোফাইল আপডেট হয়েছে' : 'Profile updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Profile update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoBusy(true);
    try {
      const dataUrl = await compressAvatarToDataUrl(file);
      await updateProfile({ avatarDataUrl: dataUrl });
      toast.success(isBn ? 'প্রোফাইল ছবি আপডেট হয়েছে' : 'Profile photo updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setPhotoBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    setPhotoBusy(true);
    try {
      await updateProfile({ avatarDataUrl: null });
      toast.success(isBn ? 'প্রোফাইল ছবি সরানো হয়েছে' : 'Profile photo removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove photo');
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleCoverSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverBusy(true);
    try {
      const dataUrl = await compressCoverToDataUrl(file);
      await updateProfile({ coverDataUrl: dataUrl });
      toast.success(isBn ? 'ব্যাকগ্রাউন্ড কভার ছবি আপডেট হয়েছে' : 'Background cover image updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Background cover upload failed');
    } finally {
      setCoverBusy(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  const handleRemoveCover = async () => {
    setCoverBusy(true);
    try {
      await updateProfile({ coverDataUrl: null });
      toast.success(isBn ? 'ব্যাকগ্রাউন্ড কভার ছবি সরানো হয়েছে' : 'Background cover image removed');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove background cover image');
    } finally {
      setCoverBusy(false);
    }
  };

  const rolePositionCompany = [user.roleTitle, user.position, user.organization]
    .filter(Boolean)
    .join(' · ');

  const userSkills = user.skills ?? [];
  const userCerts = user.certifications ?? [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-4 sm:space-y-5 w-full max-w-6xl mx-auto"
    >
      {/* Top Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToWorkspace}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
          <span>{isBn ? 'ওয়ার্কস্পেসে ফিরুন' : 'Back to Workspace'}</span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-red-200 dark:hover:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/50 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-red-700 dark:hover:text-red-400 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{isBn ? 'সাইন আউট' : 'Sign Out'}</span>
        </button>
      </div>

      {/* LinkedIn-Style Hero Profile Card */}
      <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs ring-0">
        {/* Changeable Cover Banner with Angular V behind Profile & Camera Button */}
        <div className="relative h-36 sm:h-44 bg-gradient-to-br from-slate-950 via-slate-900 to-teal-900 overflow-hidden">
          {user.coverDataUrl && (
            <img
              src={user.coverDataUrl}
              alt={`${user.name} cover background`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/40 via-transparent to-transparent pointer-events-none" />

          <CoverAngularV
            avatarCenterClass="left-[68px] sm:left-[84px]"
            size="lg"
            hasCustomImage={Boolean(user.coverDataUrl)}
          />

          <input
            ref={coverInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleCoverSelected}
            className="hidden"
          />

          {/* Cover Photo Changing Controls (matching Avatar Camera Icon) */}
          <div className="absolute bottom-5 right-3 flex items-center gap-1.5 z-10">
            {user.coverDataUrl && (
              <button
                type="button"
                disabled={coverBusy}
                onClick={handleRemoveCover}
                title={isBn ? 'ব্যাকগ্রাউন্ড ছবি সরান' : 'Remove cover image'}
                aria-label={isBn ? 'ব্যাকগ্রাউন্ড ছবি সরান' : 'Remove cover image'}
                className="w-8 h-8 rounded-full bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 hover:text-red-700 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-800 flex items-center justify-center transition-colors disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              disabled={coverBusy}
              onClick={() => coverInputRef.current?.click()}
              title={isBn ? 'ব্যাকগ্রাউন্ড ছবি পরিবর্তন করুন' : 'Change background image'}
              aria-label={isBn ? 'ব্যাকগ্রাউন্ড ছবি পরিবর্তন করুন' : 'Change background image'}
              className="w-8 h-8 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400 hover:border-teal-300 dark:hover:border-teal-700 flex items-center justify-center transition-colors disabled:opacity-60"
            >
              <Camera className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 sm:px-7 pb-6">
          {/* Avatar + Top Action Buttons */}
          <div className="flex flex-wrap items-end justify-between gap-3 -mt-12 sm:-mt-14 mb-4">
            <div className="relative group z-10">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden ring-4 ring-white dark:ring-slate-900 bg-gradient-to-br from-slate-900 via-slate-800 to-teal-800 text-white flex items-center justify-center text-2xl sm:text-3xl font-bold shadow-lg">
                {user.avatarDataUrl ? (
                  <img
                    src={user.avatarDataUrl}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarSelected}
                className="hidden"
              />

              <button
                type="button"
                disabled={photoBusy}
                onClick={() => fileInputRef.current?.click()}
                title={isBn ? 'প্রোফাইল ছবি পরিবর্তন করুন' : 'Change profile photo'}
                aria-label={isBn ? 'প্রোফাইল ছবি পরিবর্তন করুন' : 'Change profile photo'}
                className="absolute bottom-0.5 right-0.5 w-8 h-8 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-md text-slate-700 dark:text-slate-200 hover:text-teal-700 dark:hover:text-teal-400 hover:border-teal-300 dark:hover:border-teal-700 flex items-center justify-center transition-colors disabled:opacity-60"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {user.avatarDataUrl && (
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isBn ? 'ছবি সরান' : 'Remove photo'}</span>
                </button>
              )}
              {user.isAdmin && onOpenAdminPanel && (
                <button
                  type="button"
                  onClick={onOpenAdminPanel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 border border-transparent dark:border-slate-700 text-white text-xs font-semibold transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
                  <span>{isBn ? 'অ্যাডমিন প্যানেল' : 'Admin Panel'}</span>
                </button>
              )}
              {onOpenGuidedSetup && (
                <button
                  type="button"
                  onClick={onOpenGuidedSetup}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>{isBn ? 'ধাপে ধাপে সেটআপ' : 'Guided Setup'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-teal-700 dark:border-teal-600 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/60 text-xs font-semibold transition-colors"
              >
                {editing ? <X className="w-3.5 h-3.5" /> : <Pencil className="w-3.5 h-3.5" />}
                <span>
                  {editing
                    ? isBn
                      ? 'বাতিল'
                      : 'Cancel'
                    : isBn
                      ? 'প্রোফাইল এডিট'
                      : 'Edit Profile'}
                </span>
              </button>
            </div>
          </div>

          {!editing ? (
            <div className="space-y-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                    {user.name}
                  </h1>
                  {user.verifiedBadge && <VerifiedBadgeTik size="lg" isBn={isBn} />}
                </div>

                {rolePositionCompany && (
                  <p className="text-xs sm:text-sm font-semibold text-teal-800 dark:text-teal-400 mt-1">
                    {rolePositionCompany}
                  </p>
                )}

                <p className="text-sm text-slate-700 dark:text-slate-300 mt-1">
                  {user.headline ||
                    (isBn
                      ? 'অপটিমাইজেশন, LP/MIP মডেলিং এবং ডিসিশন অ্যানালিটিক্স'
                      : 'Optimization Modeling & Decision Analytics Member')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-mono text-slate-600 dark:text-slate-300 break-all">
                  <Mail className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                  {user.email}
                </span>
                {user.contact && (
                  <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <Phone className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    {user.contact}
                  </span>
                )}
                {user.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    {user.location}
                  </span>
                )}
                {user.classification && (
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    {user.classification}
                  </span>
                )}
                {user.contractType && (
                  <span className="inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                    {user.contractType}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                  {isBn ? 'যুক্ত হয়েছেন:' : 'Joined'} {fmtDate(user.createdAt)}
                </span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'পূর্ণ নাম *' : 'Full Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={USER_PROFILE_LIMITS.NAME_MAX}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'পেশাগত পরিচয় (Headline)' : 'Professional Headline'}
                  </label>
                  <input
                    type="text"
                    maxLength={USER_PROFILE_LIMITS.HEADLINE_MAX}
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder={
                      isBn ? 'যেমন: সাপ্লাই চেইন ও LP অ্যানালিস্ট' : 'e.g., Supply Chain & OR Analyst'
                    }
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'কোম্পানি / প্রতিষ্ঠান (Company)' : 'Company / Organization'}
                  </label>
                  <input
                    type="text"
                    maxLength={USER_PROFILE_LIMITS.ORGANIZATION_MAX}
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder={isBn ? 'আপনার কোম্পানির নাম' : 'Company or University'}
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'Role (ভূমিকা)' : 'Role'}
                  </label>
                  <input
                    type="text"
                    maxLength={USER_PROFILE_LIMITS.ROLE_TITLE_MAX}
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    placeholder={isBn ? 'যেমন: Operations Lead' : 'e.g., Operations Lead'}
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'Position (পদবী)' : 'Position'}
                  </label>
                  <input
                    type="text"
                    maxLength={USER_PROFILE_LIMITS.POSITION_MAX}
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    placeholder={isBn ? 'যেমন: Senior Engineer' : 'e.g., Senior Manager'}
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'Classification (শ্রেণিবিন্যাস)' : 'Classification'}
                  </label>
                  <input
                    type="text"
                    maxLength={USER_PROFILE_LIMITS.CLASSIFICATION_MAX}
                    value={classification}
                    onChange={(e) => setClassification(e.target.value)}
                    placeholder={isBn ? 'যেমন: Supply Chain & Logistics' : 'e.g., Supply Chain & Logistics'}
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'Contract ধরন (Contract Type)' : 'Contract Type'}
                  </label>
                  <input
                    type="text"
                    maxLength={USER_PROFILE_LIMITS.CONTRACT_TYPE_MAX}
                    value={contractType}
                    onChange={(e) => setContractType(e.target.value)}
                    placeholder={isBn ? 'যেমন: Full-time / Freelance' : 'e.g., Full-time / Contract'}
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'বয়স (Age)' : 'Age'}
                  </label>
                  <input
                    type="number"
                    min={USER_PROFILE_LIMITS.AGE_MIN}
                    max={USER_PROFILE_LIMITS.AGE_MAX}
                    value={ageInput}
                    onChange={(e) => setAgeInput(e.target.value)}
                    placeholder="13 – 120"
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'যোগাযোগ (Contact)' : 'Contact'}
                  </label>
                  <input
                    type="text"
                    maxLength={USER_PROFILE_LIMITS.CONTACT_MAX}
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder={isBn ? 'ফোন / WhatsApp / Handle' : 'Phone / WhatsApp / Handle'}
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {isBn ? 'অবস্থান (Location)' : 'Location'}
                  </label>
                  <input
                    type="text"
                    maxLength={USER_PROFILE_LIMITS.LOCATION_MAX}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder={isBn ? 'যেমন: ঢাকা, বাংলাদেশ' : 'e.g., Dhaka, Bangladesh'}
                    className="w-full h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              {/* Skills Edit */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isBn
                    ? `Skill সমূহ (${skills.length}/${USER_PROFILE_LIMITS.SKILLS_MAX_ITEMS})`
                    : `Skills (${skills.length}/${USER_PROFILE_LIMITS.SKILLS_MAX_ITEMS})`}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={USER_PROFILE_LIMITS.SKILL_ITEM_MAX}
                    value={skillDraft}
                    onChange={(e) => setSkillDraft(e.target.value)}
                    onKeyDown={handleSkillKeyDown}
                    placeholder={isBn ? 'নতুন Skill লিখে Enter চাপুন...' : 'Type skill and press Enter...'}
                    className="flex-1 h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => addSkill(skillDraft)}
                    className="h-9 rounded-xl text-xs dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isBn ? 'যোগ' : 'Add'}</span>
                  </Button>
                </div>
                {skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {skills.map((sk) => (
                      <button
                        key={sk}
                        type="button"
                        onClick={() => setSkills((prev) => prev.filter((item) => item !== sk))}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 text-[11px] font-semibold hover:bg-red-50 dark:hover:bg-red-950/60 hover:border-red-200 dark:hover:border-red-800 hover:text-red-700 dark:hover:text-red-400 transition-colors"
                      >
                        <span>{sk}</span>
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Certifications Edit */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isBn
                    ? `Certification সমূহ (${certifications.length}/${USER_PROFILE_LIMITS.CERTIFICATIONS_MAX_ITEMS})`
                    : `Certifications (${certifications.length}/${USER_PROFILE_LIMITS.CERTIFICATIONS_MAX_ITEMS})`}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={USER_PROFILE_LIMITS.CERT_ITEM_MAX}
                    value={certDraft}
                    onChange={(e) => setCertDraft(e.target.value)}
                    onKeyDown={handleCertKeyDown}
                    placeholder={isBn ? 'সার্টিফিকেশন লিখে Enter চাপুন...' : 'Type certification and press Enter...'}
                    className="flex-1 h-9 px-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => addCertification(certDraft)}
                    className="h-9 rounded-xl text-xs dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isBn ? 'যোগ' : 'Add'}</span>
                  </Button>
                </div>
                {certifications.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {certifications.map((cert) => (
                      <button
                        key={cert}
                        type="button"
                        onClick={() =>
                          setCertifications((prev) => prev.filter((item) => item !== cert))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-medium hover:bg-red-50 dark:hover:bg-red-950/60 hover:border-red-200 dark:hover:border-red-800 hover:text-red-700 dark:hover:text-red-400 transition-colors"
                      >
                        <Award className="w-3 h-3 text-teal-700 dark:text-teal-400" />
                        <span>{cert}</span>
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {isBn ? 'পরিচিতি (About / Bio)' : 'About / Bio'}
                </label>
                <textarea
                  rows={3}
                  maxLength={USER_PROFILE_LIMITS.BIO_MAX}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={
                    isBn
                      ? 'আপনার অপটিমাইজেশন মডেলিং বা ব্যবসার লক্ষ্য সম্পর্কে সংক্ষেপে লিখুন...'
                      : 'Share a short summary about your optimization models, domain, or goals...'
                  }
                  className="w-full p-3 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(false)}
                  className="h-9 rounded-xl text-xs dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {isBn ? 'বাতিল' : 'Cancel'}
                </Button>
                <Button
                  type="submit"
                  disabled={saving}
                  className="h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{saving ? (isBn ? 'সেভ হচ্ছে...' : 'Saving...') : (isBn ? 'সেভ করুন' : 'Save Profile')}</span>
                </Button>
              </div>
            </form>
          )}
        </div>
      </Card>

      {/* Two-Column LinkedIn Content Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        {/* Left Main Column */}
        <div className="lg:col-span-2 space-y-4 sm:space-y-5">
          {/* About Card */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2.5 ring-0 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'পরিচিতি (About)' : 'About'}
              </h2>
              {!editing && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                >
                  {isBn ? 'এডিট' : 'Edit'}
                </button>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {user.bio ||
                (isBn
                  ? 'এখনো কোনো পরিচিতি যোগ করা হয়নি। উপরে "প্রোফাইল এডিট" ক্লিক করে আপনার কাজ ও ডোমেইন সম্পর্কে লিখুন।'
                  : 'No bio added yet. Click "Edit Profile" above to share your optimization focus and work.')}
            </p>
          </Card>

          {/* Expertise, Skills & Certifications Card */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 ring-0 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'দক্ষতা ও সার্টিফিকেশন (Skills & Certifications)' : 'Expertise & Credentials'}
              </h2>
              {!editing && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                >
                  {isBn ? 'এডিট' : 'Edit'}
                </button>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-1.5">
                  {isBn ? 'Skill সমূহ' : 'Skills'}
                </p>
                {userSkills.length > 0 ? (
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200 leading-relaxed">
                    {userSkills.join(' · ')}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500">
                    {isBn ? 'এখনো কোনো Skill যোগ করা হয়নি।' : 'No skills added yet.'}
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-2">
                  {isBn ? 'Certification সমূহ' : 'Certifications'}
                </p>
                {userCerts.length > 0 ? (
                  <ul className="space-y-1.5">
                    {userCerts.map((cert) => (
                      <li key={cert} className="flex items-center gap-2 text-xs text-slate-800 dark:text-slate-200">
                        <Award className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                        <span>{cert}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500">
                    {isBn ? 'এখনো কোনো Certification যোগ করা হয়নি।' : 'No certifications added yet.'}
                  </p>
                )}
              </div>
            </div>
          </Card>

          {/* Projects Portfolio Card */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 ring-0 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'অপটিমাইজেশন প্রজেক্ট পোর্টফোলিও' : 'Optimization Projects'}
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {projects.length} {isBn ? 'টি' : 'total'}
              </span>
            </div>

            {projects.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                {isBn
                  ? 'এখনো কোনো প্রজেক্ট তৈরি হয়নি।'
                  : 'No projects created in this workspace yet.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectProject(p.id)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/50 px-2 -mx-2 rounded-xl transition-colors group"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
                        <FolderKanban className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 group-hover:text-teal-800 dark:group-hover:text-teal-400 truncate">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {p.domain} · v{p.latestVersionNumber} · {p.totalRuns}{' '}
                          {isBn ? 'টি সমাধান রান' : 'runs'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 shrink-0">
                      {isBn ? 'খুলুন →' : 'Open →'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right Side Column */}
        <div className="space-y-4 sm:space-y-5">
          {/* Professional Details Card */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 ring-0 shadow-xs">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'পেশাগত তথ্য' : 'Professional Details'}
              </h2>
            </div>
            <dl className="space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <dt className="text-slate-400 dark:text-slate-500 shrink-0">{isBn ? 'কোম্পানি' : 'Company'}</dt>
                <dd className="text-slate-800 dark:text-slate-200 font-medium text-right break-words">
                  {user.organization || '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-slate-400 dark:text-slate-500 shrink-0">Role</dt>
                <dd className="text-slate-800 dark:text-slate-200 font-medium text-right break-words">
                  {user.roleTitle || '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-slate-400 dark:text-slate-500 shrink-0">Position</dt>
                <dd className="text-slate-800 dark:text-slate-200 font-medium text-right break-words">
                  {user.position || '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-slate-400 dark:text-slate-500 shrink-0">Classification</dt>
                <dd className="text-slate-800 dark:text-slate-200 font-medium text-right break-words">
                  {user.classification || '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-slate-400 dark:text-slate-500 shrink-0">Contract</dt>
                <dd className="text-slate-800 dark:text-slate-200 font-medium text-right break-words">
                  {user.contractType || '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-slate-400 dark:text-slate-500 shrink-0 flex items-center gap-1">
                  <UserCheck className="w-3 h-3" />
                  <span>{isBn ? 'বয়স (Age)' : 'Age'}</span>
                </dt>
                <dd className="text-slate-800 dark:text-slate-200 font-mono font-medium text-right">
                  {typeof user.age === 'number' ? user.age : '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-slate-400 dark:text-slate-500 shrink-0">{isBn ? 'যোগাযোগ' : 'Contact'}</dt>
                <dd className="text-slate-800 dark:text-slate-200 font-medium text-right break-all">
                  {user.contact || '—'}
                </dd>
              </div>
            </dl>
          </Card>

          {/* Workspace Activity Summary */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 ring-0 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {isBn ? 'অ্যাক্টিভিটি সারসংক্ষেপ' : 'Workspace Activity'}
            </h2>
            <div className="grid grid-cols-1 min-[420px]:grid-cols-3 lg:grid-cols-1 gap-2.5">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800">
                <span className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <FolderKanban className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>{isBn ? 'প্রজেক্ট' : 'Projects'}</span>
                </span>
                <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {projects.length}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800">
                <span className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <Layers className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>{isBn ? 'মডেল ভার্সন' : 'Versions'}</span>
                </span>
                <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {totalVersions}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800">
                <span className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <PlayCircle className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                  <span>{isBn ? 'HiGHS সমাধান' : 'Solve Runs'}</span>
                </span>
                <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {totalRuns}
                </span>
              </div>
            </div>
          </Card>

          {/* Account & Security Card */}
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2.5 ring-0 shadow-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {isBn ? 'অ্যাকাউন্ট নিরাপত্তা' : 'Account Security'}
              </h2>
            </div>
            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
              <p>
                <span className="text-slate-400 dark:text-slate-500">{isBn ? 'ইমেইল:' : 'Email:'}</span>{' '}
                <span className="font-mono text-slate-800 dark:text-slate-200 break-all">{user.email}</span>
              </p>
              <p>
                <span className="text-slate-400 dark:text-slate-500">{isBn ? 'সর্বশেষ লগইন:' : 'Last Login:'}</span>{' '}
                <span>{fmtDate(user.lastLoginAt)}</span>
              </p>
              <p className="text-emerald-700 dark:text-emerald-400 font-medium pt-1">
                {isBn
                  ? '✓ Google Auth সেশন সুরক্ষা সক্রিয়'
                  : '✓ Google Sign-In protection active'}
              </p>
            </div>
          </Card>
        </div>
      </div>
    </motion.div>
  );
}
