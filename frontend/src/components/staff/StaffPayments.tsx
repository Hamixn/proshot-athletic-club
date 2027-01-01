import React, { useState, useEffect, useCallback } from 'react';
import { Wallet, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { Branch } from '../../types/branch';
import { toPersianDigits } from '../../lib/jalali';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';

interface StaffPaymentsProps {
  branches: Branch[];
  lockedBranchId: number | null;
  selectedBranchId: number | null;
  staffRole: string;
  onOpenProfile?: (memberId: number) => void;
}

const METHOD_LABELS: Record<string, string> = {
  pos: 'کارت‌خوان (POS)',
  cash: 'نقدی',
  card_to_card: 'کارت‌به‌کارت',
};

const fmt = (n: number) => `${toPersianDigits((Number(n) || 0).toLocaleString('en-US'))} تومان`;

export const StaffPayments: React.FC<StaffPaymentsProps> = ({
  branches,
  lockedBranchId,
  selectedBranchId,
  staffRole,
  onOpenProfile,
}) => {
  const canCreate = staffRole !== 'branch_reporter' && staffRole !== 'trainer';
  const defaultBranchId = lockedBranchId || selectedBranchId || branches[0]?.id || 1;

  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filterBranchId, setFilterBranchId] = useState<string>(lockedBranchId ? String(lockedBranchId) : '');

  const [memberId, setMemberId] = useState('');
  const [branchId, setBranchId] = useState<number>(defaultBranchId);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'pos' | 'cash' | 'card_to_card'>('pos');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (filterBranchId) qs.set('branch_id', filterBranchId);
      const res = await api.get(`/staff/payments${qs.toString() ? `?${qs.toString()}` : ''}`);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'خطا در دریافت گزارش صندوق');
    } finally {
      setLoading(false);
    }
  }, [filterBranchId]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    if (lockedBranchId) {
      setBranchId(lockedBranchId);
      setFilterBranchId(String(lockedBranchId));
    }
  }, [lockedBranchId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await api.post('/staff/payments', {
        member_id: Number(memberId),
        branch_id: branchId,
        amount_toman: amount,
        method,
        note: note.trim() || undefined,
      });
      setMemberId('');
      setAmount('');
      setNote('');
      setNotice('پرداخت با موفقیت ثبت شد.');
      await loadPayments();
    } catch (err: any) {
      setError(err?.message || 'خطا در ثبت پرداخت');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 bg-[#111113] border border-[#C9A96A]/35 rounded-[2px]">
            <span className="text-[11px] text-[#8A857B] block">جمع شیفت امروز شما</span>
            <strong className="text-lg font-black text-[#C9A96A]">{fmt(data.today_shift_total_toman)}</strong>
          </div>
          <div className="p-4 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px]">
            <span className="text-[11px] text-[#8A857B] block">کل دریافتی امروز</span>
            <strong className="text-lg font-black text-emerald-400">{fmt(data.today_total_toman)}</strong>
          </div>
          <div className="p-4 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px]">
            <span className="text-[11px] text-[#8A857B] block">جمع ۳۰ روز اخیر</span>
            <strong className="text-lg font-black text-[#EDE8DF]">{fmt(data.total_range_toman)}</strong>
          </div>
        </div>
      )}

      {/* Quick Payment Entry */}
      {canCreate && (
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px] space-y-3">
          <h3 className="text-sm font-black text-[#EDE8DF] flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#C9A96A]" />
            <span>ثبت پرداخت حضوری در صندوق</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Input
              label="شناسه عضو (Member ID)"
              dir="ltr"
              type="number"
              placeholder="مثلاً 101"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              required
            />
            <Input
              label="مبلغ (تومان)"
              dir="ltr"
              type="number"
              placeholder="مثلاً 4500000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#8A857B] block">روش پرداخت</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as any)}
                className="w-full h-[44px] px-3 bg-[#0A0A0C] border border-[#EDE8DF]/18 rounded-[2px] text-xs text-[#EDE8DF]"
              >
                <option value="pos">کارت‌خوان (POS)</option>
                <option value="cash">نقدی</option>
                <option value="card_to_card">کارت‌به‌کارت</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#8A857B] block">شعبه</label>
              <select
                value={branchId}
                disabled={Boolean(lockedBranchId)}
                onChange={(e) => setBranchId(Number(e.target.value))}
                className="w-full h-[44px] px-3 bg-[#0A0A0C] border border-[#EDE8DF]/18 rounded-[2px] text-xs text-[#EDE8DF]"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2">
              <Input
                label="توضیح (اختیاری)"
                placeholder="بابت تمدید ۳ ماهه، خرید مکمل..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <Button type="submit" loading={submitting} className="h-[44px]">ثبت در صندوق</Button>
          </div>
        </form>
      )}

      {error && <Alert type="error">{error}</Alert>}
      {notice && <Alert type="success">{notice}</Alert>}

      {/* By Method Breakdown */}
      {data?.by_method && (
        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          {(['pos', 'cash', 'card_to_card'] as const).map((m) => (
            <div key={m} className="p-3 bg-[#0D0D10] border border-[#EDE8DF]/10 rounded-[2px]">
              <span className="text-[#8A857B] block text-[11px]">{METHOD_LABELS[m]}</span>
              <strong className="text-[#EDE8DF] mt-1 block">{fmt(data.by_method[m])}</strong>
            </div>
          ))}
        </div>
      )}

      {/* Monthly Revenue by Branch (Manager / Reporter / Super Admin) */}
      {data?.monthly_by_branch?.length > 0 && (
        <div className="p-4 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px] space-y-2">
          <h4 className="text-xs font-black text-[#C9A96A]">درآمد ۳۰ روز اخیر به تفکیک شعبه</h4>
          <div className="divide-y divide-[#EDE8DF]/10 text-xs">
            {data.monthly_by_branch.map((b: any) => (
              <div key={b.branch_id} className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#EDE8DF]">{b.branch_name} ({toPersianDigits(b.count)} تراکنش)</span>
                <strong className="text-[#C9A96A]">{fmt(b.total_toman)}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Payments Table */}
      <div className="p-4 sm:p-5 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-black text-[#EDE8DF]">تراکنش‌های اخیر</h4>
          <div className="flex items-center gap-2">
            {!lockedBranchId && (
              <select
                value={filterBranchId}
                onChange={(e) => setFilterBranchId(e.target.value)}
                className="h-[34px] px-2.5 bg-[#0A0A0C] border border-[#EDE8DF]/18 rounded-[2px] text-xs text-[#EDE8DF]"
              >
                <option value="">همه شعب</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={loadPayments}
              className="text-xs text-[#8A857B] hover:text-[#EDE8DF] inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-8 flex justify-center"><Spinner /></div>
        ) : !data?.payments?.length ? (
          <p className="text-xs text-[#8A857B] py-4 text-center">تراکنشی در این بازه ثبت نشده است.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse min-w-[540px]">
              <thead>
                <tr className="border-b border-[#EDE8DF]/12 text-[#8A857B]">
                  <th className="py-2 px-2">تاریخ</th>
                  <th className="py-2 px-2">عضو</th>
                  <th className="py-2 px-2">شعبه</th>
                  <th className="py-2 px-2">روش</th>
                  <th className="py-2 px-2">مبلغ</th>
                  <th className="py-2 px-2">ثبت‌کننده</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE8DF]/8">
                {data.payments.map((p: any) => (
                  <tr key={p.id}>
                    <td className="py-2 px-2 text-[#8A857B] whitespace-nowrap">{p.created_at_jalali}</td>
                    <td className="py-2 px-2">
                      {onOpenProfile ? (
                        <button
                          type="button"
                          onClick={() => onOpenProfile(p.member_id)}
                          className="text-[#C9A96A] hover:underline font-bold cursor-pointer"
                        >
                          {p.member_name}
                        </button>
                      ) : (
                        <span className="text-[#EDE8DF]">{p.member_name}</span>
                      )}
                    </td>
                    <td className="py-2 px-2 text-[#8A857B]">{p.branch_name}</td>
                    <td className="py-2 px-2 text-[#EDE8DF]">{METHOD_LABELS[p.method] || p.method}</td>
                    <td className="py-2 px-2 font-black text-emerald-400 whitespace-nowrap">{fmt(p.amount_toman)}</td>
                    <td className="py-2 px-2 text-[#8A857B]">{p.staff_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
