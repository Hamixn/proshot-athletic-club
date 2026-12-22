import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { RTLProvider } from '../components/layout/RTLProvider';
import { LandingPage } from '../pages/LandingPage';
import { MemberPortal } from '../pages/MemberPortal';
import { StaffCheckin } from '../pages/StaffCheckin';
import { FestivalLandingPage } from '../pages/FestivalLandingPage';
import '../styles/global.css';

type ViewMode = 'landing' | 'member' | 'staff' | 'festival';
type MemberPortalTab = 'pass' | 'register' | 'plans' | 'feedback';

function parseHashState(): { view: ViewMode; tab: MemberPortalTab } {
  const raw = window.location.hash;
  if (raw === '#/festival' || raw === '#festival') return { view: 'festival', tab: 'pass' };
  if (raw === '#/register' || raw === '#register') return { view: 'member', tab: 'register' };
  if (raw === '#/member' || raw === '#member') return { view: 'member', tab: 'pass' };
  if (raw === '#/staff' || raw === '#staff') return { view: 'staff', tab: 'pass' };
  return { view: 'landing', tab: 'pass' };
}

const SECTION_ANCHOR_RE = /^#(clubs|disciplines|recovery|portal|careers|contact|top)$/;

const ProshotWebsiteApp: React.FC = () => {
  const initialHash = parseHashState();
  const [view, setView] = useState<ViewMode>(initialHash.view);
  const [memberInitialTab, setMemberInitialTab] = useState<MemberPortalTab>(initialHash.tab);
  const [branchSlug, setBranchSlug] = useState<string>(
    () => localStorage.getItem('ps_mock_branch_slug') || 'premium'
  );
  const [portalKey, setPortalKey] = useState(0);

  const handleNavigate = (
    nextView: ViewMode,
    nextBranchSlug?: string,
    nextMemberTab?: MemberPortalTab
  ) => {
    if (nextBranchSlug) {
      if ((window as any).setMockBranchSlug) {
        (window as any).setMockBranchSlug(nextBranchSlug);
      } else {
        localStorage.setItem('ps_mock_branch_slug', nextBranchSlug);
      }
      setBranchSlug(nextBranchSlug);
    }
    if (nextMemberTab) {
      setMemberInitialTab(nextMemberTab);
    } else if (nextView === 'member') {
      setMemberInitialTab('pass');
    }
    if (nextBranchSlug || nextMemberTab) {
      setPortalKey((k) => k + 1);
    }
    setView(nextView);
    if (nextView === 'landing') {
      window.location.hash = '';
    } else if (nextView === 'member' && nextMemberTab === 'register') {
      window.location.hash = '#/register';
    } else {
      window.location.hash = `#/${nextView}`;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    // Initialize mock branch slug on load
    if ((window as any).setMockBranchSlug) {
      (window as any).setMockBranchSlug(branchSlug);
    }
    const scrollToHashSection = () => {
      const hash = window.location.hash;
      if (!SECTION_ANCHOR_RE.test(hash)) return;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (hash === '#top') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
          const el = document.querySelector(hash) as HTMLElement | null;
          if (el) {
            const offset = window.innerWidth >= 640 ? 80 : 60;
            const top = el.getBoundingClientRect().top + window.scrollY - offset;
            window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
          }
        });
      });
    };

    scrollToHashSection();

    const onHashChange = () => {
      const next = parseHashState();
      setView(next.view);
      setMemberInitialTab(next.tab);
      if (next.view === 'landing') {
        scrollToHashSection();
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <RTLProvider>
      {view === 'landing' && (
        <LandingPage
          key={`landing-${portalKey}`}
          onNavigate={handleNavigate}
          activeBranchSlug={branchSlug}
        />
      )}

      {view === 'member' && (
        <MemberPortal
          key={`member-${portalKey}`}
          initialTab={memberInitialTab}
          initialBranchSlug={branchSlug}
          onBackToSite={() => handleNavigate('landing')}
        />
      )}

      {view === 'staff' && (
        <StaffCheckin
          key={`staff-${portalKey}`}
          onBackToSite={() => handleNavigate('landing')}
        />
      )}

      {view === 'festival' && (
        <FestivalLandingPage
          key={`festival-${portalKey}`}
          initialBranchSlug={branchSlug}
          onBackToSite={() => handleNavigate('landing')}
          onGoRegister={(slug) => handleNavigate('member', slug, 'register')}
        />
      )}
    </RTLProvider>
  );
};

const rootEl = document.getElementById('proshot-website-root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <ProshotWebsiteApp />
    </React.StrictMode>
  );
}
