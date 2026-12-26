import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Download, Shield, LogIn, ArrowUpRight, FileEdit } from 'lucide-react';
import { api } from '../../lib/api';
import { toPersianDigits } from '../../lib/jalali';
import { Card, CardHeader, CardContent } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';

interface AuditLogEntry {
  id: number;
  user_id: number | null;
  actor_name: string;
  category: 'auth' | 'export' | 'input' | 'admin';
  action: string;
  action_label: string;
  entity_type: string | null;
  entity_id: number | null;
  details: string | null;
  created_at: string;
  created_at_jalali: string;
  time: string;
}

const CATEGORY_TABS: Array<{ id: '' | 'auth' | 'export' | 'input' | 'admin'; label: string }> = [
  { id: '', label: 'همه فعالیت‌ها' },
  { id: 'auth', label: 'ورود و خروج' },
  { id: 'export', label: 'دریافت و مشاهده اطلاعات' },
  { id: 'input', label: 'ثبت و ویرایش اطلاعات' },
  { id: 'admin', label: 'کدهای پرسنل و بکاپ' },
];

export const StaffAuditLogs: React.FC = () => {
  const [category, setCategory] = useState<'' | 'auth' | 'export' | 'input' | 'admin'>('');
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ limit: '150' });
      if (category) qs.set('category', category);
      const res = await api.get<{ success: boolean; data: AuditLogEntry[] }>(
        `/staff/audit-logs?${qs.toString()}`
      );
      setLogs(res.data || []);
    } catch (err: any) {
      setError(err?.message || 'خطا در دریافت گزارش فعالیت‌ها');
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleExportCsv = async () => {
    setExporting(true);
    setError(null);
    try {
      const res = await api.get<{ success: boolean; filename: string; csv: string }>(
        '/staff/export?type=audit_logs'
      );
      if (res?.csv) {
        const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = res.filename || 'proshot-audit-logs.csv';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }
    } catch (err: any) {
      setError(err?.message || 'خطا در خروجی اکسل گزارش فعالیت‌ها');
    } finally {
      setExporting(false);
    }
  };

  const renderCategoryBadge = (cat: AuditLogEntry['category']) => {
    if (cat === 'auth') {
      return (
        <Badge variant="info">
          <span className="inline-flex items-center gap-1">
            <LogIn className="w-3 h-3" />
            ورود/خروج
          </span>
        </Badge>
      );
    }
    if (cat === 'export') {
      return (
        <Badge variant="warning">
          <span className="inline-flex items-center gap-1">
            <ArrowUpRight className="w-3 h-3" />
            خروجی/مشاهده
          </span>
        </Badge>
      );
    }
    if (cat === 'input') {
      return (
        <Badge variant="success">
          <span className="inline-flex items-center gap-1">
            <FileEdit className="w-3 h-3" />
            ثبت/ویرایش
          </span>
        </Badge>
      );
    }
    return (
      <Badge variant="gold">
        <span className="inline-flex items-center gap-1">
          <Shield className="w-3 h-3" />
          مدیریت
        </span>
      </Badge>
    );
  };

  return (
    <div className="space-y-4">
      {error && <Alert type="error">{error}</Alert>}

      <Card>
        <CardHeader
          title="گزارش کامل فعالیت‌ها (لاگ ورود، خروج، ورودی و خروجی)"
          subtitle={`نمایش ${toPersianDigits(logs.length)} رویداد اخیر — فقط قابل مشاهده توسط مدیر کل`}
          action={
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportCsv}
                className="min-h-[40px] px-3 inline-flex items-center gap-1.5 border border-[#C9A96A]/45 bg-[#C9A96A]/10 text-xs font-bold text-[#C9A96A] hover:bg-[#C9A96A] hover:text-[#070708] rounded-[2px] cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{exporting ? 'در حال دانلود...' : 'خروجی اکسل'}</span>
              </button>
              <button
                type="button"
                onClick={loadLogs}
                aria-label="بروزرسانی"
                className="min-h-[40px] px-2.5 inline-flex items-center border border-[#EDE8DF]/15 text-[#EDE8DF] hover:border-[#C9A96A] hover:text-[#C9A96A] rounded-[2px] cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          }
        />

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap border-b border-[#EDE8DF]/12 bg-[#0A0A0B]">
          {CATEGORY_TABS.map((t) => {
            const active = category === t.id;
            return (
              <button
                key={t.id || 'all'}
                type="button"
                onClick={() => setCategory(t.id)}
                className={`min-h-[44px] px-3.5 py-2.5 text-xs font-extrabold border-b-2 cursor-pointer transition-colors ${
                  active
                    ? 'border-[#C9A96A] text-[#EDE8DF] bg-[#111114]'
                    : 'border-transparent text-[#8A857B] hover:text-[#EDE8DF]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <CardContent className="p-0 divide-y divide-[#EDE8DF]/10">
          {loading ? (
            <div className="py-12 text-center">
              <Spinner size="md" />
            </div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#8A857B]">
              هنوز فعالیتی در این بخش ثبت نشده است.
            </div>
          ) : (
            logs.map((row) => (
              <div
                key={row.id}
                className="px-4 sm:px-6 py-3.5 flex flex-wrap items-start justify-between gap-2 text-xs hover:bg-[#EDE8DF]/[0.02]"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-[#EDE8DF]">{row.actor_name}</span>
                    {renderCategoryBadge(row.category)}
                    <span className="font-bold text-[#C9A96A]">{row.action_label}</span>
                  </div>
                  {row.details && (
                    <p className="text-[11px] text-[#8A857B] break-words leading-relaxed">
                      {row.details}
                    </p>
                  )}
                </div>

                <div className="text-left font-mono text-[11px] text-[#8A857B] shrink-0" dir="ltr">
                  {row.created_at_jalali} {row.time ? `· ${toPersianDigits(row.time)}` : ''}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};
