import React, { useState, useEffect, useRef } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  ImagePlus,
  Phone,
  X,
  Eye,
  Clock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../lib/api';
import { SHIRAZ_BRANCHES } from '../../data/branches';
import {
  MEMBERSHIP_PLANS,
  BRANCH_PAYMENT_ACCOUNTS,
  MembershipPlanTier,
  BranchPaymentAccount,
  BranchSlug,
  ComputedPriceCell,
  getBranchPricingMatrix,
  getPlanById,
  formatToman,
  formatCardNumber,
} from '../../data/plans';
import { InteractivePricingExplorer } from '../pricing/InteractivePricingExplorer';
import { Member, MembershipRegistration } from '../../types/member';
import { toPersianDigits, toLatinDigits } from '../../lib/jalali';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Badge } from '../ui/Badge';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';

interface MemberRegistrationProps {
  member: Member | null;
  initialBranchSlug?: string;
  onSubmitted?: () => void;
}

async function compressImageToDataUrl(file: File): Promise<{ dataUrl: string; sizeKb: number }> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('خواندن فایل تصویر ناموفق بود.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('فایل انتخاب‌شده یک تصویر معتبر نیست.'));
    el.src = rawDataUrl;
  });

  const maxWidth = 1400;
  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('پردازش تصویر در مرورگر امکان‌پذیر نیست.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
  const approxBytes = Math.round(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);
  return { dataUrl, sizeKb: Math.max(1, Math.round(approxBytes / 1024)) };
}

export const MemberRegistration: React.FC<MemberRegistrationProps> = ({
  member,
  initialBranchSlug,
  onSubmitted,
}) => {
  const defaultSlug =
    initialBranchSlug && SHIRAZ_BRANCHES.some((b) => b.slug === initialBranchSlug)
      ? initialBranchSlug
      : member?.home_branch?.slug && SHIRAZ_BRANCHES.some((b) => b.slug === member.home_branch?.slug)
        ? member.home_branch.slug
        : 'premium';

  const [plans, setPlans] = useState<MembershipPlanTier[]>(MEMBERSHIP_PLANS);
  const [accounts, setAccounts] = useState<BranchPaymentAccount[]>(BRANCH_PAYMENT_ACCOUNTS);
  const [selectedBranchSlug, setSelectedBranchSlug] = useState<string>(defaultSlug);
  const [selectedPlanId, setSelectedPlanId] = useState<string>(() =>
    getBranchPricingMatrix(defaultSlug) ? `${defaultSlug}-public-16-3m` : `${defaultSlug}-3m`
  );
  const [registrations, setRegistrations] = useState<MembershipRegistration[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);

  const [referenceCode, setReferenceCode] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | null>(null);
  const [receiptInfo, setReceiptInfo] = useState<{ name: string; sizeKb: number } | null>(null);
  const [compressing, setCompressing] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [previewModal, setPreviewModal] = useState<{ open: boolean; loading: boolean; dataUrl: string | null }>({
    open: false,
    loading: false,
    dataUrl: null,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadData = async () => {
    setLoadingInit(true);
    try {
      const [catRes, regRes] = await Promise.all([
        api.get('/me/plans-catalog'),
        api.get('/me/registrations'),
      ]);
      if (Array.isArray(catRes?.plans) && catRes.plans.length > 0) setPlans(catRes.plans);
      if (Array.isArray(catRes?.payment_accounts) && catRes.payment_accounts.length > 0) {
        setAccounts(
          catRes.payment_accounts.map((acc: BranchPaymentAccount) => {
            const local = BRANCH_PAYMENT_ACCOUNTS.find((l) => l.branchSlug === acc.branchSlug);
            return acc.alternateAccounts?.length ? acc : { ...acc, alternateAccounts: local?.alternateAccounts };
          })
        );
      }
      setRegistrations(regRes?.registrations || []);
    } catch (err: any) {
      setError(err?.message || 'خطا در بارگذاری اطلاعات ثبت‌نام.');
    } finally {
      setLoadingInit(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewModal({ open: false, loading: false, dataUrl: null });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const branchPlans = plans.filter((p) => p.branchSlug === selectedBranchSlug);
  const hasMatrix = Boolean(getBranchPricingMatrix(selectedBranchSlug));
  const selectedPlan =
    branchPlans.find((p) => p.id === selectedPlanId) ||
    getPlanById(selectedPlanId) ||
    branchPlans[0];
  const selectedBranch = SHIRAZ_BRANCHES.find((b) => b.slug === selectedBranchSlug) || SHIRAZ_BRANCHES[0];
  const paymentAccount = accounts.find((a) => a.branchSlug === selectedBranchSlug);

  useEffect(() => {
    if (selectedPlan?.priceToman && !amountInput) {
      setAmountInput(String(selectedPlan.priceToman));
    }
  }, [selectedPlan?.id]);

  const handleBranchChange = (slug: string) => {
    setSelectedBranchSlug(slug);
    if (getBranchPricingMatrix(slug)) {
      const defaultId = `${slug}-public-16-3m`;
      const p = getPlanById(defaultId);
      setSelectedPlanId(defaultId);
      setAmountInput(p?.priceToman ? String(p.priceToman) : '');
      setError(null);
      return;
    }
    const matching = plans.filter((p) => p.branchSlug === slug);
    const preferred = matching.find((p) => p.durationDays === 90) || matching[0];
    if (preferred) setSelectedPlanId(preferred.id);
    setAmountInput(preferred?.priceToman ? String(preferred.priceToman) : '');
    setError(null);
  };

  const handleSelectMatrixCell = (cell: ComputedPriceCell) => {
    setSelectedPlanId(cell.id);
    setAmountInput(String(cell.finalToman));
    setError(null);
  };

  const handlePlanChange = (plan: MembershipPlanTier) => {
    setSelectedPlanId(plan.id);
    setAmountInput(plan.priceToman ? String(plan.priceToman) : '');
    setError(null);
  };

  const handleCopy = async (value: string, field: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2200);
    } catch {}
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!file.type.startsWith('image/')) {
      setError('لطفاً فقط فایل تصویر (JPG، PNG یا WebP) انتخاب کنید.');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('حجم فایل اولیه نباید بیش از ۱۲ مگابایت باشد.');
      return;
    }
    setCompressing(true);
    try {
      const { dataUrl, sizeKb } = await compressImageToDataUrl(file);
      if (sizeKb > 2400) {
        setError('حجم تصویر پس از فشرده‌سازی هنوز زیاد است. لطفاً تصویر کم‌حجم‌تری انتخاب کنید.');
        return;
      }
      setReceiptDataUrl(dataUrl);
      setReceiptInfo({ name: file.name, sizeKb });
    } catch (err: any) {
      setError(err?.message || 'خطا در آماده‌سازی تصویر رسید.');
    } finally {
      setCompressing(false);
    }
  };

  const handleRemoveReceipt = () => {
    setReceiptDataUrl(null);
    setReceiptInfo(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!selectedPlan) {
      setError('لطفاً یک طرح اشتراک انتخاب کنید.');
      return;
    }
    if (!receiptDataUrl) {
      setError('لطفاً تصویر رسید کارت‌به‌کارت را آپلود کنید.');
      return;
    }

    setSubmitting(true);
    try {
      const cleanedAmount = toLatinDigits(amountInput).replace(/[^\d]/g, '');
      const res = await api.post('/me/registrations', {
        branch_slug: selectedBranchSlug,
        plan_id: selectedPlan.id,
        amount_toman: selectedPlan.priceToman ?? (cleanedAmount ? Number(cleanedAmount) : null),
        reference_code: referenceCode.trim() || null,
        notes: notes.trim() || null,
        receipt_image: receiptDataUrl,
      });
      setSuccessMsg(
        res?.message || 'رسید شما با موفقیت ثبت شد. پس از تأیید پذیرش شعبه، اشتراک شما فعال می‌شود.'
      );
      if (res?.registration) {
        setRegistrations((prev) => [res.registration, ...prev]);
      }
      setReferenceCode('');
      setNotes('');
      handleRemoveReceipt();
      if (!selectedPlan.priceToman) setAmountInput('');
      onSubmitted?.();
    } catch (err: any) {
      setError(err?.message || 'ثبت درخواست با خطا مواجه شد.');
    } finally {
      setSubmitting(false);
    }
  };

  const openReceiptPreview = async (regId: number) => {
    setPreviewModal({ open: true, loading: true, dataUrl: null });
    try {
      const res = await api.get(`/me/registrations/${regId}/receipt`);
      setPreviewModal({ open: true, loading: false, dataUrl: res?.data_url || null });
    } catch {
      setPreviewModal({ open: false, loading: false, dataUrl: null });
      setError('امکان نمایش تصویر رسید وجود ندارد.');
    }
  };

  if (loadingInit) {
    return (
      <div className="py-16 text-center">
        <Spinner size="md" />
        <p className="text-xs text-[#8A857B] mt-3">در حال بارگذاری تعرفه‌ها و شرایط ثبت‌نام...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-editorial">
      {/* Intro Header */}
      <Card variant="gold" className="p-5 sm:p-6 space-y-2">
        <span className="eyebrow-latin text-[#C9A96A] block">ONLINE REGISTRATION</span>
        <h2 className="text-lg sm:text-xl font-black text-[#EDE8DF]">
          ثبت‌نام و تمدید آنلاین اشتراک
        </h2>
        <p className="text-xs text-[#8A857B] leading-relaxed">
          شعبه و طرح مورد نظر خود را انتخاب کنید، مبلغ اشتراک را کارت‌به‌کارت واریز کرده و تصویر رسید را ارسال نمایید. پذیرش شعبه پس از بررسی، اشتراک شما را فعال می‌کند.
        </p>
      </Card>

      {error && (
        <div role="alert">
          <Alert type="error">{error}</Alert>
        </div>
      )}
      {successMsg && <Alert type="success">{successMsg}</Alert>}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Step 1: Branch Selector */}
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-[2px] bg-[#C9A96A]/15 border border-[#C9A96A]/45 text-[#C9A96A] text-xs font-black flex items-center justify-center shrink-0">
              ۱
            </span>
            <h3 className="text-sm sm:text-base font-black text-[#EDE8DF]">انتخاب شعبه</h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {SHIRAZ_BRANCHES.map((b) => {
              const active = b.slug === selectedBranchSlug;
              return (
                <button
                  key={b.slug}
                  type="button"
                  onClick={() => handleBranchChange(b.slug)}
                  className={`min-h-[52px] p-3.5 text-right rounded-[2px] border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    active
                      ? 'border-[#C9A96A] bg-[#C9A96A]/10 text-[#EDE8DF]'
                      : 'border-[#EDE8DF]/12 bg-[#0D0D10] text-[#8A857B] hover:border-[#EDE8DF]/30 hover:text-[#EDE8DF]'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="text-xs sm:text-sm font-black block truncate">{b.shortName}</span>
                    <span className="text-[10px] text-[#C9A96A] font-bold block mt-0.5">
                      {b.genderLabel}
                    </span>
                  </div>
                  {active && <Check className="w-4 h-4 text-[#C9A96A] shrink-0" />}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Step 2: Plan & Pricing Cards */}
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-[2px] bg-[#C9A96A]/15 border border-[#C9A96A]/45 text-[#C9A96A] text-xs font-black flex items-center justify-center shrink-0">
                ۲
              </span>
              <h3 className="text-sm sm:text-base font-black text-[#EDE8DF]">
                انتخاب دوره و تعرفه {selectedBranch.shortName}
              </h3>
            </div>
          </div>

          {hasMatrix ? (
            <InteractivePricingExplorer
              key={`reg-matrix-${selectedBranchSlug}`}
              branchSlug={selectedBranchSlug as BranchSlug}
              selectedPlanId={selectedPlanId}
              onSelectCell={handleSelectMatrixCell}
              compact={true}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {branchPlans.map((plan) => {
                const active = selectedPlan?.id === plan.id;
                const hasPrice = typeof plan.priceToman === 'number' && plan.priceToman > 0;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => handlePlanChange(plan)}
                    className={`w-full p-4 sm:p-5 text-right rounded-[2px] border transition-colors cursor-pointer space-y-2.5 ${
                      active
                        ? 'border-[#C9A96A] bg-[#141310]'
                        : 'border-[#EDE8DF]/12 bg-[#0D0D10] hover:border-[#EDE8DF]/30'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm sm:text-base font-black text-[#EDE8DF]">
                          {plan.title}
                        </span>
                        {plan.badge && <Badge variant="gold">{plan.badge}</Badge>}
                      </div>
                      <span
                        className={`text-xs sm:text-sm font-black ${
                          hasPrice ? 'text-[#C9A96A]' : 'text-[#8A857B] bg-[#1A1A1F] px-2.5 py-1 rounded-[2px] border border-[#EDE8DF]/10'
                        }`}
                      >
                        {formatToman(plan.priceToman)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8A857B]">{plan.sessionsLabel}</p>
                    <ul className="space-y-1 pt-1 border-t border-[#EDE8DF]/[0.08]">
                      {plan.features.map((f, i) => (
                        <li key={i} className="text-[11px] text-[#EDE8DF]/80 flex items-center gap-2">
                          <span className="w-1 h-1 rounded-full bg-[#C9A96A] shrink-0" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        {/* Step 3: Card-to-Card Account Details */}
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-[2px] bg-[#C9A96A]/15 border border-[#C9A96A]/45 text-[#C9A96A] text-xs font-black flex items-center justify-center shrink-0">
              ۳
            </span>
            <h3 className="text-sm sm:text-base font-black text-[#EDE8DF]">
              اطلاعات واریز کارت‌به‌کارت
            </h3>
          </div>

          <div className="space-y-3">
            {paymentAccount?.cardNumber ? (
              [
                {
                  bankName: paymentAccount.bankName,
                  accountHolder: paymentAccount.accountHolder,
                  cardNumber: paymentAccount.cardNumber,
                  sheba: paymentAccount.sheba,
                },
                ...(paymentAccount.alternateAccounts || []),
              ].map((acc, idx) => (
                <div
                  key={acc.cardNumber}
                  className="p-4 sm:p-5 rounded-[4px] border border-[#C9A96A]/40 bg-gradient-to-br from-[#171614] via-[#101012] to-[#0B0B0D] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[#C9A96A]">
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <span className="text-xs font-bold">{acc.bankName}</span>
                    </div>
                    <span className="text-[10px] text-[#8A857B] font-bold">
                      {idx === 0 ? selectedBranch.name : 'حساب جایگزین واریز'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span
                      className="text-lg sm:text-xl font-mono font-black text-[#EDE8DF] select-all"
                      dir="ltr"
                    >
                      {formatCardNumber(acc.cardNumber)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(acc.cardNumber, `card-${idx}`)}
                      className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 rounded-[2px] bg-[#C9A96A]/15 border border-[#C9A96A]/45 text-[#C9A96A] text-xs font-bold hover:bg-[#C9A96A] hover:text-[#070708] transition-colors cursor-pointer"
                    >
                      {copiedField === `card-${idx}` ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>کپی شد</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>کپی شماره کارت</span>
                        </>
                      )}
                    </button>
                  </div>

                  {acc.sheba && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#EDE8DF]/10 text-[11px]">
                      <span className="font-mono text-[#8A857B]" dir="ltr">
                        {acc.sheba}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(acc.sheba!, `sheba-${idx}`)}
                        className="min-h-[36px] px-2.5 text-[#C9A96A] hover:underline font-bold cursor-pointer"
                      >
                        {copiedField === `sheba-${idx}` ? 'شبا کپی شد' : 'کپی شبا'}
                      </button>
                    </div>
                  )}

                  <p className="text-[11px] text-[#8A857B]">
                    به نام: <span className="text-[#EDE8DF] font-bold">{acc.accountHolder}</span>
                  </p>
                </div>
              ))
            ) : (
              <div className="p-4 sm:p-5 rounded-[4px] border border-[#C9A96A]/40 bg-gradient-to-br from-[#171614] via-[#101012] to-[#0B0B0D] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[#C9A96A]">
                    <CreditCard className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-bold">
                      {paymentAccount?.bankName || 'اطلاعات بانکی شعبه'}
                    </span>
                  </div>
                  <span className="text-[10px] text-[#8A857B] font-bold">
                    {selectedBranch.name}
                  </span>
                </div>
                <div className="space-y-3 py-1">
                  <p className="text-xs text-[#EDE8DF]/90 leading-relaxed">
                    شماره کارت و تعرفه نهایی این شعبه به‌زودی درج می‌شود. برای دریافت مبلغ و شماره کارت همین الان، با پذیرش شعبه تماس بگیرید:
                  </p>
                  {selectedBranch.phone && (
                    <a
                      href={`tel:${selectedBranch.phone}`}
                      className="min-h-[44px] px-4 inline-flex items-center justify-center gap-2 rounded-[2px] border border-[#C9A96A]/55 bg-[#C9A96A]/10 text-[#C9A96A] text-xs font-extrabold hover:bg-[#C9A96A] hover:text-[#070708] transition-colors"
                      dir="ltr"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{selectedBranch.phoneDisplay}</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* Step 4: Upload Receipt & Submit */}
        <Card className="p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-[2px] bg-[#C9A96A]/15 border border-[#C9A96A]/45 text-[#C9A96A] text-xs font-black flex items-center justify-center shrink-0">
              ۴
            </span>
            <h3 className="text-sm sm:text-base font-black text-[#EDE8DF]">
              آپلود تصویر رسید و ثبت درخواست
            </h3>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          {receiptDataUrl ? (
            <div className="space-y-3 p-3 bg-[#0D0D10] border border-[#C9A96A]/35 rounded-[2px]">
              <img
                src={receiptDataUrl}
                alt="پیش‌نمایش رسید واریز"
                className="w-full max-h-64 object-contain rounded-[2px] bg-[#070708]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-[#8A857B] truncate">
                  {receiptInfo?.name} ({toPersianDigits(receiptInfo?.sizeKb || 0)} کیلوبایت)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[40px] px-3 text-[#C9A96A] border border-[#C9A96A]/40 rounded-[2px] text-xs font-bold cursor-pointer"
                  >
                    تعویض تصویر
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveReceipt}
                    className="min-h-[40px] px-3 text-[#D88282] border border-[#B85A5A]/40 rounded-[2px] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={compressing}
              className="w-full min-h-[120px] p-6 border border-dashed border-[#C9A96A]/45 bg-[#0D0D10] hover:bg-[#141418] rounded-[2px] flex flex-col items-center justify-center gap-2 text-center transition-colors cursor-pointer"
            >
              {compressing ? (
                <Spinner size="sm" />
              ) : (
                <ImagePlus className="w-7 h-7 text-[#C9A96A]" />
              )}
              <span className="text-xs sm:text-sm font-bold text-[#EDE8DF]">
                {compressing ? 'در حال بهینه‌سازی تصویر...' : 'انتخاب یا گرفتن عکس از رسید واریز'}
              </span>
              <span className="text-[11px] text-[#8A857B]">
                فرمت JPG، PNG یا WebP — بهینه‌سازی خودکار حجم قبل از ارسال
              </span>
            </button>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="شماره پیگیری یا ۴ رقم آخر کارت (اختیاری)"
              name="reference_code"
              dir="ltr"
              className="text-left font-mono"
              placeholder="مثال: 482910"
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
              disabled={submitting}
            />
            <Input
              label="مبلغ واریزی به تومان"
              name="amount_toman"
              inputMode="numeric"
              dir="ltr"
              className="text-left font-mono"
              placeholder={selectedPlan?.priceToman ? String(selectedPlan.priceToman) : 'مثال: 3500000'}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              disabled={submitting || Boolean(selectedPlan?.priceToman)}
            />
          </div>

          <Input
            label="توضیحات برای پذیرش (اختیاری)"
            name="notes"
            placeholder="مثلاً: تاریخ شروع مدنظر یا نام واریزکننده"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={submitting}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full min-h-[48px]"
            loading={submitting}
          >
            ارسال رسید و ثبت درخواست عضویت
          </Button>
        </Card>
      </form>

      {/* Step 5: Submitted Requests Tracker */}
      {registrations.length > 0 && (
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#EDE8DF]/10 pb-3">
            <span className="eyebrow-latin text-[#C9A96A] block mb-1">MY REQUESTS</span>
            <h3 className="text-sm sm:text-base font-black text-[#EDE8DF]">
              پیگیری درخواست‌های من
            </h3>
          </div>

          <div className="divide-y divide-[#EDE8DF]/10">
            {registrations.map((reg) => (
              <div key={reg.id} className="py-4 first:pt-1 last:pb-1 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-black text-[#EDE8DF] text-sm block">
                      {reg.plan_title} — {reg.branch_name}
                    </span>
                    <span className="text-[11px] text-[#8A857B] font-mono block mt-0.5">
                      ثبت در {reg.created_at_jalali}
                      {reg.amount_toman_persian ? ` • ${reg.amount_toman_persian} تومان` : ''}
                    </span>
                  </div>

                  {reg.status === 'pending' && (
                    <Badge variant="warning">
                      <Clock className="w-3 h-3 ml-1 inline" />
                      در انتظار بررسی پذیرش
                    </Badge>
                  )}
                  {reg.status === 'approved' && (
                    <Badge variant="success">
                      <CheckCircle2 className="w-3 h-3 ml-1 inline" />
                      تأیید و فعال شد
                    </Badge>
                  )}
                  {reg.status === 'rejected' && (
                    <Badge variant="danger">
                      <AlertCircle className="w-3 h-3 ml-1 inline" />
                      نیاز به اصلاح
                    </Badge>
                  )}
                </div>

                {reg.staff_note && (
                  <p className="text-[11px] text-[#EDE8DF]/90 bg-[#141418] border border-[#EDE8DF]/10 p-2.5 rounded-[2px]">
                    <span className="font-bold text-[#C9A96A]">پیام پذیرش: </span>
                    {reg.staff_note}
                  </p>
                )}

                {reg.has_receipt && (
                  <button
                    type="button"
                    onClick={() => openReceiptPreview(reg.id)}
                    className="min-h-[40px] px-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#C9A96A] border border-[#C9A96A]/35 rounded-[2px] hover:bg-[#C9A96A]/10 transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>مشاهده رسید ارسالی</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Receipt Lightbox Modal */}
      {previewModal.open && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setPreviewModal({ open: false, loading: false, dataUrl: null })}
        >
          <div
            className="relative max-w-lg w-full bg-[#0D0D10] border border-[#C9A96A]/40 rounded-[4px] p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-black text-[#EDE8DF]">تصویر رسید واریز</span>
              <button
                type="button"
                onClick={() => setPreviewModal({ open: false, loading: false, dataUrl: null })}
                className="w-10 h-10 flex items-center justify-center border border-[#EDE8DF]/15 text-[#EDE8DF] rounded-[2px] cursor-pointer"
                aria-label="بستن"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {previewModal.loading ? (
              <div className="py-14 text-center">
                <Spinner size="md" />
              </div>
            ) : previewModal.dataUrl ? (
              <img
                src={previewModal.dataUrl}
                alt="رسید واریز"
                className="w-full max-h-[70vh] object-contain bg-[#070708] rounded-[2px]"
              />
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
