import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth, type AuthModalMode } from '../context/AuthContext.tsx';
import { useLanguage } from '../i18n/LanguageContext.tsx';
import type { AuthUser } from '../shared/types.ts';

type SignInMethod = 'password' | 'otp';

export function AuthModal() {
  const { lang } = useLanguage();
  const isBn = lang === 'bn';
  const {
    authModalOpen,
    authModalMode,
    setAuthModalMode,
    closeAuthModal,
    setAuthenticatedSession,
    authFetch,
  } = useAuth();

  // Sign-Up fields
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = useState('');
  const [showSignupPass, setShowSignupPass] = useState(false);

  // Sign-In fields
  const [signinMethod, setSigninMethod] = useState<SignInMethod>('password');
  const [signinEmail, setSigninEmail] = useState('');
  const [signinPassword, setSigninPassword] = useState('');
  const [showSigninPass, setShowSigninPass] = useState(false);
  const [signinRequireOtp, setSigninRequireOtp] = useState(false);

  // OTP Step state (shared for signup & signin)
  const [otpStepActive, setOtpStepActive] = useState(false);
  const [otpPurpose, setOtpPurpose] = useState<'signup' | 'signin'>('signup');
  const [otpTargetEmail, setOtpTargetEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [previewOtpHint, setPreviewOtpHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!authModalOpen) {
      setErrorMsg(null);
      setOtpStepActive(false);
      setOtpDigits(['', '', '', '', '', '']);
      setPreviewOtpHint(null);
    }
  }, [authModalOpen]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const id = window.setInterval(() => {
      setCooldownSec((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownSec]);

  useEffect(() => {
    if (otpStepActive) {
      window.setTimeout(() => digitRefs.current[0]?.focus(), 60);
    }
  }, [otpStepActive]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  const switchMode = (nextMode: AuthModalMode) => {
    setAuthModalMode(nextMode);
    setOtpStepActive(false);
    setOtpDigits(['', '', '', '', '', '']);
    setPreviewOtpHint(null);
    setErrorMsg(null);
  };

  const handleDigitChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[idx] = '';
        return next;
      });
      return;
    }
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      setOtpDigits((prev) => {
        const next = [...prev];
        chars.forEach((ch, offset) => {
          if (idx + offset < 6) next[idx + offset] = ch;
        });
        return next;
      });
      const focusIdx = Math.min(5, idx + chars.length);
      digitRefs.current[focusIdx]?.focus();
      return;
    }
    setOtpDigits((prev) => {
      const next = [...prev];
      next[idx] = clean;
      return next;
    });
    if (idx < 5) {
      digitRefs.current[idx + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (idx: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      digitRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      digitRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 5) {
      digitRefs.current[idx + 1]?.focus();
    }
  };

  const handleDigitPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length > 0) {
      e.preventDefault();
      const next = Array.from({ length: 6 }, (_, i) => pasted[i] ?? '');
      setOtpDigits(next);
      digitRefs.current[Math.min(5, pasted.length - 1)]?.focus();
    }
  };

  const fillPreviewOtp = (code: string) => {
    const chars = code.replace(/\D/g, '').slice(0, 6).split('');
    if (chars.length === 6) {
      setOtpDigits(chars);
      digitRefs.current[5]?.focus();
    }
  };

  // 1. Request Signup OTP
  const handleSignupRequestOtp = async (e?: FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);

    if (signupName.trim().length < 2) {
      setErrorMsg(isBn ? 'অন্তত ২ অক্ষরের পূর্ণ নাম লিখুন।' : 'Please enter your full name (at least 2 characters).');
      return;
    }
    if (!signupEmail.trim() || !signupEmail.includes('@')) {
      setErrorMsg(isBn ? 'সঠিক ইমেইল ঠিকানা লিখুন।' : 'Please enter a valid email address.');
      return;
    }
    if (signupPassword.length < 8) {
      setErrorMsg(isBn ? 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।' : 'Password must be at least 8 characters long.');
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      setErrorMsg(isBn ? 'পাসওয়ার্ড দুটি মিলছে না।' : 'Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await authFetch('/api/auth/signup/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: signupName.trim(),
          email: signupEmail.trim(),
          password: signupPassword,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || (isBn ? 'OTP পাঠানো যায়নি।' : 'Failed to send verification OTP.'));
      }
      setOtpPurpose('signup');
      setOtpTargetEmail(data.email || signupEmail.trim().toLowerCase());
      setOtpDigits(['', '', '', '', '', '']);
      setOtpStepActive(true);
      setCooldownSec(25);
      setPreviewOtpHint(data.previewMode && data.previewOtp ? String(data.previewOtp) : null);
      toast.success(
        isBn
          ? `আপনার ইমেইলে ৬ সংখ্যার OTP পাঠানো হয়েছে`
          : `6-digit verification OTP sent to ${data.email}`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send OTP');
    } finally {
      setBusy(false);
    }
  };

  // 2. Sign In (Password or Request OTP)
  const handleSignInSubmit = async (e?: FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);

    if (!signinEmail.trim() || !signinEmail.includes('@')) {
      setErrorMsg(isBn ? 'সঠিক ইমেইল ঠিকানা লিখুন।' : 'Please enter a valid email address.');
      return;
    }

    setBusy(true);
    try {
      if (signinMethod === 'password') {
        if (!signinPassword) {
          throw new Error(isBn ? 'পাসওয়ার্ড দিন।' : 'Please enter your password.');
        }
        const res = await authFetch('/api/auth/signin/password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: signinEmail.trim(),
            password: signinPassword,
            requireOtp: signinRequireOtp,
            language: lang,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || (isBn ? 'সাইন ইন ব্যর্থ হয়েছে।' : 'Sign in failed.'));
        }
        if (data.otpRequired) {
          setOtpPurpose('signin');
          setOtpTargetEmail(data.email || signinEmail.trim().toLowerCase());
          setOtpDigits(['', '', '', '', '', '']);
          setOtpStepActive(true);
          setCooldownSec(25);
          setPreviewOtpHint(data.previewMode && data.previewOtp ? String(data.previewOtp) : null);
          toast.success(
            isBn ? 'ইমেইলে ৬ সংখ্যার সাইন ইন OTP পাঠানো হয়েছে' : '2-step verification OTP sent',
          );
          return;
        }
        if (data.user && data.sessionToken) {
          setAuthenticatedSession(data.user as AuthUser, data.sessionToken as string);
          toast.success(isBn ? `স্বাগতম, ${data.user.name}` : `Signed in as ${data.user.name}`);
          closeAuthModal();
        }
      } else {
        const res = await authFetch('/api/auth/signin/request-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: signinEmail.trim(),
            language: lang,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || (isBn ? 'OTP পাঠানো যায়নি।' : 'Failed to send sign-in OTP.'));
        }
        setOtpPurpose('signin');
        setOtpTargetEmail(data.email || signinEmail.trim().toLowerCase());
        setOtpDigits(['', '', '', '', '', '']);
        setOtpStepActive(true);
        setCooldownSec(25);
        setPreviewOtpHint(data.previewMode && data.previewOtp ? String(data.previewOtp) : null);
        toast.success(
          isBn ? 'ইমেইলে ৬ সংখ্যার লগইন OTP পাঠানো হয়েছে' : `Sign-in OTP sent to ${data.email}`,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Sign in error');
    } finally {
      setBusy(false);
    }
  };

  // 3. Verify 6-digit OTP (for either Signup or Sign-In)
  const handleVerifyOtp = async (e?: FormEvent) => {
    e?.preventDefault();
    setErrorMsg(null);
    const code = otpDigits.join('');
    if (!/^\d{6}$/.test(code)) {
      setErrorMsg(isBn ? 'সম্পূর্ণ ৬ সংখ্যার OTP কোড লিখুন।' : 'Enter the complete 6-digit OTP code.');
      return;
    }

    setBusy(true);
    try {
      const endpoint =
        otpPurpose === 'signup' ? '/api/auth/signup/verify-otp' : '/api/auth/signin/verify-otp';
      const res = await authFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: otpTargetEmail,
          otp: code,
          language: lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || (isBn ? 'OTP যাচাই ব্যর্থ হয়েছে।' : 'OTP verification failed.'));
      }
      if (data.user && data.sessionToken) {
        setAuthenticatedSession(data.user as AuthUser, data.sessionToken as string);
        toast.success(
          otpPurpose === 'signup'
            ? isBn
              ? `অ্যাকাউন্ট তৈরি ও যাচাই সম্পন্ন, ${data.user.name}!`
              : `Account created & verified, ${data.user.name}!`
            : isBn
              ? `স্বাগতম, ${data.user.name}!`
              : `Welcome back, ${data.user.name}!`,
        );
        closeAuthModal();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleResendOtp = async () => {
    if (cooldownSec > 0 || busy) return;
    if (otpPurpose === 'signup') {
      await handleSignupRequestOtp();
    } else {
      setBusy(true);
      setErrorMsg(null);
      try {
        const res = await authFetch('/api/auth/signin/request-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: otpTargetEmail, language: lang }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to resend OTP');
        setCooldownSec(25);
        setPreviewOtpHint(data.previewMode && data.previewOtp ? String(data.previewOtp) : null);
        toast.success(isBn ? 'নতুন OTP কোড পাঠানো হয়েছে' : 'New OTP sent');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to resend OTP');
      } finally {
        setBusy(false);
      }
    }
  };

  return (
    <AnimatePresence>
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={isBn ? 'অ্যাকাউন্ট সাইন ইন ও সাইন আপ' : 'Account Sign In & Sign Up'}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={closeAuthModal}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden my-auto"
          >
            {/* Header */}
            <div className="px-5 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-teal-700 uppercase tracking-wider">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isBn ? 'ইমেইল ও OTP সুরক্ষিত অ্যাকাউন্ট' : 'Email + OTP Verified Account'}</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                  {otpStepActive
                    ? isBn
                      ? '৬ সংখ্যার OTP যাচাই করুন'
                      : 'Verify 6-Digit Email OTP'
                    : authModalMode === 'signup'
                      ? isBn
                        ? 'নতুন অ্যাকাউন্ট তৈরি করুন'
                        : 'Create Your Account'
                      : isBn
                        ? 'অ্যাকাউন্টে সাইন ইন করুন'
                        : 'Sign In to Your Workspace'}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeAuthModal}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Sign In / Sign Up Tab Switcher */}
              {!otpStepActive && (
                <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      authModalMode === 'signin'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5 text-teal-700" />
                    <span>{isBn ? 'সাইন ইন' : 'Sign In'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                      authModalMode === 'signup'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5 text-teal-700" />
                    <span>{isBn ? 'সাইন আপ (নতুন)' : 'Create Account'}</span>
                  </button>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 font-medium">
                  {errorMsg}
                </div>
              )}

              {/* OTP Verification Step */}
              {otpStepActive ? (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                    <p className="text-xs text-slate-600">
                      {isBn
                        ? 'নিচের ইমেইলে পাঠানো ৬ সংখ্যার OTP কোডটি লিখুন:'
                        : 'Enter the 6-digit verification code sent to:'}
                    </p>
                    <p className="text-xs font-semibold text-slate-900 font-mono break-all">
                      {otpTargetEmail}
                    </p>
                  </div>

                  {previewOtpHint && (
                    <div className="rounded-xl border border-teal-200 bg-teal-50/90 px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div className="text-xs text-teal-950">
                        <span className="font-semibold">
                          {isBn ? 'প্রিভিউ OTP কোড:' : 'Preview OTP Code:'}{' '}
                        </span>
                        <span className="font-mono font-bold tracking-widest text-sm text-teal-800">
                          {previewOtpHint}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => fillPreviewOtp(previewOtpHint)}
                        className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
                      >
                        {isBn ? 'কোড বসান' : 'Auto-fill'}
                      </button>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      {isBn ? '৬ সংখ্যার OTP কোড *' : '6-Digit Verification Code *'}
                    </label>
                    <div className="grid grid-cols-6 gap-2">
                      {otpDigits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            digitRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                          maxLength={6}
                          value={digit}
                          onChange={(e) => handleDigitChange(idx, e.target.value)}
                          onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                          onPaste={handleDigitPaste}
                          aria-label={`OTP digit ${idx + 1}`}
                          className="h-12 w-full text-center font-mono text-lg font-bold bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600 transition-all tabular-nums"
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setOtpStepActive(false);
                        setErrorMsg(null);
                      }}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{isBn ? 'পিছনে যান' : 'Edit details'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={cooldownSec > 0 || busy}
                      onClick={handleResendOtp}
                      className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:text-teal-800 disabled:text-slate-400"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                      <span>
                        {cooldownSec > 0
                          ? isBn
                            ? `পুনরায় পাঠান (${cooldownSec}s)`
                            : `Resend in ${cooldownSec}s`
                          : isBn
                            ? 'পুনরায় OTP পাঠান'
                            : 'Resend OTP'}
                      </span>
                    </button>
                  </div>

                  <Button
                    type="submit"
                    disabled={busy || otpDigits.join('').length !== 6}
                    className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {busy
                        ? isBn
                          ? 'যাচাই হচ্ছে...'
                          : 'Verifying...'
                        : otpPurpose === 'signup'
                          ? isBn
                            ? 'OTP যাচাই ও অ্যাকাউন্ট তৈরি করুন'
                            : 'Verify OTP & Create Account'
                          : isBn
                            ? 'OTP যাচাই ও সাইন ইন করুন'
                            : 'Verify OTP & Sign In'}
                    </span>
                  </Button>
                </form>
              ) : authModalMode === 'signup' ? (
                /* Create Account Form (Name + Email + Password -> Email OTP) */
                <form onSubmit={handleSignupRequestOtp} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      {isBn ? 'পূর্ণ নাম *' : 'Full Name *'}
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        autoComplete="name"
                        value={signupName}
                        onChange={(e) => setSignupName(e.target.value)}
                        placeholder={isBn ? 'যেমন: মো. রাফি উল ইসলাম' : 'e.g., Alex Rahman'}
                        className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      {isBn ? 'ইমেইল ঠিকানা *' : 'Email Address *'}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      {isBn ? 'পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর) *' : 'Password (min. 8 characters) *'}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showSignupPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        placeholder={isBn ? 'শক্তিশালী পাসওয়ার্ড লিখুন' : 'Create a strong password'}
                        className="w-full h-10 pl-9 pr-9 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignupPass((v) => !v)}
                        aria-label={showSignupPass ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showSignupPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      {isBn ? 'পাসওয়ার্ড নিশ্চিত করুন *' : 'Confirm Password *'}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showSignupPass ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={signupConfirmPassword}
                        onChange={(e) => setSignupConfirmPassword(e.target.value)}
                        placeholder={isBn ? 'পুনরায় পাসওয়ার্ড লিখুন' : 'Re-enter your password'}
                        className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {isBn
                      ? 'পরবর্তী ধাপে আপনার ইমেইলে ৬ সংখ্যার একটি OTP কোড পাঠানো হবে। OTP যাচাইয়ের পর অ্যাকাউন্ট তৈরি হবে।'
                      : 'We will send a 6-digit OTP code to verify your email before activating your account.'}
                  </p>

                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                  >
                    <Mail className="w-4 h-4" />
                    <span>
                      {busy
                        ? isBn
                          ? 'OTP পাঠানো হচ্ছে...'
                          : 'Sending Verification OTP...'
                        : isBn
                          ? 'ইমেইলে OTP পাঠান'
                          : 'Send Verification OTP'}
                    </span>
                  </Button>
                </form>
              ) : (
                /* Sign In Form (Email + Password or Email + OTP) */
                <form onSubmit={handleSignInSubmit} className="space-y-3.5">
                  <div className="flex items-center gap-1.5 p-1 bg-slate-50 border border-slate-200 rounded-xl text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setSigninMethod('password');
                        setErrorMsg(null);
                      }}
                      className={`flex-1 py-1.5 px-2.5 rounded-lg font-semibold transition-colors ${
                        signinMethod === 'password'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {isBn ? 'ইমেইল + পাসওয়ার্ড' : 'Email + Password'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSigninMethod('otp');
                        setErrorMsg(null);
                      }}
                      className={`flex-1 py-1.5 px-2.5 rounded-lg font-semibold transition-colors ${
                        signinMethod === 'otp'
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {isBn ? 'ইমেইল + OTP কোড' : 'Email + OTP Code'}
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      {isBn ? 'ইমেইল ঠিকানা *' : 'Email Address *'}
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={signinEmail}
                        onChange={(e) => setSigninEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full h-10 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                      />
                    </div>
                  </div>

                  {signinMethod === 'password' && (
                    <>
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-slate-700">
                          {isBn ? 'পাসওয়ার্ড *' : 'Password *'}
                        </label>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type={showSigninPass ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={signinPassword}
                            onChange={(e) => setSigninPassword(e.target.value)}
                            placeholder={isBn ? 'আপনার পাসওয়ার্ড লিখুন' : 'Enter your password'}
                            className="w-full h-10 pl-9 pr-9 text-xs bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:border-teal-600"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSigninPass((v) => !v)}
                            aria-label={showSigninPass ? 'Hide password' : 'Show password'}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                          >
                            {showSigninPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={signinRequireOtp}
                          onChange={(e) => setSigninRequireOtp(e.target.checked)}
                          className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                        />
                        <span>
                          {isBn
                            ? 'লগইনে অতিরিক্ত ইমেইল OTP যাচাই চালু রাখুন (২-ধাপ)'
                            : 'Verify login with 6-digit Email OTP (2-Step)'}
                        </span>
                      </label>
                    </>
                  )}

                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full h-11 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                  >
                    {signinMethod === 'password' && !signinRequireOtp ? (
                      <KeyRound className="w-4 h-4" />
                    ) : (
                      <Mail className="w-4 h-4" />
                    )}
                    <span>
                      {busy
                        ? isBn
                          ? 'প্রক্রিয়া চলছে...'
                          : 'Processing...'
                        : signinMethod === 'password'
                          ? signinRequireOtp
                            ? isBn
                              ? 'পাসওয়ার্ড যাচাই ও OTP পাঠান'
                              : 'Continue to Email OTP'
                            : isBn
                              ? 'সাইন ইন করুন'
                              : 'Sign In'
                          : isBn
                            ? 'ইমেইলে লগইন OTP পাঠান'
                            : 'Send Sign-In OTP'}
                    </span>
                  </Button>
                </form>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
