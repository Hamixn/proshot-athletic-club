import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { RTLProvider } from '../components/layout/RTLProvider';
import { LandingPage } from '../pages/LandingPage';
import { MemberPortal } from '../pages/MemberPortal';
import { StaffCheckin } from '../pages/StaffCheckin';
import '../styles/global.css';

type ViewMode = 'landing' | 'member' | 'staff';

function parseHashView(): ViewMode {
  const raw = window.location.hash;
  if (raw === '#/member' || raw === '#member') return 'member';
  if (raw === '#/staff' || raw === '#staff') return 'staff';
  return 'landing';
}

const SECTION_ANCHOR_RE = /^#(clubs|disciplines|recovery|portal|careers|contact|top)$/;

const ProshotWebsiteApp: React.FC = () => {
  const [view, setView] = useState<ViewMode>(() => parseHashView());
  const [branchSlug, setBranchSlug] = useState<string>(
    () => localStorage.getItem('ps_mock_branch_slug') || 'premium'
  );
  const [portalKey, setPortalKey] = useState(0);

  const handleNavigate = (nextView: ViewMode, nextBranchSlug?: string) => {
    if (nextBranchSlug) {
      if ((window as any).setMockBranchSlug) {
        (window as any).setMockBranchSlug(nextBranchSlug);
      } else {
        localStorage.setItem('ps_mock_branch_slug', nextBranchSlug);
      }
      setBranchSlug(nextBranchSlug);
      setPortalKey((k) => k + 1);
    }
    setView(nextView);
    window.location.hash = nextView === 'landing' ? '' : `#/${nextView}`;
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
      const next = parseHashView();
      setView(next);
      if (next === 'landing') {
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
          onBackToSite={() => handleNavigate('landing')}
        />
      )}

      {view === 'staff' && (
        <StaffCheckin
          key={`staff-${portalKey}`}
          onBackToSite={() => handleNavigate('landing')}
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
