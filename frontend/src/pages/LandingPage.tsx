import React, { useState, useEffect, useRef } from 'react';
import { SHIRAZ_BRANCHES, PROSHOT_DISCIPLINES, ShirazBranchInfo } from '../data/branches';
import { AmbientShaderCanvas } from '../components/landing/AmbientShaderCanvas';
import { ParallaxFrame, RevealBlock } from '../components/landing/ParallaxFrame';
import {
  MotionRoot,
  Parallax,
  ScrollScene,
  SplitReveal,
  Magnetic,
  VelocityMarquee,
  useScrollItem,
} from '../components/motion/Motion';
import { BrandLogo, resolveAssetPath } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { ArrowUpLeft, ChevronLeft, Phone, MapPin, Menu, X, Sparkles } from 'lucide-react';
import { BranchReceptionModal } from '../components/landing/BranchReceptionModal';
import { CareersSection } from '../components/landing/CareersSection';
import { InteractivePricingExplorer } from '../components/pricing/InteractivePricingExplorer';
import { PROSHOT_FESTIVAL_CONFIG } from '../data/plans';
import { useFestivalActive } from '../hooks/useFestivalActive';

export interface LandingPageProps {
  onNavigate: (
    view: 'landing' | 'member' | 'staff' | 'festival',
    branchSlug?: string,
    memberTab?: 'pass' | 'register' | 'plans' | 'feedback'
  ) => void;
  activeBranchSlug?: string;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onNavigate,
  activeBranchSlug = 'premium',
}) => {
  const [selectedBranch, setSelectedBranch] = useState<ShirazBranchInfo>(
    () => SHIRAZ_BRANCHES.find((b) => b.slug === activeBranchSlug) || SHIRAZ_BRANCHES[0]
  );
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isReceptionOpen, setIsReceptionOpen] = useState(false);

  const festivalActive = useFestivalActive();

  const heroRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const showcaseCardRef = useRef<HTMLDivElement>(null);

  // Register hero ('exit' 0..1) and footer ('view' 0..1) with the unified rAF scroll engine
  useScrollItem(heroRef, 'exit');
  useScrollItem(footerRef, 'view');

  // Pause hero video when scrolled off-screen to save battery & GPU on mobile/desktop
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            vid.play().catch(() => {});
          } else {
            vid.pause();
          }
        });
      },
      { rootMargin: '80px 0px 80px 0px' }
    );

    io.observe(vid);
    return () => io.disconnect();
  }, []);

  const isSelectedPremium = selectedBranch.isPremium;
  const accentColor = isSelectedPremium ? '#C9A96A' : '#EDE8DF';
  const branchIndexFormatted = `0${selectedBranch.id}`;

  const handleBranchSelect = (branch: ShirazBranchInfo, scrollOnMobile = false) => {
    setSelectedBranch(branch);
    setActivePhotoIdx(0);
    if (scrollOnMobile && typeof window !== 'undefined' && window.innerWidth < 768) {
      setTimeout(() => {
        showcaseCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 60);
    }
  };

  return (
    <MotionRoot smooth={true}>
      <div className="min-h-screen bg-[#070708] text-[#F2EFE9] selection:bg-[#C9A96A] selection:text-[#070708]">
        {/* Yalda Winter Festival Top Funnel Strip */}
        {festivalActive && (
          <div className="bg-gradient-to-l from-[#6B1220] via-[#8F1D2C] to-[#6B1220] border-b border-[#C9A96A]/40">
            <button
              type="button"
              onClick={() => onNavigate('festival', 'plus-women')}
              className="w-full max-w-[1400px] mx-auto px-3.5 sm:px-10 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] sm:text-xs font-extrabold text-[#F2EFE9] hover:text-[#F5D99B] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 text-[#F5D99B] font-black">
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>جشنواره زمستانی یلدا ({PROSHOT_FESTIVAL_CONFIG.dateWindowLabel}):</span>
              </span>
              <span>۲۰ روز تمرین اضافه + ۱ میلیون شارژ کافه + قرعه‌کشی سفر کیش با هتل ۵ ستاره</span>
              <span className="px-2 py-0.5 bg-[#C9A96A] text-[#070708] text-[10px] font-black rounded-[2px] inline-flex items-center gap-1">
                <span>مشاهده شرایط</span>
                <ArrowUpLeft className="w-3 h-3" />
              </span>
            </button>
          </div>
        )}

        {/* =====================================================================
            1. ARCHITECTURAL FULL-BLEED HEADER + SCROLL PROGRESS HAIRLINE
            ===================================================================== */}
        <header className="sticky top-0 z-50 bg-[#070708] sm:bg-[#070708]/92 sm:backdrop-blur-md border-b border-[#F2EFE9]/12">
          <div className="max-w-[1400px] mx-auto px-3.5 sm:px-10 h-16 sm:h-20 flex items-center justify-between gap-3 sm:gap-4">
            <div className="flex items-center gap-3 sm:gap-5 min-w-0">
              <a href="#top" className="flex items-center shrink-0">
                <BrandLogo
                  variant="main"
                  size="md"
                />
              </a>
              <span className="hidden sm:inline-block w-px h-6 bg-[#F2EFE9]/15" />
              <span className="hidden sm:inline-block text-xs font-bold text-[#8A857B]">
                شیراز • ۵ شعبه تخصصی
              </span>
            </div>

            <nav className="hidden md:flex items-center gap-7 lg:gap-9 text-xs font-extrabold text-[#8A857B]">
              <a href="#clubs" className="hover:text-[#F2EFE9] transition-colors">
                شعب پنج‌گانه شیراز
              </a>
              <a href="#disciplines" className="hover:text-[#F2EFE9] transition-colors">
                رشته‌ها و امکانات
              </a>
              <a href="#recovery" className="hover:text-[#F2EFE9] transition-colors">
                مجموعه آبی و ریکاوری
              </a>
              <a href="#portal" className="hover:text-[#F2EFE9] transition-colors">
                پورتال اعضا
              </a>
              <a href="#careers" className="hover:text-[#C9A96A] transition-colors">
                همکاری و استخدام
              </a>
              {festivalActive && (
                <button
                  type="button"
                  onClick={() => onNavigate('festival', 'plus-women')}
                  className="inline-flex items-center gap-1 text-[#C9A96A] hover:text-[#F2EFE9] transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>جشنواره ۳ ماهه</span>
                </button>
              )}
            </nav>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setIsReceptionOpen(true)}
                className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 border border-[#C9A96A]/60 text-[#C9A96A] text-xs font-bold hover:bg-[#C9A96A] hover:text-[#070708] transition-colors cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>تماس با پذیرش شعب</span>
              </button>

              <Button
                variant="primary"
                size="sm"
                className="h-11 sm:h-9 px-4"
                onClick={() => onNavigate('member', selectedBranch.slug)}
                icon={<ArrowUpLeft className="w-3.5 h-3.5" />}
              >
                ورود اعضا
              </Button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="md:hidden w-11 h-11 flex items-center justify-center border border-[#F2EFE9]/15 text-[#F2EFE9] active:bg-[#16161A] rounded-[2px]"
                aria-label="منو"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* 2px Brass Scroll Progress Bar */}
          <div className="h-[2px] w-full bg-transparent overflow-hidden pointer-events-none">
            <div className="scroll-progress-bar h-full w-full bg-[#C9A96A]" />
          </div>

          {mobileMenuOpen && (
            <div className="md:hidden border-t border-[#F2EFE9]/12 bg-[#0A0A0C] px-5 py-4 space-y-1 text-sm font-bold">
              <a
                href="#clubs"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] py-2.5 border-b border-[#F2EFE9]/10 text-[#F2EFE9] flex items-center justify-between"
              >
                <span>شعب پنج‌گانه شیراز</span>
                <ChevronLeft className="w-4 h-4 text-[#8A857B]" />
              </a>
              <a
                href="#disciplines"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] py-2.5 border-b border-[#F2EFE9]/10 text-[#F2EFE9] flex items-center justify-between"
              >
                <span>رشته‌ها و امکانات</span>
                <ChevronLeft className="w-4 h-4 text-[#8A857B]" />
              </a>
              <a
                href="#recovery"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] py-2.5 border-b border-[#F2EFE9]/10 text-[#F2EFE9] flex items-center justify-between"
              >
                <span>مجموعه آبی و ریکاوری</span>
                <ChevronLeft className="w-4 h-4 text-[#8A857B]" />
              </a>
              <a
                href="#portal"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] py-2.5 border-b border-[#F2EFE9]/10 text-[#F2EFE9] flex items-center justify-between"
              >
                <span>پورتال دیجیتال اعضا</span>
                <ChevronLeft className="w-4 h-4 text-[#8A857B]" />
              </a>
              <a
                href="#careers"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] py-2.5 border-b border-[#F2EFE9]/10 text-[#C9A96A] font-bold flex items-center justify-between"
              >
                <span>فرصت‌های شغلی و استخدام</span>
                <ChevronLeft className="w-4 h-4 text-[#C9A96A]" />
              </a>
              {festivalActive && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('festival', 'plus-women');
                  }}
                  className="w-full min-h-[44px] py-2.5 border-b border-[#F2EFE9]/10 text-[#C9A96A] font-black flex items-center justify-between cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4" />
                    <span>جشنواره ۳ ماهه شعب پروشات</span>
                  </span>
                  <ChevronLeft className="w-4 h-4 text-[#C9A96A]" />
                </button>
              )}
              <a
                href="#contact"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] py-2.5 border-b border-[#F2EFE9]/10 text-[#F2EFE9] flex items-center justify-between"
              >
                <span>اطلاعات تماس شعب</span>
                <ChevronLeft className="w-4 h-4 text-[#8A857B]" />
              </a>

              <div className="pt-3 grid grid-cols-1 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('member', selectedBranch.slug, 'register');
                  }}
                  className="w-full min-h-[46px] py-3 bg-[#C9A96A] text-[#070708] text-xs font-extrabold flex items-center justify-center gap-2 rounded-[2px]"
                >
                  <ArrowUpLeft className="w-4 h-4" />
                  <span>ثبت‌نام آنلاین و مشاهده تعرفه‌ها</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setIsReceptionOpen(true);
                  }}
                  className="w-full min-h-[44px] py-2.5 border border-[#C9A96A]/55 text-[#C9A96A] text-xs font-bold flex items-center justify-center gap-2 rounded-[2px]"
                >
                  <Phone className="w-4 h-4" />
                  <span>تماس با پذیرش شعب و استعلام شهریه</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onNavigate('staff', selectedBranch.slug);
                  }}
                  className="w-full min-h-[44px] py-2.5 border border-[#F2EFE9]/15 text-[#8A857B] text-xs font-bold rounded-[2px]"
                >
                  ورود پرسنل پذیرش
                </button>
              </div>
            </div>
          )}
        </header>

        {/* =====================================================================
            2. MULTI-DEPTH PARALLAX HERO (Video + WebGL + Wordmark + Split Headline)
            ===================================================================== */}
        <section
          id="top"
          ref={heroRef}
          className="relative min-h-[74svh] sm:min-h-[90vh] border-b border-[#F2EFE9]/12 flex flex-col justify-between overflow-hidden"
        >
          {/* Layer 0: Scroll & Pointer Parallax Cinema Video (with Portrait Mobile Triptych Pan) */}
          <div className="absolute inset-0 z-0 overflow-hidden">
            <video
              ref={videoRef}
              autoPlay
              loop
              muted
              playsInline
              preload="auto"
              poster={resolveAssetPath(selectedBranch.image)}
              className="hero-video absolute inset-0 w-full h-full object-cover"
            >
              <source src={resolveAssetPath('video/hero-triptych.mp4')} type="video/mp4" />
              <source src={resolveAssetPath('video/hero-triptych.webm')} type="video/webm" />
            </video>
          </div>

          {/* Layer 1: Raw WebGL Volumetric Light Caustics */}
          <div className="absolute inset-0 z-[1] mix-blend-screen opacity-65 pointer-events-none">
            <AmbientShaderCanvas tone={isSelectedPremium ? 'brass' : 'silver'} />
          </div>

          {/* Layer 2: High-Contrast Architectural Vignette */}
          <div
            className="absolute inset-0 z-[2] pointer-events-none"
            style={{
              background:
                'linear-gradient(to left, rgba(7,7,8,0.95) 20%, rgba(7,7,8,0.72) 60%, rgba(7,7,8,0.88) 100%), linear-gradient(to top, #070708 6%, transparent 50%)',
            }}
          />

          {/* Layer 3: Giant Outlined Architectural Wordmark (PROSHOT) */}
          <div
            className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-[3] overflow-hidden pointer-events-none flex justify-end px-4 sm:px-12"
            dir="ltr"
            aria-hidden="true"
          >
            <span className="hero-wordmark block">PROSHOT</span>
          </div>

          {/* Layer 4: Multi-Plane Editorial Display Typography & Magnetic CTAs */}
          <div className="hero-copy-layer relative z-10 max-w-[1400px] w-full mx-auto px-3.5 sm:px-10 py-6 sm:pt-24 sm:pb-16 my-auto">
            <div className="max-w-4xl space-y-3 sm:space-y-8">
              <div className="inline-flex items-center gap-1.5 sm:gap-3 px-2 sm:px-3.5 py-1 sm:py-1.5 border border-[#C9A96A]/45 bg-[#0A0A0C]/90">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C9A96A] shrink-0" />
                <span className="text-[9px] sm:text-xs font-bold text-[#F2EFE9] leading-relaxed">
                  مجموعه باشگاه های ورزشی پروشات — شیراز
                </span>
              </div>

              <div className="space-y-1">
                <SplitReveal
                  fullText="تجربه متفاوت بدنسازی و تندرستی در شیراز."
                  className="text-2xl sm:text-6xl lg:text-7xl font-black text-[#F2EFE9] leading-[1.2] sm:leading-[1.12] drop-shadow-lg"
                  words={[
                    { t: 'تجربه' },
                    { t: 'متفاوت', br: true },
                    { t: 'بدنسازی' },
                    { t: 'و' },
                    { t: 'تندرستی' },
                    { t: 'در' },
                    { t: 'شیراز.', accent: true },
                  ]}
                />
              </div>

              <Parallax speed={-18}>
                <p className="text-[11px] sm:text-lg text-[#F2EFE9]/85 max-w-2xl leading-5 sm:leading-8 font-normal line-clamp-3 sm:line-clamp-none">
                  پنج شعبه تخصصی در شیراز با دستگاه‌های Technogym ایتالیا، مربیان حرفه‌ای، فضای اختصاصی آقایان و بانوان، تمرینات شخصی زیر نظر مربی، مجموعه آبی و ریکاوری، و پنل آنلاین اعضا.
                </p>
              </Parallax>

              {/* Responsive Thumb-Friendly CTA Row (44px+ Mobile Targets) */}
              <div className="pt-1 sm:pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-4">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Magnetic className="flex-1 sm:flex-initial">
                    <a
                      href="#clubs"
                      className="w-full sm:w-auto px-3 sm:px-7 py-2.5 sm:py-3.5 min-h-[44px] sm:h-12 inline-flex items-center justify-center rounded-[2px] bg-[#C9A96A] hover:bg-[#DFC690] text-[#070708] text-xs sm:text-sm font-extrabold transition-colors text-center whitespace-nowrap"
                    >
                      انتخاب شعبه و آدرس‌ها
                    </a>
                  </Magnetic>

                  <Magnetic className="flex-1 sm:flex-initial">
                    <button
                      type="button"
                      onClick={() => setIsReceptionOpen(true)}
                      className="w-full sm:w-auto px-2.5 sm:px-6 py-2.5 sm:py-3.5 min-h-[44px] sm:h-12 inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-[2px] border border-[#C9A96A]/60 bg-[#070708]/90 sm:bg-[#070708]/75 sm:backdrop-blur-md text-[#C9A96A] text-xs sm:text-sm font-bold hover:bg-[#C9A96A] hover:text-[#070708] hover:shadow-lg hover:shadow-[#C9A96A]/20 transition-all cursor-pointer text-center whitespace-nowrap active:scale-[0.98]"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>تماس با پذیرش و شهریه</span>
                    </button>
                  </Magnetic>
                </div>

                {/* Mobile Inline Portal Link (44px tap target) */}
                <div className="w-full sm:hidden text-center">
                  <button
                    type="button"
                    onClick={() => onNavigate('member', selectedBranch.slug)}
                    className="min-h-[44px] px-4 inline-flex items-center justify-center gap-1.5 text-xs font-bold text-[#EDE8DF]/85 hover:text-[#C9A96A] transition-colors cursor-pointer"
                  >
                    <span>ورود به پورتال دیجیتال اعضا</span>
                    <ArrowUpLeft className="w-3.5 h-3.5 text-[#C9A96A]" />
                  </button>
                </div>

                {/* Desktop Full Portal Button */}
                <div className="hidden sm:inline-block">
                  <Magnetic>
                    <Button
                      variant="outline"
                      size="lg"
                      onClick={() => onNavigate('member', selectedBranch.slug)}
                      icon={<ArrowUpLeft className="w-4 h-4" />}
                    >
                      ورود به پورتال اعضا
                    </Button>
                  </Magnetic>
                </div>
              </div>
            </div>

            {/* Subtle Architectural Scroll Cue Line (Desktop/Tablet) */}
            <div
              className="hidden sm:flex items-center gap-3 absolute left-10 bottom-8 text-[10px] font-mono text-[#8A857B]"
              dir="ltr"
              aria-hidden="true"
            >
              <span>SCROLL</span>
              <span className="w-px h-10 bg-[#F2EFE9]/15 overflow-hidden block">
                <span className="scroll-cue-line block w-full h-full bg-[#C9A96A]" />
              </span>
            </div>
          </div>

          {/* Bottom Full-Bleed 5-Branch Quick Bar (Symmetrical 1+2+2 on mobile, 5-col on desktop) */}
          <div className="relative z-10 border-t border-[#F2EFE9]/15 bg-[#070708]/95 sm:bg-[#070708]/92 sm:backdrop-blur-md">
            <div className="max-w-[1400px] mx-auto grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 divide-x divide-x-reverse divide-[#F2EFE9]/12">
              {SHIRAZ_BRANCHES.map((b) => {
                const active = selectedBranch.id === b.id;
                return (
                  <a
                    key={b.id}
                    href="#clubs"
                    onClick={() => handleBranchSelect(b, true)}
                    className={`px-2.5 sm:px-5 py-2 sm:py-4 block transition-colors relative ${
                      b.isPremium ? 'col-span-2 sm:col-span-1' : ''
                    } ${active ? 'bg-[#141418]' : 'hover:bg-[#0D0D10]'}`}
                  >
                    <div className="flex items-center justify-between gap-1.5 sm:gap-2 mb-0.5">
                      <span
                        className="text-[9px] sm:text-[11px] font-bold block truncate"
                        style={{ color: b.isPremium ? '#C9A96A' : '#8A857B' }}
                      >
                        {b.district}
                      </span>
                      <span className="text-[9px] sm:text-[10px] font-mono text-[#8A857B]/70" dir="ltr">
                        0{b.id}
                      </span>
                    </div>
                    <span className="text-[11px] sm:text-sm font-black text-[#F2EFE9] block truncate">
                      {b.shortName}
                    </span>
                    {active && (
                      <span
                        className="absolute top-0 right-0 left-0 h-[2px]"
                        style={{ backgroundColor: b.isPremium ? '#C9A96A' : '#F2EFE9' }}
                      />
                    )}
                  </a>
                );
              })}
            </div>
          </div>
        </section>

        {/* =====================================================================
            2.5 VELOCITY-REACTIVE KINETIC MARQUEE RIBBON
            ===================================================================== */}
        <div
          className="border-b border-[#F2EFE9]/12 bg-[#0B0B0D] py-3.5 overflow-hidden select-none"
          dir="ltr"
        >
          <VelocityMarquee className="text-xs font-extrabold text-[#8A857B]">
            {[...Array(2)].map((_, loopIdx) => (
              <React.Fragment key={loopIdx}>
                <span className="text-[#C9A96A]">PROSHOT PREMIUM • SARVENAZ</span>
                <span>—</span>
                <span>PROSHOT PLUS • GHODOUSI</span>
                <span>—</span>
                <span>PROSHOT PLUS WOMEN • GHODOUSI</span>
                <span>—</span>
                <span>PROSHOT MOLLASADRA • JAMALI</span>
                <span>—</span>
                <span>PROSHOT KHAKSHENASI</span>
                <span>—</span>
                <span className="text-[#F2EFE9]">TECHNOGYM STRENGTH & CARDIO</span>
                <span>—</span>
                <span>PERSONAL TRAINING • INBODY • RECOVERY</span>
                <span>—</span>
                <span>SAUNA • JACUZZI • COLD PLUNGE</span>
                <span>—</span>
              </React.Fragment>
            ))}
          </VelocityMarquee>
        </div>

        {/* =====================================================================
            3. SHIRAZ 5-CLUB DIRECTORY (Ghost Numerals, Wipe Transitions & Dual Parallax)
            ===================================================================== */}
        <section id="clubs" className="relative border-b border-[#F2EFE9]/12 overflow-hidden scroll-mt-20 sm:scroll-mt-24">
          {/* Floating Outlined Ghost Numeral Behind Section */}
          <Parallax
            speed={-65}
            className="absolute left-3 sm:left-10 top-12 z-0 pointer-events-none select-none"
            aria-hidden="true"
          >
            <span className="ghost-numeral block" dir="ltr">
              {branchIndexFormatted}
            </span>
          </Parallax>

          <div className="relative z-10 max-w-[1400px] mx-auto px-3.5 sm:px-10 py-10 sm:py-28 space-y-6 sm:space-y-12">
            <RevealBlock className="flex flex-wrap items-end justify-between gap-3 sm:gap-6 pb-4 sm:pb-8 border-b border-[#F2EFE9]/12">
              <div>
                <span className="text-[11px] sm:text-xs font-bold text-[#C9A96A] block mb-1.5 sm:mb-2">
                  شعب پروشات در شیراز
                </span>
                <h2 className="text-xl sm:text-5xl font-black text-[#F2EFE9]">
                  پنج شعبه تخصصی در بهترین نقاط شیراز
                </h2>
              </div>
              <p className="text-[11px] sm:text-sm text-[#8A857B] max-w-md leading-6 sm:leading-7">
                فضای آرام، تجهیزات استاندارد و دسترسی آسان در سطح شهر؛ شعبه نزدیک‌تر به خودتان را انتخاب کنید تا امکانات، آدرس و شماره پذیرش آن را ببینید.
              </p>
            </RevealBlock>

            {/* 5-Branch Selector Tabs (Symmetrical 2-col on mobile, 5-col on desktop) */}
            <div className="grid grid-cols-2 sm:grid-cols-5 border border-[#F2EFE9]/15 bg-[#0B0B0D] divide-y sm:divide-y-0 divide-x divide-x-reverse divide-[#F2EFE9]/12">
              {SHIRAZ_BRANCHES.map((branch) => {
                const active = selectedBranch.id === branch.id;
                return (
                  <button
                    key={branch.id}
                    type="button"
                    onClick={() => handleBranchSelect(branch, true)}
                    className={`p-2.5 sm:p-5 text-right transition-colors relative cursor-pointer ${
                      branch.isPremium ? 'col-span-2 sm:col-span-1' : ''
                    } ${
                      active
                        ? 'bg-[#151519] text-[#F2EFE9]'
                        : 'text-[#8A857B] hover:text-[#F2EFE9] hover:bg-[#101013]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span
                        className="text-[9px] sm:text-[11px] font-bold block truncate"
                        style={{
                          color: branch.isPremium ? '#C9A96A' : active ? '#F2EFE9' : '#8A857B',
                        }}
                      >
                        {branch.genderLabel}
                      </span>
                      <span className="text-[9px] sm:text-[10px] font-mono text-[#8A857B]" dir="ltr">
                        0{branch.id}
                      </span>
                    </div>
                    <span className="text-[11px] sm:text-base font-black block truncate">
                      {branch.shortName}
                    </span>
                    <span className="text-[10px] sm:text-[11px] text-[#8A857B] block mt-0.5 sm:mt-1 truncate">
                      {branch.district}
                    </span>
                    {active && (
                      <span
                        className="absolute bottom-0 right-0 left-0 h-[2px]"
                        style={{ backgroundColor: branch.isPremium ? '#C9A96A' : '#F2EFE9' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active Branch Architectural Showcase with Directional Wipe & Dual Parallax */}
            <div
              ref={showcaseCardRef}
              className="grid grid-cols-1 lg:grid-cols-12 border border-[#F2EFE9]/15 bg-[#0C0C0E]"
            >
              {/* Photo Column First on Mobile (order-1 lg:order-2) so tapping a tab immediately shows the wipe */}
              <div
                key={`photo-${selectedBranch.slug}`}
                className="order-1 lg:order-2 lg:col-span-6 relative min-h-[220px] sm:min-h-[480px] bg-[#070708] p-3 sm:p-8 flex flex-col justify-between overflow-hidden branch-wipe"
              >
                <ParallaxFrame
                  src={resolveAssetPath((selectedBranch.gallery && selectedBranch.gallery[activePhotoIdx]) || selectedBranch.image)}
                  alt={selectedBranch.name}
                  speed={0.28}
                  enableTilt={true}
                  className="w-full h-full min-h-[200px] sm:min-h-[420px] border border-[#F2EFE9]/15 flex flex-col justify-between p-3 sm:p-6"
                >
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(to top, rgba(7,7,8,0.92) 6%, rgba(7,7,8,0.2) 55%, rgba(7,7,8,0.65) 100%)',
                    }}
                  />

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <span className="px-2 sm:px-3 py-0.5 sm:py-1 bg-[#070708]/85 border border-[#F2EFE9]/15 text-[10px] sm:text-xs font-bold text-[#F2EFE9]">
                      {selectedBranch.district}
                    </span>
                    <span
                      className="text-[10px] sm:text-xs font-black px-2 sm:px-3 py-0.5 sm:py-1 bg-[#070708]/85 border"
                      style={{
                        color: accentColor,
                        borderColor: isSelectedPremium
                          ? 'rgba(201,169,106,0.5)'
                          : 'rgba(242,239,233,0.25)',
                      }}
                      dir="ltr"
                    >
                      {isSelectedPremium ? 'PROSHOT PREMIUM' : `BRANCH 0${selectedBranch.id}`}
                    </span>
                  </div>

                  {/* Secondary Floating Counter-Parallax Inset Window (responsive sizing on mobile & desktop) */}
                  <div className="relative z-10 mt-auto pt-6 sm:pt-12 flex items-end justify-between gap-2 sm:gap-3">
                    <div className="space-y-0.5 sm:space-y-1 min-w-0">
                      <span className="text-[10px] sm:text-xs text-[#C9A96A] font-bold block">
                        فضای اختصاصی کلوب
                      </span>
                      <span className="text-xs sm:text-lg font-black text-[#F2EFE9] block leading-snug truncate">
                        {selectedBranch.name}
                      </span>
                    </div>

                    <Parallax speed={-28} className="shrink-0">
                      <ParallaxFrame
                        src={resolveAssetPath(selectedBranch.secondaryImage)}
                        alt=""
                        speed={-0.18}
                        enableTilt={false}
                        className="w-20 h-14 sm:w-44 sm:h-28 border border-[#C9A96A]/55 shadow-2xl"
                      />
                    </Parallax>
                  </div>
                </ParallaxFrame>

                {selectedBranch.gallery && selectedBranch.gallery.length > 1 && (
                  <div className="mt-3 grid grid-cols-4 gap-2" role="tablist" aria-label="گالری تصاویر شعبه">
                    {selectedBranch.gallery.map((imgPath, gIdx) => {
                      const isCurrent = activePhotoIdx === gIdx;
                      return (
                        <button
                          key={imgPath}
                          type="button"
                          onClick={() => setActivePhotoIdx(gIdx)}
                          aria-label={`تصویر ${gIdx + 1} شعبه ${selectedBranch.shortName}`}
                          className={`relative h-12 sm:h-16 overflow-hidden border transition-all cursor-pointer rounded-[2px] ${
                            isCurrent
                              ? 'border-[#C9A96A] opacity-100'
                              : 'border-[#F2EFE9]/15 opacity-55 hover:opacity-90'
                          }`}
                        >
                          <img
                            src={resolveAssetPath(imgPath)}
                            alt=""
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Details Column (order-2 lg:order-1) */}
              <div
                key={`details-${selectedBranch.slug}`}
                className="order-2 lg:order-1 lg:col-span-6 p-4 sm:p-10 flex flex-col justify-between space-y-5 sm:space-y-8 border-t lg:border-t-0 lg:border-l border-[#F2EFE9]/12 animate-editorial"
              >
                <div className="space-y-5 sm:space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 pb-4 sm:pb-5 border-b border-[#F2EFE9]/10">
                    <div>
                      <span
                        className="text-[11px] sm:text-xs font-bold block mb-0.5 sm:mb-1"
                        style={{ color: accentColor }}
                      >
                        {selectedBranch.genderLabel}
                      </span>
                      <h3 className="text-lg sm:text-3xl xl:text-4xl font-black text-[#F2EFE9] leading-snug">
                        {selectedBranch.name}
                      </h3>
                    </div>

                    <BrandLogo
                      branchSlug={selectedBranch.slug}
                      branchName={selectedBranch.name}
                      size="md"
                    />
                  </div>

                  {/* Address & Direct Phone */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6 py-1 sm:py-2">
                    <div className="space-y-1">
                      <span className="text-[11px] sm:text-xs text-[#8A857B] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#C9A96A]" />
                        نشانی در شیراز
                      </span>
                      <p className="text-[11px] sm:text-sm font-bold text-[#F2EFE9] leading-relaxed">
                        {selectedBranch.address}
                      </p>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                          selectedBranch.mapQuery
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-[#C9A96A] hover:underline pt-0.5"
                      >
                        <span>مسیریابی روی نقشه</span>
                        <ArrowUpLeft className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] sm:text-xs text-[#8A857B] flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#C9A96A]" />
                        تلفن پذیرش شعبه
                      </span>
                      {selectedBranch.phone ? (
                        <a
                          href={`tel:${selectedBranch.phone}`}
                          className="group inline-flex items-center gap-2.5 text-base sm:text-xl font-black text-[#F2EFE9] hover:text-[#C9A96A] transition-colors"
                          dir="ltr"
                        >
                          <span>{selectedBranch.phoneDisplay}</span>
                          <span className="text-[10px] font-bold px-2 py-0.5 bg-[#C9A96A]/15 text-[#C9A96A] border border-[#C9A96A]/30 rounded-[2px] group-hover:bg-[#C9A96A] group-hover:text-[#070708] transition-colors">
                            تماس مستقیم
                          </span>
                        </a>
                      ) : (
                        <span className="text-xs sm:text-sm font-bold text-[#F2EFE9] block">
                          {selectedBranch.phoneDisplay}
                        </span>
                      )}
                      <span className="text-[10px] sm:text-[11px] text-[#8A857B] block">
                        پاسخگویی در ساعات فعالیت مجموعه
                      </span>
                    </div>
                  </div>

                  {/* Branch Facilities List */}
                  <div className="pt-3 sm:pt-4 border-t border-[#F2EFE9]/10 space-y-2.5 sm:space-y-3">
                    <span className="text-[11px] sm:text-xs font-bold text-[#8A857B] block">
                      امکانات و خدمات این شعبه:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
                      {selectedBranch.facilities.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 sm:p-3.5 bg-[#070708] border border-[#F2EFE9]/10 text-[11px] sm:text-xs font-bold text-[#F2EFE9] flex items-start gap-2 leading-relaxed"
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0 mt-1.5"
                            style={{ backgroundColor: accentColor }}
                          />
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Portal & Contact Actions for Selected Branch (Equal 48px Heights) */}
                <div className="pt-4 sm:pt-6 border-t border-[#F2EFE9]/10 grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                  <a
                    href={`tel:${selectedBranch.phone || '07138440107'}`}
                    className="min-h-[48px] px-4 py-3 border border-[#C9A96A]/60 bg-[#C9A96A]/10 text-[#C9A96A] text-xs font-extrabold hover:bg-[#C9A96A] hover:text-[#070708] transition-colors cursor-pointer text-center inline-flex items-center justify-center gap-2 rounded-[2px] whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4 shrink-0" />
                    <span>تماس با پذیرش شعبه</span>
                  </a>

                  <Button
                    variant="primary"
                    size="md"
                    className="w-full min-h-[48px] h-auto text-xs sm:text-sm py-3 whitespace-nowrap"
                    onClick={() => onNavigate('member', selectedBranch.slug, 'register')}
                    icon={<ArrowUpLeft className="w-4 h-4" />}
                  >
                    ثبت‌نام آنلاین شعبه
                  </Button>
                </div>
              </div>
            </div>

            {/* Interactive Transparent Pricing Explorer for Selected Branch */}
            <div className="mt-6 sm:mt-8">
              <InteractivePricingExplorer
                key={`pricing-${selectedBranch.slug}`}
                branchSlug={selectedBranch.slug}
                onOpenFestival={(slug) => onNavigate('festival', slug || 'plus-women')}
              />
            </div>
          </div>
        </section>

        {/* =====================================================================
            4. DISCIPLINES & AMENITIES (Staggered Column Parallax + 3D Tilt Grid)
            ===================================================================== */}
        <section id="disciplines" className="border-b border-[#F2EFE9]/12 bg-[#09090B] overflow-hidden scroll-mt-20 sm:scroll-mt-24">
          <div className="max-w-[1400px] mx-auto px-3.5 sm:px-10 py-10 sm:py-28 space-y-8 sm:space-y-14">
            <RevealBlock className="flex flex-wrap items-end justify-between gap-3 sm:gap-6">
              <div>
                <span className="text-[11px] sm:text-xs font-bold text-[#C9A96A] block mb-1.5 sm:mb-2">
                  بخش‌های تمرینی و امکانات
                </span>
                <h2 className="text-xl sm:text-5xl font-black text-[#F2EFE9]">
                  همه چیز برای یک تمرین اصولی و باکیفیت
                </h2>
              </div>
              <p className="text-[11px] sm:text-sm text-[#8A857B] max-w-md leading-6 sm:leading-7">
                در تمام شعب پروشات، از تجهیزات استاندارد و تهویه مناسب گرفته تا برنامه تمرین و تغذیه، همه جزئیات برای راحت‌تر و مؤثرتر تمرین کردن شما آماده شده است.
              </p>
            </RevealBlock>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
              {PROSHOT_DISCIPLINES.map((item, idx) => (
                <RevealBlock key={item.code} delayMs={idx * 55}>
                  <ParallaxFrame
                    src={resolveAssetPath(item.image)}
                    alt={item.title}
                    speed={0.18}
                    enableTilt={true}
                    curtainReveal={true}
                    imgClassName="opacity-50 group-hover:opacity-70"
                    className="group h-56 sm:h-80 border border-[#F2EFE9]/15 group-hover:border-[#C9A96A]/60 bg-[#070708] p-4 sm:p-8 flex flex-col justify-between transition-colors duration-300"
                  >
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        background:
                          'linear-gradient(to top, rgba(7,7,8,0.95) 18%, rgba(7,7,8,0.42) 65%, rgba(7,7,8,0.75) 100%)',
                      }}
                    />

                    <div className="relative z-10 flex items-center justify-between">
                      <span
                        className="px-2.5 py-1 bg-[#070708]/85 border border-[#C9A96A]/40 text-xs font-mono font-bold text-[#C9A96A]"
                        dir="ltr"
                      >
                        /{item.code}
                      </span>
                      <span className="w-8 h-px bg-[#C9A96A]/50 block" />
                    </div>

                    <div className="relative z-10 space-y-1.5 sm:space-y-2">
                      <h3 className="text-base sm:text-2xl font-black text-[#F2EFE9]">
                        {item.title}
                      </h3>
                      <p className="text-[11px] sm:text-sm text-[#F2EFE9]/80 leading-5 sm:leading-7">
                        {item.subtitle}
                      </p>
                    </div>
                  </ParallaxFrame>
                </RevealBlock>
              ))}
            </div>
          </div>
        </section>

        {/* =====================================================================
            4.5 EXPANDING ARCHITECTURAL SCENE (Spa & Recovery Choreographed Reveal)
            ===================================================================== */}
        <div id="recovery" className="scroll-mt-20 sm:scroll-mt-24">
          <ScrollScene
            className="border-b border-[#F2EFE9]/12 bg-[#050506]"
            stickyClassName="flex items-center justify-center py-12 sm:py-24"
          >
            {/* Expanding Architectural Frame (--open 0 -> 1 as section enters viewport) */}
            <div className="expand-frame absolute inset-0 overflow-hidden border border-[#C9A96A]/25">
              <img
                src={resolveAssetPath('img/spa-jacuzzi.jpg')}
                alt="مجموعه آبی و ریکاوری باشگاه پروشات شیراز"
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover opacity-70"
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(to left, rgba(7,7,8,0.92) 18%, rgba(7,7,8,0.48) 58%, rgba(7,7,8,0.88) 100%), linear-gradient(to top, rgba(7,7,8,0.9) 6%, transparent 45%)',
                }}
              />
            </div>

            {/* Choreographed Scroll-Driven Copy & Pillars (fully revealed as soon as section enters view) */}
            <div className="relative z-10 max-w-[1400px] w-full mx-auto px-3.5 sm:px-12 py-3 sm:py-6">
              <div className="max-w-2xl space-y-3 sm:space-y-6">
                <span
                  className="scene-line inline-flex items-center gap-2 px-2.5 sm:px-3 py-1 bg-[#070708]/85 border border-[#C9A96A]/45 text-[10px] sm:text-xs font-bold text-[#C9A96A]"
                  style={{ '--start': 0.04 } as React.CSSProperties}
                >
                  مجموعه آبی و ریکاوری
                </span>

                <h3
                  className="scene-line text-lg sm:text-5xl font-black text-[#F2EFE9] leading-tight drop-shadow-md"
                  style={{ '--start': 0.1 } as React.CSSProperties}
                >
                  سونا، جکوزی و حوضچه آب سرد؛ آرامش واقعی بعد از تمرین.
                </h3>

                <p
                  className="scene-line text-[11px] sm:text-base text-[#F2EFE9]/90 leading-6 sm:leading-8 drop-shadow-xs"
                  style={{ '--start': 0.16 } as React.CSSProperties}
                >
                  پیشرفت واقعی فقط در سالن تمرین اتفاق نمی‌افتد؛ بدن شما به ریکاوری درست نیاز دارد. سونای خشک فنلاندی، جکوزی، حوضچه آب سرد و بار تغذیه کنار هم هستند تا خستگی تمرین را به‌خوبی از بدن خارج کنید.
                </p>

                <div
                  className="scene-line pt-1 sm:pt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-4 max-w-lg"
                  style={{ '--start': 0.22 } as React.CSSProperties}
                >
                  <div className="p-2.5 sm:p-4 bg-[#070708]/90 border border-[#F2EFE9]/15 flex sm:block items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-black text-[#C9A96A] block">
                      سونای خشک و بخار
                    </span>
                    <span className="text-[10px] sm:text-xs text-[#8A857B] block sm:mt-0.5">
                      رفع گرفتگی و آرامش عضلات
                    </span>
                  </div>
                  <div className="p-2.5 sm:p-4 bg-[#070708]/90 border border-[#F2EFE9]/15 flex sm:block items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-black text-[#C9A96A] block">
                      حوضچه آب سرد
                    </span>
                    <span className="text-[10px] sm:text-xs text-[#8A857B] block sm:mt-0.5">
                      کاهش خستگی و بازیابی سریع‌تر
                    </span>
                  </div>
                  <div className="p-2.5 sm:p-4 bg-[#070708]/90 border border-[#F2EFE9]/15 flex sm:block items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-black text-[#C9A96A] block">
                      بار سلامت و تغذیه
                    </span>
                    <span className="text-[10px] sm:text-xs text-[#8A857B] block sm:mt-0.5">
                      اسموتی طبیعی و شیک پروتئین
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </ScrollScene>
        </div>

        {/* =====================================================================
            5. DIGITAL MEMBER PORTAL SECTION (Multi-Plane Brass Hairline Frames)
            ===================================================================== */}
        <section id="portal" className="border-b border-[#F2EFE9]/12 bg-[#070708] overflow-hidden scroll-mt-20 sm:scroll-mt-24">
          <div className="max-w-[1400px] mx-auto px-3.5 sm:px-10 py-10 sm:py-28">
            <RevealBlock className="grid grid-cols-1 lg:grid-cols-12 border border-[#C9A96A]/40 bg-[#0C0C0E]">
              <div className="lg:col-span-7 p-4 sm:p-12 flex flex-col justify-between space-y-6 sm:space-y-8 border-b lg:border-b-0 lg:border-l border-[#F2EFE9]/12">
                <div className="space-y-4 sm:space-y-5">
                  <span className="text-[11px] sm:text-xs font-bold text-[#C9A96A] block">
                    پنل آنلاین اعضای پروشات
                  </span>
                  <h2 className="text-xl sm:text-4xl font-black text-[#F2EFE9] leading-tight">
                    کارت ورود دیجیتال، برنامه تمرینی و ارتباط مستقیم با مدیریت.
                  </h2>
                  <p className="text-[11px] sm:text-sm text-[#8A857B] leading-6 sm:leading-8 max-w-xl">
                    اعضای هر پنج شعبه پروشات بدون نیاز به رمز عبور و فقط با شماره موبایل خود وارد پنل می‌شوند؛ از کارت ورود دیجیتال و برنامه‌های تمرین و تغذیه تا ارسال مستقیم پیشنهاد به مدیریت، همه در یک جا.
                  </p>
                </div>

                <div className="space-y-3.5 sm:space-y-4">
                  {[
                    {
                      num: '۱',
                      title: 'کارت ورود دیجیتال و گیت هوشمند',
                      desc: 'مشاهده اعتبار عضویت و اسکن سریع بارکد اختصاصی هنگام ورود به باشگاه، بدون معطلی.',
                    },
                    {
                      num: '۲',
                      title: 'برنامه تمرین و رژیم غذایی ماهانه',
                      desc: 'برنامه تمرینی و رژیم اختصاصی شما که توسط مربی ثبت می‌شود، همیشه در گوشی همراهتان در دسترس است.',
                    },
                    {
                      num: '۳',
                      title: 'ارتباط مستقیم با مدیریت کلوب',
                      desc: 'ثبت آسان پیشنهادها و انتقادها و دریافت پاسخ مستقیم از تیم مدیریت باشگاه.',
                    },
                  ].map((step) => (
                    <div
                      key={step.num}
                      className="pb-3.5 sm:pb-4 border-b border-[#F2EFE9]/10 last:border-b-0 last:pb-0 flex items-start gap-3 sm:gap-4"
                    >
                      <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-[2px] bg-[#C9A96A]/15 border border-[#C9A96A]/40 text-[#C9A96A] text-[11px] sm:text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
                        {step.num}
                      </span>
                      <div>
                        <h4 className="text-xs sm:text-sm font-black text-[#F2EFE9]">{step.title}</h4>
                        <p className="text-[11px] sm:text-xs text-[#8A857B] mt-0.5 leading-relaxed">{step.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4">
                  <Magnetic className="w-full sm:w-auto">
                    <Button
                      variant="primary"
                      size="lg"
                      className="w-full sm:w-auto"
                      onClick={() => onNavigate('member', selectedBranch.slug, 'register')}
                      icon={<ArrowUpLeft className="w-4 h-4" />}
                    >
                      ثبت‌نام آنلاین و مشاهده تعرفه‌ها
                    </Button>
                  </Magnetic>
                  <Magnetic className="w-full sm:w-auto">
                    <Button
                      variant="outline"
                      size="lg"
                      className="w-full sm:w-auto"
                      onClick={() => onNavigate('member', selectedBranch.slug, 'pass')}
                    >
                      ورود به کارت تردد اعضا
                    </Button>
                  </Magnetic>
                </div>
              </div>

              {/* Parallax Still-Life Window with Offset Floating Brass Hairline Planes */}
              <div className="lg:col-span-5 min-h-[220px] sm:min-h-[360px] relative p-3 sm:p-6 bg-[#09090B] flex items-center justify-center overflow-hidden">
                <Parallax
                  speed={-24}
                  className="absolute inset-4 sm:inset-7 border border-[#C9A96A]/25 pointer-events-none z-20"
                  aria-hidden="true"
                />
                <Parallax
                  speed={22}
                  className="absolute inset-6 sm:inset-9 border border-[#F2EFE9]/10 pointer-events-none z-20"
                  aria-hidden="true"
                />

                <ParallaxFrame
                  src={resolveAssetPath('img/plans-banner.jpg')}
                  alt="پرونده دیجیتال تمرین و تغذیه پروشات"
                  speed={0.26}
                  enableTilt={true}
                  className="w-full h-full min-h-[200px] sm:min-h-[340px] border border-[#F2EFE9]/15 p-4 sm:p-8 flex flex-col justify-end"
                >
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(to top, rgba(9,9,11,0.95) 12%, rgba(9,9,11,0.25) 65%, rgba(9,9,11,0.6) 100%)',
                    }}
                  />
                  <div className="relative z-10 space-y-2">
                    <BrandLogo variant="main" size="md" />
                    <p className="text-xs sm:text-sm font-black text-[#F2EFE9] pt-1 sm:pt-2">
                      ورود سریع با کد پیامکی، بدون نیاز به رمز عبور
                    </p>
                    <p className="text-[10px] sm:text-xs text-[#8A857B]">
                      ویژه اعضای هر پنج شعبه پروشات در شیراز
                    </p>
                  </div>
                </ParallaxFrame>
              </div>
            </RevealBlock>
          </div>
        </section>

        {/* =====================================================================
            5. CAREERS & RECRUITMENT SECTION
            ===================================================================== */}
        <CareersSection />

        {/* =====================================================================
            6. SHIRAZ DIRECTORY FOOTER + RISING ARCHITECTURAL WORDMARK
            ===================================================================== */}
        <footer
          id="contact"
          ref={footerRef}
          className="relative bg-[#050506] pt-10 sm:pt-16 pb-10 sm:pb-12 text-[11px] sm:text-xs text-[#8A857B] overflow-hidden scroll-mt-20 sm:scroll-mt-24"
        >
          <div className="relative z-10 max-w-[1400px] mx-auto px-3.5 sm:px-10 space-y-6 sm:space-y-10">
            {/* Top Brand Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3.5 sm:gap-6 pb-5 sm:pb-8 border-b border-[#F2EFE9]/10">
              <div className="flex items-center gap-3 sm:gap-4">
                <BrandLogo variant="main" size="md" />
                <span className="w-px h-5 bg-[#F2EFE9]/15" />
                <span className="text-xs sm:text-sm font-black text-[#F2EFE9]">
                  مجموعه باشگاه های ورزشی پروشات — شیراز
                </span>
              </div>

              <a
                href="https://www.instagram.com/proshot__gym/"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto px-3.5 py-2 sm:px-4 sm:py-2 border border-[#C9A96A]/35 bg-[#0C0C10] sm:bg-transparent hover:border-[#C9A96A] text-[#F2EFE9] font-bold transition-colors text-[11px] sm:text-xs inline-flex items-center justify-center gap-2 rounded-[2px]"
                dir="ltr"
              >
                <svg className="w-3.5 h-3.5 fill-[#C9A96A]" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                </svg>
                <span>Instagram: @proshot__gym</span>
              </a>
            </div>

            {/* 5-Branch Grid (Symmetrical 1 + 2 + 2 layout on Mobile, 5-col on Desktop) */}
            <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-6">
              {SHIRAZ_BRANCHES.map((b) => (
                <div
                  key={b.id}
                  className={`p-3 sm:p-0 rounded-[2px] sm:rounded-none flex flex-col justify-between space-y-2 sm:space-y-2 sm:border-r sm:border-[#F2EFE9]/12 sm:pr-4 ${
                    b.isPremium
                      ? 'col-span-2 sm:col-span-1 bg-[#101014] sm:bg-transparent border border-[#C9A96A]/35 sm:border-0'
                      : 'bg-[#0B0B0E] sm:bg-transparent border border-[#F2EFE9]/10 sm:border-0'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <span
                        className="text-xs font-black block leading-snug"
                        style={{ color: b.isPremium ? '#C9A96A' : '#F2EFE9' }}
                      >
                        {b.name}
                      </span>
                      <span className="text-[9px] font-mono text-[#8A857B]/70 shrink-0 mt-0.5" dir="ltr">
                        0{b.id}
                      </span>
                    </div>
                    <span className="text-[9px] sm:text-[10px] text-[#C9A96A] font-bold block">
                      {b.genderLabel}
                    </span>
                    <p className="text-[10px] sm:text-[11px] text-[#8A857B] leading-relaxed line-clamp-2 sm:line-clamp-none">
                      {b.address}
                    </p>
                  </div>

                  <div className="pt-1 border-t border-[#F2EFE9]/8 sm:border-0">
                    {b.phone ? (
                      <a
                        href={`tel:${b.phone}`}
                        className="min-h-[40px] py-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#F2EFE9] hover:text-[#C9A96A] transition-colors"
                        dir="ltr"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#C9A96A]" />
                        <span>{b.phoneDisplay}</span>
                      </a>
                    ) : (
                      <span className="min-h-[40px] py-2 inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] text-[#8A857B]">
                        <MapPin className="w-3 h-3 text-[#C9A96A]" />
                        <span>{b.phoneDisplay}</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Quick Navigation Jump Links (Generous Mobile Tap Area) */}
            <div className="pt-3 sm:pt-4 flex flex-wrap items-center justify-center gap-x-3 sm:gap-x-6 gap-y-1 text-[11px] font-bold text-[#8A857B] border-t border-[#F2EFE9]/8">
              <a href="#clubs" className="min-h-[40px] px-1.5 inline-flex items-center hover:text-[#EDE8DF] transition-colors">شعب پنج‌گانه شیراز</a>
              <span className="hidden sm:inline text-[#3A3835]" aria-hidden="true">•</span>
              <a href="#disciplines" className="min-h-[40px] px-1.5 inline-flex items-center hover:text-[#EDE8DF] transition-colors">رشته‌ها و امکانات</a>
              <span className="hidden sm:inline text-[#3A3835]" aria-hidden="true">•</span>
              <a href="#recovery" className="min-h-[40px] px-1.5 inline-flex items-center hover:text-[#EDE8DF] transition-colors">مجموعه آبی و ریکاوری</a>
              <span className="hidden sm:inline text-[#3A3835]" aria-hidden="true">•</span>
              <a href="#portal" className="min-h-[40px] px-1.5 inline-flex items-center hover:text-[#EDE8DF] transition-colors">پورتال اعضا</a>
              <span className="hidden sm:inline text-[#3A3835]" aria-hidden="true">•</span>
              <a href="#careers" className="min-h-[40px] px-1.5 inline-flex items-center hover:text-[#C9A96A] transition-colors">فرصت‌های استخدام</a>
              <span className="hidden sm:inline text-[#3A3835]" aria-hidden="true">•</span>
              <button
                type="button"
                onClick={() => setIsReceptionOpen(true)}
                className="min-h-[40px] px-1.5 inline-flex items-center hover:text-[#C9A96A] transition-colors cursor-pointer"
              >
                تماس با پذیرش شعب
              </button>
            </div>

            {/* Rising Architectural Wordmark */}
            <div className="pt-2 sm:pt-4 pb-1 overflow-hidden text-center" dir="ltr" aria-hidden="true">
              <span className="footer-wordmark block">PROSHOT SHIRAZ</span>
            </div>

            <div className="pt-4 sm:pt-6 border-t border-[#F2EFE9]/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-[10px] sm:text-[11px] text-center sm:text-right">
              <span>تمامی حقوق برای مجموعه باشگاه های ورزشی پروشات (شیراز) محفوظ است.</span>

              <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-5">
                <button
                  type="button"
                  onClick={() => onNavigate('member', 'premium')}
                  className="min-h-[40px] px-3 py-2 bg-[#121216] sm:bg-transparent border border-[#C9A96A]/30 sm:border-0 text-[#C9A96A] hover:underline transition-colors cursor-pointer rounded-[2px]"
                >
                  پورتال شعبه پریمیوم
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('member', 'plus-men')}
                  className="min-h-[40px] px-3 py-2 bg-[#121216] sm:bg-transparent border border-[#F2EFE9]/15 sm:border-0 hover:text-[#F2EFE9] transition-colors cursor-pointer rounded-[2px]"
                >
                  پورتال سایر شعب
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('staff', selectedBranch.slug)}
                  className="min-h-[40px] px-3 py-2 bg-[#121216] sm:bg-transparent border border-[#F2EFE9]/15 sm:border-0 text-[#8A857B] hover:text-[#EDE8DF] transition-colors cursor-pointer rounded-[2px]"
                >
                  ورود پرسنل پذیرش
                </button>
              </div>
            </div>
          </div>
        </footer>

        <BranchReceptionModal
          isOpen={isReceptionOpen}
          defaultBranchSlug={selectedBranch.slug}
          onClose={() => setIsReceptionOpen(false)}
        />
      </div>
    </MotionRoot>
  );
};
