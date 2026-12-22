import { toPersianDigits } from '../lib/jalali.ts';

export type BranchSlug =
  | 'premium'
  | 'plus-men'
  | 'plus-women'
  | 'standard-men'
  | 'standard-women';

export type ServiceTier = 'public' | 'private' | 'vip';
export type MonthlySessions = 8 | 12 | 16 | 26;
export type PackageMonths = 1 | 2 | 3 | 6;

export interface ServiceTierMeta {
  id: ServiceTier;
  label: string;
  shortLabel: string;
  description: string;
}

export interface DurationMeta {
  months: PackageMonths;
  durationDays: number;
  label: string;
  discountPercent: number;
  bonusSessions: number;
  perkLabel: string | null;
}

export interface BranchPricingMatrix {
  branchSlug: BranchSlug;
  /** Base 1-month prices in Toman per service tier & monthly session count */
  baseMonthlyToman: Record<ServiceTier, Record<MonthlySessions, number>>;
}

export interface ComputedPriceCell {
  id: string;
  branchSlug: BranchSlug;
  tier: ServiceTier;
  tierLabel: string;
  sessionsPerMonth: MonthlySessions;
  months: PackageMonths;
  durationDays: number;
  baseMonthlyToman: number;
  originalToman: number;
  finalToman: number;
  savingsToman: number;
  discountPercent: number;
  baseSessions: number;
  bonusSessions: number;
  totalSessions: number;
  perSessionToman: number;
  isFestivalEligible: boolean;
}

export const SERVICE_TIERS: ServiceTierMeta[] = [
  {
    id: 'public',
    label: 'عمومی',
    shortLabel: 'عمومی',
    description: 'استفاده کامل از سالن بدنسازی، دستگاه‌ها و امکانات رفاهی شعبه',
  },
  {
    id: 'private',
    label: 'خصوصی',
    shortLabel: 'خصوصی',
    description: 'تمرین هدفمند با برنامه‌ریزی و نظارت مستقیم مربی اختصاصی',
  },
  {
    id: 'vip',
    label: 'VIP',
    shortLabel: 'VIP',
    description: 'بالاترین سطح مربیگری، پیگیری کامل و خدمات اختصاصی ویژه',
  },
];

export const MONTHLY_SESSION_OPTIONS: MonthlySessions[] = [8, 12, 16, 26];

export const PACKAGE_DURATIONS: DurationMeta[] = [
  {
    months: 1,
    durationDays: 30,
    label: '۱ ماهه',
    discountPercent: 0,
    bonusSessions: 0,
    perkLabel: null,
  },
  {
    months: 2,
    durationDays: 60,
    label: '۲ ماهه',
    discountPercent: 5,
    bonusSessions: 3,
    perkLabel: '۵٪ تخفیف + ۳ جلسه هدیه',
  },
  {
    months: 3,
    durationDays: 90,
    label: '۳ ماهه',
    discountPercent: 10,
    bonusSessions: 5,
    perkLabel: '۱۰٪ تخفیف + ۵ جلسه هدیه',
  },
  {
    months: 6,
    durationDays: 180,
    label: '۶ ماهه',
    discountPercent: 15,
    bonusSessions: 10,
    perkLabel: '۱۵٪ تخفیف + ۱۰ جلسه هدیه',
  },
];

/** Active promotional festival rules & copy (edit description once final campaign copy arrives) */
export const PROSHOT_FESTIVAL_CONFIG = {
  eyebrow: 'PROSHOT 3-MONTH FESTIVAL',
  badge: 'جشنواره ویژه پروشات',
  title: 'جشنواره اشتراک‌های ۳ ماهه پروشات',
  subtitle:
    'مخصوص تمام شعب پروشات شیراز به‌جز شعبه پریمیوم — ویژه اشتراک‌های ۳ ماهه ۱۶ جلسه‌ای و ۲۶ جلسه‌ای.',
  description:
    'در جشنواره ویژه باشگاه‌های ورزشی پروشات، ثبت‌نام در دوره‌های ۳ ماهه ۱۶ جلسه‌ای و ۲۶ جلسه‌ای در ۴ شعبه پلاس بانوان (سلطانیه)، پلاس آقایان (سلطانیه)، ملاصدرا و خاکشناسی شامل مزایای ویژه جشنواره (به همراه ۱۰٪ تخفیف دوره ۳ ماهه و ۵ جلسه هدیه) می‌شود. برای بهره‌مندی از شرایط جشنواره و دریافت جزئیات دقیق، مستقیم با پذیرش شعبه مورد نظر خود تماس بگیرید.',
  eligibleBranches: ['plus-women', 'plus-men', 'standard-men', 'standard-women'] as BranchSlug[],
  excludedBranches: ['premium'] as BranchSlug[],
  eligibleMonths: 3 as PackageMonths,
  eligibleSessions: [16, 26] as MonthlySessions[],
  highlights: [
    'شامل ۴ شعبه: پلاس بانوان، پلاس آقایان، ملاصدرا و خاکشناسی',
    'صرفاً ویژه دوره‌های ۳ ماهه — ۱۶ جلسه‌ای (۵۳ جلسه کل) و ۲۶ جلسه‌ای (۸۳ جلسه کل)',
    'شامل ۱۰٪ تخفیف دوره ۳ ماهه + ۵ جلسه هدیه روی هر بسته',
    'شعبه پریمیوم (سروناز) مشمول این جشنواره نمی‌باشد',
  ],
};

/** Verified per-branch pricing matrices (add other branches here as their sheets arrive) */
export const BRANCH_PRICING_MATRICES: Partial<Record<BranchSlug, BranchPricingMatrix>> = {
  'plus-women': {
    branchSlug: 'plus-women',
    baseMonthlyToman: {
      public: { 8: 4_800_000, 12: 5_500_000, 16: 6_000_000, 26: 7_000_000 },
      private: { 8: 6_500_000, 12: 7_500_000, 16: 8_500_000, 26: 9_500_000 },
      vip: { 8: 10_000_000, 12: 11_000_000, 16: 11_500_000, 26: 13_000_000 },
    },
  },
};

export function isFestivalEligible(
  branchSlug: string,
  months: number,
  sessionsPerMonth: number
): boolean {
  return (
    PROSHOT_FESTIVAL_CONFIG.eligibleBranches.includes(branchSlug as BranchSlug) &&
    months === PROSHOT_FESTIVAL_CONFIG.eligibleMonths &&
    PROSHOT_FESTIVAL_CONFIG.eligibleSessions.includes(sessionsPerMonth as MonthlySessions)
  );
}

export function getBranchPricingMatrix(branchSlug: string): BranchPricingMatrix | null {
  return BRANCH_PRICING_MATRICES[branchSlug as BranchSlug] || null;
}

export function computePriceCell(
  branchSlug: BranchSlug,
  tier: ServiceTier,
  sessionsPerMonth: MonthlySessions,
  months: PackageMonths
): ComputedPriceCell | null {
  const matrix = BRANCH_PRICING_MATRICES[branchSlug];
  if (!matrix) return null;
  const dur = PACKAGE_DURATIONS.find((d) => d.months === months);
  const tierMeta = SERVICE_TIERS.find((t) => t.id === tier);
  if (!dur || !tierMeta) return null;

  const baseMonthly = matrix.baseMonthlyToman[tier][sessionsPerMonth];
  const originalToman = baseMonthly * months;
  const finalToman = Math.round((originalToman * (100 - dur.discountPercent)) / 100);
  const savingsToman = originalToman - finalToman;
  const baseSessions = sessionsPerMonth * months;
  const totalSessions = baseSessions + dur.bonusSessions;
  const perSessionToman = Math.round(finalToman / totalSessions);

  return {
    id: `${branchSlug}-${tier}-${sessionsPerMonth}-${months}m`,
    branchSlug,
    tier,
    tierLabel: tierMeta.label,
    sessionsPerMonth,
    months,
    durationDays: dur.durationDays,
    baseMonthlyToman: baseMonthly,
    originalToman,
    finalToman,
    savingsToman,
    discountPercent: dur.discountPercent,
    baseSessions,
    bonusSessions: dur.bonusSessions,
    totalSessions,
    perSessionToman,
    isFestivalEligible: isFestivalEligible(branchSlug, months, sessionsPerMonth),
  };
}

export interface MembershipPlanTier {
  id: string;
  branchSlug: BranchSlug;
  title: string;
  durationDays: number;
  sessionsLabel: string;
  badge?: string;
  priceToman: number | null;
  features: string[];
}

export interface BranchPaymentAccount {
  branchSlug: BranchSlug;
  bankName: string;
  accountHolder: string;
  cardNumber: string | null;
  sheba?: string | null;
}

const PREMIUM_FEATURES = [
  'دسترسی کامل به دستگاه‌های Technogym و وزنه آزاد',
  'مجموعه آبی اختصاصی: سونای فنلاندی، جکوزی و آب سرد',
  'کارت تردد دیجیتال و برنامه تمرینی در پنل اعضا',
];

const PLUS_MEN_FEATURES = [
  'سالن کامل بدنسازی، وزنه آزاد و بخش هوازی مجهز',
  'دسترسی به سونای خشک، جکوزی و فضای تمرینات عملکردی',
  'کارت تردد دیجیتال و سابقه حضور در پنل اعضا',
];

const PLUS_WOMEN_FEATURES = [
  'سالن اختصاصی بانوان و دستگاه‌های فرم‌دهی',
  'سونای خشک، جکوزی و فضای آرام ریکاوری بانوان',
  'کارت تردد دیجیتال و پیگیری برنامه در پنل اعضا',
];

const STANDARD_MEN_FEATURES = [
  'سالن بدنسازی، سیم‌کش‌های چندکاره و بخش هوازی',
  'کمد اختصاصی، فضای منظم و بوفه تغذیه ورزشی',
  'کارت تردد دیجیتال و سابقه حضور در پنل اعضا',
];

const STANDARD_WOMEN_FEATURES = [
  'فضای تمرینی آرام، مدرن و کاملاً اختصاصی بانوان',
  'رختکن مجهز و تمرین اختصاصی زیر نظر مربیان بانو',
  'کارت تردد دیجیتال و پیگیری برنامه در پنل اعضا',
];

function buildBranchPlans(
  branchSlug: BranchSlug,
  features: string[]
): MembershipPlanTier[] {
  return [
    {
      id: `${branchSlug}-1m`,
      branchSlug,
      title: 'اشتراک ۱ ماهه',
      durationDays: 30,
      sessionsLabel: 'تردد نامحدود ۳۰ روزه',
      priceToman: null,
      features,
    },
    {
      id: `${branchSlug}-3m`,
      branchSlug,
      title: 'اشتراک ۳ ماهه',
      durationDays: 90,
      sessionsLabel: 'تردد نامحدود ۹۰ روزه',
      badge: 'محبوب‌ترین',
      priceToman: null,
      features,
    },
    {
      id: `${branchSlug}-6m`,
      branchSlug,
      title: 'اشتراک ۶ ماهه',
      durationDays: 180,
      sessionsLabel: 'تردد نامحدود ۱۸۰ روزه',
      priceToman: null,
      features,
    },
    {
      id: `${branchSlug}-12m`,
      branchSlug,
      title: 'اشتراک یک‌ساله',
      durationDays: 365,
      sessionsLabel: 'تردد نامحدود ۳۶۵ روزه',
      badge: 'به‌صرفه‌ترین',
      priceToman: null,
      features,
    },
  ];
}

// Single source of truth for all branch prices (fill priceToman values when ready)
export const MEMBERSHIP_PLANS: MembershipPlanTier[] = [
  ...buildBranchPlans('premium', PREMIUM_FEATURES),
  ...buildBranchPlans('plus-men', PLUS_MEN_FEATURES),
  ...buildBranchPlans('plus-women', PLUS_WOMEN_FEATURES),
  ...buildBranchPlans('standard-men', STANDARD_MEN_FEATURES),
  ...buildBranchPlans('standard-women', STANDARD_WOMEN_FEATURES),
];

// Single source of truth for branch card-to-card accounts (Saman Bank shared across non-Premium branches)
export const BRANCH_PAYMENT_ACCOUNTS: BranchPaymentAccount[] = [
  {
    branchSlug: 'premium',
    bankName: 'اطلاعات بانکی شعبه پریمیوم',
    accountHolder: 'مجموعه باشگاه‌های ورزشی پروشات',
    cardNumber: null,
    sheba: null,
  },
  {
    branchSlug: 'plus-men',
    bankName: 'بانک سامان',
    accountHolder: 'بیژن پور شیروان گرائی',
    cardNumber: '6219861075728674',
    sheba: 'IR910560910180002193097002',
  },
  {
    branchSlug: 'plus-women',
    bankName: 'بانک سامان',
    accountHolder: 'بیژن پور شیروان گرائی',
    cardNumber: '6219861075728674',
    sheba: 'IR910560910180002193097002',
  },
  {
    branchSlug: 'standard-men',
    bankName: 'بانک سامان',
    accountHolder: 'بیژن پور شیروان گرائی',
    cardNumber: '6219861075728674',
    sheba: 'IR910560910180002193097002',
  },
  {
    branchSlug: 'standard-women',
    bankName: 'بانک سامان',
    accountHolder: 'بیژن پور شیروان گرائی',
    cardNumber: '6219861075728674',
    sheba: 'IR910560910180002193097002',
  },
];

export function getPlansForBranch(branchSlug: string): MembershipPlanTier[] {
  return MEMBERSHIP_PLANS.filter((p) => p.branchSlug === branchSlug);
}

const FEATURES_BY_BRANCH: Record<BranchSlug, string[]> = {
  premium: PREMIUM_FEATURES,
  'plus-men': PLUS_MEN_FEATURES,
  'plus-women': PLUS_WOMEN_FEATURES,
  'standard-men': STANDARD_MEN_FEATURES,
  'standard-women': STANDARD_WOMEN_FEATURES,
};

export function getPlanById(planId: string): MembershipPlanTier | undefined {
  const direct = MEMBERSHIP_PLANS.find((p) => p.id === planId);
  if (direct) return direct;

  // Support structured matrix plan IDs: <branchSlug>-<tier>-<sessions>-<months>m
  const m = planId.match(/^(premium|plus-men|plus-women|standard-men|standard-women)-(public|private|vip)-(8|12|16|26)-(1|2|3|6)m$/);
  if (!m) return undefined;
  const branchSlug = m[1] as BranchSlug;
  const tier = m[2] as ServiceTier;
  const sessions = Number(m[3]) as MonthlySessions;
  const months = Number(m[4]) as PackageMonths;
  const cell = computePriceCell(branchSlug, tier, sessions, months);
  if (!cell) return undefined;

  const bonusText = cell.bonusSessions > 0 ? ` + ${toPersianDigits(cell.bonusSessions)} جلسه هدیه` : '';
  return {
    id: cell.id,
    branchSlug,
    title: `اشتراک ${toPersianDigits(months)} ماهه ${cell.tierLabel} — ${toPersianDigits(sessions)} جلسه`,
    durationDays: cell.durationDays,
    sessionsLabel: `${toPersianDigits(cell.totalSessions)} جلسه کل (${toPersianDigits(cell.baseSessions)}${bonusText})`,
    badge: cell.isFestivalEligible ? 'شامل جشنواره' : undefined,
    priceToman: cell.finalToman,
    features: FEATURES_BY_BRANCH[branchSlug],
  };
}

export function getPaymentAccountForBranch(
  branchSlug: string
): BranchPaymentAccount | undefined {
  return BRANCH_PAYMENT_ACCOUNTS.find((a) => a.branchSlug === branchSlug);
}

export function formatToman(priceToman: number | null | undefined): string {
  if (typeof priceToman !== 'number' || !Number.isFinite(priceToman) || priceToman <= 0) {
    return 'تعرفه به‌زودی / استعلام از پذیرش';
  }
  return `${toPersianDigits(priceToman.toLocaleString('en-US'))} تومان`;
}

export function formatCardNumber(cardNumber: string): string {
  const digits = cardNumber.replace(/\D/g, '');
  return digits.replace(/(\d{4})(?=\d)/g, '$1 - ');
}
