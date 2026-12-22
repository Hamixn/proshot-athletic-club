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
  onClose,
  onUpdated,
}) => {
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [noteBody, setNoteBody] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [selectedOutcome, setSelectedOutcome] = useState('called');
  const [snoozeDays, setSnoozeDays] = useState<number>(3);
  const [savingFollowUp, setSavingFollowUp] = useState(false);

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
                <h4 className="text-xs font-black text-[#C9A96A] flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>سابقه اشتراک‌ها ({toPersianDigits(data.memberships.length)})</span>
                </h4>
                {data.memberships.length === 0 ? (
                  <p className="text-xs text-[#8A857B]">اشتراکی ثبت نشده است.</p>
                ) : (
                  <div className="divide-y divide-[#EDE8DF]/10 border border-[#EDE8DF]/10 rounded-[2px] bg-[#111113]">
                    {data.memberships.map((ms: any) => (
                      <div key={ms.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold text-[#EDE8DF]">{ms.plan_name || 'اشتراک باشگاه'}</p>
                          <p className="text-[11px] text-[#8A857B]">
                            {ms.branch_name} · {ms.starts_at_jalali} تا {ms.expires_at_jalali}
                          </p>
                        </div>
                        <Badge variant={ms.status === 'active' ? 'success' : 'danger'}>
                          {ms.status === 'active' ? 'فعال' : ms.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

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
