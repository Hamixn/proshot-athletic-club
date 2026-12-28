import { toPersianDigits } from '../lib/jalali.ts';

export type BranchSlug =
  | 'premium'
  | 'plus-men'
  | 'plus-women'
  | 'standard-men'
  | 'standard-women';

export type ServiceTier = 'public' | 'private' | 'vip';
export type MonthlySessions = 8 | 12 | 16 | 26;
export type PackageMonths = 1 | 2 | 3;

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
  availableTiers: ServiceTier[];
  /** Optional subset of monthly sessions allowed for 2+ month packages */
  multiMonthSessions?: MonthlySessions[];
  hasBonusSessions?: boolean;
  /** Base 1-month prices in Toman per service tier & monthly session count */
  baseMonthlyToman: Partial<Record<ServiceTier, Record<MonthlySessions, number>>>;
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
  // 6-month packages paused until end of year
];

/** Active promotional festival rules & copy (Yalda Winter Festival: 1–15 Dey 1405) */
export const PROSHOT_FESTIVAL_CONFIG = {
  eyebrow: 'YALDA WINTER FESTIVAL · ۱ تا ۱۵ دی‌ماه ۱۴۰۵',
  badge: 'جشنواره زمستانی یلدا',
  title: 'بلندترین شب سال، پرقدرت‌ترین آغاز زمستان',
  subtitle:
    'تمدید و ثبت‌نام دوره‌های ۳ ماهه (۱۶ و ۲۶ جلسه‌ای) — ویژه ۴ شعبه پروشات به‌جز شعبه پریمیوم.',
  description:
    'از ۱ تا ۱۵ دی‌ماه ۱۴۰۵ با ثبت‌نام یا تمدید اشتراک ۳ ماهه (۱۶ جلسه‌ای یا ۲۶ جلسه‌ای) در ۴ شعبه مشمول پروشات، هدایای قطعی ۲۰ روز تمرین اضافه و ۱,۰۰۰,۰۰۰ تومان شارژ کافه/رستوران را بلافاصله دریافت کنید و وارد قرعه‌کشی بزرگ (۲ بلیط سفر به کیش با هتل ۵ ستاره + اشتراک رایگان) شوید.',
  dateWindowLabel: '۱ تا ۱۵ دی‌ماه ۱۴۰۵',
  drawDateLabel: 'زمان قرعه‌کشی: استعلام از پذیرش',
  /** Exclusive cutoff: midnight after 15 Dey 1405 (Jan 5, 2027), Tehran time */
  deadlineIso: '2027-01-06T00:00:00+03:30',
  eligibleBranches: ['plus-women', 'plus-men', 'standard-men', 'standard-women'] as BranchSlug[],
  excludedBranches: ['premium'] as BranchSlug[],
  eligibleMonths: 3 as PackageMonths,
  eligibleSessions: [16, 26] as MonthlySessions[],
  cafeCreditToman: 1_000_000,
  extraDays: 20,
  guaranteedGifts: [
    {
      title: '۲۰ روز تمرین اضافه',
      subtitle: 'هدیه مستقیم و قطعی روی اشتراک (۱۱۰ روز اعتبار به‌جای ۹۰ روز)',
      badge: 'قطعی',
    },
    {
      title: '۱,۰۰۰,۰۰۰ تومان شارژ کافه یا رستوران',
      subtitle: 'اعتبار واقعی برای استفاده از کافه و رستوران سلامت پروشات',
      badge: 'قطعی',
    },
    {
      title: '۱ شانس قرعه‌کشی بزرگ',
      subtitle: 'ثبت خودکار در قرعه‌کشی سفر کیش و اشتراک رایگان',
      badge: 'قطعی',
    },
  ],
  lotteryPrizes: [
    {
      rank: 'جایزه نفر اول',
      title: '۲ بلیط سفر به کیش',
      subtitle: 'به همراه اقامت کامل در هتل ۵ ستاره',
      highlight: true,
    },
    {
      rank: 'نفرات دوم تا پنجم (۴ برنده)',
      title: '۲ ماه اشتراک رایگان باشگاه',
      subtitle: 'برای هر یک از ۴ برنده قرعه‌کشی جشنواره',
      highlight: false,
    },
  ],
  highlights: [
    '۲۰ روز تمرین اضافه + ۱,۰۰۰,۰۰۰ تومان شارژ کافه/رستوران (قطعی برای همه)',
    'قرعه‌کشی: ۲ بلیط کیش با هتل ۵ ستاره + ۴ اشتراک ۲ ماهه رایگان',
    'ویژه دوره‌های ۳ ماهه ۱۶ و ۲۶ جلسه‌ای در ۴ شعبه (پلاس، ملاصدرا/جمالی، خاکشناسی)',
    'مهلت محدود از ۱ تا ۱۵ دی‌ماه ۱۴۰۵ — شعبه پریمیوم (سروناز) خارج از جشنواره است',
  ],
};

/** Verified per-branch pricing matrices (add other branches here as their sheets arrive) */
export const BRANCH_PRICING_MATRICES: Partial<Record<BranchSlug, BranchPricingMatrix>> = {
  'plus-women': {
    branchSlug: 'plus-women',
    availableTiers: ['public', 'private', 'vip'],
    hasBonusSessions: true,
    baseMonthlyToman: {
      public: { 8: 4_800_000, 12: 5_500_000, 16: 6_000_000, 26: 7_000_000 },
      private: { 8: 6_500_000, 12: 7_500_000, 16: 8_500_000, 26: 9_500_000 },
      vip: { 8: 10_000_000, 12: 11_000_000, 16: 11_500_000, 26: 13_000_000 },
    },
  },
  'standard-women': {
    branchSlug: 'standard-women',
    availableTiers: ['public', 'private'],
    multiMonthSessions: [12, 16, 26],
    hasBonusSessions: false,
    baseMonthlyToman: {
      public: { 8: 3_500_000, 12: 4_200_000, 16: 4_500_000, 26: 5_500_000 },
      private: { 8: 5_000_000, 12: 6_000_000, 16: 6_500_000, 26: 7_500_000 },
    },
  },
};

export function getMatrixTiers(matrix: BranchPricingMatrix): ServiceTierMeta[] {
  return SERVICE_TIERS.filter((t) => matrix.availableTiers.includes(t.id));
}

export function getMatrixSessionsForDuration(
  matrix: BranchPricingMatrix,
  months: number
): MonthlySessions[] {
  return months > 1 && matrix.multiMonthSessions
    ? matrix.multiMonthSessions
    : MONTHLY_SESSION_OPTIONS;
}

/** The offer remains available throughout 15 Dey; midnight is exclusive. */
export function isFestivalActive(now = Date.now()): boolean {
  return now < Date.parse(PROSHOT_FESTIVAL_CONFIG.deadlineIso);
}

export function isFestivalEligible(
  branchSlug: string,
  months: number,
  sessionsPerMonth: number,
  now = Date.now()
): boolean {
  return (
    isFestivalActive(now) &&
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
  if (!matrix.availableTiers.includes(tier)) return null;
  if (months > 1 && matrix.multiMonthSessions && !matrix.multiMonthSessions.includes(sessionsPerMonth)) {
    return null;
  }
  const dur = PACKAGE_DURATIONS.find((d) => d.months === months);
  const tierMeta = SERVICE_TIERS.find((t) => t.id === tier);
  const tierPrices = matrix.baseMonthlyToman[tier];
  if (!dur || !tierMeta || !tierPrices) return null;

  const baseMonthly = tierPrices[sessionsPerMonth];
  const originalToman = baseMonthly * months;
  const finalToman = Math.round((originalToman * (100 - dur.discountPercent)) / 100);
  const savingsToman = originalToman - finalToman;
  const baseSessions = sessionsPerMonth * months;
  const bonusSessions = matrix.hasBonusSessions === false ? 0 : dur.bonusSessions;
  const totalSessions = baseSessions + bonusSessions;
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
    bonusSessions,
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
  originalToman?: number;
  discountPercent?: number;
  totalSessions?: number;
  group?: 'short' | '3m' | '6m' | '12m';
  features: string[];
}

export interface BranchPaymentAccount {
  branchSlug: BranchSlug;
  bankName: string;
  accountHolder: string;
  cardNumber: string | null;
  sheba?: string | null;
  alternateAccounts?: Array<{
    bankName: string;
    accountHolder: string;
    cardNumber: string;
    sheba?: string | null;
  }>;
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
    // 6-month packages paused until end of year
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

/** Official Proshot Premium 1405 pricing sheet (all prices in Toman) */
export const PREMIUM_OFFICIAL_PLANS: MembershipPlanTier[] = [
  {
    id: 'premium-guest-1s',
    branchSlug: 'premium',
    title: 'تک‌جلسه با مهمان (با معرف)',
    durationDays: 1,
    sessionsLabel: '۱ جلسه · با معرفی عضو مجموعه',
    priceToman: 3_000_000,
    totalSessions: 1,
    group: 'short',
    features: PREMIUM_FEATURES,
  },
  {
    id: 'premium-12s-1m',
    branchSlug: 'premium',
    title: '۱۲ جلسه یک‌ماهه',
    durationDays: 30,
    sessionsLabel: '۱۲ جلسه · اعتبار ۳۰ روزه',
    priceToman: 31_000_000,
    totalSessions: 12,
    group: 'short',
    features: PREMIUM_FEATURES,
  },
  {
    id: 'premium-26s-1m',
    branchSlug: 'premium',
    title: '۲۶ جلسه یک‌ماهه',
    durationDays: 30,
    sessionsLabel: '۲۶ جلسه · اعتبار ۳۰ روزه',
    priceToman: 33_000_000,
    totalSessions: 26,
    group: 'short',
    features: PREMIUM_FEATURES,
  },
  {
    id: 'premium-26s-2m',
    branchSlug: 'premium',
    title: '۲۶ جلسه دوماهه',
    durationDays: 60,
    sessionsLabel: '۲۶ جلسه · اعتبار ۶۰ روزه',
    priceToman: 42_000_000,
    totalSessions: 26,
    group: 'short',
    features: PREMIUM_FEATURES,
  },
  {
    id: 'premium-36s-3m',
    branchSlug: 'premium',
    title: '۳۶ جلسه سه‌ماهه',
    durationDays: 90,
    sessionsLabel: '۳۶ جلسه (ماهی ۱۲ جلسه) · ۱۰٪ تخفیف',
    priceToman: 83_700_000,
    originalToman: 93_000_000,
    discountPercent: 10,
    totalSessions: 36,
    group: '3m',
    features: PREMIUM_FEATURES,
  },
  {
    id: 'premium-78s-3m',
    branchSlug: 'premium',
    title: '۷۸ جلسه سه‌ماهه',
    durationDays: 90,
    sessionsLabel: '۷۸ جلسه (ماهی ۲۶ جلسه) · ۱۰٪ تخفیف',
    badge: 'محبوب‌ترین',
    priceToman: 89_100_000,
    originalToman: 99_000_000,
    discountPercent: 10,
    totalSessions: 78,
    group: '3m',
    features: PREMIUM_FEATURES,
  },
  // 6-month packages paused until end of year
  {
    id: 'premium-144s-12m',
    branchSlug: 'premium',
    title: '۱۴۴ جلسه یک‌ساله',
    durationDays: 365,
    sessionsLabel: '۱۴۴ جلسه (ماهی ۱۲ جلسه) · ۲۰٪ تخفیف',
    priceToman: 297_600_000,
    originalToman: 372_000_000,
    discountPercent: 20,
    totalSessions: 144,
    group: '12m',
    features: PREMIUM_FEATURES,
  },
  {
    id: 'premium-312s-12m',
    branchSlug: 'premium',
    title: '۳۱۲ جلسه یک‌ساله',
    durationDays: 365,
    sessionsLabel: '۳۱۲ جلسه (ماهی ۲۶ جلسه) · ۲۰٪ تخفیف',
    badge: 'به‌صرفه‌ترین',
    priceToman: 316_800_000,
    originalToman: 396_000_000,
    discountPercent: 20,
    totalSessions: 312,
    group: '12m',
    features: PREMIUM_FEATURES,
  },
];

// Single source of truth for all branch prices (fill priceToman values when ready)
export const MEMBERSHIP_PLANS: MembershipPlanTier[] = [
  ...PREMIUM_OFFICIAL_PLANS,
  ...buildBranchPlans('plus-men', PLUS_MEN_FEATURES),
  ...buildBranchPlans('plus-women', PLUS_WOMEN_FEATURES),
  ...buildBranchPlans('standard-men', STANDARD_MEN_FEATURES),
  ...buildBranchPlans('standard-women', STANDARD_WOMEN_FEATURES),
];

const SHARED_MELLAT_ACCOUNT = {
  bankName: 'بانک ملت',
  accountHolder: 'بیژن پور شیروان گرائی',
  cardNumber: '6104337828665040',
  sheba: 'IR680120000000004376745281',
};

// Single source of truth for branch card-to-card accounts (Saman & Mellat shared across non-Premium branches)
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
    alternateAccounts: [SHARED_MELLAT_ACCOUNT],
  },
  {
    branchSlug: 'plus-women',
    bankName: 'بانک سامان',
    accountHolder: 'بیژن پور شیروان گرائی',
    cardNumber: '6219861075728674',
    sheba: 'IR910560910180002193097002',
    alternateAccounts: [SHARED_MELLAT_ACCOUNT],
  },
  {
    branchSlug: 'standard-men',
    bankName: 'بانک سامان',
    accountHolder: 'بیژن پور شیروان گرائی',
    cardNumber: '6219861075728674',
    sheba: 'IR910560910180002193097002',
    alternateAccounts: [SHARED_MELLAT_ACCOUNT],
  },
  {
    branchSlug: 'standard-women',
    bankName: 'بانک سامان',
    accountHolder: 'بیژن پور شیروان گرائی',
    cardNumber: '6219861075728674',
    sheba: 'IR910560910180002193097002',
    alternateAccounts: [SHARED_MELLAT_ACCOUNT],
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

  // Support structured matrix plan IDs: <branchSlug>-<tier>-<sessions>-<months>m (6m paused until end of year)
  const m = planId.match(/^(premium|plus-men|plus-women|standard-men|standard-women)-(public|private|vip)-(8|12|16|26)-(1|2|3)m$/);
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
