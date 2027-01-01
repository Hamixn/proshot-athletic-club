import React, { useState, useEffect, useCallback } from 'react';
import { UserPlus, Phone, RefreshCw, ArrowLeft } from 'lucide-react';
import { api } from '../../lib/api';
import { Branch } from '../../types/branch';
import { toPersianDigits } from '../../lib/jalali';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Alert } from '../ui/Alert';
import { Spinner } from '../ui/Spinner';

interface StaffLeadsProps {
  branches: Branch[];
  lockedBranchId: number | null;
  selectedBranchId: number | null;
}

const STAGES: Array<{ id: string; label: string; color: string }> = [
  { id: 'new', label: 'جدید', color: 'border-blue-400/40 text-blue-300' },
  { id: 'contacted', label: 'تماس گرفته شد', color: 'border-amber-400/40 text-amber-300' },
  { id: 'visited', label: 'بازدید شعبه', color: 'border-purple-400/40 text-purple-300' },
  { id: 'joined', label: 'ثبت‌نام شد', color: 'border-emerald-400/40 text-emerald-300' },
  { id: 'lost', label: 'از دست رفته', color: 'border-red-400/40 text-red-300' },
];

const SOURCES: Array<{ id: string; label: string }> = [
  { id: 'phone', label: 'تماس تلفنی' },
  { id: 'instagram', label: 'اینستاگرام' },
  { id: 'walk_in', label: 'مراجعه حضوری' },
  { id: 'referral', label: 'معرفی دوستان' },
  { id: 'website', label: 'وب‌سایت' },
];

const SOURCE_LABELS: Record<string, string> = Object.fromEntries(SOURCES.map((s) => [s.id, s.label]));

export const StaffLeads: React.FC<StaffLeadsProps> = ({ branches, lockedBranchId, selectedBranchId }) => {
  const lockedBranch = lockedBranchId ? branches.find((b) => b.id === lockedBranchId) : null;
  const defaultSlug = lockedBranch?.slug || branches.find((b) => b.id === selectedBranchId)?.slug || branches[0]?.slug || 'premium';

  const [leads, setLeads] = useState<any[]>([]);
  const [stats, setStats] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [stageFilter, setStageFilter] = useState<string>('all');
  const [branchFilter, setBranchFilter] = useState<string>(lockedBranch?.slug || 'all');

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [branchSlug, setBranchSlug] = useState(defaultSlug);
  const [source, setSource] = useState('phone');
  const [goal, setGoal] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (branchFilter !== 'all') qs.set('branch', branchFilter);
      const res = await api.get(`/staff/leads${qs.toString() ? `?${qs.toString()}` : ''}`);
      setLeads(res.leads || []);
      setStats(res.stats || null);
    } catch (err: any) {
      setError(err?.message || 'خطا در دریافت لیست مشتریان بالقوه');
    } finally {
      setLoading(false);
    }
  }, [branchFilter]);

  useEffect(() => {
    loadLeads();
  }, [loadLeads]);

  useEffect(() => {
    if (lockedBranch?.slug) {
      setBranchSlug(lockedBranch.slug);
      setBranchFilter(lockedBranch.slug);
    }
  }, [lockedBranch?.slug]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await api.post('/staff/leads', {
        full_name: fullName.trim(),
        mobile: mobile.trim(),
        branch_slug: branchSlug,
        source,
        goal: goal.trim() || 'تناسب اندام و بدنسازی',
        notes: notes.trim() || undefined,
      });
      setFullName('');
      setMobile('');
      setGoal('');
      setNotes('');
      setNotice('سرنخ جدید با موفقیت ثبت شد.');
      await loadLeads();
    } catch (err: any) {
      setError(err?.message || 'خطا در ثبت سرنخ');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMoveStage = async (leadId: number, stage: string) => {
    setError(null);
    try {
      await api.post(`/staff/leads/${leadId}/stage`, { stage });
      await loadLeads();
    } catch (err: any) {
      setError(err?.message || 'خطا در تغییر مرحله');
    }
  };

  const visibleLeads = stageFilter === 'all' ? leads : leads.filter((l) => l.stage === stageFilter);

  return (
    <div className="space-y-6">
      {stats && (
        <div className="grid grid-cols-3 gap-3">
          <div className="p-4 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px]">
            <span className="text-[11px] text-[#8A857B] block">کل سرنخ‌ها</span>
            <strong className="text-xl font-black text-[#EDE8DF]">{toPersianDigits(stats.total)}</strong>
          </div>
          <div className="p-4 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px]">
            <span className="text-[11px] text-[#8A857B] block">تبدیل به عضو</span>
            <strong className="text-xl font-black text-emerald-400">{toPersianDigits(stats.joined)}</strong>
          </div>
          <div className="p-4 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px]">
            <span className="text-[11px] text-[#8A857B] block">نرخ تبدیل</span>
            <strong className="text-xl font-black text-[#C9A96A]">{toPersianDigits(stats.conversion_rate)}٪</strong>
          </div>
        </div>
      )}

      <form onSubmit={handleCreate} className="p-4 sm:p-5 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-[#EDE8DF] flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#C9A96A]" />
            <span>ثبت سریع مشتری بالقوه (۱۰ ثانیه‌ای)</span>
          </h3>
          <button
            type="button"
            onClick={loadLeads}
            className="min-h-[36px] px-2.5 text-xs text-[#8A857B] hover:text-[#EDE8DF] inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>بروزرسانی</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <Input
            label="نام و نام خانوادگی"
            placeholder="مثلاً سارا رضایی"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <Input
            label="شماره موبایل"
            dir="ltr"
            placeholder="09171234567"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            required
          />
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#8A857B] block">شعبه</label>
            <select
              value={branchSlug}
              disabled={Boolean(lockedBranch)}
              onChange={(e) => setBranchSlug(e.target.value)}
              className="w-full h-[44px] px-3 bg-[#0A0A0C] border border-[#EDE8DF]/18 rounded-[2px] text-xs text-[#EDE8DF]"
            >
              {branches.map((b) => (
                <option key={b.slug} value={b.slug}>{b.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-[#8A857B] block">منبع آشنایی</label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full h-[44px] px-3 bg-[#0A0A0C] border border-[#EDE8DF]/18 rounded-[2px] text-xs text-[#EDE8DF]"
            >
              {SOURCES.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <Input
            label="هدف / علاقه (اختیاری)"
            placeholder="کاهش وزن، بدنسازی..."
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
          <Input
            label="یادداشت کوتاه (اختیاری)"
            placeholder="بهترین ساعت تماس..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button type="submit" loading={submitting} className="h-[44px]">
            ثبت مشتری بالقوه
          </Button>
        </div>
      </form>

      {error && <Alert type="error">{error}</Alert>}
      {notice && <Alert type="success">{notice}</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStageFilter('all')}
            className={`min-h-[36px] px-3 text-xs font-bold rounded-[2px] border cursor-pointer ${
              stageFilter === 'all' ? 'border-[#C9A96A] bg-[#C9A96A]/15 text-[#C9A96A]' : 'border-[#EDE8DF]/15 text-[#8A857B]'
            }`}
          >
            همه ({toPersianDigits(leads.length)})
          </button>
          {STAGES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStageFilter(st.id)}
              className={`min-h-[36px] px-3 text-xs font-bold rounded-[2px] border cursor-pointer ${
                stageFilter === st.id ? 'border-[#C9A96A] bg-[#C9A96A]/15 text-[#EDE8DF]' : 'border-[#EDE8DF]/15 text-[#8A857B]'
              }`}
            >
              {st.label} ({toPersianDigits(stats?.by_stage?.[st.id] ?? 0)})
            </button>
          ))}
        </div>

        {!lockedBranch && (
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="h-[36px] px-3 bg-[#111113] border border-[#EDE8DF]/18 rounded-[2px] text-xs text-[#EDE8DF]"
          >
            <option value="all">همه شعب</option>
            {branches.map((b) => (
              <option key={b.slug} value={b.slug}>{b.name}</option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <div className="py-10 flex justify-center"><Spinner /></div>
      ) : stageFilter === 'all' ? (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-3">
          {STAGES.map((st) => {
            const colLeads = leads.filter((l) => l.stage === st.id);
            return (
              <div key={st.id} className="bg-[#0D0D10] border border-[#EDE8DF]/10 rounded-[2px] p-2.5 space-y-2">
                <div className={`pb-2 border-b ${st.color} flex items-center justify-between text-xs font-black`}>
                  <span>{st.label}</span>
                  <span>{toPersianDigits(colLeads.length)}</span>
                </div>
                {colLeads.length === 0 ? (
                  <p className="text-[11px] text-[#8A857B] py-4 text-center">خالی</p>
                ) : (
                  colLeads.map((l) => (
                    <LeadCard key={l.id} lead={l} onMoveStage={handleMoveStage} />
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : visibleLeads.length === 0 ? (
        <p className="text-xs text-[#8A857B] text-center py-8 border border-[#EDE8DF]/10 rounded-[2px]">
          موردی در این مرحله ثبت نشده است.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleLeads.map((l) => (
            <LeadCard key={l.id} lead={l} onMoveStage={handleMoveStage} />
          ))}
        </div>
      )}

      {stats && (stats.by_branch?.length > 0 || stats.by_staff?.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="p-4 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px] space-y-2">
            <h4 className="text-xs font-black text-[#C9A96A]">نرخ تبدیل به تفکیک شعبه</h4>
            <div className="divide-y divide-[#EDE8DF]/10 text-xs">
              {stats.by_branch.map((b: any) => (
                <div key={b.branch_slug} className="py-2 flex items-center justify-between">
                  <span className="text-[#EDE8DF]">{b.branch_name}</span>
                  <span className="text-[#8A857B]">
                    {toPersianDigits(b.joined)} / {toPersianDigits(b.total)} ({toPersianDigits(b.conversion_rate)}٪)
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="p-4 bg-[#111113] border border-[#EDE8DF]/12 rounded-[2px] space-y-2">
            <h4 className="text-xs font-black text-[#C9A96A]">عملکرد پیگیری پرسنل</h4>
            <div className="divide-y divide-[#EDE8DF]/10 text-xs">
              {stats.by_staff.map((s: any) => (
                <div key={s.staff_name} className="py-2 flex items-center justify-between">
                  <span className="text-[#EDE8DF]">{s.staff_name}</span>
                  <span className="text-[#8A857B]">
                    {toPersianDigits(s.joined)} / {toPersianDigits(s.total)} ({toPersianDigits(s.conversion_rate)}٪)
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const LeadCard: React.FC<{ lead: any; onMoveStage: (id: number, stage: string) => void }> = ({ lead, onMoveStage }) => {
  const stageIdx = STAGES.findIndex((s) => s.id === lead.stage);
  const nextStage = stageIdx >= 0 && stageIdx < 3 ? STAGES[stageIdx + 1] : null;
  const localMobile = String(lead.mobile || '').replace(/^\+98/, '0');

  return (
    <div className="p-3 bg-[#141418] border border-[#EDE8DF]/12 rounded-[2px] space-y-2 text-xs">
      <div className="flex items-start justify-between gap-2">
        <strong className="text-[#EDE8DF] leading-snug">{lead.full_name}</strong>
        <span className="text-[10px] px-1.5 py-0.5 bg-[#EDE8DF]/8 text-[#C9A96A] rounded-[2px] shrink-0">
          {SOURCE_LABELS[lead.source] || lead.source}
        </span>
      </div>
      <div className="text-[11px] text-[#8A857B] space-y-0.5">
        <p>{lead.branch_name}</p>
        {lead.notes && <p className="text-[#EDE8DF]/80 line-clamp-2">{lead.notes}</p>}
        <p className="text-[10px]">{lead.created_at_jalali} · {lead.assigned_staff_name || 'سایت'}</p>
      </div>
      <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-[#EDE8DF]/10">
        <a
          href={`tel:${localMobile}`}
          dir="ltr"
          className="inline-flex items-center gap-1 text-[11px] font-mono text-[#C9A96A] hover:underline"
        >
          <Phone className="w-3 h-3" />
          <span>{localMobile}</span>
        </a>
        <div className="flex items-center gap-1">
          {nextStage && (
            <button
              type="button"
              onClick={() => onMoveStage(lead.id, nextStage.id)}
              title={`انتقال به ${nextStage.label}`}
              className="px-2 py-1 text-[10px] font-bold bg-[#C9A96A]/15 text-[#C9A96A] hover:bg-[#C9A96A] hover:text-[#070708] rounded-[2px] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{nextStage.label}</span>
              <ArrowLeft className="w-3 h-3" />
            </button>
          )}
          {lead.stage !== 'lost' && lead.stage !== 'joined' && (
            <button
              type="button"
              onClick={() => onMoveStage(lead.id, 'lost')}
              className="px-1.5 py-1 text-[10px] text-red-400 hover:bg-red-500/15 rounded-[2px] cursor-pointer"
            >
              لغو
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
