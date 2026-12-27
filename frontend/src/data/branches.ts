export interface ShirazBranchInfo {
  id: number;
  slug: 'premium' | 'plus-men' | 'plus-women' | 'standard-men' | 'standard-women';
  name: string;
  shortName: string;
  district: string;
  genderPolicy: 'mixed' | 'men' | 'women';
  genderLabel: string;
  address: string;
  phone: string | null;
  phoneDisplay: string | null;
  mapQuery: string;
  image: string;
  secondaryImage: string;
  gallery?: string[];
  facilities: string[];
  isPremium: boolean;
}

export const SHIRAZ_BRANCHES: ShirazBranchInfo[] = [
  {
    id: 1,
    slug: 'premium',
    name: 'پروشات پریمیوم (سروناز)',
    shortName: 'شعبه پریمیوم — سروناز',
    district: 'بلوار ارم / خیابان سروناز',
    genderPolicy: 'men',
    genderLabel: 'ویژه آقایان',
    address: 'شیراز، بلوار ارم، خیابان جهاد سازندگی، خیابان سروناز',
    phone: '07138440107',
    phoneDisplay: '۰۷۱-۳۸۴۴۰۱۰۷',
    mapQuery: 'شیراز خیابان سروناز باشگاه پروشات',
    image: 'img/premium-strength.webp',
    secondaryImage: 'img/premium-spa.webp',
    gallery: [
      'img/premium-strength.webp',
      'img/premium-spa.webp',
      'img/premium-cardio.webp',
      'img/premium-lockers.webp',
    ],
    facilities: [
      'مجموعه کامل دستگاه‌های Technogym ایتالیا و بخش وزنه آزاد',
      'مجموعه آبی اختصاصی: سونای فنلاندی، جکوزی و حوضچه آب سرد',
      'کافی‌شاپ، اسموتی‌بار و فضای استراحت پس از تمرین',
      'برنامه اختصاصی تمرین و تغذیه زیر نظر مربی در پنل اعضا',
    ],
    isPremium: true,
  },
  {
    id: 2,
    slug: 'plus-men',
    name: 'پروشات پلاس (قدوسی — آقایان)',
    shortName: 'شعبه پلاس — آقایان',
    district: 'میدان مطهری / قدوسی شرقی',
    genderPolicy: 'men',
    genderLabel: 'ویژه آقایان',
    address: 'شیراز، میدان مطهری، ابتدای بلوار قدوسی شرقی، مجتمع تجاری سلطانیه',
    phone: '07138440107',
    phoneDisplay: '۰۷۱-۳۸۴۴۰۱۰۷',
    mapQuery: 'شیراز میدان مطهری مجتمع سلطانیه باشگاه پروشات',
    image: 'img/plus-men.webp',
    secondaryImage: 'img/plus-men-cardio.webp',
    gallery: [
      'img/plus-men.webp',
      'img/plus-men-cardio.webp',
      'img/plus-men-strength.webp',
      'img/plus-men-logo.webp',
    ],
    facilities: [
      'دستگاه‌های حرفه‌ای بدنسازی، رک‌های اسکات و دمبل‌های استاندارد',
      'بخش هوازی مجهز، تردمیل‌های مدرن و فضای تمرینات عملکردی',
      'سونای خشک، جکوزی و بوفه تغذیه و مکمل‌های ورزشی',
      'آنالیز بدن و برنامه ماهانه تمرین و رژیم در پنل اعضا',
    ],
    isPremium: false,
  },
  {
    id: 3,
    slug: 'plus-women',
    name: 'پروشات پلاس بانوان (قدوسی شرقی)',
    shortName: 'شعبه پلاس — بانوان',
    district: 'قدوسی شرقی',
    genderPolicy: 'women',
    genderLabel: 'ویژه بانوان',
    address: 'شیراز، ابتدای بلوار قدوسی شرقی، مجتمع تجاری سلطانیه',
    phone: '07138440112',
    phoneDisplay: '۰۷۱-۳۸۴۴۰۱۱۲',
    mapQuery: 'شیراز بلوار قدوسی شرقی مجتمع سلطانیه باشگاه پروشات بانوان',
    image: 'img/plus-women.jpg',
    secondaryImage: 'img/plus-women-reception.jpg',
    gallery: [
      'img/plus-women.jpg',
      'img/plus-women-reception.jpg',
      'img/plus-women-technogym.jpg',
      'img/plus-women-lockers.jpg',
    ],
    facilities: [
      'سالن اختصاصی بدنسازی و دستگاه‌های فرم‌دهی ویژه بانوان',
      'تمرینات اختصاصی و برنامه‌ریزی شخصی زیر نظر مربیان بانو',
      'سونای خشک، جکوزی و فضای آرام ریکاوری بانوان',
      'برنامه ماهانه تمرین و تغذیه زیر نظر مربیان باتجربه',
    ],
    isPremium: false,
  },
  {
    id: 4,
    slug: 'standard-men',
    name: 'پروشات ملاصدرا (آقایان)',
    shortName: 'شعبه ملاصدرا — آقایان',
    district: 'خیابان ملاصدرا / جمالی',
    genderPolicy: 'men',
    genderLabel: 'ویژه آقایان',
    address: 'شیراز، خیابان ملاصدرا، خیابان جمالی',
    phone: '07136473300',
    phoneDisplay: '۰۷۱-۳۶۴۷۳۳۰۰',
    mapQuery: 'شیراز خیابان ملاصدرا خیابان جمالی باشگاه پروشات',
    image: 'img/mollasadra.jpg',
    secondaryImage: 'img/mollasadra-treadmills.jpg',
    gallery: [
      'img/mollasadra.jpg',
      'img/mollasadra-strength.jpg',
      'img/mollasadra-treadmills.jpg',
    ],
    facilities: [
      'دستگاه‌های کامل بدنسازی، سیم‌کش‌های چندکاره و وزنه آزاد',
      'بخش مجزای هوازی برای استقامت و چربی‌سوزی',
      'فضای تمرین منظم، بوفه تغذیه و کمدهای اختصاصی',
      'دسترسی دائمی به برنامه تمرین و سابقه حضور در پنل اعضا',
    ],
    isPremium: false,
  },
  {
    id: 5,
    slug: 'standard-women',
    name: 'پروشات خاکشناسی (بانوان)',
    shortName: 'شعبه خاکشناسی — بانوان',
    district: 'خیابان خاکشناسی',
    genderPolicy: 'women',
    genderLabel: 'ویژه بانوان',
    address: 'شیراز، خیابان خاکشناسی، کوچه ۷',
    phone: '07132283545',
    phoneDisplay: '۰۷۱-۳۲۲۸۳۵۴۵',
    mapQuery: 'شیراز خیابان خاکشناسی کوچه 7 باشگاه پروشات',
    image: 'img/studio-lady.jpg',
    secondaryImage: 'img/lounge-bar.jpg',
    gallery: [
      'img/studio-lady.jpg',
      'img/lounge-bar.jpg',
      'img/proshot-kitchen.jpg',
    ],
    facilities: [
      'فضای تمرینی آرام، مدرن و اختصاصی برای بانوان',
      'دستگاه‌های کامل بدنسازی، هوازی و تمرینات اختصاصی بانوان',
      'رختکن‌های مجهز و بوفه نوشیدنی‌های سالم و رژیمی',
      'برنامه‌ریزی شخصی تمرین و تغذیه با پیگیری مداوم مربی',
    ],
    isPremium: false,
  },
];

export const PROSHOT_DISCIPLINES = [
  {
    code: '01',
    title: 'بدنسازی و تمرینات قدرتی',
    subtitle: 'دستگاه‌های استاندارد Technogym ایتالیا، بخش کامل وزنه آزاد و فضایی بدون شلوغی برای تمرین با تمرکز بالا.',
    image: 'img/hero-premium.jpg',
  },
  {
    code: '02',
    title: 'تمرینات عملکردی و هوازی',
    subtitle: 'تردمیل‌های مدرن Technogym، استر‌کلایمبر، Skillmill و فضای استاندارد هوازی برای افزایش استقامت و چربی‌سوزی.',
    image: 'img/cardio-arena.jpg',
  },
  {
    code: '03',
    title: 'شعب اختصاصی بانوان و فرم‌دهی',
    subtitle: 'سالن‌های کاملاً مجزای بانوان با دستگاه‌های استاندارد فرم‌دهی، فضای آرام و همراهی مربیان باتجربه بانو.',
    image: 'img/studio-lady.jpg',
  },
  {
    code: '04',
    title: 'سونا، جکوزی و ریکاوری',
    subtitle: 'ترکیب سونای فنلاندی، جکوزی و حوضچه آب سرد برای کاهش خستگی عضلات و بازیابی انرژی بعد از تمرین.',
    image: 'img/spa-recovery.jpg',
  },
  {
    code: '05',
    title: 'برنامه اختصاصی تمرین و تغذیه',
    subtitle: 'آنالیز ترکیب بدنی InBody و طراحی برنامه دقیق تمرین و رژیم غذایی متناسب با هدف و سبک زندگی شما.',
    image: 'img/plans-banner.jpg',
  },
  {
    code: '06',
    title: 'فضای آرام، تهویه و بار سلامت',
    subtitle: 'تهویه مطبوع مداوم، فضایی آرام و اسموتی‌بار نوشیدنی‌های سالم برای تکمیل تمرین شما.',
    image: 'img/lounge-bar.jpg',
  },
];
