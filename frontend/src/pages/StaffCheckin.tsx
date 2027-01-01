import React, { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { Branch } from '../types/branch';
import { Header } from '../components/layout/Header';
import { CheckinScanner } from '../components/staff/CheckinScanner';
import { MemberLookup } from '../components/staff/MemberLookup';
import { CheckinResult } from '../components/staff/CheckinResult';
import { OverrideForm } from '../components/staff/OverrideForm';
import { StaffPlanManager } from '../components/staff/StaffPlanManager';
import { StaffFeedbackManager } from '../components/staff/StaffFeedbackManager';
import { StaffRegistrationsManager } from '../components/staff/StaffRegistrationsManager';
import { StaffOverview } from '../components/staff/StaffOverview';
import { StaffRetention } from '../components/staff/StaffRetention';
import { StaffLeads } from '../components/staff/StaffLeads';
import { StaffPayments } from '../components/staff/StaffPayments';
import { StaffCampaigns } from '../components/staff/StaffCampaigns';
import { StaffAccountsManager } from '../components/staff/StaffAccountsManager';
import { StaffAuditLogs } from '../components/staff/StaffAuditLogs';
import { MemberProfileDrawer, FollowUpReason } from '../components/staff/MemberProfileDrawer';
import { Card, CardHeader, CardContent } from '../components/ui/Card';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { isPremiumBranch } from '../components/ui/BrandLogo';
import { toJalaliPersian, toPersianDigits } from '../lib/jalali';
import { ChevronDown, Phone } from 'lucide-react';

interface StaffCheckinProps {
  onBackToSite?: () => void;
}

type StaffRoleType = 'super_admin' | 'branch_manager' | 'crm_specialist' | 'branch_reporter' | 'trainer' | 'receptionist';
type StaffTabId = 'scanner' | 'lookup' | 'today' | 'registrations' | 'retention' | 'leads' | 'payments' | 'overview' | 'plans' | 'feedback' | 'careers' | 'campaigns' | 'accounts' | 'audit';

export const StaffCheckin: React.FC<StaffCheckinProps> = ({ onBackToSite }) => {
  const [staffAuthed, setStaffAuthed] = useState<boolean>(() => Boolean(api.getStaffToken()));
  const [staffDisplayName, setStaffDisplayName] = useState<string>('');
  const [staffRole, setStaffRole] = useState<StaffRoleType>('receptionist');
  const [staffRoleLabel, setStaffRoleLabel] = useState<string>('');
  const [allowedTabs, setAllowedTabs] = useState<StaffTabId[]>([
    'scanner', 'lookup', 'today', 'registrations', 'retention', 'overview', 'plans', 'feedback', 'careers',
  ]);
  const [lockedBranchId, setLockedBranchId] = useState<number | null>(null);
  const [staffPin, setStaffPin] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<StaffTabId>('scanner');
  const [profileDrawer, setProfileDrawer] = useState<{ memberId: number | null; reason: FollowUpReason }>({
    memberId: null,
    reason: 'manual',
  });
  const [retentionRefreshKey, setRetentionRefreshKey] = useState(0);
  const [pendingRegsCount, setPendingRegsCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);
  const [showOverride, setShowOverride] = useState(false);
  const [todayRecords, setTodayRecords] = useState<any[]>([]);
  const [careerApps, setCareerApps] = useState<any[]>([]);
  const [loadingCareers, setLoadingCareers] = useState(false);

  const applyStaffSessionMeta = (res: {
    display_name?: string;
    staff_role?: string;
    staff_role_label?: string;
    branch_id?: number | null;
    allowed_tabs?: string[];
  }) => {
    if (res.display_name) setStaffDisplayName(res.display_name);
    if (res.staff_role) {
      const normalized = res.staff_role === 'admin' ? 'super_admin' : (res.staff_role as StaffRoleType);
      setStaffRole(normalized);
    }
    if (res.staff_role_label) setStaffRoleLabel(res.staff_role_label);
    const nextBranch = typeof res.branch_id === 'number' ? res.branch_id : null;
    setLockedBranchId(nextBranch);
    if (nextBranch) setSelectedBranchId(nextBranch);
    if (Array.isArray(res.allowed_tabs) && res.allowed_tabs.length > 0) {
      const tabs = res.allowed_tabs as StaffTabId[];
      setAllowedTabs(tabs);
      setActiveTab((curr) => (tabs.includes(curr) ? curr : tabs[0]));
    }
  };

  useEffect(() => {
    if (!staffAuthed) return;
    let cancelled = false;
    api.get<{
      success: boolean;
      display_name?: string;
      staff_role?: string;
      staff_role_label?: string;
      branch_id?: number | null;
      allowed_tabs?: string[];
    }>('/auth/staff-me')
      .then((res) => {
        if (cancelled || !api.getStaffToken()) return;
        applyStaffSessionMeta(res);
        if (!res.allowed_tabs || res.allowed_tabs.includes('registrations')) {
          api.get<{ success: boolean; pending_count?: number }>('/staff/registrations?status=pending')
            .then((r) => {
              if (!cancelled && typeof r?.pending_count === 'number') setPendingRegsCount(r.pending_count);
            })
            .catch(() => {});
        }
      })
      .catch(() => {
        if (cancelled) return;
        api.setStaffToken(null);
        setStaffAuthed(false);
        setStaffDisplayName('');
        setStaffRole('receptionist');
        setStaffRoleLabel('');
        setLockedBranchId(null);
      });
    return () => {
      cancelled = true;
    };
  }, [staffAuthed]);

  useEffect(() => {
    if (!staffAuthed) return;
    api.get('/branches')
      .then((res) => {
        const allowedIds = window.proshotMC?.branches || [];
        const all: Branch[] = res.branches || [];
        let filtered = allowedIds.length > 0
          ? all.filter((b) => allowedIds.includes(b.id))
          : all;
        if (lockedBranchId) {
          const locked = filtered.filter((b) => b.id === lockedBranchId);
          if (locked.length > 0) filtered = locked;
        }

        setBranches(filtered);
        if (filtered.length > 0) {
          setSelectedBranchId(lockedBranchId || filtered[0].id);
        }
      })
      .catch((err) => setError(err.message));
  }, [staffAuthed, lockedBranchId]);

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!staffPin.trim()) {
      setAuthError('لطفاً کد امنیتی پرسنل پذیرش را وارد نمایید.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await api.post<{
        success: boolean;
        token: string;
        display_name?: string;
        staff_role?: string;
        staff_role_label?: string;
        branch_id?: number | null;
        allowed_tabs?: string[];
      }>('/auth/staff-login', {
        pin: staffPin.trim(),
      });
      if (res.token) {
        api.setStaffToken(res.token);
        setStaffPin('');
        applyStaffSessionMeta(res);
        setStaffAuthed(true);
      }
    } catch (err: any) {
      setAuthError(err?.message || 'کد امنیتی پرسنل پذیرش نامعتبر است.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleStaffLogout = () => {
    // Report logout while the staff Bearer token is still present so audit_logs captures exact logout time
    api.post('/auth/staff-logout', {}).catch(() => {});
    api.setStaffToken(null);
    setStaffAuthed(false);
    setStaffDisplayName('');
    setStaffRole('receptionist');
    setStaffRoleLabel('');
    setLockedBranchId(null);
    setActiveTab('scanner');
    setResult(null);
    setError(null);
  };

  const handleScan = async (token: string) => {
    if (!selectedBranchId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.post('/checkin/scan', {
        token,
        branch_id: selectedBranchId,
      });
      setResult(res.data);
    } catch (err: any) {
      if (err.data) {
        setResult(err.data);
      } else {
        setError(err.message || 'خطا در اعتبارسنجی بارکد');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleManualCheckin = async (memberId: number) => {
    if (!selectedBranchId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.post('/checkin/member', {
        member_id: memberId,
        branch_id: selectedBranchId,
      });
      setResult(res.data);
    } catch (err: any) {
      if (err.data) {
        setResult(err.data);
      } else {
        setError(err.message || 'خطا در ثبت ورود');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleOverrideConfirm = async (reason: string) => {
    if (!selectedBranchId || !result?.member?.id) return;
    setLoading(true);
    try {
      const res = await api.post('/checkin/override', {
        member_id: result.member.id,
        branch_id: selectedBranchId,
        reason,
      });
      setResult(res.data);
      setShowOverride(false);
    } catch (err: any) {
      setError(err.message || 'خطا در ثبت ورود دستی');
    } finally {
      setLoading(false);
    }
  };

  const fetchToday = async () => {
    if (!selectedBranchId) return;
    try {
      const res = await api.get(`/checkin/today?branch_id=${selectedBranchId}`);
      setTodayRecords(res.records || []);
    } catch {}
  };

  const fetchCareers = async () => {
    setLoadingCareers(true);
    try {
      const res = await api.get<{ success: boolean; applications: any[] }>('/staff/careers');
      setCareerApps(res.applications || []);
    } catch {}
    finally {
      setLoadingCareers(false);
    }
  };

  useEffect(() => {
    if (!staffAuthed) return;
    if (activeTab === 'today') {
      fetchToday();
    } else if (activeTab === 'careers') {
      fetchCareers();
    }
  }, [activeTab, selectedBranchId, staffAuthed]);

  const currentBranch = branches.find((b) => b.id === selectedBranchId);
  const isPremium = isPremiumBranch(currentBranch?.slug, currentBranch?.name);

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-[#EDE8DF] pb-20">
      <Header
        subtitle="کنسول پذیرش، برنامه‌ها و کنترل تردد"
        showLogout={staffAuthed}
        onLogout={handleStaffLogout}
        branchSlug={currentBranch?.slug}
        branchName={currentBranch?.name}
        onBackToSite={onBackToSite}
        maxWidthClass="max-w-3xl"
      />

      {!staffAuthed ? (
        <main className="max-w-md mx-auto px-4 sm:px-5 py-12 sm:py-20">
          <Card variant="gold" className="p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5 border-b border-[#EDE8DF]/10 pb-4">
              <span className="eyebrow-latin text-[#C9A96A] block">RECEPTION CONSOLE</span>
              <h1 className="text-xl font-black text-[#EDE8DF]">
                ورود به کنسول پرسنل پذیرش
              </h1>
              <p className="text-xs text-[#8A857B] leading-relaxed">
                این بخش اختصاصی پرسنل پذیرش، اسکن گیت تردد و مدیریت برنامه‌های ورزشی شعب پروشات است.
              </p>
            </div>

            {authError && <Alert type="error">{authError}</Alert>}

            <form onSubmit={handleStaffLogin} noValidate className="space-y-5">
              <Input
                label="کد امنیتی پرسنل"
                type="password"
                inputMode="numeric"
                dir="ltr"
                placeholder="•••••"
                value={staffPin}
                onChange={(e) => setStaffPin(e.target.value)}
                disabled={authLoading}
                autoFocus
                className="text-center text-lg font-mono tracking-widest"
              />

              <Button
                type="submit"
                variant="primary"
                size="lg"
                className="w-full"
                loading={authLoading}
              >
                تأیید و ورود به کنسول پذیرش
              </Button>
            </form>
          </Card>
        </main>
      ) : (
      <main className="max-w-3xl mx-auto px-4 sm:px-5 py-5 sm:py-7 space-y-5 sm:space-y-6">
        {/* Clean Architectural Branch Selector Bar */}
        <div className="p-4 sm:p-6 rounded-[3px] border border-[#EDE8DF]/12 bg-[#111113] flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div>
            <span
              className="text-[11px] font-bold block mb-1"
              style={{ color: isPremium ? '#C9A96A' : '#B9BCC2' }}
            >
              {isPremium ? 'واحد پذیرش شعبه پریمیوم — شیراز' : 'واحد پذیرش شعب پروشات — شیراز'}
              {staffDisplayName ? ` · ${staffDisplayName}` : ''}
              {staffRoleLabel ? ` (${staffRoleLabel})` : ''}
            </span>
            <h2 className="text-xl font-black text-[#EDE8DF]">
              {currentBranch?.name || 'واحد پذیرش باشگاه پروشات'}
            </h2>
          </div>

          {branches.length > 0 && (
            <div className="flex items-center gap-3">
              <label htmlFor="staff-branch-select" className="text-xs text-[#8A857B]">
                شعبه فعال:
              </label>
              <div className="relative">
                <select
                  id="staff-branch-select"
                  disabled={lockedBranchId !== null}
                  className="min-h-[44px] appearance-none bg-[#0A0A0B] border border-[#EDE8DF]/20 hover:border-[#EDE8DF]/35 rounded-[2px] pr-3.5 pl-9 py-2 text-xs font-bold text-[#EDE8DF] focus:outline-none focus:border-[#C9A96A] focus:ring-2 focus:ring-[#C9A96A]/35 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
                  value={selectedBranchId || ''}
                  onChange={(e) => setSelectedBranchId(Number(e.target.value))}
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id} className="bg-[#0A0A0B] text-[#EDE8DF]">
                      {b.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[#C9A96A]/80 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}
        </div>

        {error && <Alert type="error">{error}</Alert>}

        {result ? (
          showOverride ? (
            <OverrideForm
              memberId={result.member?.id}
              branchId={selectedBranchId!}
              onConfirm={handleOverrideConfirm}
              onCancel={() => setShowOverride(false)}
              loading={loading}
            />
          ) : (
            <CheckinResult
              data={result}
              onReset={() => {
                setResult(null);
                setShowOverride(false);
              }}
              onOverride={() => setShowOverride(true)}
              canOverride={result.result !== 'approved'}
            />
          )
        ) : (
          <div className="space-y-6">
            <nav
              aria-label="بخش‌های پنل پذیرش"
              className="grid grid-cols-3 sm:grid-cols-5 border-b border-[#EDE8DF]/12"
            >
              {([
                { id: 'scanner', label: 'اسکن بارکد' },
                { id: 'lookup', label: 'جستجوی عضو' },
                { id: 'today', label: 'حاضرین امروز' },
                { id: 'registrations', label: 'ثبت‌نام‌ها', badge: pendingRegsCount },
                { id: 'retention', label: 'پیگیری اعضا' },
                { id: 'leads', label: 'مشتریان بالقوه' },
                { id: 'payments', label: 'صندوق و پرداخت‌ها' },
                { id: 'overview', label: 'گزارش آماری' },
                { id: 'plans', label: 'ثبت برنامه' },
                { id: 'feedback', label: 'نظرات اعضا' },
                { id: 'careers', label: 'استخدام' },
                { id: 'campaigns', label: 'پیامک گروهی' },
                { id: 'accounts', label: 'کدهای ورود' },
                { id: 'audit', label: 'گزارش فعالیت‌ها' },
              ] as Array<{ id: StaffTabId; label: string; badge?: number }>)
                .filter((tab) => allowedTabs.includes(tab.id))
                .map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[44px] py-3.5 px-1.5 text-center transition-colors relative cursor-pointer inline-flex items-center justify-center gap-1 ${
                      active ? 'text-[#EDE8DF]' : 'text-[#8A857B] hover:text-[#EDE8DF]'
                    }`}
                  >
                    <span className="text-[11px] sm:text-xs font-extrabold whitespace-nowrap">{tab.label}</span>
                    {tab.badge && tab.badge > 0 ? (
                      <span className="px-1.5 py-0.5 text-[10px] font-black rounded-[2px] bg-[#C9A96A] text-[#070708] leading-none">
                        {toPersianDigits(tab.badge)}
                      </span>
                    ) : null}
                    {active && (
                      <span className="absolute bottom-0 right-0 left-0 h-[2px] bg-[#C9A96A]" />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="animate-editorial">
              {activeTab === 'scanner' && (
                <CheckinScanner onScan={handleScan} loading={loading} />
              )}

              {activeTab === 'lookup' && (
                <MemberLookup
                  branchId={selectedBranchId || 1}
                  onSelectMember={handleManualCheckin}
                  onOpenProfile={(memberId) => setProfileDrawer({ memberId, reason: 'manual' })}
                  canCheckin={staffRole !== 'trainer'}
                  loading={loading}
                />
              )}

              {activeTab === 'today' && (
                <Card>
                  <CardHeader
                    title="فهرست مراجعین امروز شعبه"
                    subtitle={`مجموع ورود ثبت‌شده امروز: ${todayRecords.length} نفر`}
                  />
                  <CardContent className="p-0 divide-y divide-[#EDE8DF]/10">
                    {todayRecords.length === 0 ? (
                      <div className="p-10 text-center text-xs text-[#8A857B]">
                        هنوز ترددی برای این شعبه در تاریخ امروز ثبت نشده است.
                      </div>
                    ) : (
                      todayRecords.map((r) => (
                        <div
                          key={r.id}
                          className="px-6 py-4 flex items-center justify-between text-xs hover:bg-[#EDE8DF]/[0.02] transition-colors"
                        >
                          <div>
                            <span className="font-bold text-[#EDE8DF] block text-sm">
                              {r.member?.full_name || `عضو #${r.member_id}`}
                            </span>
                            <span className="text-[#8A857B] font-mono text-[11px] block mt-0.5" dir="ltr">
                              {r.member?.mobile}
                            </span>
                          </div>

                          <div className="text-left font-mono font-bold text-[#C9A96A] text-sm">
                            {r.time}
                          </div>
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              )}

              {activeTab === 'registrations' && (
                <StaffRegistrationsManager
                  branchId={selectedBranchId || 1}
                  onPendingCountChange={setPendingRegsCount}
                  onOpenProfile={(memberId) => setProfileDrawer({ memberId, reason: 'manual' })}
                />
              )}

              {activeTab === 'retention' && (
                <StaffRetention
                  branchId={selectedBranchId || 1}
                  refreshKey={retentionRefreshKey}
                  onOpenProfile={(memberId, reason) => setProfileDrawer({ memberId, reason })}
                />
              )}

              {activeTab === 'leads' && (
                <StaffLeads
                  branches={branches}
                  lockedBranchId={lockedBranchId}
                  selectedBranchId={selectedBranchId}
                />
              )}

              {activeTab === 'payments' && (
                <StaffPayments
                  branches={branches}
                  lockedBranchId={lockedBranchId}
                  selectedBranchId={selectedBranchId}
                  staffRole={staffRole}
                  onOpenProfile={staffRole !== 'branch_reporter' ? (memberId) => setProfileDrawer({ memberId, reason: 'manual' }) : undefined}
                />
              )}

              {activeTab === 'campaigns' && (staffRole === 'super_admin' || staffRole === 'crm_specialist') && (
                <StaffCampaigns branches={branches} />
              )}

              {activeTab === 'overview' && (
                <StaffOverview
                  branchId={selectedBranchId}
                  isScopedBranch={lockedBranchId !== null || staffRole === 'branch_reporter' || staffRole === 'branch_manager'}
                  canExport={staffRole === 'super_admin' || staffRole === 'branch_manager' || staffRole === 'crm_specialist'}
                  canExportCareers={staffRole === 'super_admin' || staffRole === 'branch_manager' || staffRole === 'crm_specialist'}
                  onOpenProfile={staffRole !== 'branch_reporter' ? (memberId) => setProfileDrawer({ memberId, reason: 'expiring' }) : undefined}
                  onOpenRetention={allowedTabs.includes('retention') ? () => setActiveTab('retention') : undefined}
                />
              )}

              {activeTab === 'accounts' && staffRole === 'super_admin' && (
                <StaffAccountsManager />
              )}

              {activeTab === 'audit' && staffRole === 'super_admin' && (
                <StaffAuditLogs />
              )}

              {activeTab === 'plans' && (
                <StaffPlanManager branchId={selectedBranchId || 1} />
              )}

              {activeTab === 'feedback' && (
                <StaffFeedbackManager branchId={selectedBranchId || 1} />
              )}

              {activeTab === 'careers' && (
                <Card>
                  <CardHeader
                    title="درخواست‌های همکاری و استخدام"
                    subtitle={`مجموع درخواست‌های ثبت‌شده: ${careerApps.length} مورد`}
                  />
                  <CardContent className="p-0 divide-y divide-[#EDE8DF]/10">
                    {loadingCareers ? (
                      <div className="p-10 text-center text-xs text-[#8A857B]">
                        در حال بارگذاری درخواست‌ها...
                      </div>
                    ) : careerApps.length === 0 ? (
                      <div className="p-10 text-center text-xs text-[#8A857B]">
                        هنوز درخواست همکاری ثبت نشده است.
                      </div>
                    ) : (
                      careerApps.map((app) => (
                        <div key={app.id} className="p-5 sm:p-6 space-y-2.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-black text-sm text-[#EDE8DF] block">
                                {app.full_name}
                              </span>
                              <span className="text-[#C9A96A] font-bold block mt-0.5">
                                {app.role}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <a
                                href={`tel:${app.mobile}`}
                                dir="ltr"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#C9A96A]/15 border border-[#C9A96A]/40 text-[#C9A96A] font-mono font-bold rounded-[2px] hover:bg-[#C9A96A] hover:text-[#070708] transition-colors"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span>{app.mobile}</span>
                              </a>
                              {app.created_at && (
                                <span className="text-[11px] text-[#8A857B] font-mono">
                                  {toJalaliPersian(app.created_at)}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-[#8A857B]">
                            <span>شعبه: </span>
                            <span className="text-[#EDE8DF] font-bold">
                              {app.branch_slug === 'all' ? 'تمام شعب' : app.branch_slug}
                            </span>
                          </div>
                          <p className="text-[#EDE8DF]/90 leading-relaxed whitespace-pre-line bg-[#0A0A0B] border border-[#EDE8DF]/10 p-3 rounded-[2px]">
                            {app.work_background}
                          </p>
                          {app.certifications && (
                            <p className="text-[11px] text-[#8A857B]">
                              <span className="font-bold text-[#EDE8DF]/70">مدارک و توضیحات: </span>
                              {app.certifications}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}
      </main>
      )}

      <MemberProfileDrawer
        memberId={profileDrawer.memberId}
        defaultReason={profileDrawer.reason}
        staffRole={staffRole}
        defaultBranchId={lockedBranchId || selectedBranchId || 1}
        onClose={() => setProfileDrawer({ memberId: null, reason: 'manual' })}
        onUpdated={() => setRetentionRefreshKey((k) => k + 1)}
      />
    </div>
  );
};
