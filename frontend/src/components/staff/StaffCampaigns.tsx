import React, { useState, useEffect, useCallback } from 'react';
import { Send, Users, AlertTriangle, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { Branch } from '../../types/branch';
import { toPersianDigits } from '../../lib/jalali';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';

interface StaffCampaignsProps {
  branches: Branch[];
}

const PATTERN_PRESETS = [
  { code: '117', label: '117 — پیام خوش‌آمدگویی' },
  { code: '118', label: '118 — یادآور تمدید' },
  { code: '120', label: '120 — آماده شدن برنامه' },
  { code: '121', label: '121 — تبریک تولد' },
];

export const StaffCampaigns: React.FC<StaffCampaignsProps> = ({ branches }) => {
  const [branchId, setBranchId] = useState<string>('');
  const [status, setStatus] = useState<string>('active');
  const [inactiveDays, setInactiveDays] = useState<string>('');
  const [expiredDaysMax, setExpiredDaysMax] = useState<string>('');
  const [testMobile, setTestMobile] = useState<string>('');
  const [patternCode, setPatternCode] = useState<string>('118');
  const [confirmed, setConfirmed] = useState(false);

  const [preview, setPreview] = useState<{ total_count: number; cap: number; over_cap: boolean; sample: any[] } | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [smsLogs, setSmsLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await api.get('/staff/sms-logs?limit=40');
      setSmsLogs(res.data || []);
    } catch {
      setSmsLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const buildPayload = () => ({
    branch_id: branchId ? Number(branchId) : null,
    status,
    inactive_days_min: inactiveDays ? Number(inactiveDays) : 0,
    expired_days_max: expiredDaysMax ? Number(expiredDaysMax) : 0,
    test_mobile: testMobile.trim() || undefined,
  });

  const handlePreview = async () => {
    setPreviewing(true);
    setConfirmed(false);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post('/staff/campaigns/preview', buildPayload());
      setPreview(res);
    } catch (err: any) {
      setError(err?.message || 'خطا در پیش‌نمایش مخاطبین');
    } finally {
      setPreviewing(false);
    }
  };

  const handleSend = async () => {
    if (!preview || !confirmed) return;
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const res = await api.post('/staff/campaigns/send', {
        ...buildPayload(),
        pattern_code: patternCode.trim(),
        confirm: true,
      });
      setNotice(res.message || 'کمپین اجرا شد.');
      setConfirmed(false);
      await loadLogs();
    } catch (err: any) {
      setError(err?.message || 'خطا در ارسال کمپین');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-4 bg-amber-500/10 border border-amber-500/35 rounded-[2px] flex items-start gap-2.5 text-xs text-amber-200">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          ارسال پیامک گروهی از اعتبار پنل پیامک کسر می‌کند. سقف هر ارسال <strong>۵۰۰ مخاطب</strong> است و فقط برای مدیر کل فعال است. برای تست امن ابتدا شماره خودتان را در فیلد «شماره تست» وارد کنید.
        </p>
      </div>

      <div className="p-4 sm:p-5 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px] space-y-4">
        <h3 className="text-sm font-black text-[#EDE8DF] flex items-center gap-2">
          <Users className="w-4 h-4 text-[#C9A96A]" />
          <span>ساخت کمپین پیامکی هدفمند</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#8A857B] block">شعبه</label>
            <select
              value={branchId}
              onChange={(e) => { setBranchId(e.target.value); setPreview(null); }}
              className="w-full h-[44px] px-3 bg-[#0A0A0C] border border-[#EDE8DF]/18 rounded-[2px] text-xs text-[#EDE8DF]"
            >
              <option value="">همه شعب</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#8A857B] block">وضعیت اشتراک</label>
            <select
              value={status}
              onChange={(e) => { setStatus(e.target.value); setPreview(null); }}
              className="w-full h-[44px] px-3 bg-[#0A0A0C] border border-[#EDE8DF]/18 rounded-[2px] text-xs text-[#EDE8DF]"
            >
              <option value="all">همه اعضا</option>
              <option value="active">دارای اشتراک فعال</option>
              <option value="expired">منقضی‌شده</option>
              <option value="never_activated">بدون سابقه اشتراک</option>
            </select>
          </div>
          <Input
            label="حداقل روز غیبت (اختیاری)"
            dir="ltr"
            type="number"
            placeholder="مثلاً 14"
            value={inactiveDays}
            onChange={(e) => { setInactiveDays(e.target.value); setPreview(null); }}
          />
          <Input
            label="انقضا تا چند روز پیش (اختیاری)"
            dir="ltr"
            type="number"
            placeholder="مثلاً 30"
            value={expiredDaysMax}
            onChange={(e) => { setExpiredDaysMax(e.target.value); setPreview(null); }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <Input
            label="شماره تست تکی (جایگزین فیلتر)"
            dir="ltr"
            placeholder="09173500948"
            value={testMobile}
            onChange={(e) => { setTestMobile(e.target.value); setPreview(null); }}
          />
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#8A857B] block">کد پترن تأییدشده</label>
            <input
              list="proshot-sms-patterns"
              dir="ltr"
              value={patternCode}
              onChange={(e) => setPatternCode(e.target.value)}
              placeholder="118"
              className="w-full h-[44px] px-3 bg-[#0A0A0C] border border-[#EDE8DF]/18 rounded-[2px] text-xs text-[#EDE8DF]"
            />
            <datalist id="proshot-sms-patterns">
              {PATTERN_PRESETS.map((p) => (
                <option key={p.code} value={p.code}>{p.label}</option>
              ))}
            </datalist>
          </div>
          <Button type="button" variant="secondary" loading={previewing} onClick={handlePreview} className="h-[44px]">
            پیش‌نمایش مخاطبین
          </Button>
        </div>

        {error && <Alert type="error">{error}</Alert>}
        {notice && <Alert type="success">{notice}</Alert>}

        {preview && (
          <div className="p-4 bg-[#0A0A0C] border border-[#C9A96A]/35 rounded-[2px] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-black text-[#EDE8DF]">
                تعداد مخاطبین انتخاب‌شده:{' '}
                <strong className={preview.over_cap ? 'text-red-400' : 'text-[#C9A96A]'}>
                  {toPersianDigits(preview.total_count)} نفر
                </strong>
              </span>
              {preview.over_cap && (
                <span className="text-red-400 font-bold">بیش از سقف ۵۰۰ نفر — لطفاً فیلتر را محدودتر کنید.</span>
              )}
            </div>

            {preview.sample.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {preview.sample.map((m, idx) => (
                  <span key={`${m.mobile}-${idx}`} className="px-2 py-1 text-[11px] bg-[#141418] border border-[#EDE8DF]/12 rounded-[2px] text-[#EDE8DF]">
                    {m.name}
                  </span>
                ))}
              </div>
            )}

            {!preview.over_cap && preview.total_count > 0 && (
              <div className="pt-2 border-t border-[#EDE8DF]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#EDE8DF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="w-4 h-4 accent-[#C9A96A]"
                  />
                  <span>
                    تأیید می‌کنم پیامک با پترن <strong dir="ltr">{patternCode}</strong> برای <strong>{toPersianDigits(preview.total_count)}</strong> نفر ارسال شود.
                  </span>
                </label>
                <Button
                  type="button"
                  loading={sending}
                  disabled={!confirmed}
                  onClick={handleSend}
                  className="inline-flex items-center gap-1.5 shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>ارسال کمپین</span>
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Recent SMS Logs */}
      <div className="p-4 sm:p-5 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px] space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-black text-[#C9A96A]">آخرین پیامک‌های ثبت‌شده</h4>
          <button
            type="button"
            onClick={loadLogs}
            className="text-xs text-[#8A857B] hover:text-[#EDE8DF] inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>بروزرسانی</span>
          </button>
        </div>

        {loadingLogs ? (
          <div className="py-6 flex justify-center"><Spinner /></div>
        ) : smsLogs.length === 0 ? (
          <p className="text-xs text-[#8A857B] py-4">هنوز پیامکی در سیستم ثبت نشده است.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse min-w-[520px]">
              <thead>
                <tr className="border-b border-[#EDE8DF]/12 text-[#8A857B]">
                  <th className="py-2 px-2">تاریخ</th>
                  <th className="py-2 px-2">مخاطب</th>
                  <th className="py-2 px-2">نوع / پترن</th>
                  <th className="py-2 px-2">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDE8DF]/8">
                {smsLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 px-2 text-[#8A857B] whitespace-nowrap">{log.created_at_jalali}</td>
                    <td className="py-2 px-2 text-[#EDE8DF]">
                      {log.member_name || <span dir="ltr" className="font-mono">{log.mobile}</span>}
                    </td>
                    <td className="py-2 px-2 text-[#8A857B]">
                      {log.kind} · <span dir="ltr" className="font-mono">{log.pattern_code}</span>
                    </td>
                    <td className="py-2 px-2">
                      {log.sent ? (
                        <span className="text-emerald-400 font-bold">ارسال شد</span>
                      ) : (
                        <span className="text-amber-300" title={log.error || ''}>{log.error || 'ناموفق'}</span>
                      )}
                    </td>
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
