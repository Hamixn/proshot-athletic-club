import React, { useState } from 'react';
import { Briefcase, ChevronDown, User, Phone, CheckCircle2, AlertCircle, Building2, Award, MapPin, Clock, ShieldCheck } from 'lucide-react';
import { SHIRAZ_BRANCHES } from '../../data/branches';
import { api } from '../../lib/api';
import { isValidIranianMobile } from '../../lib/phone';
import { toPersianDigits } from '../../lib/jalali';

const CRM_ROLE_TITLE = 'مسئول ارتباط با مشتریان و کارشناس CRM';

const CAREER_ROLES = [
  CRM_ROLE_TITLE,
  'مربی فیتنس و بدنسازی تخصصی (آقایان / بانوان)',
  'مربی تمرینات اختصاصی و حرکات اصلاحی (Personal Trainer)',
  'کادر پذیرش، روابط عمومی و پذیرایی VIP',
  'متخصص ماساژ ورزشی، ریکاوری و بخش آبی',
  'سرپرست شیفت و مدیریت اجرایی سالن',
  'باریستا و پرسنل اسموتی‌بار و بوفه سلامت',
  'خدمات، بهداشت و تشریفات داخلی',
  'سایر تخصص‌های ورزشی و اداری',
];

export const CareersSection: React.FC = () => {
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [role, setRole] = useState(CAREER_ROLES[0]);
  const [branchSlug, setBranchSlug] = useState('all');
  const [workBackground, setWorkBackground] = useState('');
  const [certifications, setCertifications] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [lastSummary, setLastSummary] = useState('');
  const [copied, setCopied] = useState(false);

  const selectedBranchInfo = SHIRAZ_BRANCHES.find((b) => b.slug === branchSlug) || SHIRAZ_BRANCHES[0];
  const isStaticMode = api.isStaticDemo();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = fullName.trim();
    if (cleanName.length < 3) {
      setError('لطفاً نام و نام خانوادگی خود را کامل وارد کنید.');
      return;
    }

    if (!isValidIranianMobile(mobile)) {
      setError('شماره موبایل معتبر نیست. نمونه صحیح: ۰۹۱۷۱۲۳۴۵۶۷');
      return;
    }

    const cleanBackground = workBackground.trim();
    if (cleanBackground.length < 10) {
      setError('لطفاً خلاصه‌ای از سابقه کار یا باشگاه‌های قبلی خود بنویسید.');
      return;
    }

    setLoading(true);
    try {
      await api.post('/careers', {
        full_name: cleanName,
        mobile,
        role,
        branch_slug: branchSlug,
        work_background: cleanBackground,
        certifications: certifications.trim(),
      });
      setLastSummary(
        `درخواست همکاری پروشات\nنام: ${cleanName}\nموبایل: ${mobile}\nسمت: ${role}\nشعبه: ${
          branchSlug === 'all' ? 'تمام شعب شیراز' : selectedBranchInfo.name
        }\nسوابق: ${cleanBackground}${certifications.trim() ? `\nمدارک: ${certifications.trim()}` : ''}`
      );
      setCopied(false);
      setSuccess(true);
      setFullName('');
      setMobile('');
      setWorkBackground('');
      setCertifications('');
    } catch (err: any) {
      setError(err?.message || 'خطا در ثبت اطلاعات. لطفاً مجدداً تلاش فرمایید.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="careers" className="relative py-16 sm:py-24 bg-[#0A0A0C] border-t border-[#F2EFE9]/10 scroll-mt-20 sm:scroll-mt-24">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-14">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#141418] border border-[#C9A96A]/30 text-[#C9A96A] text-[11px] sm:text-xs font-bold mb-3">
            <Briefcase className="w-3.5 h-3.5" />
            <span>همکاری با تیم پروشات در شیراز</span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-black text-[#F2EFE9] mb-3 leading-tight">
            دعوت به همکاری و استخدام
          </h2>
          <p className="text-xs sm:text-sm text-[#8A857B] leading-relaxed">
            اگر در مربیگری، پذیرش، امور مشتریان یا خدمات باشگاه تجربه و انگیزه دارید، فرم زیر را پر کنید تا بعد از بررسی سوابق با شما تماس بگیریم.
          </p>
        </div>

        {/* Featured Open Position: CRM Specialist */}
        <div className="mb-8 p-5 sm:p-7 bg-gradient-to-br from-[#14130F] via-[#0F0F12] to-[#0C0C0E] border border-[#C9A96A]/45 rounded-[3px] space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#F2EFE9]/10">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-[#C9A96A] text-[#070708] text-[10px] font-black rounded-[2px]">
                جذب فوری · با آموزش
              </span>
              <h3 className="text-lg sm:text-2xl font-black text-[#F2EFE9]">
                {CRM_ROLE_TITLE}
              </h3>
              <p className="text-xs text-[#8A857B]">
                بخش‌های تخصصی کار با سیستم و نرم‌افزار توسط خود مجموعه آموزش داده می‌شود.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRole(CRM_ROLE_TITLE);
                setBranchSlug('premium');
                setSuccess(false);
                document.getElementById('careers-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="min-h-[44px] px-4 py-2.5 bg-[#C9A96A] hover:bg-[#d8bb7f] text-[#070708] text-xs font-black rounded-[2px] transition-colors cursor-pointer shrink-0"
            >
              ثبت درخواست برای این موقعیت
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <span className="font-black text-[#C9A96A] block">ویژگی‌ها و مهارت‌های مورد نیاز:</span>
              <ul className="space-y-1.5 text-[#F2EFE9]/90 leading-relaxed">
                {[
                  'روابط عمومی و مهارت ارتباطی قوی',
                  'فن بیان بالا و توانمندی در صحبت و پیگیری با اعضا',
                  'آشنایی پایه با کامپیوتر (آموزش تخصصی CRM داده می‌شود)',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#C9A96A] shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2.5 text-[#F2EFE9]/90">
              <span className="font-black text-[#C9A96A] block">شرایط همکاری:</span>
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#C9A96A] shrink-0 mt-0.5" />
                <span>دفتر اداری باشگاه (فضای مجزا از سالن اصلی) — شعبه سروناز</span>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-[#C9A96A] shrink-0 mt-0.5" />
                <span>ساعت کاری: حدود ۷:۳۰ صبح تا ۱۸:۳۰ عصر</span>
              </div>
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#C9A96A] shrink-0 mt-0.5" />
                <span>حقوق توافقی + بیمه و مزایا</span>
              </div>
            </div>
          </div>
        </div>

        {/* Success Banner */}
        {success ? (
          <div className="p-6 sm:p-10 bg-[#0F120E] border border-[#4ADE80]/30 text-center space-y-4">
            <CheckCircle2 className="w-10 h-10 text-[#4ADE80] mx-auto" />
            <h3 className="text-lg sm:text-xl font-bold text-[#F2EFE9]">
              {isStaticMode ? 'درخواست همکاری شما آماده ارسال است' : 'درخواست همکاری شما با موفقیت ثبت شد'}
            </h3>
            <p className="text-xs sm:text-sm text-[#8A857B] max-w-md mx-auto leading-relaxed">
              {isStaticMode
                ? 'برای پیگیری سریع‌تر و ثبت نهایی در پذیرش، می‌توانید مستقیم با شعبه مورد نظرتان تماس بگیرید یا متن درخواست خود را کپی کرده و در دایرکت اینستاگرام پروشات ارسال کنید.'
                : 'اطلاعات و سوابق شما برای تیم پروشات ارسال شد. بعد از بررسی، در صورت هماهنگی با فرصت‌های باز شعب با شما تماس می‌گیریم.'}
            </p>

            {isStaticMode && (
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <a
                  href={`tel:${selectedBranchInfo.phone || '07138440107'}`}
                  className="min-h-[44px] px-4 py-2.5 bg-[#C9A96A] hover:bg-[#d8b97a] text-[#070708] text-xs font-black inline-flex items-center gap-2 rounded-[2px] transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span>تماس با پذیرش ({selectedBranchInfo.phoneDisplay})</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(lastSummary).then(() => setCopied(true)).catch(() => {});
                  }}
                  className="min-h-[44px] px-4 py-2.5 bg-[#17171C] border border-[#C9A96A]/40 text-xs font-bold text-[#EDE8DF] hover:border-[#C9A96A] rounded-[2px] transition-colors cursor-pointer"
                >
                  {copied ? '✓ متن درخواست کپی شد' : 'کپی متن درخواست'}
                </button>
              </div>
            )}

            <div>
              <button
                type="button"
                onClick={() => setSuccess(false)}
                className="min-h-[44px] px-5 py-2.5 bg-[#17171C] border border-[#F2EFE9]/20 text-xs font-bold text-[#EDE8DF] hover:bg-[#202026] transition-colors cursor-pointer rounded-[2px]"
              >
                ثبت درخواست دیگر
              </button>
            </div>
          </div>
        ) : (
          <form id="careers-form" onSubmit={handleSubmit} noValidate className="bg-[#0E0E12] border border-[#F2EFE9]/12 p-5 sm:p-9 space-y-6 scroll-mt-24">
            {error && (
              <div role="alert" className="p-3.5 bg-[#1F0E0E] border border-[#EF4444]/40 text-[#EF4444] text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              {/* Full Name */}
              <div>
                <label className="block text-[11px] sm:text-xs font-bold text-[#EDE8DF] mb-1.5">
                  نام و نام خانوادگی <span className="text-[#C9A96A]">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#8A857B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="مثال: رضا کریمی"
                    className="w-full min-h-[46px] bg-[#141418] border border-[#F2EFE9]/15 hover:border-[#F2EFE9]/30 pr-10 pl-3.5 py-3 text-xs sm:text-sm text-[#F2EFE9] focus:outline-none focus:border-[#C9A96A] focus:ring-2 focus:ring-[#C9A96A]/35 transition-all rounded-[2px]"
                  />
                </div>
              </div>

              {/* Mobile Phone */}
              <div>
                <label className="block text-[11px] sm:text-xs font-bold text-[#EDE8DF] mb-1.5">
                  شماره تلفن همراه <span className="text-[#C9A96A]">*</span>
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#8A857B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="09171234567"
                    className="w-full min-h-[46px] bg-[#141418] border border-[#F2EFE9]/15 hover:border-[#F2EFE9]/30 pr-10 pl-4 py-3 text-xs sm:text-sm text-left font-mono text-[#F2EFE9] focus:outline-none focus:border-[#C9A96A] focus:ring-2 focus:ring-[#C9A96A]/35 transition-all rounded-[2px]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              {/* Position / Role */}
              <div>
                <label className="block text-[11px] sm:text-xs font-bold text-[#EDE8DF] mb-1.5">
                  عنوان شغلی / زمینه تخصص <span className="text-[#C9A96A]">*</span>
                </label>
                <div className="relative">
                  <Briefcase className="w-4 h-4 text-[#8A857B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full min-h-[46px] appearance-none bg-[#141418] border border-[#F2EFE9]/15 hover:border-[#F2EFE9]/30 pr-10 pl-10 py-3 text-xs sm:text-sm text-[#F2EFE9] focus:outline-none focus:border-[#C9A96A] focus:ring-2 focus:ring-[#C9A96A]/35 transition-all rounded-[2px] cursor-pointer"
                  >
                    {CAREER_ROLES.map((r) => (
                      <option key={r} value={r} className="bg-[#141418] text-[#F2EFE9]">
                        {r}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#C9A96A]/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              {/* Branch Preference */}
              <div>
                <label className="block text-[11px] sm:text-xs font-bold text-[#EDE8DF] mb-1.5">
                  شعبه مورد نظر در شیراز
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-[#8A857B] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    value={branchSlug}
                    onChange={(e) => setBranchSlug(e.target.value)}
                    className="w-full min-h-[46px] appearance-none bg-[#141418] border border-[#F2EFE9]/15 hover:border-[#F2EFE9]/30 pr-10 pl-10 py-3 text-xs sm:text-sm text-[#F2EFE9] focus:outline-none focus:border-[#C9A96A] focus:ring-2 focus:ring-[#C9A96A]/35 transition-all rounded-[2px] cursor-pointer"
                  >
                    <option value="all" className="bg-[#141418] text-[#F2EFE9]">تمام شعب پروشات (امکان فعالیت در هر شعبه)</option>
                    {SHIRAZ_BRANCHES.map((b) => (
                      <option key={b.slug} value={b.slug} className="bg-[#141418] text-[#F2EFE9]">
                        {b.name} — {b.district}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#C9A96A]/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* Work Background */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-[11px] sm:text-xs font-bold text-[#EDE8DF]">
                  سوابق کاری و باشگاه‌های قبلی <span className="text-[#C9A96A]">*</span>
                </label>
                <span className={`text-[10px] font-mono ${workBackground.trim().length >= 10 ? 'text-[#4ADE80]' : 'text-[#8A857B]'}`}>
                  {workBackground.trim().length >= 10 ? '✓ تکمیل شد' : `${toPersianDigits(workBackground.trim().length)}/۱۰ کاراکتر`}
                </span>
              </div>
              <textarea
                required
                rows={3}
                value={workBackground}
                onChange={(e) => setWorkBackground(e.target.value)}
                placeholder="نام باشگاه‌ها یا مجموعه‌های قبلی، سمت شغلی و مدت زمان همکاری خود را کوتاه بنویسید..."
                className="w-full bg-[#141418] border border-[#F2EFE9]/15 hover:border-[#F2EFE9]/30 p-3.5 text-xs sm:text-sm text-[#F2EFE9] focus:outline-none focus:border-[#C9A96A] focus:ring-2 focus:ring-[#C9A96A]/35 transition-all rounded-[2px] leading-relaxed"
              />
            </div>

            {/* Certifications and Details */}
            <div>
              <label className="block text-[11px] sm:text-xs font-bold text-[#EDE8DF] mb-1.5">
                مدارک مربیگری، مدارک تحصیلی و توضیحات تکمیلی <span className="text-[#8A857B] font-normal">(اختیاری)</span>
              </label>
              <textarea
                rows={2}
                value={certifications}
                onChange={(e) => setCertifications(e.target.value)}
                placeholder="مدارک مربیگری، سرتیفیکیت‌ها، رشته تحصیلی یا هر نکته‌ای که دوست دارید بدانیم..."
                className="w-full bg-[#141418] border border-[#F2EFE9]/15 hover:border-[#F2EFE9]/30 p-3.5 text-xs sm:text-sm text-[#F2EFE9] focus:outline-none focus:border-[#C9A96A] focus:ring-2 focus:ring-[#C9A96A]/35 transition-all rounded-[2px] leading-relaxed"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 sm:py-4 bg-[#C9A96A] hover:bg-[#d8b97a] active:scale-[0.99] text-[#070708] text-xs sm:text-sm font-black transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 rounded-[2px] shadow-lg shadow-[#C9A96A]/10"
            >
              <Award className="w-4 h-4" />
              <span>{loading ? 'در حال ارسال...' : 'ارسال درخواست همکاری'}</span>
            </button>
          </form>
        )}
      </div>
    </section>
  );
};
