import React, { useState } from 'react';
import { Check, Phone, Sparkles, Table2, LayoutGrid, ArrowUpLeft } from 'lucide-react';
import { SHIRAZ_BRANCHES } from '../../data/branches';
import {
  BranchSlug,
  ServiceTier,
  PackageMonths,
  SERVICE_TIERS,
  PACKAGE_DURATIONS,
  getBranchPricingMatrix,
  getMatrixTiers,
  getMatrixSessionsForDuration,
  computePriceCell,
  ComputedPriceCell,
  formatToman,
  isFestivalEligible,
  PROSHOT_FESTIVAL_CONFIG,
  PREMIUM_OFFICIAL_PLANS,
  MembershipPlanTier,
} from '../../data/plans';
import { toPersianDigits } from '../../lib/jalali';
import { useFestivalActive } from '../../hooks/useFestivalActive';

interface InteractivePricingExplorerProps {
  branchSlug: BranchSlug;
  initialMonths?: PackageMonths;
  initialTier?: ServiceTier;
  /** Optional selection mode for MemberRegistration */
  selectedPlanId?: string;
  onSelectCell?: (cell: ComputedPriceCell) => void;
  onSelectPlan?: (plan: MembershipPlanTier) => void;
  /** Optional link to the dedicated Festival landing page */
  onOpenFestival?: (branchSlug?: BranchSlug) => void;
  compact?: boolean;
}

export const InteractivePricingExplorer: React.FC<InteractivePricingExplorerProps> = ({
  branchSlug,
  initialMonths = 3,
  initialTier = 'public',
  selectedPlanId,
  onSelectCell,
  onSelectPlan,
  onOpenFestival,
  compact = false,
}) => {
  const [months, setMonths] = useState<PackageMonths>(initialMonths);
  const [tier, setTier] = useState<ServiceTier>(initialTier);
  const [premiumGroup, setPremiumGroup] = useState<'all' | 'short' | '3m' | '12m'>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  const branch = SHIRAZ_BRANCHES.find((b) => b.slug === branchSlug) || SHIRAZ_BRANCHES[0];
  const matrix = getBranchPricingMatrix(branchSlug);
  const availableTiers = matrix ? getMatrixTiers(matrix) : SERVICE_TIERS;
  const effectiveTier: ServiceTier = availableTiers.some((t) => t.id === tier) ? tier : availableTiers[0].id;
  const activeTierMeta = availableTiers.find((t) => t.id === effectiveTier) || availableTiers[0];
  const activeDurationMeta = PACKAGE_DURATIONS.find((d) => d.months === months) || PACKAGE_DURATIONS[0];
  const festivalActive = useFestivalActive();
  const branchInFestival = festivalActive && PROSHOT_FESTIVAL_CONFIG.eligibleBranches.includes(branchSlug);

  if (branchSlug === 'premium') {
    const groups: Array<{ id: 'all' | 'short' | '3m' | '12m'; label: string; sub?: string }> = [
      { id: 'all', label: 'همه پکیج‌ها' },
      { id: 'short', label: 'تک و ۱–۲ ماهه' },
      { id: '3m', label: 'سه‌ماهه', sub: '۱۰٪ تخفیف' },
      { id: '12m', label: 'یک‌ساله', sub: '۲۰٪ تخفیف' },
    ];
    const visiblePlans =
      premiumGroup === 'all'
        ? PREMIUM_OFFICIAL_PLANS
        : PREMIUM_OFFICIAL_PLANS.filter((p) => p.group === premiumGroup);

    return (
      <div
        className={`border border-[#C9A96A]/45 bg-[#0C0C0E] rounded-[2px] ${
          compact ? 'p-4 sm:p-5 space-y-4' : 'p-4 sm:p-8 space-y-6'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#C9A96A]/20">
          <div className="space-y-1">
            <span className="text-[11px] font-bold text-[#C9A96A] block">
              تعرفه ثبت‌نام جدید ۱۴۰۵ · {branch.name}
            </span>
            <h4 className="text-base sm:text-xl font-black text-[#F2EFE9]">
              پکیج‌های رسمی پروشات پریمیوم
            </h4>
            <p className="text-[11px] sm:text-xs text-[#8A857B]">
              Being VIP is a Lifestyle — {festivalActive && 'شعبه پریمیوم مشمول جشنواره یلدا نمی‌باشد. '}پکیج‌های شش‌ماهه تا پایان سال جاری عرضه نمی‌شوند.
            </p>
          </div>
          {branch.phone && !onSelectPlan && (
            <a
              href={`tel:${branch.phone}`}
              dir="ltr"
              className="min-h-[42px] px-3.5 py-2 inline-flex items-center gap-2 bg-[#C9A96A]/15 border border-[#C9A96A]/50 text-[#C9A96A] text-xs font-mono font-bold rounded-[2px] hover:bg-[#C9A96A] hover:text-[#070708] transition-colors shrink-0"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>{branch.phoneDisplay}</span>
            </a>
          )}
        </div>

        {/* Duration Filter Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {groups.map((g) => {
            const active = premiumGroup === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setPremiumGroup(g.id)}
                className={`min-h-[48px] px-2.5 py-2 text-center rounded-[2px] border transition-colors cursor-pointer flex flex-col justify-center ${
                  active
                    ? 'border-[#C9A96A] bg-[#C9A96A]/15 text-[#F2EFE9]'
                    : 'border-[#F2EFE9]/12 bg-[#070708] text-[#8A857B] hover:border-[#C9A96A]/50 hover:text-[#F2EFE9]'
                }`}
              >
                <span className="text-xs font-black">{g.label}</span>
                {g.sub && <span className="text-[10px] font-bold text-[#C9A96A]">{g.sub}</span>}
              </button>
            );
          })}
        </div>

        {/* Premium Plan Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visiblePlans.map((plan) => {
            const isSel = Boolean(onSelectPlan && selectedPlanId === plan.id);
            const Wrapper: any = onSelectPlan ? 'button' : 'div';
            const savings =
              plan.originalToman && plan.priceToman ? plan.originalToman - plan.priceToman : 0;
            const perSession =
              plan.priceToman && plan.totalSessions
                ? Math.round(plan.priceToman / plan.totalSessions)
                : null;
            return (
              <Wrapper
                key={plan.id}
                {...(onSelectPlan ? { type: 'button', onClick: () => onSelectPlan(plan) } : {})}
                className={`p-4 sm:p-5 rounded-[2px] border text-right transition-all space-y-2.5 ${
                  isSel
                    ? 'border-[#C9A96A] bg-[#16140F] ring-1 ring-[#C9A96A]/50'
                    : plan.badge
                      ? 'border-[#C9A96A]/55 bg-[#12110E]'
                      : 'border-[#F2EFE9]/12 bg-[#070708]'
                } ${onSelectPlan ? 'cursor-pointer hover:border-[#C9A96A]' : ''}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm sm:text-base font-black text-[#F2EFE9]">
                      {plan.title}
                    </span>
                    {plan.badge && (
                      <span className="px-2 py-0.5 text-[10px] font-black bg-[#C9A96A] text-[#070708] rounded-[2px]">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  {isSel && <Check className="w-4 h-4 text-[#C9A96A] shrink-0" />}
                </div>

                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-lg sm:text-2xl font-black text-[#C9A96A]">
                    {formatToman(plan.priceToman)}
                  </span>
                  {plan.originalToman && (
                    <span className="text-xs text-[#8A857B] line-through">
                      {toPersianDigits(plan.originalToman.toLocaleString('en-US'))}
                    </span>
                  )}
                </div>

                {savings > 0 && (
                  <p className="text-[11px] font-bold text-emerald-400">
                    صرفه‌جویی شما: {formatToman(savings)} ({toPersianDigits(plan.discountPercent || 0)}٪ تخفیف)
                  </p>
                )}

                <div className="pt-2 border-t border-[#F2EFE9]/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8A857B]">
                  <span>{plan.sessionsLabel}</span>
                  {perSession && (
                    <span>
                      هر جلسه:{' '}
                      <strong className="text-[#F2EFE9]">
                        {toPersianDigits(perSession.toLocaleString('en-US'))} ت
                      </strong>
                    </span>
                  )}
                </div>
              </Wrapper>
            );
          })}
        </div>
      </div>
    );
  }

  if (!matrix) {
    return (
      <div className="border border-[#F2EFE9]/15 bg-[#0C0C0E] p-5 sm:p-7 rounded-[2px] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <span className="text-[11px] font-bold text-[#C9A96A] block">
            تعرفه و شهریه {branch.shortName}
          </span>
          <h4 className="text-sm sm:text-base font-black text-[#F2EFE9]">
            استعلام تعرفه روز از پذیرش شعبه
          </h4>
          <p className="text-xs text-[#8A857B] leading-relaxed">
            تعرفه دقیق دوره‌های ۱، ۲ و ۳ ماهه ({branch.genderLabel}) این شعبه به‌صورت مستقیم توسط پذیرش اعلام می‌شود. پکیج‌های شش‌ماهه تا پایان سال جاری عرضه نمی‌شوند.
            {branchInFestival && ' این شعبه مشمول جشنواره ۳ ماهه (۱۶ و ۲۶ جلسه‌ای) است.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {branch.phone && (
            <a
              href={`tel:${branch.phone}`}
              dir="ltr"
              className="min-h-[44px] px-4 py-2.5 inline-flex items-center gap-2 bg-[#C9A96A]/15 border border-[#C9A96A]/50 text-[#C9A96A] text-xs font-mono font-bold rounded-[2px] hover:bg-[#C9A96A] hover:text-[#070708] transition-colors"
            >
              <Phone className="w-4 h-4" />
              <span>{branch.phoneDisplay}</span>
            </a>
          )}
          {branchInFestival && onOpenFestival && (
            <button
              type="button"
              onClick={() => onOpenFestival(branchSlug)}
              className="min-h-[44px] px-4 py-2.5 inline-flex items-center gap-1.5 border border-[#F2EFE9]/20 bg-[#111114] text-[#F2EFE9] text-xs font-extrabold rounded-[2px] hover:border-[#C9A96A] hover:text-[#C9A96A] transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C9A96A]" />
              <span>شرایط جشنواره ۳ ماهه</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const visibleSessions = getMatrixSessionsForDuration(matrix, months);
  const cells = visibleSessions.map((s) => computePriceCell(branchSlug, effectiveTier, s, months)!).filter(Boolean);

  return (
    <div
      className={`border border-[#F2EFE9]/15 bg-[#0C0C0E] rounded-[2px] ${
        compact ? 'p-4 sm:p-5 space-y-4' : 'p-4 sm:p-8 space-y-6'
      }`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#F2EFE9]/10">
        <div className="space-y-1">
          <span className="text-[11px] font-bold text-[#C9A96A] block">
            تعرفه شفاف و رسمی · {branch.name}
          </span>
          <h4 className="text-base sm:text-xl font-black text-[#F2EFE9]">
            محاسبه‌گر تعاملی شهریه (۱ تا ۳ ماهه)
          </h4>
          <p className="text-[11px] sm:text-xs text-[#8A857B]">
            مدت دوره و نوع مربیگری را انتخاب کنید تا قیمت نهایی، مبلغ تخفیف{matrix.hasBonusSessions === false ? '' : '، جلسات هدیه'} و هزینه هر جلسه را شفاف ببینید. پکیج‌های شش‌ماهه تا پایان سال جاری عرضه نمی‌شوند.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setViewMode((v) => (v === 'cards' ? 'table' : 'cards'))}
          className="min-h-[44px] px-3.5 py-2 inline-flex items-center gap-2 border border-[#F2EFE9]/18 bg-[#070708] text-xs font-bold text-[#F2EFE9] hover:border-[#C9A96A] hover:text-[#C9A96A] rounded-[2px] transition-colors cursor-pointer shrink-0"
        >
          {viewMode === 'cards' ? (
            <>
              <Table2 className="w-4 h-4 text-[#C9A96A]" />
              <span>نمای جدول کامل</span>
            </>
          ) : (
            <>
              <LayoutGrid className="w-4 h-4 text-[#C9A96A]" />
              <span>نمای کارت ساده</span>
            </>
          )}
        </button>
      </div>

      {/* Step 1: Duration Pills */}
      <div className="space-y-2">
        <span className="text-[11px] font-bold text-[#8A857B] block">
          ۱. انتخاب مدت دوره:
        </span>
        <div className="grid grid-cols-3 gap-2">
          {PACKAGE_DURATIONS.map((d) => {
            const active = months === d.months;
            const isFestMonth = branchInFestival && d.months === PROSHOT_FESTIVAL_CONFIG.eligibleMonths;
            const perkText =
              matrix.hasBonusSessions === false
                ? d.discountPercent > 0
                  ? `${toPersianDigits(d.discountPercent)}٪ تخفیف`
                  : 'تعرفه پایه ماهانه'
                : d.perkLabel || 'تعرفه پایه ماهانه';
            return (
              <button
                key={d.months}
                type="button"
                onClick={() => setMonths(d.months)}
                className={`min-h-[54px] px-3 py-2.5 text-right rounded-[2px] border transition-all cursor-pointer flex flex-col justify-center gap-0.5 ${
                  active
                    ? 'border-[#C9A96A] bg-[#C9A96A]/14 text-[#F2EFE9]'
                    : 'border-[#F2EFE9]/12 bg-[#070708] text-[#8A857B] hover:border-[#F2EFE9]/30 hover:text-[#F2EFE9]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs sm:text-sm font-black">{d.label}</span>
                  {isFestMonth && (
                    <span className="px-1.5 py-0.5 text-[10px] font-black rounded-[2px] bg-[#C9A96A] text-[#070708] leading-none">
                      جشنواره
                    </span>
                  )}
                </div>
                <span className={`text-[10px] font-bold ${active ? 'text-[#C9A96A]' : 'text-[#8A857B]'}`}>
                  {perkText}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {viewMode === 'cards' ? (
        <>
          {/* Step 2: Service Tier Tabs */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold text-[#8A857B] block">
              ۲. انتخاب سطح خدمات:
            </span>
            <div className={`grid gap-2 ${availableTiers.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
              {availableTiers.map((t) => {
                const active = effectiveTier === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTier(t.id)}
                    className={`min-h-[46px] px-3 py-2 text-center rounded-[2px] border transition-colors cursor-pointer text-xs sm:text-sm font-black ${
                      active
                        ? 'border-[#C9A96A] bg-[#F2EFE9] text-[#070708]'
                        : 'border-[#F2EFE9]/15 bg-[#070708] text-[#F2EFE9]/80 hover:border-[#C9A96A]/60'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#8A857B]">{activeTierMeta.description}</p>
          </div>

          {/* Step 3: 4 Transparent Session Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {cells.map((cell) => {
              const isSelected = Boolean(onSelectCell && selectedPlanId === cell.id);
              const Wrapper: any = onSelectCell ? 'button' : 'div';
              return (
                <Wrapper
                  key={cell.id}
                  {...(onSelectCell ? { type: 'button', onClick: () => onSelectCell(cell) } : {})}
                  className={`p-4 sm:p-5 rounded-[2px] border text-right transition-all space-y-3 ${
                    isSelected
                      ? 'border-[#C9A96A] bg-[#16140F] ring-1 ring-[#C9A96A]/50'
                      : cell.isFestivalEligible
                        ? 'border-[#C9A96A]/55 bg-[#12110E]'
                        : 'border-[#F2EFE9]/12 bg-[#070708]'
                  } ${onSelectCell ? 'cursor-pointer hover:border-[#C9A96A]' : ''}`}
                >
                  {/* Card Top */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm sm:text-base font-black text-[#F2EFE9]">
                        {toPersianDigits(cell.sessionsPerMonth)} جلسه در ماه
                      </span>
                      {cell.isFestivalEligible && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-black bg-[#C9A96A] text-[#070708] rounded-[2px]">
                          <Sparkles className="w-3 h-3" />
                          <span>شامل جشنواره</span>
                        </span>
                      )}
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#C9A96A] shrink-0" />}
                  </div>

                  {/* Price Block */}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-lg sm:text-2xl font-black text-[#C9A96A]">
                        {formatToman(cell.finalToman)}
                      </span>
                      {cell.savingsToman > 0 && (
                        <span className="text-xs text-[#8A857B] line-through">
                          {toPersianDigits(cell.originalToman.toLocaleString('en-US'))}
                        </span>
                      )}
                    </div>
                    {cell.savingsToman > 0 && (
                      <p className="text-[11px] font-bold text-emerald-400">
                        صرفه‌جویی شما: {formatToman(cell.savingsToman)} ({toPersianDigits(cell.discountPercent)}٪ تخفیف)
                      </p>
                    )}
                  </div>

                  {/* Transparent Session Breakdown */}
                  <div className="pt-2.5 border-t border-[#F2EFE9]/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8A857B]">
                    <span>
                      مجموع جلسات:{' '}
                      <strong className="text-[#F2EFE9]">
                        {toPersianDigits(cell.totalSessions)} جلسه
                      </strong>
                      {cell.bonusSessions > 0 && (
                        <span className="text-[#C9A96A]">
                          {' '}({toPersianDigits(cell.baseSessions)} + {toPersianDigits(cell.bonusSessions)} هدیه)
                        </span>
                      )}
                    </span>
                    <span>
                      هر جلسه:{' '}
                      <strong className="text-[#F2EFE9]">
                        {toPersianDigits(cell.perSessionToman.toLocaleString('en-US'))} ت
                      </strong>
                    </span>
                  </div>
                </Wrapper>
              );
            })}
          </div>
        </>
      ) : (
        /* Comparative Full Table View for Active Duration */
        <div className="overflow-x-auto border border-[#F2EFE9]/12 rounded-[2px]">
          <table className="w-full text-xs text-right border-collapse min-w-[460px]">
            <thead>
              <tr className="bg-[#111114] border-b border-[#F2EFE9]/12 text-[#C9A96A]">
                <th className="p-3 font-black">تعداد جلسات ({activeDurationMeta.label})</th>
                {availableTiers.map((t) => (
                  <th key={t.id} className="p-3 font-black">{t.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EFE9]/10 bg-[#070708]">
              {visibleSessions.map((s) => {
                const fest = isFestivalEligible(branchSlug, months, s);
                return (
                  <tr key={s} className={fest ? 'bg-[#C9A96A]/[0.06]' : ''}>
                    <td className="p-3 font-bold text-[#F2EFE9]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{toPersianDigits(s)} جلسه</span>
                        {matrix.hasBonusSessions !== false && activeDurationMeta.bonusSessions > 0 && (
                          <span className="text-[10px] text-[#8A857B]">
                            ({toPersianDigits(s * months + activeDurationMeta.bonusSessions)} کل)
                          </span>
                        )}
                        {fest && (
                          <span className="px-1.5 py-0.5 text-[10px] font-black bg-[#C9A96A] text-[#070708] rounded-[2px]">
                            جشنواره
                          </span>
                        )}
                      </div>
                    </td>
                    {availableTiers.map((t) => {
                      const cell = computePriceCell(branchSlug, t.id, s, months)!;
                      const isSel = Boolean(onSelectCell && selectedPlanId === cell.id);
                      return (
                        <td key={t.id} className="p-3">
                          {onSelectCell ? (
                            <button
                              type="button"
                              onClick={() => onSelectCell(cell)}
                              className={`w-full min-h-[40px] px-2 py-1 text-right rounded-[2px] border font-black cursor-pointer transition-colors ${
                                isSel
                                  ? 'border-[#C9A96A] bg-[#C9A96A] text-[#070708]'
                                  : 'border-[#F2EFE9]/12 text-[#F2EFE9] hover:border-[#C9A96A] hover:text-[#C9A96A]'
                              }`}
                            >
                              {toPersianDigits(cell.finalToman.toLocaleString('en-US'))}
                            </button>
                          ) : (
                            <span className="font-black text-[#F2EFE9]">
                              {toPersianDigits(cell.finalToman.toLocaleString('en-US'))}{' '}
                              <span className="text-[10px] font-normal text-[#8A857B]">تومان</span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Footer note & Festival shortcut */}
      {!onSelectCell && branchInFestival && onOpenFestival && (
        <div className="pt-3 border-t border-[#F2EFE9]/10 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-[#8A857B]">
            دوره‌های <strong className="text-[#C9A96A]">۳ ماهه ۱۶ و ۲۶ جلسه‌ای</strong> در ۴ شعبه (به‌جز پریمیوم) مشمول جشنواره ویژه هستند.
          </p>
          <button
            type="button"
            onClick={() => onOpenFestival(branchSlug)}
            className="min-h-[42px] px-3.5 py-2 inline-flex items-center gap-1.5 bg-[#C9A96A]/15 border border-[#C9A96A]/50 text-[#C9A96A] text-xs font-extrabold rounded-[2px] hover:bg-[#C9A96A] hover:text-[#070708] transition-colors cursor-pointer"
          >
            <span>مشاهده صفحه جشنواره</span>
            <ArrowUpLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
