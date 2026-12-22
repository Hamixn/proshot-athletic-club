import React, { useState, useEffect, useCallback } from 'react';
import {
  CheckCircle2,
  XCircle,
  Eye,
  Phone,
  X,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { api } from '../../lib/api';
import { MembershipRegistration } from '../../types/member';
import { toPersianDigits } from '../../lib/jalali';
import { Card, CardHeader, CardContent } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';

interface StaffRegistrationsManagerProps {
  branchId: number;
  onPendingCountChange?: (count: number) => void;
  onOpenProfile?: (memberId: number) => void;
}

export const StaffRegistrationsManager: React.FC<StaffRegistrationsManagerProps> = ({
  branchId,
  onPendingCountChange,
  onOpenProfile,
}) => {
  const [statusFilter, setStatusFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [onlyActiveBranch, setOnlyActiveBranch] = useState(false);
  const [registrations, setRegistrations] = useState<MembershipRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [receiptModal, setReceiptModal] = useState<{
    open: boolean;
    loading: boolean;
    dataUrl: string | null;
    title: string;
  }>({ open: false, loading: false, dataUrl: null, title: '' });

  const fetchRegistrations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ status: statusFilter });
      if (onlyActiveBranch && branchId) qs.set('branch_id', String(branchId));
      const res = await api.get<{
        success: boolean;
        registrations: MembershipRegistration[];
        pending_count?: number;
      }>(`/staff/registrations?${qs.toString()}`);
      setRegistrations(res.registrations || []);
      if (typeof res.pending_count === 'number') {
        onPendingCountChange?.(res.pending_count);
      }
    } catch (err: any) {
      setError(err?.message || 'خطا در بارگذاری درخواست‌های ثبت‌نام');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, onlyActiveBranch, branchId, onPendingCountChange]);

  useEffect(() => {
    fetchRegistrations();
  }, [fetchRegistrations]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setReceiptModal({ open: false, loading: false, dataUrl: null, title: '' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openReceipt = async (reg: MembershipRegistration) => {
    setReceiptModal({
      open: true,
      loading: true,
      dataUrl: null,
      title: `رسید ${reg.member_name || `#${reg.member_id}`} — ${reg.plan_title}`,
    });
    try {
      const res = await api.get(`/staff/registrations/${reg.id}/receipt`);
      setReceiptModal((prev) => ({ ...prev, loading: false, dataUrl: res?.data_url || null }));
    } catch {
      setReceiptModal({ open: false, loading: false, dataUrl: null, title: '' });
      setError('تصویر رسید قابل بارگذاری نیست.');
    }
  };

  const handleReview = async (regId: number, action: 'approve' | 'reject') => {
    setReviewingId(regId);
    setError(null);
    setFeedbackMsg(null);
    try {
      const res = await api.post(`/staff/registrations/${regId}/review`, {
        action,
        staff_note: action === 'reject' ? rejectReason.trim() : undefined,
      });
      setFeedbackMsg(res?.message || (action === 'approve' ? 'اشتراک فعال شد.' : 'درخواست رد شد.'));
      setRejectingId(null);
      setRejectReason('');
      await fetchRegistrations();
    } catch (err: any) {
      setError(err?.message || 'خطا در ثبت نتیجه بررسی');
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <Card>
      <CardHeader
        title="بررسی ثبت‌نام‌های آنلاین و رسیدهای کارت‌به‌کارت"
        subtitle={`مجموع موارد نمایش‌داده‌شده: ${toPersianDigits(registrations.length)} درخواست`}
        action={
          <button
            type="button"
            onClick={fetchRegistrations}
            className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-[#EDE8DF]/15 text-xs font-bold text-[#EDE8DF] hover:border-[#C9A96A] hover:text-[#C9A96A] rounded-[2px] cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>بروزرسانی</span>
          </button>
        }
      />

      <div className="px-4 sm:px-6 py-4 border-b border-[#EDE8DF]/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'pending', label: 'در انتظار تأیید' },
            { id: 'approved', label: 'تأیید شده' },
            { id: 'rejected', label: 'رد شده' },
            { id: 'all', label: 'همه' },
          ].map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id as any)}
                className={`min-h-[40px] px-3.5 text-xs font-bold rounded-[2px] border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#C9A96A] text-[#070708] border-[#C9A96A]'
                    : 'bg-[#0A0A0B] text-[#8A857B] border-[#EDE8DF]/15 hover:text-[#EDE8DF]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setOnlyActiveBranch((v) => !v)}
          className={`min-h-[40px] px-3 text-[11px] font-bold rounded-[2px] border transition-colors cursor-pointer ${
            onlyActiveBranch
              ? 'border-[#C9A96A]/60 bg-[#C9A96A]/10 text-[#C9A96A]'
              : 'border-[#EDE8DF]/15 text-[#8A857B] hover:text-[#EDE8DF]'
          }`}
        >
          {onlyActiveBranch ? 'نمایش: فقط شعبه فعال' : 'نمایش: تمام شعب'}
        </button>
      </div>

      {(error || feedbackMsg) && (
        <div className="px-4 sm:px-6 pt-4 space-y-2">
          {error && <Alert type="error">{error}</Alert>}
          {feedbackMsg && <Alert type="success">{feedbackMsg}</Alert>}
        </div>
      )}

      <CardContent className="p-0 divide-y divide-[#EDE8DF]/10">
        {loading ? (
          <div className="p-10 text-center">
            <Spinner size="md" />
            <p className="text-xs text-[#8A857B] mt-3">در حال دریافت درخواست‌ها...</p>
          </div>
        ) : registrations.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#8A857B]">
            درخواستی در این وضعیت وجود ندارد.
          </div>
        ) : (
          registrations.map((reg) => (
            <div key={reg.id} className="p-4 sm:p-6 space-y-4 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-sm text-[#EDE8DF]">
                      {reg.member_name || `عضو #${reg.member_id}`}
                    </span>
                    {onOpenProfile && (
                      <button
                        type="button"
                        onClick={() => onOpenProfile(reg.member_id)}
                        className="px-2 py-0.5 text-[11px] font-bold border border-[#EDE8DF]/20 text-[#C9A96A] rounded-[2px] hover:border-[#C9A96A] cursor-pointer"
                      >
                        پروفایل
                      </button>
                    )}
                    {reg.status === 'pending' && (
                      <Badge variant="warning">
                        <Clock className="w-3 h-3 ml-1 inline" />
                        در انتظار بررسی
                      </Badge>
                    )}
                    {reg.status === 'approved' && (
                      <Badge variant="success">
                        <CheckCircle2 className="w-3 h-3 ml-1 inline" />
                        تأیید شده
                      </Badge>
                    )}
                    {reg.status === 'rejected' && (
                      <Badge variant="danger">
                        <XCircle className="w-3 h-3 ml-1 inline" />
                        رد شده
                      </Badge>
                    )}
                  </div>
                  <p className="text-[#C9A96A] font-bold">
                    {reg.plan_title} — {reg.branch_name}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#8A857B]">
                    <span>تاریخ ثبت: {reg.created_at_jalali}</span>
                    {reg.member_dob_jalali && <span>تولد: {reg.member_dob_jalali}</span>}
                    {reg.amount_toman_persian && (
                      <span className="text-[#EDE8DF] font-bold">
                        مبلغ: {reg.amount_toman_persian} تومان
                      </span>
                    )}
                    {reg.reference_code && (
                      <span className="font-mono text-[#EDE8DF]" dir="ltr">
                        Ref: {reg.reference_code}
                      </span>
                    )}
                  </div>
                </div>

                {reg.member_mobile && (
                  <a
                    href={`tel:${reg.member_mobile}`}
                    dir="ltr"
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#C9A96A]/15 border border-[#C9A96A]/40 text-[#C9A96A] font-mono font-bold rounded-[2px] hover:bg-[#C9A96A] hover:text-[#070708] transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{reg.member_mobile}</span>
                  </a>
                )}
              </div>

              {reg.notes && (
                <p className="text-[#EDE8DF]/85 bg-[#0A0A0B] border border-[#EDE8DF]/10 p-3 rounded-[2px] leading-relaxed">
                  <span className="text-[#8A857B] font-bold">یادداشت عضو: </span>
                  {reg.notes}
                </p>
              )}

              {reg.staff_note && (
                <p className="text-[#EDE8DF]/85 bg-[#141418] border border-[#C9A96A]/25 p-3 rounded-[2px] leading-relaxed">
                  <span className="text-[#C9A96A] font-bold">یادداشت پذیرش: </span>
                  {reg.staff_note}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {reg.has_receipt && (
                  <button
                    type="button"
                    onClick={() => openReceipt(reg)}
                    className="min-h-[44px] px-4 inline-flex items-center gap-1.5 border border-[#EDE8DF]/20 text-[#EDE8DF] hover:border-[#C9A96A] hover:text-[#C9A96A] rounded-[2px] text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    <span>مشاهده تصویر رسید</span>
                  </button>
                )}

                {reg.status === 'pending' && (
                  <>
                    <Button
                      variant="primary"
                      size="sm"
                      className="min-h-[44px] px-4"
                      loading={reviewingId === reg.id}
                      disabled={reviewingId !== null && reviewingId !== reg.id}
                      onClick={() => handleReview(reg.id, 'approve')}
                    >
                      تأیید و فعال‌سازی اشتراک
                    </Button>

                    <button
                      type="button"
                      onClick={() => {
                        setRejectingId(rejectingId === reg.id ? null : reg.id);
                        setRejectReason('');
                      }}
                      disabled={reviewingId === reg.id}
                      className="min-h-[44px] px-4 border border-[#B85A5A]/55 text-[#D88282] hover:bg-[#B85A5A]/15 rounded-[2px] text-xs font-bold transition-colors cursor-pointer"
                    >
                      رد درخواست
                    </button>
                  </>
                )}
              </div>

              {reg.status === 'pending' && rejectingId === reg.id && (
                <div className="p-4 bg-[#141112] border border-[#B85A5A]/40 rounded-[2px] space-y-3">
                  <Input
                    label="دلیل رد درخواست (به عضو نمایش داده می‌شود)"
                    placeholder="مثلاً: تصویر رسید ناخوانا است یا مبلغ واریزی تطابق ندارد"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReview(reg.id, 'reject')}
                      disabled={reviewingId === reg.id}
                      className="min-h-[42px] px-4 bg-[#B85A5A] hover:bg-[#C96B6B] text-white text-xs font-extrabold rounded-[2px] cursor-pointer"
                    >
                      ثبت رد درخواست
                    </button>
                    <button
                      type="button"
                      onClick={() => setRejectingId(null)}
                      className="min-h-[42px] px-4 border border-[#EDE8DF]/15 text-[#8A857B] hover:text-[#EDE8DF] text-xs font-bold rounded-[2px] cursor-pointer"
                    >
                      انصراف
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </CardContent>

      {receiptModal.open && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setReceiptModal({ open: false, loading: false, dataUrl: null, title: '' })}
        >
          <div
            className="relative max-w-2xl w-full bg-[#0D0D10] border border-[#C9A96A]/45 rounded-[4px] p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-black text-[#EDE8DF] truncate">{receiptModal.title}</span>
              <button
                type="button"
                onClick={() => setReceiptModal({ open: false, loading: false, dataUrl: null, title: '' })}
                className="w-10 h-10 shrink-0 flex items-center justify-center border border-[#EDE8DF]/15 text-[#EDE8DF] rounded-[2px] cursor-pointer"
                aria-label="بستن"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {receiptModal.loading ? (
              <div className="py-16 text-center">
                <Spinner size="md" />
              </div>
            ) : receiptModal.dataUrl ? (
              <img
                src={receiptModal.dataUrl}
                alt="رسید واریز"
                className="w-full max-h-[75vh] object-contain bg-[#070708] rounded-[2px]"
              />
            ) : null}
          </div>
        </div>
      )}
    </Card>
  );
};
