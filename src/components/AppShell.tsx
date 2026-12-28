import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { BookOpenCheck, FileText, LayoutDashboard, LineChart, Settings } from 'lucide-react'
import { GOAL_LABELS } from '../lib/format'
import { useApp } from '../state/AppContext'
import { ConfirmDialog } from './Dialog'
import { Brand } from './Logo'
import { useToast } from './Toast'

const NAV_ITEMS = [
  { to: '/', label: 'Today', icon: LayoutDashboard, end: true },
  { to: '/papers', label: 'Papers', icon: FileText, end: false },
  { to: '/performance', label: 'Progress', icon: LineChart, end: false },
  { to: '/syllabus', label: 'Syllabus', icon: BookOpenCheck, end: false },
] as const

export function AppShell() {
  const { profile, settings, clearSampleData } = useApp()
  const { notify } = useToast()
  const { pathname } = useLocation()
  const [confirmClear, setConfirmClear] = useState(false)

  // Start each page at the top, including right after onboarding finishes.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  const displayName = profile.name.trim()
  const initial = displayName ? displayName.charAt(0).toUpperCase() : 'M'
  const profileMeta = `${GOAL_LABELS[profile.goal]} · Class ${profile.activeClass}`

  async function handleClearSample() {
    await clearSampleData()
    setConfirmClear(false)
    notify('Sample data cleared. Your record is ready for your own papers.')
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <div className="app-shell">
        <aside className="sidebar" aria-label="Margin">
          <Link to="/" className="brand" aria-label="Margin, Today">
            <Brand />
          </Link>

          <nav className="nav-group" aria-label="Study">
            <div className="nav-label">Study</div>
            <div className="nav-links">
              {NAV_ITEMS.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
                  <item.icon size={18} strokeWidth={1.9} aria-hidden="true" />
                  {item.label}
                </NavLink>
              ))}
            </div>
          </nav>

          <div className="sidebar-foot">
            <div className="profile-chip">
              <span className="profile-avatar" aria-hidden="true">
                {initial}
              </span>
              <div className="grow">
                <div className="profile-name">{displayName || 'My study record'}</div>
                <div className="profile-meta">{profileMeta}</div>
              </div>
            </div>
            <NavLink to="/settings" className="nav-link">
              <Settings size={18} strokeWidth={1.9} aria-hidden="true" />
              Settings
            </NavLink>
          </div>
        </aside>

        <div className="main">
          <header className="mobile-top">
            <Link to="/" className="brand" aria-label="Margin, Today">
              <Brand compact />
            </Link>
            <Link to="/settings" className="btn btn--ghost btn--sm btn--icon" aria-label="Settings">
              <Settings size={20} strokeWidth={1.9} aria-hidden="true" />
            </Link>
          </header>

          <main id="main-content" tabIndex={-1}>
            <div className="page">
              {settings.sampleData && (
                <div className="sample-banner">
                  <span>
                    <strong>Sample data is on.</strong> The papers, chapters and notes here are placeholders so you can see
                    how Margin reads a record.
                  </span>
                  <button type="button" className="btn btn--sm" onClick={() => setConfirmClear(true)}>
                    Clear sample data
                  </button>
                </div>
              )}
              <Outlet />
            </div>
          </main>
        </div>
      </div>

      <nav className="mobile-nav" aria-label="Primary">
        {NAV_ITEMS.map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className="mobile-nav-link">
            <item.icon size={20} strokeWidth={1.9} aria-hidden="true" />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <ConfirmDialog
        open={confirmClear}
        title="Clear sample data?"
        confirmLabel="Clear sample data"
        onClose={() => setConfirmClear(false)}
        onConfirm={handleClearSample}
      >
        <p>
          This removes the eight sample papers, their chapter results, the sample checklist progress and the custom
          revision marks. Your name, goal, class and target date stay as they are.
        </p>
        <p style={{ marginTop: 10 }}>
          You will start with an empty record. Anything you logged yourself is removed too, so export a backup first if
          you need one.
        </p>
      </ConfirmDialog>
    </>
  )
}
