import { HashRouter, Link, Route, Routes } from 'react-router-dom'
import { CircleAlert } from 'lucide-react'
import { AppShell } from './components/AppShell'
import { LogoMark } from './components/Logo'
import { ToastProvider } from './components/Toast'
import { Dashboard } from './pages/Dashboard'
import { Onboarding } from './pages/Onboarding'
import { PaperDetail } from './pages/PaperDetail'
import { PaperFormRoute } from './pages/PaperForm'
import { Papers } from './pages/Papers'
import { Performance } from './pages/Performance'
import { Settings } from './pages/Settings'
import { Syllabus } from './pages/Syllabus'
import { AppProvider, useApp } from './state/AppContext'

function Splash({ error }: { error?: string | null }) {
  if (error) {
    return (
      <div className="splash" role="alert">
        <LogoMark size={44} />
        <div className="error-banner" style={{ maxWidth: 520, textAlign: 'left' }}>
          <CircleAlert size={18} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
          <span>{error}</span>
        </div>
        <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
          Reload Margin
        </button>
      </div>
    )
  }
  return (
    <div className="splash" role="status" aria-live="polite">
      <LogoMark size={44} />
      <div className="splash-bars" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <p style={{ margin: 0 }}>Opening your study record…</p>
    </div>
  )
}

function NotFound() {
  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <p className="eyebrow">Page not found</p>
          <h1 className="page-title">This page is not in the record.</h1>
          <p className="page-sub">
            The address may be mistyped, or the page may have moved. Your papers and chapters are safe.
          </p>
        </div>
      </div>
      <div className="row-wrap">
        <Link to="/" className="btn btn--primary">
          Go to Today
        </Link>
        <Link to="/papers" className="btn">
          Open papers
        </Link>
      </div>
    </>
  )
}

function AppRoutes() {
  const { ready, loadError, profile } = useApp()

  if (!ready) return <Splash />
  if (loadError) return <Splash error={loadError} />
  if (!profile.onboarded) return <Onboarding />

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Dashboard />} />
        <Route path="papers" element={<Papers />} />
        <Route path="papers/new" element={<PaperFormRoute />} />
        <Route path="papers/:id" element={<PaperDetail />} />
        <Route path="papers/:id/edit" element={<PaperFormRoute />} />
        <Route path="performance" element={<Performance />} />
        <Route path="syllabus" element={<Syllabus />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <AppProvider>
        <HashRouter>
          <AppRoutes />
        </HashRouter>
      </AppProvider>
    </ToastProvider>
  )
}
