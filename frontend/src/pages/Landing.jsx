import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  Check,
  ClipboardCheck,
  FileSpreadsheet,
  HeartPulse,
  Loader2,
  Lock,
  Rocket,
  Users,
  BarChart3,
  Zap,
} from 'lucide-react';
import api from '../api/axios';
import { useAuthStore } from '../store/authStore';

const FEATURES = [
  {
    Icon: Users,
    title: 'Client Management',
    desc: 'Profiles, care plans & visit history',
    tone: 'bg-violet-100 text-violet-600',
  },
  {
    Icon: CalendarDays,
    title: 'Staff Scheduling',
    desc: 'Rotas, shifts & attendance',
    tone: 'bg-sky-100 text-sky-600',
  },
  {
    Icon: FileSpreadsheet,
    title: 'Payroll & Invoicing',
    desc: 'Payslips, P invoices & reports',
    tone: 'bg-emerald-100 text-emerald-600',
  },
  {
    Icon: ClipboardCheck,
    title: 'Compliance Tracking',
    desc: 'CQC-ready docs & audit trails',
    tone: 'bg-amber-100 text-amber-600',
  },
  {
    Icon: BarChart3,
    title: 'Real-time Reports',
    desc: 'Live visits, staff & finance',
    tone: 'bg-rose-100 text-rose-600',
  },
  {
    Icon: Lock,
    title: 'Secure & GDPR Ready',
    desc: 'Roles, encryption & audit log',
    tone: 'bg-indigo-100 text-indigo-600',
  },
];

const COUNTRIES = [
  'United Kingdom',
  'United States',
  'Canada',
  'Australia',
  'Pakistan',
  'India',
  'United Arab Emirates',
  'Saudi Arabia',
  'Nigeria',
  'South Africa',
  'Germany',
  'France',
  'Netherlands',
  'Ireland',
  'New Zealand',
  'Bangladesh',
  'Sri Lanka',
  'Kenya',
  'Ghana',
  'Other',
];

const JOB_TITLES = [
  'Registered Manager',
  'Care Manager',
  'Owner',
  'Director',
  'Manager',
  'Deputy Manager',
  'HR Manager',
  'Payroll Manager',
  'Coordinator',
  'Other',
];

const COUNTRY_CODES = [
  { code: '+44', country: 'UK', flag: '🇬🇧', minDigits: 10, maxDigits: 10, placeholder: '7700 900000' },
  { code: '+1', country: 'US', flag: '🇺🇸', minDigits: 10, maxDigits: 10, placeholder: '202 555 0123' },
  { code: '+1', country: 'CA', flag: '🇨🇦', minDigits: 10, maxDigits: 10, placeholder: '416 555 0123' },
  { code: '+61', country: 'AU', flag: '🇦🇺', minDigits: 9, maxDigits: 9, placeholder: '412 345 678' },
  { code: '+92', country: 'PK', flag: '🇵🇰', minDigits: 10, maxDigits: 10, placeholder: '300 1234567' },
  { code: '+91', country: 'IN', flag: '🇮🇳', minDigits: 10, maxDigits: 10, placeholder: '98765 43210' },
  { code: '+971', country: 'UAE', flag: '🇦🇪', minDigits: 9, maxDigits: 9, placeholder: '50 123 4567' },
  { code: '+966', country: 'SA', flag: '🇸🇦', minDigits: 9, maxDigits: 9, placeholder: '50 123 4567' },
  { code: '+234', country: 'NG', flag: '🇳🇬', minDigits: 10, maxDigits: 10, placeholder: '801 234 5678' },
  { code: '+27', country: 'ZA', flag: '🇿🇦', minDigits: 9, maxDigits: 9, placeholder: '82 123 4567' },
  { code: '+49', country: 'DE', flag: '🇩🇪', minDigits: 10, maxDigits: 11, placeholder: '1512 3456789' },
  { code: '+33', country: 'FR', flag: '🇫🇷', minDigits: 9, maxDigits: 9, placeholder: '6 12 34 56 78' },
  { code: '+353', country: 'IE', flag: '🇮🇪', minDigits: 9, maxDigits: 9, placeholder: '85 123 4567' },
  { code: '+64', country: 'NZ', flag: '🇳🇿', minDigits: 8, maxDigits: 10, placeholder: '21 123 4567' },
  { code: '+880', country: 'BD', flag: '🇧🇩', minDigits: 10, maxDigits: 10, placeholder: '1712 345678' },
  { code: '+31', country: 'NL', flag: '🇳🇱', minDigits: 9, maxDigits: 9, placeholder: '6 12345678' },
  { code: '+94', country: 'LK', flag: '🇱🇰', minDigits: 9, maxDigits: 9, placeholder: '71 234 5678' },
  { code: '+254', country: 'KE', flag: '🇰🇪', minDigits: 9, maxDigits: 9, placeholder: '712 345678' },
  { code: '+233', country: 'GH', flag: '🇬🇭', minDigits: 9, maxDigits: 9, placeholder: '24 123 4567' },
];

const COUNTRY_NAME_TO_PHONE = {
  'United Kingdom': 'UK',
  'United States': 'US',
  Canada: 'CA',
  Australia: 'AU',
  Pakistan: 'PK',
  India: 'IN',
  'United Arab Emirates': 'UAE',
  'Saudi Arabia': 'SA',
  Nigeria: 'NG',
  'South Africa': 'ZA',
  Germany: 'DE',
  France: 'FR',
  Netherlands: 'NL',
  Ireland: 'IE',
  'New Zealand': 'NZ',
  Bangladesh: 'BD',
  'Sri Lanka': 'LK',
  Kenya: 'KE',
  Ghana: 'GH',
};

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm transition focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/25';

const EMPTY = {
  first_name: '',
  last_name: '',
  company: '',
  job_title: '',
  country: 'United Kingdom',
  email: '',
  phone: '',
  message: '',
};

export default function Landing() {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(EMPTY);
  const [phoneCountry, setPhoneCountry] = useState('UK');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
      return;
    }
    try {
      const saved = localStorage.getItem('cp_demo_email');
      if (saved) navigate('/login', { replace: true });
    } catch {
      /* ignore */
    }
  }, [isAuthenticated, navigate]);

  const dial = useMemo(
    () => COUNTRY_CODES.find((c) => c.country === phoneCountry) || COUNTRY_CODES[0],
    [phoneCountry]
  );

  useEffect(() => {
    setForm((f) => {
      const digits = f.phone.replace(/\D/g, '').slice(0, dial.maxDigits);
      return digits === f.phone ? f : { ...f, phone: digits };
    });
  }, [dial.maxDigits]);

  function setField(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
    if (key === 'country') {
      const mapped = COUNTRY_NAME_TO_PHONE[value];
      if (mapped) setPhoneCountry(mapped);
    }
  }

  function setPhone(value) {
    const digits = value.replace(/\D/g, '').slice(0, dial.maxDigits);
    setForm((f) => ({ ...f, phone: digits }));
    if (error) setError('');
  }

  function validateStep1() {
    if (!form.first_name.trim() || !form.last_name.trim()) {
      setError('First and last name are required.');
      return false;
    }
    if (!form.company.trim()) {
      setError('Organisation is required.');
      return false;
    }
    if (!form.job_title) {
      setError('Please select a job title.');
      return false;
    }
    if (!form.country) {
      setError('Please select a country.');
      return false;
    }
    setError('');
    return true;
  }

  function validateStep2() {
    const email = form.email.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid work email.');
      return false;
    }
    const digits = form.phone.replace(/\D/g, '');
    if (!digits || digits.length < dial.minDigits || digits.length > dial.maxDigits) {
      setError(
        `Phone should be ${dial.minDigits}${
          dial.minDigits !== dial.maxDigits ? `–${dial.maxDigits}` : ''
        } digits for ${dial.country}.`
      );
      return false;
    }
    setError('');
    return true;
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (step === 1) {
      if (validateStep1()) setStep(2);
      return;
    }
    if (!validateStep2()) return;

    setSubmitting(true);
    setError('');
    try {
      const name = `${form.first_name.trim()} ${form.last_name.trim()}`;
      const phone = `${dial.code}${form.phone.replace(/\D/g, '')}`;
      await api.post('/demo/register', {
        name,
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim().toLowerCase(),
        phone,
        company: form.company.trim(),
        job_title: form.job_title,
        country: form.country,
        message: form.message.trim() || undefined,
      });
      try {
        localStorage.setItem('cp_demo_email', form.email.trim().toLowerCase());
      } catch {
        /* ignore */
      }
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit demo request.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="h-dvh overflow-hidden bg-[#f8f7ff] text-slate-900">
      <div className="grid h-full lg:grid-cols-[1.15fr_0.85fr]">
        {/* Left — LMS-style marketing (desktop/laptop only) */}
        <section className="relative hidden h-full min-h-0 overflow-hidden px-8 py-6 lg:flex lg:flex-col lg:justify-center xl:px-14 xl:py-8">
          <div className="pointer-events-none absolute -left-20 top-10 h-64 w-64 rounded-full bg-violet-200/40 blur-3xl" />
          <div className="pointer-events-none absolute bottom-8 right-0 h-52 w-52 rounded-full bg-fuchsia-200/30 blur-3xl" />

          <div className="relative max-w-xl">
            <div className="mb-5 flex items-center gap-2.5 xl:mb-7">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#6A24D3] shadow-lg shadow-violet-500/30">
                <HeartPulse className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="text-[15px] font-bold tracking-tight text-slate-900">CarePulse</p>
                <p className="text-[11px] text-slate-500">by ZevIQ AI</p>
              </div>
            </div>

            <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1 text-[11px] font-semibold text-[#6A24D3] xl:mb-5">
              <Zap className="h-3 w-3" />
              Care Business Platform
            </div>

            <h1 className="text-[2rem] font-bold leading-[1.12] tracking-tight text-slate-900 xl:text-[2.55rem]">
              The smartest way to{' '}
              <span className="bg-gradient-to-r from-[#6A24D3] to-[#E11D8A] bg-clip-text text-transparent">
                manage care
              </span>
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500 xl:mt-3 xl:text-[15px]">
              Clients, rotas, payroll and private invoices in one secure portal.
            </p>

            <div className="mt-5 grid grid-cols-2 gap-2.5 xl:mt-7 xl:gap-3">
              {FEATURES.map(({ Icon, title, desc, tone }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-slate-100 bg-white p-3 shadow-[0_8px_24px_-12px_rgba(106,36,211,0.18)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-12px_rgba(106,36,211,0.28)] xl:p-3.5"
                >
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${tone}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-slate-900">{title}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{desc}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Right — purple panel + white form card */}
        <section
          className="relative flex h-full items-center justify-center overflow-y-auto px-4 py-6 sm:px-6 lg:overflow-hidden lg:px-8"
          style={{
            background:
              'radial-gradient(circle at 18% 22%, rgba(255,255,255,0.16) 0%, transparent 42%), radial-gradient(circle at 88% 78%, rgba(0,0,0,0.12) 0%, transparent 45%), #6A24D3',
          }}
        >
          <div className="pointer-events-none absolute -left-16 top-10 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
          <div className="pointer-events-none absolute -right-10 bottom-6 h-64 w-64 rounded-full bg-[#4c1d95]/35 blur-2xl" />

          <div className="relative w-full max-w-[24rem]">
            <div className="rounded-[1.35rem] bg-white p-5 shadow-[0_25px_50px_-20px_rgba(0,0,0,0.35)] sm:p-6">
              {done ? (
                <div className="text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#6A24D3]">
                    <Check className="h-6 w-6 text-white" />
                  </div>
                  <h2 className="mt-4 text-xl font-bold text-slate-900">Check your email</h2>
                  <p className="mt-2 text-sm text-slate-500">
                    We received your demo request. Login credentials arrive within 24 hours.
                  </p>
                  <Link
                    to="/login"
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6A24D3] px-4 py-3 text-sm font-semibold text-white hover:bg-[#5b1fb8]"
                  >
                    Continue to Sign In
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ) : (
                <>
                  <div className="mb-4 text-center">
                    <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#6A24D3] shadow-md shadow-violet-500/30">
                      <Rocket className="h-5 w-5 text-white" />
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">Book a CarePulse demo</h2>
                    <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                      Step {step} of 2 · 3-day full access after approval
                    </p>
                    <div className="mt-3 flex justify-center gap-1.5">
                      <span
                        className={`h-1.5 w-7 rounded-full ${
                          step === 1 ? 'bg-[#6A24D3]' : 'bg-violet-200'
                        }`}
                      />
                      <span
                        className={`h-1.5 w-7 rounded-full ${
                          step === 2 ? 'bg-[#6A24D3]' : 'bg-slate-200'
                        }`}
                      />
                    </div>
                  </div>

                  <form onSubmit={onSubmit} className="space-y-2.5" noValidate>
                    {step === 1 ? (
                      <>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-600">
                              First Name *
                            </label>
                            <input
                              className={inputClass}
                              value={form.first_name}
                              onChange={(e) => setField('first_name', e.target.value)}
                              autoComplete="given-name"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-slate-600">
                              Last Name *
                            </label>
                            <input
                              className={inputClass}
                              value={form.last_name}
                              onChange={(e) => setField('last_name', e.target.value)}
                              autoComplete="family-name"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-600">
                            Organisation *
                          </label>
                          <input
                            className={inputClass}
                            value={form.company}
                            onChange={(e) => setField('company', e.target.value)}
                            autoComplete="organization"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-600">
                            Job Title *
                          </label>
                          <select
                            className={inputClass}
                            value={form.job_title}
                            onChange={(e) => setField('job_title', e.target.value)}
                          >
                            <option value="">Select…</option>
                            {JOB_TITLES.map((j) => (
                              <option key={j} value={j}>
                                {j}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-600">
                            Country *
                          </label>
                          <select
                            className={inputClass}
                            value={form.country}
                            onChange={(e) => setField('country', e.target.value)}
                          >
                            {COUNTRIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-600">
                            Work Email *
                          </label>
                          <input
                            type="email"
                            className={inputClass}
                            value={form.email}
                            onChange={(e) => setField('email', e.target.value)}
                            autoComplete="email"
                            placeholder="you@careorg.co.uk"
                          />
                          <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
                            Demo credentials will be sent to this email. Please use your original work
                            email.
                          </p>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-600">
                            Phone *
                          </label>
                          <div className="flex gap-2">
                            <select
                              className={`${inputClass} max-w-[7.75rem] shrink-0`}
                              value={phoneCountry}
                              onChange={(e) => setPhoneCountry(e.target.value)}
                            >
                              {COUNTRY_CODES.map((c) => (
                                <option key={`${c.country}-${c.code}`} value={c.country}>
                                  {c.flag} {c.code}
                                </option>
                              ))}
                            </select>
                            <input
                              className={inputClass}
                              value={form.phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder={dial.placeholder}
                              inputMode="numeric"
                              pattern="[0-9]*"
                              maxLength={dial.maxDigits}
                              autoComplete="tel-national"
                            />
                          </div>
                          <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
                            Enter {dial.minDigits}
                            {dial.minDigits !== dial.maxDigits ? `–${dial.maxDigits}` : ''} digits for{' '}
                            {dial.country} (no country code).
                            {form.phone ? ` ${form.phone.length}/${dial.maxDigits}` : ''}
                          </p>
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-600">
                            Message (optional)
                          </label>
                          <textarea
                            rows={2}
                            className={inputClass}
                            value={form.message}
                            onChange={(e) => setField('message', e.target.value)}
                            placeholder="Tell us about your care organisation…"
                          />
                        </div>
                      </>
                    )}

                    {error && (
                      <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                        {error}
                      </div>
                    )}

                    <div className="flex gap-2 pt-1">
                      {step === 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            setError('');
                            setStep(1);
                          }}
                          className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Back
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#6A24D3] px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-violet-600/30 hover:bg-[#5b1fb8] disabled:opacity-60"
                      >
                        {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                        {step === 1
                          ? 'Continue'
                          : submitting
                            ? 'Submitting…'
                            : 'Request Demo Access'}
                        {!submitting && <ArrowRight className="h-4 w-4" />}
                      </button>
                    </div>
                  </form>

                  <p className="mt-4 text-center text-xs text-slate-500 sm:text-sm">
                    Already have access?{' '}
                    <Link to="/login" className="font-semibold text-[#6A24D3] hover:text-[#5b1fb8]">
                      Sign In
                    </Link>
                  </p>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
