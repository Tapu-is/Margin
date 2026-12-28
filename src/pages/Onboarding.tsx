import { useState, type FormEvent } from 'react'
import { ArrowRight, LockKeyhole, PenLine } from 'lucide-react'
import { Brand } from '../components/Logo'
import { todayISO } from '../lib/dates'
import { GOAL_DESCRIPTIONS, GOAL_LABELS } from '../lib/format'
import { useApp } from '../state/AppContext'
import type { ClassLevel, Goal } from '../types'

const GOALS: Goal[] = ['NEET', 'JEE', 'BOTH']

export function Onboarding() {
  const { completeOnboarding } = useApp()
  const [name, setName] = useState('')
  const [goal, setGoal] = useState<Goal>('BOTH')
  const [activeClass, setActiveClass] = useState<ClassLevel>(12)
  const [targetDate, setTargetDate] = useState('')
  const [withSample, setWithSample] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    if (targetDate && targetDate < todayISO()) {
      setError('Choose today or a later date for your target, or leave it blank.')
      return
    }
    setError(null)
    setSaving(true)
    try {
      await completeOnboarding({ name, goal, activeClass, targetDate, withSample })
    } catch (cause) {
      console.error(cause)
      setError('Margin could not save your setup in this browser. Check that site storage is allowed, then try again.')
      setSaving(false)
    }
  }

  return (
    <div className="onboarding">
      <section className="onboarding-art" aria-labelledby="onboarding-title">
        <Brand />

        <div className="onboarding-copy">
          <p className="eyebrow">After-hours study record</p>
          <h1 className="onboarding-title" id="onboarding-title">
            Know which chapter to open tonight.
          </h1>
          <p className="onboarding-lead">
            Margin turns your weekly papers into one clear next move. Log the marks you already have, mark chapters as
            you finish them, and let plain rules sort what needs re-learning.
          </p>
        </div>

        <div className="lead-note example-note" data-tone="attention" aria-label="Example examiner's note">
          <div className="lead-kicker">
            <PenLine size={14} aria-hidden="true" />
            Example examiner’s note
          </div>
          <p className="lead-title">Equilibrium needs re-learning before the next mock.</p>
          <p className="lead-body">
            You scored 23 of 43 marks on this chapter across three papers, and logged a concept gap on the latest
            attempt.
          </p>
          <p className="evidence">
            <strong>Example</strong>Evidence: 23/43 marks (53%) across 3 checks. Latest check: 4/8.
          </p>
        </div>

        <ol className="onboarding-steps" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          <li className="onboarding-step">
            <b>01</b>
            <span>Log a weekly paper or mock with the marks you already have.</span>
          </li>
          <li className="onboarding-step">
            <b>02</b>
            <span>See subject gaps, error patterns and weak chapters written plainly.</span>
          </li>
          <li className="onboarding-step">
            <b>03</b>
            <span>Work the revision queue. Every pass pushes the next date out.</span>
          </li>
        </ol>

        <p className="onboarding-art-foot">
          <LockKeyhole size={15} aria-hidden="true" style={{ color: 'var(--mint)' }} />
          <span>Everything stays in this browser. Export a JSON backup whenever you want.</span>
        </p>
      </section>

      <section className="onboarding-side" aria-label="Set up Margin">
        <form className="onboard-panel" onSubmit={handleSubmit} noValidate>
          <h2 className="onboard-panel-title">Start your record</h2>
          <p className="onboard-panel-sub">A few quick choices. You can change all of them later in Settings.</p>

          <div className="onboard-form">
            <div className="field">
              <label className="label" htmlFor="ob-name">
                Your name <span className="optional">(optional)</span>
              </label>
              <input
                id="ob-name"
                className="input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Aarav"
                autoComplete="off"
                maxLength={40}
              />
            </div>

            <fieldset className="field fieldset">
              <legend className="label">What are you preparing for?</legend>
              <div className="choice-grid">
                {GOALS.map((option) => (
                  <label className="choice-card" key={option} data-checked={goal === option}>
                    <input
                      type="radio"
                      name="goal"
                      value={option}
                      checked={goal === option}
                      onChange={() => setGoal(option)}
                      className="sr-only"
                    />
                    <span className="choice-card-top">
                      <span className="choice-name">{GOAL_LABELS[option]}</span>
                      <span className="omr-target" aria-hidden="true" />
                    </span>
                    <span className="choice-desc">{GOAL_DESCRIPTIONS[option]}</span>
                  </label>
                ))}
              </div>
              <p className="hint">Switching later never deletes papers, chapters or notes.</p>
            </fieldset>

            <fieldset className="field fieldset">
              <legend className="label">Current class</legend>
              <div className="segmented">
                {([11, 12] as ClassLevel[]).map((level) => (
                  <label key={level}>
                    <input
                      type="radio"
                      name="active-class"
                      checked={activeClass === level}
                      onChange={() => setActiveClass(level)}
                    />
                    <span>Class {level}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="field">
              <label className="label" htmlFor="ob-target">
                Target exam date <span className="optional">(optional)</span>
              </label>
              <input
                id="ob-target"
                type="date"
                className="input"
                value={targetDate}
                min={todayISO()}
                onChange={(event) => setTargetDate(event.target.value)}
              />
              <p className="hint">
                Used only to compare your syllabus pace with the weeks left. Leave it blank to skip pace notes.
              </p>
            </div>

            <fieldset className="field fieldset">
              <legend className="label">How do you want to begin?</legend>
              <label className="data-choice">
                <input type="radio" name="start-mode" checked={!withSample} onChange={() => setWithSample(false)} />
                <span>
                  <b>Start fresh</b>
                  <span>An empty record for your own papers and chapters.</span>
                </span>
              </label>
              <label className="data-choice">
                <input type="radio" name="start-mode" checked={withSample} onChange={() => setWithSample(true)} />
                <span>
                  <b>Explore with sample data</b>
                  <span>Eight example papers and a part-finished syllabus, so you can see how the feedback reads.</span>
                </span>
              </label>
            </fieldset>

            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={saving}>
              {saving ? 'Saving…' : withSample ? 'Open sample record' : 'Start tracking'}
              <ArrowRight size={18} aria-hidden="true" />
            </button>

            <p className="privacy-line">
              <LockKeyhole size={15} aria-hidden="true" />
              <span>
                No account, no server, no tracking. Your record lives in this browser’s storage and is included in every
                backup you export.
              </span>
            </p>
          </div>
        </form>
      </section>
    </div>
  )
}
