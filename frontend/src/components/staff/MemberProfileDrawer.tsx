import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Phone,
  Calendar,
  Activity,
  MessageSquarePlus,
  PhoneCall,
  CreditCard,
  Clock,
  FileText,
  Snowflake,
  Wallet,
  MessageSquare,
} from 'lucide-react';
import { api } from '../../lib/api';
import { toPersianDigits } from '../../lib/jalali';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';

export type FollowUpReason = 'expiring' | 'inactive' | 'winback' | 'manual';

interface MemberProfileDrawerProps {
  memberId: number | null;
  defaultReason?: FollowUpReason;
  staffRole?: string;
  defaultBranchId?: number;
  onClose: () => void;
  onUpdated?: () => void;
}

const OUTCOME_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'called', label: 'تماس گرفته شد' },
  { id: 'will_renew', label: 'تمدید می‌کند' },
  { id: 'no_answer', label: 'پاسخ نداد' },
  { id: 'not_interested', label: 'تمایل ندارد' },
  { id: 'renewed', label: 'تمدید شد' },
];

const OUTCOME_LABELS: Record<string, string> = Object.fromEntries(
  OUTCOME_OPTIONS.map((o) => [o.id, o.label])
);

const SNOOZE_OPTIONS: Array<{ days: number; label: string }> = [
  { days: 0, label: 'بدون یادآور' },
  { days: 1, label: 'فردا' },
  { days: 3, label: '۳ روز دیگر' },
  { days: 7, label: '۷ روز دیگر' },
  { days: 30, label: '۳۰ روز دیگر' },
];

export const MemberProfileDrawer: React.FC<MemberProfileDrawerProps> = ({
  memberId,
  defaultReason = 'manual',
  staffRole = 'receptionist',
  defaultBranchId = 1,
  onClose,
  onUpdated,
}) => {
  const canMutateOps = staffRole !== 'trainer' && staffRole !== 'branch_reporter';
  const canManageCrm = staffRole === 'super_admin' || staffRole === 'branch_manager' || staffRole === 'crm_specialist';
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [noteBody, setNoteBody] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [selectedOutcome, setSelectedOutcome] = useState('called');
  const [snoozeDays, setSnoozeDays] = useState<number>(3);
  const [savingFollowUp, setSavingFollowUp] = useState(false);

  const [freezeTargetId, setFreezeTargetId] = useState<number | null>(null);
  const [freezeReason, setFreezeReason] = useState('');
  const [busyFreeze, setBusyFreeze] = useState(false);

  const [showQuickPay, setShowQuickPay] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'pos' | 'cash' | 'card_to_card'>('pos');
  const [payNote, setPayNote] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!memberId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/staff/members/${memberId}/profile`);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'خطا در دریافت پروفایل عضو');
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    setNotice(null);
    setNoteBody('');
    if (memberId) loadProfile();
    else setData(null);
  }, [memberId, loadProfile]);

  useEffect(() => {
    if (!memberId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [memberId, onClose]);

  if (!memberId) return null;

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    setSavingNote(true);
    setError(null);
    setNotice(null);
    try {
      await api.post(`/staff/members/${memberId}/notes`, { body: noteBody.trim() });
      setNoteBody('');
      setNotice('یادداشت با موفقیت ثبت شد.');
      await loadProfile();
      onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'خطا در ثبت یادداشت');
    } finally {
      setSavingNote(false);
    }
  };

  const handleSaveFollowUp = async () => {
    setSavingFollowUp(true);
    setError(null);
    setNotice(null);
    try {
      await api.post(`/staff/members/${memberId}/follow-ups`, {
        reason: defaultReason,
        outcome: selectedOutcome,
        ...(snoozeDays > 0 ? { snooze_days: snoozeDays } : {}),
      });
      setNotice('نتیجه تماس ثبت شد و فهرست پیگیری بروزرسانی شد.');
      await loadProfile();
      onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'خطا در ثبت نتیجه تماس');
    } finally {
      setSavingFollowUp(false);
    }
  };

  const handleFreeze = async (msId: number) => {
    if (!freezeReason.trim()) return;
    setBusyFreeze(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post(`/staff/memberships/${msId}/freeze`, { reason: freezeReason.trim() });
      setFreezeTargetId(null);
      setFreezeReason('');
      setNotice(res.message || 'اشتراک فریز شد.');
      await loadProfile();
      onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'خطا در فریز اشتراک');
    } finally {
      setBusyFreeze(false);
    }
  };

  const handleUnfreeze = async (msId: number) => {
    setBusyFreeze(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post(`/staff/memberships/${msId}/unfreeze`, {});
      setNotice(res.message || 'فریز برداشته شد.');
      await loadProfile();
      onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'خطا در رفع فریز');
    } finally {
      setBusyFreeze(false);
    }
  };

  const handleQuickPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payAmount) return;
    setSavingPay(true);
    setError(null);
    setNotice(null);
    try {
      await api.post('/staff/payments', {
        member_id: memberId,
        branch_id: currentMs?.branch_id || defaultBranchId,
        membership_id: currentMs?.id || null,
        amount_toman: payAmount,
        method: payMethod,
        note: payNote.trim() || undefined,
      });
      setPayAmount('');
      setPayNote('');
      setShowQuickPay(false);
      setNotice('پرداخت در صندوق ثبت شد.');
      await loadProfile();
      onUpdated?.();
    } catch (err: any) {
      setError(err?.message || 'خطا در ثبت پرداخت');
    } finally {
      setSavingPay(false);
    }
  };

  const member = data?.member;
  const currentMs = data?.memberships?.[0] || null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="پروفایل کامل عضو"
    >
      <div
        className="w-full sm:max-w-xl h-full bg-[#0C0C0E] border-r border-[#EDE8DF]/15 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-[#EDE8DF]/12 bg-[#111114] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold text-[#C9A96A] block">پروفایل ۳۶۰ درجه عضو</span>
            <h3 className="text-base sm:text-lg font-black text-[#EDE8DF] truncate">
              {member?.full_name || `عضو #${toPersianDigits(memberId)}`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پروفایل"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center border border-[#EDE8DF]/15 rounded-[2px] text-[#EDE8DF] hover:border-[#C9A96A] hover:text-[#C9A96A] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && <Alert type="error">{error}</Alert>}
          {notice && <Alert type="success">{notice}</Alert>}

          {loading && !data ? (
            <div className="py-16 text-center">
              <Spinner size="md" />
              <p className="text-xs text-[#8A857B] mt-3">در حال دریافت اطلاعات عضو...</p>
            </div>
          ) : data && member ? (
            <>
              {/* Contact & Identity */}
              <div className="p-4 rounded-[2px] border border-[#EDE8DF]/12 bg-[#111113] flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    {member.home_branch?.name && (
                      <Badge variant="neutral">{member.home_branch.name}</Badge>
                    )}
                    {member.date_of_birth && (
                      <span className="text-[#8A857B]">
                        تولد: <span className="text-[#EDE8DF] font-mono">{toPersianDigits(member.date_of_birth)}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#8A857B] font-mono" dir="ltr">
                    {member.external_id || `#${member.id}`}
                  </p>
                </div>

                {member.mobile && (
                  <a
                    href={`tel:${member.mobile}`}
                    dir="ltr"
                    className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 bg-[#C9A96A]/15 border border-[#C9A96A]/45 text-[#C9A96A] font-mono text-xs font-bold rounded-[2px] hover:bg-[#C9A96A] hover:text-[#070708] transition-colors"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{member.mobile}</span>
                  </a>
                )}
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-3 rounded-[2px] border border-[#EDE8DF]/10 bg-[#111113]">
                  <Activity className="w-4 h-4 text-[#C9A96A] mx-auto mb-1" />
                  <p className="text-base font-black text-[#EDE8DF]">
                    {data.stats?.days_since_last_visit === null
                      ? '—'
                      : `${toPersianDigits(data.stats.days_since_last_visit)} روز`}
                  </p>
                  <span className="text-[10px] text-[#8A857B]">از آخرین حضور</span>
                </div>
                <div className="p-3 rounded-[2px] border border-[#EDE8DF]/10 bg-[#111113]">
                  <Clock className="w-4 h-4 text-[#C9A96A] mx-auto mb-1" />
                  <p className="text-base font-black text-[#EDE8DF]">
                    {toPersianDigits(data.stats?.visits_30d ?? 0)} بار
                  </p>
                  <span className="text-[10px] text-[#8A857B]">حضور ۳۰ روز اخیر</span>
                </div>
                <div className="p-3 rounded-[2px] border border-[#EDE8DF]/10 bg-[#111113]">
                  <Calendar className="w-4 h-4 text-[#C9A96A] mx-auto mb-1" />
                  <p className="text-xs font-black text-[#EDE8DF] mt-1">
                    {currentMs?.expires_at_jalali || 'بدون اشتراک'}
                  </p>
                  <span className="text-[10px] text-[#8A857B]">تاریخ انقضا</span>
                </div>
              </div>

              {/* Quick Call Outcome Logger */}
              <div className="p-4 rounded-[2px] border border-[#C9A96A]/30 bg-[#111114] space-y-3">
                <div className="flex items-center gap-2 text-xs font-black text-[#C9A96A]">
                  <PhoneCall className="w-4 h-4" />
                  <span>ثبت نتیجه تماس و پیگیری</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {OUTCOME_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedOutcome(opt.id)}
                      className={`min-h-[38px] px-2.5 text-[11px] font-bold rounded-[2px] border cursor-pointer transition-colors ${
                        selectedOutcome === opt.id
                          ? 'bg-[#C9A96A] text-[#070708] border-[#C9A96A]'
                          : 'bg-[#0A0A0B] text-[#EDE8DF]/80 border-[#EDE8DF]/15 hover:border-[#C9A96A]/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#8A857B]">یادآوری بعدی:</span>
                    {SNOOZE_OPTIONS.map((s) => (
                      <button
                        key={s.days}
                        type="button"
                        onClick={() => setSnoozeDays(s.days)}
                        className={`min-h-[34px] px-2 text-[11px] font-bold rounded-[2px] border cursor-pointer ${
                          snoozeDays === s.days
                            ? 'border-[#C9A96A] text-[#C9A96A] bg-[#C9A96A]/10'
                            : 'border-[#EDE8DF]/12 text-[#8A857B] hover:text-[#EDE8DF]'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <Button size="sm" variant="primary" loading={savingFollowUp} onClick={handleSaveFollowUp}>
                    ثبت پیگیری
                  </Button>
                </div>
              </div>

              {/* Staff Note Form */}
              <form onSubmit={handleSaveNote} className="p-4 rounded-[2px] border border-[#EDE8DF]/12 bg-[#111113] space-y-2.5">
                <label htmlFor="crm-note-input" className="flex items-center gap-2 text-xs font-black text-[#EDE8DF]">
                  <MessageSquarePlus className="w-4 h-4 text-[#C9A96A]" />
                  <span>یادداشت پرسنلی</span>
                </label>
                <textarea
                  id="crm-note-input"
                  rows={2}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="مثال: تمایل به اشتراک ۳ ماهه دارد، عصرها تمرین می‌کند..."
                  className="w-full bg-[#0A0A0B] border border-[#EDE8DF]/15 rounded-[2px] p-2.5 text-xs text-[#EDE8DF] placeholder:text-[#8A857B]/70 focus:outline-none focus:border-[#C9A96A]"
                />
                <div className="flex justify-end">
                  <Button type="submit" size="sm" variant="outline" loading={savingNote} disabled={!noteBody.trim()}>
                    افزودن یادداشت
                  </Button>
                </div>
              </form>

              {/* Notes & Follow-ups History */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-black text-[#C9A96A]">سابقه یادداشت‌ها و تماس‌ها</h4>
                {data.notes.length === 0 && data.follow_ups.length === 0 ? (
                  <p className="text-xs text-[#8A857B] py-3">هنوز یادداشت یا تماسی ثبت نشده است.</p>
                ) : (
                  <div className="space-y-2">
                    {data.follow_ups.map((f: any) => (
                      <div key={`fu-${f.id}`} className="p-3 rounded-[2px] border border-[#C9A96A]/20 bg-[#111114] text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#C9A96A]">
                            تماس: {OUTCOME_LABELS[f.outcome] || f.outcome}
                          </span>
                          <span className="text-[10px] text-[#8A857B]">
                            {f.staff_name} · {f.created_at_jalali}
                          </span>
                        </div>
                        {f.next_follow_up_jalali && (
                          <p className="text-[11px] text-[#8A857B]">
                            پیگیری بعدی: <span className="text-[#EDE8DF]">{f.next_follow_up_jalali}</span>
                          </p>
                        )}
                      </div>
                    ))}
                    {data.notes.map((n: any) => (
                      <div key={`note-${n.id}`} className="p-3 rounded-[2px] border border-[#EDE8DF]/10 bg-[#111113] text-xs space-y-1">
                        <p className="text-[#EDE8DF] whitespace-pre-line leading-relaxed">{n.body}</p>
                        <span className="text-[10px] text-[#8A857B] block">
                          {n.staff_name} · {n.created_at_jalali}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Memberships */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-black text-[#C9A96A] flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>سابقه اشتراک‌ها ({toPersianDigits(data.memberships.length)})</span>
                  </h4>
                  {canMutateOps && (
                    <button
                      type="button"
                      onClick={() => setShowQuickPay((v) => !v)}
                      className="text-[11px] font-bold text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5" />
                      <span>{showQuickPay ? 'بستن فرم پرداخت' : 'ثبت پرداخت سریع'}</span>
                    </button>
                  )}
                </div>

                {canMutateOps && showQuickPay && (
                  <form onSubmit={handleQuickPayment} className="p-3 rounded-[2px] border border-emerald-500/30 bg-[#0F1512] space-y-2 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        dir="ltr"
                        required
                        placeholder="مبلغ (تومان)"
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        className="h-[38px] px-2.5 bg-[#070708] border border-[#EDE8DF]/18 rounded-[2px] text-[#EDE8DF]"
                      />
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value as any)}
                        className="h-[38px] px-2 bg-[#070708] border border-[#EDE8DF]/18 rounded-[2px] text-[#EDE8DF]"
                      >
                        <option value="pos">کارت‌خوان (POS)</option>
                        <option value="cash">نقدی</option>
                        <option value="card_to_card">کارت‌به‌کارت</option>
                      </select>
                    </div>
                    <input
                      type="text"
                      placeholder="توضیح (اختیاری)"
                      value={payNote}
                      onChange={(e) => setPayNote(e.target.value)}
                      className="w-full h-[38px] px-2.5 bg-[#070708] border border-[#EDE8DF]/18 rounded-[2px] text-[#EDE8DF]"
                    />
                    <Button type="submit" size="sm" loading={savingPay}>ثبت در صندوق</Button>
                  </form>
                )}

                {data.memberships.length === 0 ? (
                  <p className="text-xs text-[#8A857B]">اشتراکی ثبت نشده است.</p>
                ) : (
                  <div className="divide-y divide-[#EDE8DF]/10 border border-[#EDE8DF]/10 rounded-[2px] bg-[#111113]">
                    {data.memberships.map((ms: any) => (
                      <div key={ms.id} className="p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-[#EDE8DF]">{ms.plan_name || 'اشتراک باشگاه'}</p>
                            <p className="text-[11px] text-[#8A857B]">
                              {ms.branch_name} · {ms.starts_at_jalali} تا {ms.expires_at_jalali}
                            </p>
                            {ms.status === 'frozen' && ms.freeze_reason && (
                              <p className="text-[11px] text-amber-300 mt-0.5">دلیل فریز: {ms.freeze_reason}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Badge variant={ms.status === 'active' ? 'success' : ms.status === 'frozen' ? 'warning' : 'danger'}>
                              {ms.status === 'active' ? 'فعال' : ms.status === 'frozen' ? 'فریز شده' : ms.status}
                            </Badge>
                          </div>
                        </div>

                        {canManageCrm && ms.status === 'active' && (
                          freezeTargetId === ms.id ? (
                            <div className="flex items-center gap-2 pt-1">
                              <input
                                type="text"
                                placeholder="دلیل فریز (مثلاً سفر یا آسیب‌دیدگی)"
                                value={freezeReason}
                                onChange={(e) => setFreezeReason(e.target.value)}
                                className="flex-1 h-[34px] px-2.5 bg-[#070708] border border-[#EDE8DF]/18 rounded-[2px] text-[11px] text-[#EDE8DF]"
                              />
                              <Button size="sm" loading={busyFreeze} onClick={() => handleFreeze(ms.id)}>تأیید</Button>
                              <button
                                type="button"
                                onClick={() => { setFreezeTargetId(null); setFreezeReason(''); }}
                                className="text-[11px] text-[#8A857B] hover:text-[#EDE8DF] cursor-pointer"
                              >
                                لغو
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setFreezeTargetId(ms.id)}
                              className="text-[11px] text-sky-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Snowflake className="w-3 h-3" />
                              <span>فریز اشتراک</span>
                            </button>
                          )
                        )}

                        {canManageCrm && ms.status === 'frozen' && (
                          <Button size="sm" variant="secondary" loading={busyFreeze} onClick={() => handleUnfreeze(ms.id)}>
                            رفع فریز و تمدید اعتبار
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Payments History */}
              {Array.isArray(data.payments) && data.payments.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-[#C9A96A] flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5" />
                    <span>سابقه پرداخت‌ها ({toPersianDigits(data.payments.length)})</span>
                  </h4>
                  <div className="divide-y divide-[#EDE8DF]/10 border border-[#EDE8DF]/10 rounded-[2px] bg-[#111113]">
                    {data.payments.map((p: any) => (
                      <div key={p.id} className="px-3 py-2 flex items-center justify-between text-xs gap-2">
                        <div>
                          <span className="font-bold text-emerald-400">
                            {toPersianDigits(Number(p.amount_toman).toLocaleString('en-US'))} تومان
                          </span>
                          <span className="text-[11px] text-[#8A857B] mr-2">
                            {p.method === 'pos' ? 'کارت‌خوان' : p.method === 'cash' ? 'نقدی' : 'کارت‌به‌کارت'}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#8A857B]">{p.created_at_jalali}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SMS History */}
              {canManageCrm && Array.isArray(data.sms_logs) && data.sms_logs.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-[#C9A96A] flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>سابقه پیامک‌ها ({toPersianDigits(data.sms_logs.length)})</span>
                  </h4>
                  <div className="divide-y divide-[#EDE8DF]/10 border border-[#EDE8DF]/10 rounded-[2px] bg-[#111113]">
                    {data.sms_logs.map((s: any) => (
                      <div key={s.id} className="px-3 py-2 flex items-center justify-between text-xs gap-2">
                        <span className="text-[#EDE8DF]">
                          {s.kind} <span dir="ltr" className="text-[10px] text-[#8A857B]">(#{s.pattern_code})</span>
                        </span>
                        <span className="text-[11px] text-[#8A857B]">
                          {s.sent ? 'ارسال شد' : 'ثبت‌شده'} · {s.created_at_jalali}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recent Check-ins */}
              <div className="space-y-2">
                <h4 className="text-xs font-black text-[#C9A96A] flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  <span>آخرین ترددها ({toPersianDigits(data.checkins.length)})</span>
                </h4>
                {data.checkins.length === 0 ? (
                  <p className="text-xs text-[#8A857B]">ترددی ثبت نشده است.</p>
                ) : (
                  <div className="divide-y divide-[#EDE8DF]/10 border border-[#EDE8DF]/10 rounded-[2px] bg-[#111113]">
                    {data.checkins.slice(0, 10).map((c: any) => (
                      <div key={c.id} className="px-3 py-2 flex items-center justify-between text-xs">
                        <span className="text-[#EDE8DF]">{c.branch_name || 'شعبه'}</span>
                        <span className="text-[11px] text-[#8A857B] font-mono">
                          {c.date_jalali} {c.time ? `· ${toPersianDigits(c.time)}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
