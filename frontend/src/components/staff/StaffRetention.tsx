import React, { useState, useEffect, useCallback } from 'react';
import { Phone, RefreshCw, UserRound } from 'lucide-react';
import { api } from '../../lib/api';
import { toPersianDigits } from '../../lib/jalali';
import { Card, CardHeader, CardContent } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';
import { FollowUpReason } from './MemberProfileDrawer';

interface RetentionItem {
  member_id: number;
  membership_id: number;
  full_name: string;
  mobile: string;
  branch_name: string;
  plan_name: string;
  expires_at_jalali: string;
  days_until_expiry: number;
  days_since_last_visit: number | null;
  last_visit_jalali: string | null;
  last_outcome: string | null;
}

interface StaffRetentionProps {
  branchId: number;
  refreshKey?: number;
  onOpenProfile: (memberId: number, reason: FollowUpReason) => void;
}

export const StaffRetention: React.FC<StaffRetentionProps> = ({
  branchId,
  refreshKey = 0,
  onOpenProfile,
}) => {
  const [activeList, setActiveList] = useState<'expiring' | 'inactive' | 'winback'>('expiring');
  const [onlyActiveBranch, setOnlyActiveBranch] = useState(false);
  const [counts, setCounts] = useState({ expiring: 0, inactive: 0, winback: 0 });
  const [items, setItems] = useState<RetentionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ list: activeList });
      if (onlyActiveBranch && branchId) qs.set('branch_id', String(branchId));
      const res = await api.get<{
        success: boolean;
        counts: { expiring: number; inactive: number; winback: number };
        items: RetentionItem[];
      }>(`/staff/retention?${qs.toString()}`);
      setCounts(res.counts || { expiring: 0, inactive: 0, winback: 0 });
      setItems(res.items || []);
    } catch (err: any) {
      setError(err?.message || 'خطا در دریافت لیست پیگیری اعضا');
    } finally {
      setLoading(false);
    }
  }, [activeList, onlyActiveBranch, branchId]);

  useEffect(() => {
    loadList();
  }, [loadList, refreshKey]);

  const tabs: Array<{ id: 'expiring' | 'inactive' | 'winback'; label: string; count: number; empty: string }> = [
    {
      id: 'expiring',
      label: 'در آستانه اتمام (۷ روز)',
      count: counts.expiring,
      empty: 'عضوی با اشتراک در آستانه اتمام در صف امروز نیست.',
    },
    {
      id: 'inactive',
      label: 'بدون حضور (۱۴+ روز)',
      count: counts.inactive,
      empty: 'همه اعضای فعال در ۱۴ روز اخیر حضور داشته‌اند یا پیگیری شده‌اند.',
    },
    {
      id: 'winback',
      label: 'بازگشت منقضی‌شده (۳۰ روز)',
      count: counts.winback,
      empty: 'عضو منقضی‌شده‌ای در صف پیگیری ۳۰ روز اخیر وجود ندارد.',
    },
  ];

  const currentTab = tabs.find((t) => t.id === activeList) || tabs[0];

  return (
    <div className="space-y-4">
      {error && <Alert type="error">{error}</Alert>}

      <Card>
        <CardHeader
          title="صف روزانه پیگیری و تمدید اعضا"
          subtitle="اعضایی که برای آن‌ها تاریخ یادآوری آینده ثبت شود، تا آن تاریخ از صف امروز خارج می‌شوند."
          action={
            <div className="flex items-center gap-2">
              <label className="min-h-[40px] px-2.5 inline-flex items-center gap-2 border border-[#EDE8DF]/15 rounded-[2px] text-[11px] font-bold text-[#EDE8DF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyActiveBranch}
                  onChange={(e) => setOnlyActiveBranch(e.target.checked)}
                  className="accent-[#C9A96A]"
                />
                <span>فقط شعبه فعال</span>
              </label>
              <button
                type="button"
                onClick={loadList}
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-[#EDE8DF]/15 text-xs font-bold text-[#EDE8DF] hover:border-[#C9A96A] hover:text-[#C9A96A] rounded-[2px] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>بروزرسانی</span>
              </button>
            </div>
          }
        />

        {/* 3 Sub-Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 border-b border-[#EDE8DF]/12 bg-[#0A0A0B]">
          {tabs.map((tab) => {
            const active = activeList === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveList(tab.id)}
                className={`min-h-[46px] px-3 py-3 text-xs font-extrabold flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#C9A96A] text-[#EDE8DF] bg-[#111114]'
                    : 'border-transparent text-[#8A857B] hover:text-[#EDE8DF]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 text-[10px] font-black rounded-[2px] leading-none ${
                    active ? 'bg-[#C9A96A] text-[#070708]' : 'bg-[#EDE8DF]/10 text-[#EDE8DF]'
                  }`}
                >
                  {toPersianDigits(tab.count)}
                </span>
              </button>
            );
          })}
        </div>

        <CardContent className="p-0 divide-y divide-[#EDE8DF]/10">
          {loading ? (
            <div className="py-14 text-center">
              <Spinner size="md" />
              <p className="text-xs text-[#8A857B] mt-3">در حال بارگذاری صف پیگیری...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#8A857B]">{currentTab.empty}</div>
          ) : (
            items.map((m) => (
              <div
                key={`${activeList}-${m.member_id}`}
                className="px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-[#EDE8DF]/[0.02] transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-sm text-[#EDE8DF]">{m.full_name}</span>
                    {activeList === 'expiring' && (
                      <Badge variant={m.days_until_expiry <= 2 ? 'danger' : 'warning'}>
                        {toPersianDigits(Math.max(0, m.days_until_expiry))} روز مانده
                      </Badge>
                    )}
                    {activeList === 'inactive' && (
                      <Badge variant="warning">
                        {m.days_since_last_visit === null
                          ? 'بدون تردد ثبت‌شده'
                          : `${toPersianDigits(m.days_since_last_visit)} روز بدون حضور`}
                      </Badge>
                    )}
                    {activeList === 'winback' && (
                      <Badge variant="danger">
                        منقضی‌شده ({toPersianDigits(Math.abs(m.days_until_expiry))} روز پیش)
                      </Badge>
                    )}
                  </div>
                  <p className="text-[#8A857B]">
                    {m.branch_name} — انقضا: {m.expires_at_jalali}
                    {m.last_visit_jalali ? ` · آخرین حضور: ${m.last_visit_jalali}` : ''}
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
                  <button
                    type="button"
                    onClick={() => onOpenProfile(m.member_id, activeList)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#EDE8DF]/20 bg-[#111114] text-[#EDE8DF] font-bold rounded-[2px] hover:border-[#C9A96A] hover:text-[#C9A96A] transition-colors cursor-pointer"
                  >
                    <UserRound className="w-3.5 h-3.5" />
                    <span>پروفایل و پیگیری</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};
