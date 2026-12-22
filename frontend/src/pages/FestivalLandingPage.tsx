import React, { useState } from 'react';
import {
  Sparkles,
  Phone,
  MapPin,
  ArrowRight,
  ArrowUpLeft,
  CheckCircle2,
  Info,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { SHIRAZ_BRANCHES } from '../data/branches';
import {
  BranchSlug,
  ServiceTier,
  SERVICE_TIERS,
  PROSHOT_FESTIVAL_CONFIG,
  computePriceCell,
  getBranchPricingMatrix,
  formatToman,
} from '../data/plans';
import { BrandLogo, resolveAssetPath } from '../components/ui/BrandLogo';
import { InteractivePricingExplorer } from '../components/pricing/InteractivePricingExplorer';
import { toPersianDigits } from '../lib/jalali';

interface FestivalLandingPageProps {
  initialBranchSlug?: string;
  onBackToSite: () => void;
}

export const FestivalLandingPage: React.FC<FestivalLandingPageProps> = ({
  initialBranchSlug,
  onBackToSite,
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

  const selectedBranch =
    eligibleBranches.find((b) => b.slug === selectedSlug) || eligibleBranches[0];
  const hasMatrix = Boolean(getBranchPricingMatrix(selectedSlug));
  const activeTierMeta = SERVICE_TIERS.find((t) => t.id === selectedTier) || SERVICE_TIERS[0];

  const festivalCells = PROSHOT_FESTIVAL_CONFIG.eligibleSessions.map((sessions) => ({
    sessions,
    baseSessions: sessions * 3,
    bonusSessions: 5,
    totalSessions: sessions * 3 + 5,
    cell: computePriceCell(selectedSlug, selectedTier, sessions, 3),
  }));

  return (
    <div className="min-h-screen bg-[#070708] text-[#F2EFE9] selection:bg-[#C9A96A] selection:text-[#070708]">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-[#070708]/95 backdrop-blur-md border-b border-[#F2EFE9]/12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToSite}
            className="min-h-[44px] inline-flex items-center gap-2 text-xs font-extrabold text-[#F2EFE9] hover:text-[#C9A96A] transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به سایت اصلی</span>
          </button>

          <BrandLogo variant="main" size="sm" />

          <a
            href={`tel:${selectedBranch.phone || '07138440107'}`}
            className="min-h-[40px] px-3 inline-flex items-center gap-1.5 bg-[#C9A96A] text-[#070708] text-xs font-black rounded-[2px] hover:bg-[#d8bb7f] transition-colors"
          >
            <Phone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">تماس با پذیرش</span>
            <span className="sm:hidden">تماس</span>
          </a>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8 sm:space-y-10">
        {/* Hero Card */}
        <section className="relative overflow-hidden border border-[#C9A96A]/40 bg-[#0C0C0E] rounded-[3px]">
          <div
            className="absolute inset-0 opacity-20 bg-cover bg-center pointer-events-none"
            style={{ backgroundImage: `url(${resolveAssetPath(selectedBranch.image)})` }}
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(135deg, rgba(7,7,8,0.96) 25%, rgba(12,12,14,0.82) 100%)',
            }}
          />

          <div className="relative z-10 p-6 sm:p-10 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#C9A96A] text-[#070708] text-[11px] font-black rounded-[2px]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{PROSHOT_FESTIVAL_CONFIG.badge}</span>
              </span>
              <span className="px-2.5 py-1 border border-[#F2EFE9]/20 bg-[#070708]/80 text-[11px] font-bold text-[#F2EFE9] rounded-[2px]">
                فقط ۳ ماهه · ۱۶ و ۲۶ جلسه‌ای
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-black text-[#F2EFE9] leading-tight">
              {PROSHOT_FESTIVAL_CONFIG.title}
            </h1>

            <p className="text-sm sm:text-base text-[#F2EFE9]/90 leading-relaxed max-w-3xl">
              {PROSHOT_FESTIVAL_CONFIG.description}
            </p>

            {/* Scope Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
              {PROSHOT_FESTIVAL_CONFIG.highlights.map((item, i) => (
                <div
                  key={i}
                  className="p-3 bg-[#070708]/85 border border-[#F2EFE9]/12 rounded-[2px] flex items-start gap-2 text-xs text-[#F2EFE9]"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#C9A96A] shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{item}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Step 1: Select One of the 4 Eligible Branches */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold text-[#C9A96A] block">گام ۱</span>
              <h2 className="text-lg sm:text-xl font-black text-[#F2EFE9]">
                شعبه مورد نظر خود را انتخاب کنید
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8A857B]">
              <Info className="w-3.5 h-3.5 text-[#C9A96A]" />
              <span>شعبه پریمیوم (سروناز) خارج از این جشنواره است</span>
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
                  className={`min-h-[68px] p-3.5 text-right rounded-[2px] border transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                    active
                      ? 'border-[#C9A96A] bg-[#C9A96A]/14 text-[#F2EFE9]'
                      : 'border-[#F2EFE9]/12 bg-[#0C0C0E] text-[#8A857B] hover:border-[#F2EFE9]/30 hover:text-[#F2EFE9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs sm:text-sm font-black text-[#F2EFE9]">
                      {b.shortName}
                    </span>
                    {branchHasPrices && (
                      <span className="px-1.5 py-0.5 text-[9px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 rounded-[2px]">
                        تعرفه آنلاین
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
        </section>

        {/* Step 2: Festival Eligible Packages (3-Month 16 & 26 Sessions ONLY) */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold text-[#C9A96A] block">گام ۲</span>
              <h2 className="text-lg sm:text-xl font-black text-[#F2EFE9]">
                پکیج‌های مشمول جشنواره در {selectedBranch.shortName}
              </h2>
            </div>

            {/* Service Tier Switcher */}
            {hasMatrix && (
              <div className="inline-flex border border-[#F2EFE9]/15 bg-[#0C0C0E] rounded-[2px] p-1 gap-1">
                {SERVICE_TIERS.map((t) => {
                  const active = selectedTier === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTier(t.id)}
                      className={`min-h-[38px] px-3.5 text-xs font-black rounded-[2px] transition-colors cursor-pointer ${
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
            {festivalCells.map(({ sessions, baseSessions, bonusSessions, totalSessions, cell }) => (
              <div
                key={sessions}
                className="p-5 sm:p-7 rounded-[3px] border border-[#C9A96A]/55 bg-[#0E0D0B] flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#C9A96A] text-[#070708] text-[11px] font-black rounded-[2px]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>شامل جشنواره ۳ ماهه</span>
                    </span>
                    <span className="text-xs font-bold text-[#C9A96A]">
                      ۱۰٪ تخفیف + ۵ جلسه هدیه
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl sm:text-2xl font-black text-[#F2EFE9]">
                      اشتراک ۳ ماهه — {toPersianDigits(sessions)} جلسه ماهانه
                    </h3>
                    <p className="text-xs text-[#8A857B] mt-1">
                      مجموع <strong className="text-[#F2EFE9]">{toPersianDigits(totalSessions)} جلسه کل</strong> (
                      {toPersianDigits(baseSessions)} جلسه اصلی + {toPersianDigits(bonusSessions)} جلسه هدیه)
                    </p>
                  </div>

                  {cell ? (
                    <div className="pt-3 border-t border-[#F2EFE9]/10 space-y-1.5">
                      <div className="flex flex-wrap items-baseline gap-2.5">
                        <span className="text-2xl sm:text-3xl font-black text-[#C9A96A]">
                          {formatToman(cell.finalToman)}
                        </span>
                        <span className="text-sm text-[#8A857B] line-through">
                          {toPersianDigits(cell.originalToman.toLocaleString('en-US'))}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-emerald-400">
                          صرفه‌جویی دوره ۳ ماهه: {formatToman(cell.savingsToman)}
                        </span>
                        <span className="text-[#8A857B]">
                          هر جلسه:{' '}
                          <strong className="text-[#F2EFE9]">
                            {toPersianDigits(cell.perSessionToman.toLocaleString('en-US'))} تومان
                          </strong>
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="pt-3 border-t border-[#F2EFE9]/10 text-xs text-[#8A857B] leading-relaxed">
                      برای استعلام تعرفه دقیق دوره ۳ ماهه {toPersianDigits(sessions)} جلسه‌ای{' '}
                      <strong className="text-[#F2EFE9]">{selectedBranch.shortName}</strong> و شرایط جشنواره با پذیرش شعبه تماس بگیرید.
                    </div>
                  )}
                </div>

                {/* Direct Reception Call CTA (No Registration Form) */}
                <a
                  href={`tel:${selectedBranch.phone || '07138440107'}`}
                  className="min-h-[48px] w-full px-4 py-3 inline-flex items-center justify-center gap-2 bg-[#C9A96A] text-[#070708] text-xs sm:text-sm font-black rounded-[2px] hover:bg-[#d8bb7f] transition-colors"
                >
                  <Phone className="w-4 h-4 shrink-0" />
                  <span>تماس با پذیرش {selectedBranch.shortName}</span>
                  {selectedBranch.phoneDisplay && (
                    <span dir="ltr" className="font-mono text-xs opacity-90">
                      ({selectedBranch.phoneDisplay})
                    </span>
                  )}
                </a>
              </div>
            ))}
          </div>
        </section>

        {/* Direct Visit & Contact Card (Zero Online Registration Form) */}
        <section className="p-5 sm:p-7 border border-[#F2EFE9]/15 bg-[#0C0C0E] rounded-[3px] flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-[#C9A96A] block">
              مراجعه حضوری و هماهنگی مستقیم
            </span>
            <h3 className="text-base sm:text-lg font-black text-[#F2EFE9]">
              {selectedBranch.name}
            </h3>
            <p className="text-xs text-[#8A857B] flex items-start gap-1.5 leading-relaxed">
              <MapPin className="w-4 h-4 text-[#C9A96A] shrink-0 mt-0.5" />
              <span>{selectedBranch.address}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {selectedBranch.phone && (
              <a
                href={`tel:${selectedBranch.phone}`}
                dir="ltr"
                className="min-h-[44px] px-4 py-2.5 inline-flex items-center gap-2 bg-[#C9A96A]/15 border border-[#C9A96A]/50 text-[#C9A96A] font-mono text-xs font-bold rounded-[2px] hover:bg-[#C9A96A] hover:text-[#070708] transition-colors"
              >
                <Phone className="w-4 h-4" />
                <span>{selectedBranch.phoneDisplay}</span>
              </a>
            )}
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                selectedBranch.mapQuery
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 py-2.5 inline-flex items-center gap-1.5 border border-[#F2EFE9]/20 bg-[#070708] text-xs font-bold text-[#F2EFE9] hover:border-[#C9A96A] hover:text-[#C9A96A] rounded-[2px] transition-colors"
            >
              <span>مسیریابی روی نقشه</span>
              <ArrowUpLeft className="w-3.5 h-3.5" />
            </a>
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
              <span>مشاهده جدول کامل همه دوره‌های {selectedBranch.shortName} (۱، ۲، ۳ و ۶ ماهه)</span>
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
                initialTier={selectedTier}
              />
            )}
          </section>
        )}
      </main>
    </div>
  );
};
