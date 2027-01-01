import React, { useState, useEffect, useCallback } from 'react';
import { Download, Phone, RefreshCw, Users, CreditCard, ClipboardList, Activity } from 'lucide-react';
import { api } from '../../lib/api';
import { toPersianDigits } from '../../lib/jalali';
import { Card, CardHeader, CardContent } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';

interface OverviewStats {
  total_members: number;
  active_memberships: number;
  pending_registrations: number;
  today_checkins: number;
  careers_count: number;
}

interface ExpiringItem {
  id: number;
  member_id: number;
  full_name: string;
  mobile: string;
  branch_name: string;
  plan_name: string;
  expires_at_jalali: string;
  days_remaining: number;
  days_remaining_persian: string;
}

interface StaffOverviewProps {
  branchId?: number | null;
  isScopedBranch?: boolean;
  canExport?: boolean;
  canExportCareers?: boolean;
  onOpenProfile?: (memberId: number) => void;
  onOpenRetention?: () => void;
}

export const StaffOverview: React.FC<StaffOverviewProps> = ({
  branchId = null,
  isScopedBranch = false,
  canExport = false,
  canExportCareers = true,
  onOpenProfile,
  onOpenRetention,
}) => {
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [expiring, setExpiring] = useState<ExpiringItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = branchId && isScopedBranch ? `?branch_id=${branchId}` : '';
      const res = await api.get<{
        success: boolean;
        stats: OverviewStats;
        expiring_soon: ExpiringItem[];
      }>(`/staff/overview${qs}`);
      setStats(res.stats);
      setExpiring(res.expiring_soon || []);
    } catch (err: any) {
      setError(err?.message || 'خطا در دریافت گزارش آماری');
    } finally {
      setLoading(false);
    }
  }, [branchId, isScopedBranch]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleExport = async (type: 'members' | 'attendance' | 'careers') => {
    setExporting(type);
    setError(null);
    try {
      const res = await api.get<{ success: boolean; filename: string; csv: string }>(
        `/staff/export?type=${type}`
      );
      if (res?.csv) {
        const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = res.filename || `proshot-${type}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
    } catch (err: any) {
      setError(err?.message || 'خطا در دریافت فایل خروجی');
    } finally {
      setExporting(null);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center">
        <Spinner size="md" />
        <p className="text-xs text-[#8A857B] mt-3">در حال بارگذاری گزارش آماری...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <Alert type="error">{error}</Alert>}

      {/* KPI Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'کل اعضای ثبت‌شده', value: stats?.total_members ?? 0, icon: Users },
          { label: 'اشتراک‌های فعال', value: stats?.active_memberships ?? 0, icon: CreditCard },
          { label: 'ثبت‌نام در انتظار', value: stats?.pending_registrations ?? 0, icon: ClipboardList },
          { label: 'تردد ثبت‌شده امروز', value: stats?.today_checkins ?? 0, icon: Activity },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between text-[#C9A96A]">
                <Icon className="w-4 h-4 shrink-0" />
              </div>
              <p className="text-2xl sm:text-3xl font-black text-[#EDE8DF]">
                {toPersianDigits(item.value)}
              </p>
              <span className="text-[11px] font-bold text-[#8A857B] block">{item.label}</span>
            </Card>
          );
        })}
      </div>

      {/* Expiring Soon Follow-Up List */}
      <Card>
        <CardHeader
          title="اعضای در آستانه اتمام اشتراک (۷ روز آینده)"
          subtitle={`تعداد: ${toPersianDigits(expiring.length)} نفر`}
          action={
            <div className="flex items-center gap-2">
              {onOpenRetention && (
                <button
                  type="button"
                  onClick={onOpenRetention}
                  className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-[#C9A96A]/45 bg-[#C9A96A]/10 text-xs font-bold text-[#C9A96A] hover:bg-[#C9A96A] hover:text-[#070708] rounded-[2px] cursor-pointer transition-colors"
                >
                  <span>صف کامل پیگیری</span>
                </button>
              )}
              <button
                type="button"
                onClick={loadOverview}
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-[#EDE8DF]/15 text-xs font-bold text-[#EDE8DF] hover:border-[#C9A96A] hover:text-[#C9A96A] rounded-[2px] cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>بروزرسانی</span>
              </button>
            </div>
          }
        />
        <CardContent className="p-0 divide-y divide-[#EDE8DF]/10">
          {expiring.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#8A857B]">
              در ۷ روز آینده اشتراک فعالی رو به اتمام نیست.
            </div>
          ) : (
            expiring.map((m) => (
              <div key={m.id} className="px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-sm text-[#EDE8DF]">{m.full_name}</span>
                    <Badge variant={m.days_remaining <= 2 ? 'danger' : 'warning'}>
                      {m.days_remaining_persian} روز مانده
                    </Badge>
                  </div>
                  <p className="text-[#8A857B]">
                    {m.branch_name} — انقضا: {m.expires_at_jalali}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {m.mobile && (
                    <a
                      href={`tel:${m.mobile}`}
                      dir="ltr"
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#C9A96A]/15 border border-[#C9A96A]/40 text-[#C9A96A] font-mono font-bold rounded-[2px] hover:bg-[#C9A96A] hover:text-[#070708] transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{m.mobile}</span>
                    </a>
                  )}
                  {onOpenProfile && (
                    <button
                      type="button"
                      onClick={() => onOpenProfile(m.member_id)}
                      className="min-h-[40px] inline-flex items-center px-3 py-1.5 border border-[#EDE8DF]/20 text-[#EDE8DF] font-bold rounded-[2px] hover:border-[#C9A96A] hover:text-[#C9A96A] cursor-pointer transition-colors"
                    >
                      پروفایل
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* CSV Exports */}
      {canExport && (
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="border-b border-[#EDE8DF]/10 pb-3">
          <h3 className="text-sm sm:text-base font-black text-[#EDE8DF]">خروجی اکسل (CSV)</h3>
          <p className="text-[11px] text-[#8A857B] mt-0.5">
            فایل‌ها با فرمت استاندارد UTF-8 قابل باز شدن در Excel دانلود می‌شوند.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            { type: 'members' as const, label: 'خروجی لیست اعضا' },
            { type: 'attendance' as const, label: 'خروجی ترددها' },
            ...(canExportCareers
              ? [{ type: 'careers' as const, label: `خروجی استخدام (${toPersianDigits(stats?.careers_count ?? 0)})` }]
              : []),
          ].map((btn) => (
            <button
              key={btn.type}
              type="button"
              disabled={exporting !== null}
              onClick={() => handleExport(btn.type)}
              className="min-h-[46px] px-4 inline-flex items-center justify-center gap-2 border border-[#C9A96A]/45 bg-[#111114] hover:bg-[#C9A96A] text-[#EDE8DF] hover:text-[#070708] text-xs font-extrabold rounded-[2px] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>{exporting === btn.type ? 'در حال آماده‌سازی...' : btn.label}</span>
            </button>
          ))}
        </div>
      </Card>
      )}
    </div>
  );
};
