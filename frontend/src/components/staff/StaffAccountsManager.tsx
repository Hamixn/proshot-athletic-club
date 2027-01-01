import React, { useState, useEffect, useCallback } from 'react';
import { KeyRound, ShieldAlert, ShieldCheck, UserPlus, RefreshCw, Shuffle } from 'lucide-react';
import { api } from '../../lib/api';
import { SHIRAZ_BRANCHES } from '../../data/branches';
import { toLatinDigits } from '../../lib/jalali';
import { Card, CardHeader, CardContent } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';

interface StaffAccountRow {
  id: number;
  username: string;
  display_name: string;
  role: string;
  role_label?: string;
  branch_slug?: string | null;
  branch_name?: string | null;
  is_active: number;
  last_login_at: string | null;
  last_login_jalali: string | null;
}

const ROLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'super_admin', label: 'مدیر کل (دسترسی کامل)' },
  { value: 'branch_manager', label: 'مدیر شعبه' },
  { value: 'crm_specialist', label: 'کارشناس CRM (پیگیری، لیدها، پیامک و خروجی)' },
  { value: 'branch_reporter', label: 'گزارش شعبه جداگانه (فقط خواندنی)' },
  { value: 'trainer', label: 'مربی' },
  { value: 'receptionist', label: 'پذیرش' },
];

function randomSixDigitPin(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export const StaffAccountsManager: React.FC = () => {
  const [accounts, setAccounts] = useState<StaffAccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingPinId, setEditingPinId] = useState<number | null>(null);
  const [newPinValue, setNewPinValue] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [addName, setAddName] = useState('');
  const [addPin, setAddPin] = useState(() => randomSixDigitPin());
  const [addRole, setAddRole] = useState('branch_manager');
  const [addBranchSlug, setAddBranchSlug] = useState('');
  const [adding, setAdding] = useState(false);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ success: boolean; data: StaffAccountRow[] }>('/staff/accounts');
      setAccounts(res.data || []);
    } catch (err: any) {
      setError(err?.message || 'خطا در دریافت لیست کدهای ورود پرسنل');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const handleToggle = async (acc: StaffAccountRow) => {
    setBusyId(acc.id);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<{ success: boolean; message?: string }>(`/staff/accounts/${acc.id}/toggle`, {
        is_active: acc.is_active ? false : true,
      });
      setNotice(res?.message || 'وضعیت حساب بروزرسانی شد.');
      await loadAccounts();
    } catch (err: any) {
      setError(err?.message || 'تغییر وضعیت ناموفق بود.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePin = async (acc: StaffAccountRow) => {
    const cleanPin = toLatinDigits(newPinValue).trim();
    if (!/^\d{4,12}$/.test(cleanPin)) {
      setError('کد ورود جدید باید بین ۴ تا ۱۲ رقم عددی باشد.');
      return;
    }
    setBusyId(acc.id);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<{ success: boolean; message?: string }>(`/staff/accounts/${acc.id}/pin`, {
        pin: cleanPin,
      });
      setNotice(`${res?.message || 'کد جدید ثبت شد.'} (کد جدید: ${cleanPin})`);
      setEditingPinId(null);
      setNewPinValue('');
      await loadAccounts();
    } catch (err: any) {
      setError(err?.message || 'تغییر کد ورود ناموفق بود.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPin = toLatinDigits(addPin).trim();
    if (addName.trim().length < 2 || !/^\d{4,12}$/.test(cleanPin)) {
      setError('نام همکار و کد عددی ۴ تا ۱۲ رقمی را کامل وارد کنید.');
      return;
    }
    setAdding(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post<{ success: boolean; message?: string }>('/staff/accounts', {
        display_name: addName.trim(),
        pin: cleanPin,
        role: addRole,
        branch_slug: addRole === 'super_admin' ? null : (addBranchSlug || null),
      });
      setNotice(`${res?.message || 'همکار اضافه شد.'} (کد ورود: ${cleanPin})`);
      setAddName('');
      setAddPin(randomSixDigitPin());
      setShowAdd(false);
      await loadAccounts();
    } catch (err: any) {
      setError(err?.message || 'افزودن همکار جدید ناموفق بود.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && <Alert type="error">{error}</Alert>}
      {notice && <Alert type="success">{notice}</Alert>}

      <Card>
        <CardHeader
          title="مدیریت کدهای ورود پرسنل"
          subtitle="می‌توانید کد ورود هر همکار را هر زمان موقتاً غیرفعال کنید یا تغییر دهید (خروج فوری از سیستم)."
          action={
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowAdd((v) => !v)}
                icon={<UserPlus className="w-3.5 h-3.5" />}
              >
                همکار جدید
              </Button>
              <button
                type="button"
                onClick={loadAccounts}
                aria-label="بروزرسانی"
                className="min-h-[40px] px-2.5 inline-flex items-center border border-[#EDE8DF]/15 text-[#EDE8DF] hover:border-[#C9A96A] hover:text-[#C9A96A] rounded-[2px] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          }
        />

        {showAdd && (
          <form onSubmit={handleCreate} className="p-4 sm:p-5 border-b border-[#EDE8DF]/12 bg-[#0D0D10] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <Input
              label="نام و نام خانوادگی"
              placeholder="مثال: خانم مریم رضایی"
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
            />
            <div>
              <label className="block text-[11px] font-bold text-[#EDE8DF]/80 mb-1.5">سطح دسترسی</label>
              <select
                value={addRole}
                onChange={(e) => setAddRole(e.target.value)}
                className="w-full min-h-[44px] bg-[#141418] border border-[#EDE8DF]/20 rounded-[2px] px-2.5 text-xs font-bold text-[#EDE8DF] focus:outline-none focus:border-[#C9A96A]"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-[#141418] text-[#EDE8DF]">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#EDE8DF]/80 mb-1.5">شعبه (اختیاری)</label>
              <select
                disabled={addRole === 'super_admin'}
                value={addRole === 'super_admin' ? '' : addBranchSlug}
                onChange={(e) => setAddBranchSlug(e.target.value)}
                className="w-full min-h-[44px] bg-[#141418] border border-[#EDE8DF]/20 rounded-[2px] px-2.5 text-xs font-bold text-[#EDE8DF] focus:outline-none focus:border-[#C9A96A] disabled:opacity-40"
              >
                <option value="" className="bg-[#141418] text-[#EDE8DF]">همه شعب</option>
                {SHIRAZ_BRANCHES.map((b) => (
                  <option key={b.slug} value={b.slug} className="bg-[#141418] text-[#EDE8DF]">
                    {b.shortName}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end gap-1.5">
              <div className="flex-1">
                <Input
                  label="کد ورود (۶ رقم)"
                  dir="ltr"
                  value={addPin}
                  onChange={(e) => setAddPin(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={() => setAddPin(randomSixDigitPin())}
                title="ساخت کد تصادفی"
                className="min-h-[44px] px-2.5 border border-[#EDE8DF]/20 bg-[#141418] text-[#C9A96A] rounded-[2px] hover:border-[#C9A96A] cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
              </button>
            </div>
            <Button type="submit" variant="primary" loading={adding}>
              ذخیره همکار جدید
            </Button>
          </form>
        )}

        <CardContent className="p-0 divide-y divide-[#EDE8DF]/10">
          {loading ? (
            <div className="py-12 text-center">
              <Spinner size="md" />
            </div>
          ) : accounts.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#8A857B]">
              حسابی ثبت نشده است.
            </div>
          ) : (
            accounts.map((acc) => {
              const active = Boolean(acc.is_active);
              const isEditing = editingPinId === acc.id;
              return (
                <div key={acc.id} className="p-4 sm:p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm sm:text-base font-black text-[#EDE8DF]">
                          {acc.display_name}
                        </span>
                        <Badge variant={acc.role === 'super_admin' ? 'gold' : acc.role === 'branch_reporter' ? 'info' : 'neutral'}>
                          {acc.role_label || acc.role}
                        </Badge>
                        {acc.branch_name && (
                          <Badge variant="neutral">{acc.branch_name}</Badge>
                        )}
                        <Badge variant={active ? 'success' : 'danger'}>
                          {active ? (
                            <span className="inline-flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3" />
                              فعال
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1">
                              <ShieldAlert className="w-3 h-3" />
                              غیرفعال موقت
                            </span>
                          )}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-[#8A857B]">
                        شناسه: <span className="font-mono">{acc.username}</span>
                        {' · '}
                        آخرین ورود:{' '}
                        <span className="text-[#EDE8DF]/80">
                          {acc.last_login_jalali || 'هنوز وارد نشده'}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingPinId(null);
                            setNewPinValue('');
                          } else {
                            setEditingPinId(acc.id);
                            setNewPinValue(randomSixDigitPin());
                          }
                        }}
                        className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-[#EDE8DF]/20 bg-[#111114] text-[#EDE8DF] font-bold rounded-[2px] hover:border-[#C9A96A] hover:text-[#C9A96A] cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>{isEditing ? 'انصراف' : 'تغییر کد ورود'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === acc.id}
                        onClick={() => handleToggle(acc)}
                        className={`min-h-[40px] px-3 inline-flex items-center gap-1.5 border font-bold rounded-[2px] cursor-pointer transition-colors disabled:opacity-50 ${
                          active
                            ? 'border-red-500/45 bg-red-500/10 text-red-300 hover:bg-red-500 hover:text-white'
                            : 'border-emerald-500/45 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500 hover:text-[#070708]'
                        }`}
                      >
                        <span>
                          {busyId === acc.id
                            ? 'در حال انجام...'
                            : active
                              ? 'غیرفعال موقت'
                              : 'فعال‌سازی مجدد'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="pt-2 flex flex-wrap items-end gap-2 bg-[#0A0A0B] border border-[#C9A96A]/30 p-3 rounded-[2px]">
                      <div className="flex-1 min-w-[160px]">
                        <Input
                          label="کد ورود جدید (۴ تا ۱۲ رقم)"
                          dir="ltr"
                          value={newPinValue}
                          onChange={(e) => setNewPinValue(e.target.value)}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => setNewPinValue(randomSixDigitPin())}
                        title="ساخت کد تصادفی"
                        className="min-h-[44px] px-2.5 border border-[#EDE8DF]/20 bg-[#141418] text-[#C9A96A] rounded-[2px] hover:border-[#C9A96A] cursor-pointer"
                      >
                        <Shuffle className="w-4 h-4" />
                      </button>
                      <Button
                        size="sm"
                        variant="primary"
                        loading={busyId === acc.id}
                        onClick={() => handleSavePin(acc)}
                      >
                        ذخیره کد جدید
                      </Button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
};
