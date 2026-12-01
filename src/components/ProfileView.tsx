import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  FolderKanban,
  Layers,
  LogOut,
  Mail,
  MapPin,
  Pencil,
  PlayCircle,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '../context/AuthContext.tsx';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import type { AuthUser, ProjectSummary } from '../shared/types.ts';
import { fmtDate } from '../utils/format.ts';
import { getUserInitials } from './UserAvatarMenu.tsx';

interface ProfileViewProps {
  user: AuthUser;
  projects: ProjectSummary[];
  initialEditMode?: boolean;
  onBackToWorkspace: () => void;
  onSelectProject: (projectId: string) => void;
  onLogout: () => void;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not available'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function ProfileView({
  user,
  projects,
  initialEditMode = false,
  onBackToWorkspace,
  onSelectProject,
  onLogout,
}: ProfileViewProps) {
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const { updateProfile } = useAuth();

  const [editing, setEditing] = useState(initialEditMode);
  const [name, setName] = useState(user.name);
  const [headline, setHeadline] = useState(user.headline ?? '');
  const [organization, setOrganization] = useState(user.organization ?? '');
  const [location, setLocation] = useState(user.location ?? '');
  const [bio, setBio] = useState(user.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setEditing(initialEditMode);
  }, [initialEditMode]);

  useEffect(() => {
    setName(user.name);
    setHeadline(user.headline ?? '');
    setOrganization(user.organization ?? '');
    setLocation(user.location ?? '');
    setBio(user.bio ?? '');
  }, [user]);

  const totalRuns = projects.reduce((sum, p) => sum + (p.totalRuns || 0), 0);
  const totalVersions = projects.reduce((sum, p) => sum + (p.latestVersionNumber || 1), 0);
  const initials = getUserInitials(user.name);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error(isBn ? 'নাম কমপক্ষে ২ অক্ষরের হতে হবে।' : 'Name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        headline: headline.trim(),
        organization: organization.trim(),
        location: location.trim(),
        bio: bio.trim(),
      });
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
      const dataUrl = await compressImageToDataUrl(file);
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

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-4 sm:space-y-5 max-w-4xl mx-auto"
    >
      {/* Top Navigation Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToWorkspace}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-teal-700" />
          <span>{isBn ? 'ওয়ার্কস্পেসে ফিরুন' : 'Back to Workspace'}</span>
        </button>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-red-200 hover:bg-red-50 text-xs font-semibold text-slate-700 hover:text-red-700 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{isBn ? 'সাইন আউট' : 'Sign Out'}</span>
        </button>
      </div>

      {/* LinkedIn-Style Hero Profile Card */}
      <Card className="bg-white border-slate-200 rounded-2xl overflow-hidden shadow-xs ring-0">
        {/* Cover Banner */}
        <div className="relative h-28 sm:h-36 bg-gradient-to-br from-slate-950 via-slate-900 to-teal-900 overflow-hidden">
          <svg
            viewBox="0 0 800 180"
            className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <circle cx="690" cy="40" r="110" fill="none" stroke="rgba(45,212,191,0.45)" strokeWidth="1.5" />
            <circle cx="690" cy="40" r="70" fill="none" stroke="rgba(45,212,191,0.3)" strokeWidth="1" strokeDasharray="4 6" />
            <path d="M0 150 Q 220 90 460 130 T 800 95" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.25" />
          </svg>
        </div>

        <div className="px-5 sm:px-7 pb-6">
          {/* Avatar + Top Action Buttons */}
          <div className="flex flex-wrap items-end justify-between gap-3 -mt-12 sm:-mt-14 mb-4">
            <div className="relative group">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden ring-4 ring-white bg-gradient-to-br from-slate-900 via-slate-800 to-teal-800 text-white flex items-center justify-center text-2xl sm:text-3xl font-bold shadow-lg">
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
                className="absolute bottom-0.5 right-0.5 w-8 h-8 rounded-full bg-white border border-slate-200 shadow-md text-slate-700 hover:text-teal-700 hover:border-teal-300 flex items-center justify-center transition-colors"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 pt-2">
              {user.avatarDataUrl && (
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={handleRemoveAvatar}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-slate-600 hover:text-red-700 bg-slate-100 hover:bg-red-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isBn ? 'ছবি সরান' : 'Remove photo'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditing((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full border border-teal-700 text-teal-800 hover:bg-teal-50 text-xs font-semibold transition-colors"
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
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                    {user.name}
                  </h1>
                  {user.emailVerified && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isBn ? 'ইমেইল ভেরিফায়েড' : 'Verified Email'}</span>
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-700 mt-1">
                  {user.headline ||
                    (isBn
                      ? 'অপটিমাইজেশন, LP/MIP মডেলিং এবং ডিসিশন অ্যানালিটিক্স'
                      : 'Optimization Modeling & Decision Analytics Member')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-mono text-slate-600">
                  <Mail className="w-3.5 h-3.5 text-teal-700" />
                  {user.email}
                </span>
                {user.organization && (
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    {user.organization}
                  </span>
                )}
                {user.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {user.location}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  {isBn ? 'যুক্ত হয়েছেন:' : 'Joined'} {fmtDate(user.createdAt)}
                </span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSaveProfile} className="space-y-3.5 pt-2 border-t border-slate-100">
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    {isBn ? 'পূর্ণ নাম *' : 'Full Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    {isBn ? 'পেশাগত পরিচয় (Headline)' : 'Professional Headline'}
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder={
                      isBn ? 'যেমন: সাপ্লাই চেইন ও LP অ্যানালিস্ট' : 'e.g., Supply Chain & OR Analyst'
                    }
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    {isBn ? 'প্রতিষ্ঠান (Organization)' : 'Organization / Company'}
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder={isBn ? 'আপনার প্রতিষ্ঠানের নাম' : 'Company or University'}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    {isBn ? 'অবস্থান (Location)' : 'Location'}
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder={isBn ? 'যেমন: ঢাকা, বাংলাদেশ' : 'e.g., Dhaka, Bangladesh'}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  {isBn ? 'পরিচিতি (About / Bio)' : 'About / Bio'}
                </label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={
                    isBn
                      ? 'আপনার অপটিমাইজেশন মডেলিং বা ব্যবসার লক্ষ্য সম্পর্কে সংক্ষেপে লিখুন...'
                      : 'Share a short summary about your optimization models, domain, or goals...'
                  }
                  className="w-full p-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(false)}
                  className="h-9 rounded-xl text-xs"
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
          <Card className="bg-white border-slate-200 rounded-2xl p-5 space-y-2.5 ring-0 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                {isBn ? 'পরিচিতি (About)' : 'About'}
              </h2>
              {!editing && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="text-xs font-semibold text-teal-700 hover:underline"
                >
                  {isBn ? 'এডিট' : 'Edit'}
                </button>
              )}
            </div>
            <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
              {user.bio ||
                (isBn
                  ? 'এখনো কোনো পরিচিতি যোগ করা হয়নি। উপরে "প্রোফাইল এডিট" ক্লিক করে আপনার কাজ ও ডোমেইন সম্পর্কে লিখুন।'
                  : 'No bio added yet. Click "Edit Profile" above to share your optimization focus and work.')}
            </p>
          </Card>

          {/* Projects Portfolio Card */}
          <Card className="bg-white border-slate-200 rounded-2xl p-5 space-y-3 ring-0 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">
                {isBn ? 'অপটিমাইজেশন প্রজেক্ট পোর্টফোলিও' : 'Optimization Projects'}
              </h2>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {projects.length} {isBn ? 'টি' : 'total'}
              </span>
            </div>

            {projects.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                {isBn
                  ? 'এখনো কোনো প্রজেক্ট তৈরি হয়নি।'
                  : 'No projects created in this workspace yet.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectProject(p.id)}
                    className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 px-2 -mx-2 rounded-xl transition-colors group"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0 mt-0.5">
                        <FolderKanban className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 group-hover:text-teal-800 truncate">
                          {p.name}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {p.domain} · v{p.latestVersionNumber} · {p.totalRuns}{' '}
                          {isBn ? 'টি সমাধান রান' : 'runs'}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-teal-700 shrink-0">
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
          {/* Workspace Activity Summary */}
          <Card className="bg-white border-slate-200 rounded-2xl p-5 space-y-3 ring-0 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              {isBn ? 'অ্যাক্টিভিটি সারসংক্ষেপ' : 'Workspace Activity'}
            </h2>
            <div className="grid grid-cols-3 lg:grid-cols-1 gap-2.5">
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="flex items-center gap-2 text-xs text-slate-600">
                  <FolderKanban className="w-3.5 h-3.5 text-teal-700" />
                  <span>{isBn ? 'প্রজেক্ট' : 'Projects'}</span>
                </span>
                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {projects.length}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="flex items-center gap-2 text-xs text-slate-600">
                  <Layers className="w-3.5 h-3.5 text-teal-700" />
                  <span>{isBn ? 'মডেল ভার্সন' : 'Versions'}</span>
                </span>
                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {totalVersions}
                </span>
              </div>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <span className="flex items-center gap-2 text-xs text-slate-600">
                  <PlayCircle className="w-3.5 h-3.5 text-teal-700" />
                  <span>{isBn ? 'HiGHS সমাধান' : 'Solve Runs'}</span>
                </span>
                <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {totalRuns}
                </span>
              </div>
            </div>
          </Card>

          {/* Account & Security Card */}
          <Card className="bg-white border-slate-200 rounded-2xl p-5 space-y-2.5 ring-0 shadow-xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-bold text-slate-900">
                {isBn ? 'অ্যাকাউন্ট নিরাপত্তা' : 'Account Security'}
              </h2>
            </div>
            <div className="space-y-1.5 text-xs text-slate-600">
              <p>
                <span className="text-slate-400">{isBn ? 'ইমেইল:' : 'Email:'}</span>{' '}
                <span className="font-mono text-slate-800 break-all">{user.email}</span>
              </p>
              <p>
                <span className="text-slate-400">{isBn ? 'সর্বশেষ লগইন:' : 'Last Login:'}</span>{' '}
                <span>{fmtDate(user.lastLoginAt)}</span>
              </p>
              <p className="text-emerald-700 font-medium pt-1">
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
