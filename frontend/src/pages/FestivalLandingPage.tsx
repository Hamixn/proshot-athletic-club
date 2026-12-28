import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles,
  Phone,
  MapPin,
  ArrowRight,
  ArrowUpLeft,
  Gift,
  Plane,
  Dumbbell,
  Coffee,
  CalendarPlus,
  Ticket,
  Clock,
  CheckCircle2,
  Info,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
} from 'lucide-react';
import { SHIRAZ_BRANCHES } from '../data/branches';
import {
  BranchSlug,
  ServiceTier,
  SERVICE_TIERS,
  PROSHOT_FESTIVAL_CONFIG,
  computePriceCell,
  getBranchPricingMatrix,
  getMatrixTiers,
  formatToman,
} from '../data/plans';
import { BrandLogo, resolveAssetPath } from '../components/ui/BrandLogo';
import { BranchReceptionModal } from '../components/landing/BranchReceptionModal';
import { InteractivePricingExplorer } from '../components/pricing/InteractivePricingExplorer';
import { toPersianDigits } from '../lib/jalali';

interface FestivalLandingPageProps {
  initialBranchSlug?: string;
  onBackToSite: () => void;
  onGoRegister?: (branchSlug: BranchSlug) => void;
}

interface CountdownState {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  ended: boolean;
}

function computeCountdown(deadlineIso: string): CountdownState {
  const diff = new Date(deadlineIso).getTime() - Date.now();
  if (diff <= 0 || Number.isNaN(diff)) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, ended: true };
  }
  const totalSec = Math.floor(diff / 1000);
  return {
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
    ended: false,
  };
}

const FAQ_ITEMS = [
  {
    q: 'آیا اعضای فعلی باشگاه هم می‌توانند در جشنواره تمدید کنند؟',
    a: 'بله؛ هم ثبت‌نام‌های جدید و هم تمدید اعضای فعلی (حتی اگر هنوز از اشتراک فعلی شما روز باقی مانده باشد) شامل ۲۰ روز تمرین اضافه، ۱,۰۰۰,۰۰۰ تومان شارژ کافه/رستوران و شانس قرعه‌کشی کیش می‌شود.',
  },
  {
    q: 'کدام دوره‌ها و جلسات شامل جشنواره یلدا هستند؟',
    a: 'صرفاً دوره‌های ۳ ماهه ۱۶ جلسه‌ای (۵۳ جلسه کل) و ۳ ماهه ۲۶ جلسه‌ای (۸۳ جلسه کل) مشمول هدایای قطعی و قرعه‌کشی جشنواره هستند.',
  },
  {
    q: 'کدام شعب پروشات در این جشنواره حضور دارند؟',
    a: '۴ شعبه پلاس بانوان (قدوسی شرقی / سلطانیه)، پلاس آقایان (قدوسی شرقی / سلطانیه)، ملاصدرا (جمالی) و خاکشناسی (بانوان). شعبه پریمیوم (سروناز) مشمول این جشنواره نیست.',
  },
  {
    q: 'هدایای قطعی و شانس قرعه‌کشی چطور و چه زمانی فعال می‌شوند؟',
    a: `بلافاصله پس از ثبت‌نام یا تمدید در بازه ${PROSHOT_FESTIVAL_CONFIG.dateWindowLabel}، ۲۰ روز تمرین اضافه و ۱,۰۰۰,۰۰۰ تومان شارژ کافه/رستوران روی حساب شما ثبت می‌شود و نام شما به‌صورت خودکار وارد قرعه‌کشی رسمی جشنواره می‌گردد.`,
  },
];

export const FestivalLandingPage: React.FC<FestivalLandingPageProps> = ({
  initialBranchSlug,
  onBackToSite,
  onGoRegister,
}) => {
  const eligibleBranches = SHIRAZ_BRANCHES.filter((b) =>
    PROSHOT_FESTIVAL_CONFIG.eligibleBranches.includes(b.slug)
  );

  const defaultSlug: BranchSlug =
    initialBranchSlug &&
    PROSHOT_FESTIVAL_CONFIG.eligibleBranches.includes(initialBranchSlug as BranchSlug)
      ? (initialBranchSlug as BranchSlug)
      : 'plus-women';

  const [selectedSlug, setSelectedSlug] = useState<BranchSlug>(defaultSlug);
  const [selectedTier, setSelectedTier] = useState<ServiceTier>('public');
  const [showFullPricing, setShowFullPricing] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [isReceptionOpen, setIsReceptionOpen] = useState(false);
  const closeReception = useCallback(() => setIsReceptionOpen(false), []);
  const [countdown, setCountdown] = useState<CountdownState>(() =>
    computeCountdown(PROSHOT_FESTIVAL_CONFIG.deadlineIso)
  );

  useEffect(() => {
    const id = setInterval(() => {
      setCountdown(computeCountdown(PROSHOT_FESTIVAL_CONFIG.deadlineIso));
    }, 1000);
    const refresh = () => setCountdown(computeCountdown(PROSHOT_FESTIVAL_CONFIG.deadlineIso));
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const selectedBranch =
    eligibleBranches.find((b) => b.slug === selectedSlug) || eligibleBranches[0];
  const matrix = getBranchPricingMatrix(selectedSlug);
  const hasMatrix = Boolean(matrix);
  const availableTiers = matrix ? getMatrixTiers(matrix) : SERVICE_TIERS;
  const effectiveTier: ServiceTier = availableTiers.some((t) => t.id === selectedTier)
    ? selectedTier
    : availableTiers[0].id;
  const activeTierMeta = availableTiers.find((t) => t.id === effectiveTier) || availableTiers[0];

  const festivalCells = PROSHOT_FESTIVAL_CONFIG.eligibleSessions.map((sessions) => {
    const cell = computePriceCell(selectedSlug, effectiveTier, sessions, 3);
    const bonusSessions = cell ? cell.bonusSessions : (matrix?.hasBonusSessions === false ? 0 : 5);
    return {
      sessions,
      baseSessions: sessions * 3,
      bonusSessions,
      totalSessions: cell ? cell.totalSessions : sessions * 3 + bonusSessions,
      cell,
    };
  });

  const scrollToOffer = () => {
    const el = document.getElementById('festival-packages');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (countdown.ended) {
    return (
      <div className="min-h-screen bg-[#070708] text-[#F2EFE9] px-4 py-12 sm:py-20">
        <main className="max-w-xl mx-auto border border-[#C9A96A]/45 bg-[#0C0C0E] p-6 sm:p-10 space-y-6 rounded-[3px]">
          <BrandLogo variant="main" size="md" />
          <p className="text-xs font-bold text-[#C9A96A]">{PROSHOT_FESTIVAL_CONFIG.dateWindowLabel}</p>
          <h1 className="text-2xl sm:text-3xl font-black">جشنواره زمستانی پروشات به پایان رسید</h1>
          <p className="text-sm leading-relaxed text-[#F2EFE9]/80">
            از همراهی شما سپاسگزاریم. برای اطلاع از تعرفه‌های عادی و ثبت‌نام در شعب پروشات به سایت اصلی مراجعه کنید.
          </p>
          <button
            type="button"
            onClick={onBackToSite}
            className="min-h-[48px] px-5 py-3 bg-[#C9A96A] text-[#070708] font-black rounded-[2px] inline-flex items-center gap-2 cursor-pointer"
          >
            <span>مشاهده شعب و تعرفه‌های عضویت</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070708] text-[#F2EFE9] selection:bg-[#C9A96A] selection:text-[#070708] pb-24 md:pb-12">
      {/* Top Scarcity Strip */}
      <div className="bg-gradient-to-l from-[#6B1220] via-[#8F1D2C] to-[#6B1220] border-b border-[#C9A96A]/35 text-[#F2EFE9]">
        <div className="max-w-5xl mx-auto px-4 py-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] sm:text-xs font-extrabold text-center">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#F5D99B]" />
            <span>{PROSHOT_FESTIVAL_CONFIG.badge} · مهلت محدود {PROSHOT_FESTIVAL_CONFIG.dateWindowLabel}</span>
          </span>
          <span className="hidden sm:inline opacity-40">|</span>
          <span className="text-[#F5D99B]">{PROSHOT_FESTIVAL_CONFIG.drawDateLabel}</span>
        </div>
      </div>

      {/* Sticky Header */}
      <header className="sticky top-0 z-40 bg-[#070708]/95 backdrop-blur-md border-b border-[#F2EFE9]/12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToSite}
            className="min-h-[44px] inline-flex items-center gap-2 text-xs font-extrabold text-[#F2EFE9] hover:text-[#C9A96A] transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>سایت اصلی</span>
          </button>

          <BrandLogo variant="main" size="sm" />

          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={isReceptionOpen}
            onClick={() => setIsReceptionOpen(true)}
            className="min-h-[42px] px-3.5 inline-flex items-center gap-1.5 bg-[#C9A96A] text-[#070708] text-xs font-black rounded-[2px] hover:bg-[#d8bb7f] transition-colors cursor-pointer"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>تماس فوری</span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 sm:pt-10 space-y-8 sm:space-y-12">
        {/* ============================================================
            STAGE 1: HIGH-IMPACT HERO + LIVE COUNTDOWN + INSTANT HOOK
            ============================================================ */}
        <section className="relative overflow-hidden border border-[#C9A96A]/45 bg-[#0C0C0E] rounded-[3px]">
          <div
            className="absolute inset-0 opacity-20 bg-cover bg-center pointer-events-none"
            style={{ backgroundImage: `url(${resolveAssetPath(selectedBranch.image)})` }}
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 15% 15%, rgba(143,29,44,0.34), transparent 55%), linear-gradient(135deg, rgba(7,7,8,0.97) 25%, rgba(12,12,14,0.84) 100%)',
            }}
          />

          <div className="relative z-10 p-5 sm:p-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#8F1D2C] border border-[#C9A96A]/45 text-[#F2EFE9] text-[11px] font-black rounded-[2px]">
                  <Sparkles className="w-3.5 h-3.5 text-[#F5D99B]" />
                  <span>{PROSHOT_FESTIVAL_CONFIG.badge}</span>
                </span>
                <span className="px-2.5 py-1 border border-[#C9A96A]/40 bg-[#C9A96A]/10 text-[11px] font-black text-[#C9A96A] rounded-[2px]">
                  ویژه ۳ ماهه ۱۶ و ۲۶ جلسه‌ای
                </span>
              </div>

              {/* Live Countdown */}
              {!countdown.ended && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-[#070708]/90 border border-[#F2EFE9]/15 rounded-[2px]">
                  <Clock className="w-3.5 h-3.5 text-[#C9A96A] shrink-0" />
                  <span className="text-[11px] text-[#8A857B]">زمان باقی‌مانده:</span>
                  <div className="flex items-center gap-1.5 font-mono text-xs font-black text-[#F5D99B]" dir="ltr">
                    <span>{toPersianDigits(countdown.days)}d</span>
                    <span className="opacity-40">:</span>
                    <span>{toPersianDigits(String(countdown.hours).padStart(2, '0'))}h</span>
                    <span className="opacity-40">:</span>
                    <span>{toPersianDigits(String(countdown.minutes).padStart(2, '0'))}m</span>
                    <span className="opacity-40">:</span>
                    <span>{toPersianDigits(String(countdown.seconds).padStart(2, '0'))}s</span>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 max-w-3xl">
              <h1 className="text-2xl sm:text-5xl font-black text-[#F2EFE9] leading-[1.28]">
                بلندترین شب سال،{' '}
                <span className="text-[#C9A96A]">پرقدرت‌ترین آغاز زمستان</span>
              </h1>
              <p className="text-sm sm:text-base text-[#F2EFE9]/90 leading-relaxed">
                با ثبت‌نام یا تمدید{' '}
                <strong className="text-[#F5D99B]">اشتراک ۳ ماهه (۱۶ یا ۲۶ جلسه‌ای)</strong> از{' '}
                <strong className="text-[#F2EFE9]">{PROSHOT_FESTIVAL_CONFIG.dateWindowLabel}</strong>، بدون قرعه‌کشی{' '}
                <strong className="text-emerald-300">۲۰ روز تمرین اضافه</strong> +{' '}
                <strong className="text-emerald-300">۱,۰۰۰,۰۰۰ تومان شارژ کافه/رستوران</strong> هدیه بگیرید و وارد{' '}
                <strong className="text-[#C9A96A]">قرعه‌کشی ۲ بلیط سفر کیش با هتل ۵ ستاره</strong> شوید.
              </p>
            </div>

            {/* Instant Dual Funnel CTA */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={scrollToOffer}
                className="min-h-[52px] px-6 py-3 bg-[#C9A96A] text-[#070708] text-sm font-black rounded-[2px] hover:bg-[#d8bb7f] transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shadow-lg shadow-[#C9A96A]/15"
              >
                <span>انتخاب شعبه و مشاهده تعرفه جشنواره</span>
                <ChevronDown className="w-4 h-4" />
              </button>

              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={isReceptionOpen}
                onClick={() => setIsReceptionOpen(true)}
                className="min-h-[52px] px-5 py-3 border border-[#F2EFE9]/25 bg-[#070708]/80 text-[#F2EFE9] text-xs sm:text-sm font-extrabold rounded-[2px] hover:border-[#C9A96A] hover:text-[#C9A96A] transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4 text-[#C9A96A]" />
                <span>مشاوره و رزرو تلفنی فوری</span>
              </button>
            </div>
          </div>
        </section>

        {/* ============================================================
            STAGE 2: GUARANTEED GIFTS (ZERO-RISK VALUE STACK)
            ============================================================ */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-emerald-400 block">
                بدون قرعه‌کشی — هدیه مستقیم برای همه
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#F2EFE9]">
                هدایای قطعی هر ثبت‌نام یا تمدید ۳ ماهه
              </h2>
            </div>
            <span className="text-xs font-bold text-[#C9A96A]">
              به علاوه ۱۰٪ تخفیف دوره ۳ ماهه + ۵ جلسه هدیه!
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {[
              {
                icon: CalendarPlus,
                badge: 'هدیه قطعی ۱',
                title: '۲۰ روز تمرین اضافه',
                desc: 'هدیه مستقیم روی اعتبار اشتراک شما — ۱۱۰ روز اعتبار به‌جای ۹۰ روز',
              },
              {
                icon: Coffee,
                badge: 'هدیه قطعی ۲',
                title: '۱,۰۰۰,۰۰۰ تومان شارژ کافه یا رستوران',
                desc: 'شارژ نقدی و قابل استفاده در کافه و رستوران سلامت مجموعه پروشات',
              },
              {
                icon: Ticket,
                badge: 'هدیه قطعی ۳',
                title: '۱ شانس قرعه‌کشی بزرگ',
                desc: 'ثبت خودکار برای قرعه‌کشی سفر کیش و اشتراک‌های رایگان',
              },
            ].map((gift) => {
              const Icon = gift.icon;
              return (
                <div
                  key={gift.title}
                  className="p-5 rounded-[3px] border border-emerald-500/30 bg-gradient-to-b from-[#111513] to-[#0B0B0D] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-10 h-10 rounded-[2px] bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-300">
                      <Icon className="w-5 h-5" />
                    </span>
                    <span className="px-2 py-0.5 text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 rounded-[2px]">
                      {gift.badge}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-[#F2EFE9]">{gift.title}</h3>
                  <p className="text-xs text-[#8A857B] leading-relaxed">{gift.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ============================================================
            STAGE 3: GRAND LOTTERY PRIZES (11 DEY 1405)
            ============================================================ */}
        <section className="p-5 sm:p-8 rounded-[3px] border border-[#C9A96A]/40 bg-gradient-to-br from-[#170C0E] via-[#0E0D0D] to-[#0C0C0E] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-[#F5D99B]">
                <Gift className="w-4 h-4 text-[#C9A96A]" />
                <span>{PROSHOT_FESTIVAL_CONFIG.drawDateLabel}</span>
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#F2EFE9]">
                جوایز بزرگ قرعه‌کشی جشنواره یلدا
              </h2>
            </div>
            <span className="px-3 py-1 bg-[#8F1D2C]/40 border border-[#8F1D2C] text-[11px] font-bold text-[#F2EFE9] rounded-[2px]">
              ۵ برنده خوش‌شانس
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1st Prize */}
            <div className="p-5 sm:p-6 rounded-[3px] border border-[#C9A96A] bg-[#12100C] flex items-start gap-4">
              <div className="w-12 h-12 rounded-[2px] bg-[#C9A96A] text-[#070708] flex items-center justify-center shrink-0">
                <Plane className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-black text-[#C9A96A] block">جایزه نفر اول</span>
                <h3 className="text-lg sm:text-xl font-black text-[#F2EFE9]">
                  ۲ بلیط سفر به کیش
                </h3>
                <p className="text-xs sm:text-sm text-[#F2EFE9]/80">
                  به همراه اقامت در <strong className="text-[#F5D99B]">هتل ۵ ستاره</strong>
                </p>
              </div>
            </div>

            {/* 2nd to 5th Prize */}
            <div className="p-5 sm:p-6 rounded-[3px] border border-[#F2EFE9]/18 bg-[#0C0C0E] flex items-start gap-4">
              <div className="w-12 h-12 rounded-[2px] bg-[#C9A96A]/15 border border-[#C9A96A]/45 text-[#C9A96A] flex items-center justify-center shrink-0">
                <Dumbbell className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-black text-[#C9A96A] block">
                  نفرات دوم تا پنجم (۴ برنده)
                </span>
                <h3 className="text-lg sm:text-xl font-black text-[#F2EFE9]">
                  ۲ ماه اشتراک رایگان باشگاه
                </h3>
                <p className="text-xs sm:text-sm text-[#8A857B]">
                  برای هر یک از ۴ برنده قرعه‌کشی جشنواره
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            STAGE 4: INTERACTIVE BRANCH + ELIGIBLE PACKAGE CONVERSION ENGINE
            ============================================================ */}
        <section id="festival-packages" className="scroll-mt-20 space-y-6">
          {/* Step 1: Branch Picker */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <span className="text-[11px] font-bold text-[#C9A96A] block">
                  گام ۱ از ۲ — انتخاب شعبه مشمول جشنواره
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-[#F2EFE9]">
                  در کدام شعبه تمرین می‌کنید؟
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8A857B]">
                <Info className="w-3.5 h-3.5 text-[#C9A96A]" />
                <span>شعبه پریمیوم (سروناز) مشمول این جشنواره نیست</span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {eligibleBranches.map((b) => {
                const active = b.slug === selectedSlug;
                const branchHasPrices = Boolean(getBranchPricingMatrix(b.slug));
                return (
                  <button
                    key={b.slug}
                    type="button"
                    onClick={() => setSelectedSlug(b.slug)}
                    className={`min-h-[70px] p-3.5 text-right rounded-[2px] border transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                      active
                        ? 'border-[#C9A96A] bg-[#C9A96A]/15 text-[#F2EFE9] ring-1 ring-[#C9A96A]/40'
                        : 'border-[#F2EFE9]/12 bg-[#0C0C0E] text-[#8A857B] hover:border-[#F2EFE9]/30 hover:text-[#F2EFE9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs sm:text-sm font-black text-[#F2EFE9]">
                        {b.shortName}
                      </span>
                      {branchHasPrices && (
                        <span className="px-1.5 py-0.5 text-[9px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 rounded-[2px]">
                          قیمت شفاف
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#C9A96A] font-bold">
                      {b.genderLabel} · {b.district}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Eligible 3-Month 16 & 26 Session Cards */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold text-[#C9A96A] block">
                  گام ۲ از ۲ — پکیج‌های مشمول جشنواره ({selectedBranch.shortName})
                </span>
                <h3 className="text-lg sm:text-xl font-black text-[#F2EFE9]">
                  فقط دوره‌های ۳ ماهه ۱۶ و ۲۶ جلسه‌ای
                </h3>
              </div>

              {hasMatrix && (
                <div className="inline-flex border border-[#F2EFE9]/15 bg-[#0C0C0E] rounded-[2px] p-1 gap-1">
                  {availableTiers.map((t) => {
                    const active = effectiveTier === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTier(t.id)}
                        className={`min-h-[40px] px-4 text-xs font-black rounded-[2px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#C9A96A] text-[#070708]'
                            : 'text-[#8A857B] hover:text-[#F2EFE9]'
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {hasMatrix && (
              <p className="text-xs text-[#8A857B]">
                سطح انتخاب‌شده: <strong className="text-[#F2EFE9]">{activeTierMeta.label}</strong> — {activeTierMeta.description}
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {festivalCells.map(({ sessions, baseSessions, bonusSessions, totalSessions, cell }) => {
                const isBestValue = sessions === 26;
                const totalCashValue = cell
                  ? cell.savingsToman + PROSHOT_FESTIVAL_CONFIG.cafeCreditToman
                  : PROSHOT_FESTIVAL_CONFIG.cafeCreditToman;

                return (
                  <div
                    key={sessions}
                    className={`p-5 sm:p-7 rounded-[3px] border flex flex-col justify-between space-y-5 relative ${
                      isBestValue
                        ? 'border-[#C9A96A] bg-gradient-to-b from-[#17140E] to-[#0B0B0D]'
                        : 'border-[#C9A96A]/45 bg-[#0D0C0B]'
                    }`}
                  >
                    <div className="space-y-4">
                      {/* Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#C9A96A] text-[#070708] text-[11px] font-black rounded-[2px]">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{isBestValue ? 'پرفروش‌ترین بسته جشنواره' : 'شامل جشنواره یلدا'}</span>
                        </span>
                        <span className="text-[11px] font-bold text-[#F5D99B]">
                          {bonusSessions > 0 ? '۱۱۰ روز اعتبار + ۵ جلسه هدیه' : '۱۱۰ روز اعتبار (۲۰ روز هدیه جشنواره)'}
                        </span>
                      </div>

                      {/* Title */}
                      <div>
                        <h4 className="text-xl sm:text-2xl font-black text-[#F2EFE9]">
                          ۳ ماهه — {toPersianDigits(sessions)} جلسه در ماه
                        </h4>
                        <p className="text-xs text-[#8A857B] mt-1">
                          {bonusSessions > 0 ? (
                            <>
                              مجموع <strong className="text-[#F2EFE9]">{toPersianDigits(totalSessions)} جلسه کل</strong> (
                              {toPersianDigits(baseSessions)} جلسه + {toPersianDigits(bonusSessions)} جلسه هدیه)
                            </>
                          ) : (
                            <>مجموع <strong className="text-[#F2EFE9]">{toPersianDigits(baseSessions)} جلسه</strong> در ۳ ماه</>
                          )}
                        </p>
                      </div>

                      {/* Transparent Price + Total Value Stack */}
                      {cell ? (
                        <div className="p-4 rounded-[2px] bg-[#070708]/90 border border-[#F2EFE9]/10 space-y-2">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-2xl sm:text-3xl font-black text-[#C9A96A]">
                              {formatToman(cell.finalToman)}
                            </span>
                            <span className="text-sm text-[#8A857B] line-through">
                              {toPersianDigits(cell.originalToman.toLocaleString('en-US'))} تومان
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="text-emerald-400 font-extrabold">
                              سود نقدی کل (تخفیف + شارژ کافه): {formatToman(totalCashValue)}
                            </span>
                            <span className="text-[#8A857B]">
                              هر جلسه:{' '}
                              <strong className="text-[#F2EFE9]">
                                {toPersianDigits(cell.perSessionToman.toLocaleString('en-US'))} ت
                              </strong>
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="p-4 rounded-[2px] bg-[#070708]/90 border border-[#F2EFE9]/10 text-xs text-[#8A857B] leading-relaxed">
                          برای دریافت مبلغ دقیق بسته ۳ ماهه {toPersianDigits(sessions)} جلسه‌ای{' '}
                          <strong className="text-[#F2EFE9]">{selectedBranch.shortName}</strong> با پذیرش شعبه تماس بگیرید.
                        </div>
                      )}

                      {/* Included Festival Value Checklist */}
                      <ul className="space-y-2 text-xs text-[#F2EFE9]/90">
                        {[
                          bonusSessions > 0
                            ? '۱۰٪ تخفیف دوره ۳ ماهه + ۵ جلسه تمرین هدیه'
                            : '۱۰٪ تخفیف دوره ۳ ماهه',
                          '۲۰ روز تمرین اضافه قطعی روی اشتراک',
                          '۱,۰۰۰,۰۰۰ تومان شارژ قطعی کافه یا رستوران',
                          '۱ شانس قرعه‌کشی ۲ بلیط کیش با هتل ۵ ستاره',
                        ].map((perk) => (
                          <li key={perk} className="flex items-start gap-2">
                            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{perk}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Direct Conversion CTA (No Embedded Registration Form) */}
                    <div className="space-y-2 pt-2">
                      <a
                        href={`tel:${selectedBranch.phone || '07138440107'}`}
                        className="min-h-[50px] w-full px-4 py-3 inline-flex items-center justify-center gap-2 bg-[#C9A96A] text-[#070708] text-xs sm:text-sm font-black rounded-[2px] hover:bg-[#d8bb7f] transition-colors"
                      >
                        <Phone className="w-4 h-4 shrink-0" />
                        <span>تماس و رزرو فوری ({selectedBranch.shortName})</span>
                      </a>
                      {selectedBranch.phoneDisplay && (
                        <p className="text-center text-[11px] text-[#8A857B] font-mono" dir="ltr">
                          {selectedBranch.phoneDisplay}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ============================================================
            STAGE 5: 3-STEP HOW TO JOIN + VISIT / MAP CARD
            ============================================================ */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 p-5 sm:p-7 border border-[#F2EFE9]/15 bg-[#0C0C0E] rounded-[3px] space-y-4">
            <h3 className="text-base sm:text-lg font-black text-[#F2EFE9]">
              در ۳ گام ساده از جشنواره استفاده کنید
            </h3>
            <div className="space-y-3">
              {[
                {
                  n: '۱',
                  t: 'شعبه و بسته ۳ ماهه (۱۶ یا ۲۶ جلسه‌ای) را انتخاب کنید',
                  d: 'مناسب برای ثبت‌نام جدید و همچنین تمدید اعضای فعلی باشگاه.',
                },
                {
                  n: '۲',
                  t: 'با پذیرش تماس بگیرید یا حضوری به شعبه مراجعه کنید',
                  d: `مهلت استفاده از جشنواره فقط از ${PROSHOT_FESTIVAL_CONFIG.dateWindowLabel} است.`,
                },
                {
                  n: '۳',
                  t: 'هدایای قطعی + شانس قرعه‌کشی فوری فعال می‌شود',
                  d: '۲۰ روز اضافه + ۱ میلیون شارژ کافه/رستوران بلافاصله روی حساب شما ثبت می‌گردد.',
                },
              ].map((step) => (
                <div key={step.n} className="flex items-start gap-3">
                  <span className="w-7 h-7 rounded-[2px] bg-[#C9A96A]/15 border border-[#C9A96A]/50 text-[#C9A96A] text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                    {step.n}
                  </span>
                  <div className="space-y-0.5">
                    <p className="text-xs sm:text-sm font-black text-[#F2EFE9]">{step.t}</p>
                    <p className="text-[11px] text-[#8A857B] leading-relaxed">{step.d}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 p-5 sm:p-7 border border-[#C9A96A]/35 bg-[#0E0D0B] rounded-[3px] flex flex-col justify-between space-y-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#C9A96A]">
                <ShieldCheck className="w-4 h-4" />
                <span>پذیرش مستقیم شعبه انتخابی شما</span>
              </span>
              <h3 className="text-base sm:text-lg font-black text-[#F2EFE9]">
                {selectedBranch.name}
              </h3>
              <p className="text-xs text-[#8A857B] flex items-start gap-1.5 leading-relaxed">
                <MapPin className="w-4 h-4 text-[#C9A96A] shrink-0 mt-0.5" />
                <span>{selectedBranch.address}</span>
              </p>
            </div>

            <div className="space-y-2.5">
              {selectedBranch.phone && (
                <a
                  href={`tel:${selectedBranch.phone}`}
                  dir="ltr"
                  className="min-h-[48px] w-full px-4 py-2.5 inline-flex items-center justify-center gap-2 bg-[#C9A96A] text-[#070708] font-mono text-sm font-black rounded-[2px] hover:bg-[#d8bb7f] transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span>{selectedBranch.phoneDisplay}</span>
                </a>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    selectedBranch.mapQuery
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-3 py-2 inline-flex items-center justify-center gap-1.5 border border-[#F2EFE9]/20 bg-[#070708] text-xs font-bold text-[#F2EFE9] hover:border-[#C9A96A] hover:text-[#C9A96A] rounded-[2px] transition-colors"
                >
                  <span>مسیریابی نقشه</span>
                  <ArrowUpLeft className="w-3.5 h-3.5" />
                </a>
                {onGoRegister && (
                  <button
                    type="button"
                    onClick={() => onGoRegister(selectedSlug)}
                    className="min-h-[44px] px-3 py-2 inline-flex items-center justify-center gap-1.5 border border-[#C9A96A]/40 bg-[#070708] text-xs font-bold text-[#C9A96A] hover:bg-[#C9A96A]/15 rounded-[2px] transition-colors cursor-pointer"
                  >
                    <span>ثبت‌نام از پنل اعضا</span>
                    <ArrowUpLeft className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            STAGE 6: OBJECTION-HANDLING FAQ
            ============================================================ */}
        <section className="space-y-3">
          <h3 className="text-lg sm:text-xl font-black text-[#F2EFE9]">
            سوالات پرتکرار جشنواره یلدا
          </h3>
          <div className="divide-y divide-[#F2EFE9]/10 border border-[#F2EFE9]/15 bg-[#0C0C0E] rounded-[3px]">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full min-h-[52px] px-5 py-3.5 text-right flex items-center justify-between gap-3 cursor-pointer hover:bg-[#F2EFE9]/[0.02]"
                  >
                    <span className="text-xs sm:text-sm font-black text-[#F2EFE9]">{item.q}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#C9A96A] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#8A857B] shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs text-[#8A857B] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Optional Expandable Full Pricing Explorer for the Selected Branch */}
        {hasMatrix && (
          <section className="space-y-3">
            <button
              type="button"
              onClick={() => setShowFullPricing((v) => !v)}
              className="w-full min-h-[48px] px-5 py-3 border border-[#F2EFE9]/15 bg-[#0C0C0E] hover:border-[#C9A96A]/50 rounded-[2px] flex items-center justify-between text-xs sm:text-sm font-black text-[#F2EFE9] cursor-pointer transition-colors"
            >
              <span>مشاهده تعرفه همه دوره‌های {selectedBranch.shortName} (۱، ۲ و ۳ ماهه)</span>
              {showFullPricing ? (
                <ChevronUp className="w-4 h-4 text-[#C9A96A]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#C9A96A]" />
              )}
            </button>

            {showFullPricing && (
              <InteractivePricingExplorer
                branchSlug={selectedSlug}
                initialMonths={3}
                initialTier={effectiveTier}
              />
            )}
          </section>
        )}
      </main>

      {/* Sticky Mobile Bottom Conversion Bar */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-[#0A0A0C]/95 backdrop-blur-md border-t border-[#C9A96A]/45 px-4 py-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-[#C9A96A] block truncate">
              جشنواره یلدا · {PROSHOT_FESTIVAL_CONFIG.dateWindowLabel}
            </span>
            <span className="text-xs font-black text-[#F2EFE9] block truncate">
              تماس با شعب مشمول جشنواره
            </span>
          </div>
          <button
            type="button"
            aria-haspopup="dialog"
            aria-expanded={isReceptionOpen}
            onClick={() => setIsReceptionOpen(true)}
            className="min-h-[44px] px-4 inline-flex items-center gap-1.5 bg-[#C9A96A] text-[#070708] text-xs font-black rounded-[2px] shrink-0 cursor-pointer"
          >
            <Phone className="w-4 h-4" />
            <span>تماس و رزرو</span>
          </button>
        </div>
      </div>

      <BranchReceptionModal
        isOpen={isReceptionOpen}
        branches={eligibleBranches}
        title="انتخاب شعبه برای تماس"
        onClose={closeReception}
      />
    </div>
  );
};
