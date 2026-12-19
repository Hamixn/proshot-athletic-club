import { toPersianDigits } from '../lib/jalali.ts';

export type BranchSlug =
  | 'premium'
  | 'plus-men'
  | 'plus-women'
  | 'standard-men'
  | 'standard-women';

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

export function getPlanById(planId: string): MembershipPlanTier | undefined {
  return MEMBERSHIP_PLANS.find((p) => p.id === planId);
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
