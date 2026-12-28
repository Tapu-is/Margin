import {
  MISTAKE_KEYS,
  MISTAKE_SHORT,
  type Chapter,
  type ChapterProgress,
  type MistakeCounts,
  type MistakeKey,
  type Paper,
  type Profile,
  type Subject,
} from '../types'
import { daysBetween, daysUntil, dueLabel, formatDate, isISODate, todayISO } from './dates'
import { formatPct, goalRelevantSubjectIds, GOAL_LABELS, pluralize } from './format'
import {
  getChapterStats,
  getLatestTrend,
  getMistakeTotals,
  getOrderedTests,
  getSubjectGroupStats,
  getTestStats,
  type ChapterStat,
} from './metrics'
import { getRevisionQueue } from './progress'
import { sortChapters } from './subjects'

export type InsightKind =
  | 'trend'
  | 'subject'
  | 'strategy'
  | 'errors'
  | 'chapter'
  | 'revision'
  | 'pace'
  | 'data'

export type InsightTone = 'positive' | 'attention' | 'neutral' | 'info'
export type FocusGroup = 'repair' | 'habits' | 'schedule' | 'data'

export interface Insight {
  id: string
  kind: InsightKind
  tone: InsightTone
  priority: number
  focusGroup: FocusGroup
  title: string
  body: string
  evidence?: string
  action?: string
  actionId?: string
}

export interface FeedbackLead {
  kind: InsightKind
  tone: InsightTone
  title: string
  body: string
  evidence?: string
  ctaPath?: string
  ctaLabel?: string
}

export interface FocusAction {
  id: string
  text: string
  evidence?: string
  tone: InsightTone
  kind: InsightKind
  group: FocusGroup
}

export interface FeedbackReport {
  hasTests: boolean
  insights: Insight[]
  lead: FeedbackLead
  focus: FocusAction[]
}

export interface FeedbackInput {
  tests: Paper[]
  profile: Profile
  chapters: Chapter[]
  subjects: Subject[]
  progress: Record<string, ChapterProgress>
  today?: string
  /** "papers" leaves out revision and syllabus-pace notes, useful for filtered chart views. */
  mode?: 'full' | 'papers'
}

function titleCaseFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function formatRate(value: number): string {
  if (value >= 2) return value.toFixed(1).replace(/\.0$/, '')
  return value.toFixed(1)
}

function mistakeEvidence(totals: MistakeCounts): string {
  const parts = MISTAKE_KEYS.filter((key) => totals[key] > 0).map(
    (key) => `${MISTAKE_SHORT[key]} ${totals[key]}`,
  )
  return parts.join(', ')
}

function weakChapterForSubject(stats: ChapterStat[], subjectId: string): ChapterStat | undefined {
  return stats.find((stat) => stat.subjectId === subjectId && stat.pct < 0.75)
}

const ERROR_COPY: Record<
  MistakeKey,
  { label: string; headline: (count: number, total: number) => string; action: (weak?: ChapterStat) => string }
> = {
  concept: {
    label: 'Concept gaps',
    headline: (count, total) => `Concept gaps account for ${count} of your ${total} logged errors`,
    action: (weak) =>
      weak
        ? `Re-learn ${weak.title}: read the NCERT section, write five recall points from memory, then redo 10 questions without notes.`
        : 'For each concept error, write a one-page “why I got it wrong” note and redo those questions without notes.',
  },
  silly: {
    label: 'Silly mistakes',
    headline: (count, total) => `Silly mistakes are your biggest leak: ${count} of ${total} logged errors`,
    action: () =>
      'Use a 20-second final check on units, signs, copied values and options in your next two papers.',
  },
  calculation: {
    label: 'Calculation slips',
    headline: (count, total) => `Calculation slips lead your error log: ${count} of ${total}`,
    action: () => 'Do 20 mixed calculation drills this week and write every intermediate step.',
  },
  guess: {
    label: 'Guesswork',
    headline: (count, total) => `Guesswork accounts for ${count} of your ${total} logged errors`,
    action: () =>
      'Mark a guess only when you can eliminate two options. Otherwise flag the question and move on.',
  },
  time: {
    label: 'Time pressure',
    headline: (count, total) => `Running out of time is behind ${count} of your ${total} logged errors`,
    action: () =>
      'Take one timed section this week and note the question number where you start falling behind.',
  },
}

const ERROR_ACTION_IDS: Record<MistakeKey, string> = {
  concept: 'errors:concept',
  silly: 'errors:silly',
  calculation: 'errors:calculation',
  guess: 'errors:guess',
  time: 'errors:time',
}

export function generateFeedback(input: FeedbackInput): FeedbackReport {
  const { tests, profile, chapters, subjects, progress, mode = 'full' } = input
  const today = input.today ?? todayISO()
  const ordered = getOrderedTests(tests)
  const hasTests = ordered.length > 0

  if (!hasTests) {
    return {
      hasTests: false,
      insights: [],
      lead: {
        kind: 'data',
        tone: 'neutral',
        title: 'Your record starts with your first paper.',
        body:
          'Log a weekly paper or a mock. One subject score gives the tracker something real to read; the patterns come after that.',
        ctaPath: '/papers/new',
        ctaLabel: 'Log a paper',
      },
      focus: [
        {
          id: 'start:log',
          text: 'Log your first paper. A 20-mark weekly test is enough to begin.',
          tone: 'neutral',
          kind: 'data',
          group: 'data',
        },
        {
          id: 'start:chapters',
          text: 'Mark the chapters you have already finished so revision dates can be scheduled.',
          tone: 'neutral',
          kind: 'data',
          group: 'schedule',
        },
        profile.targetDate
          ? {
              id: 'start:second',
              text: 'Log one more paper to unlock trend readings.',
              tone: 'neutral',
              kind: 'data',
              group: 'habits',
            }
          : {
              id: 'start:target',
              text: 'Set a target exam date to unlock syllabus pace feedback.',
              tone: 'neutral',
              kind: 'data',
              group: 'repair',
            },
      ],
    }
  }

  const insights: Insight[] = []
  const add = (insight: Insight) => insights.push(insight)

  const latest = ordered[ordered.length - 1] as Paper
  const latestStats = getTestStats(latest)
  const trend = getLatestTrend(ordered)

  const testsWithCounts = ordered.filter((test) => getTestStats(test).hasCounts)
  const latestWithCounts = testsWithCounts[testsWithCounts.length - 1]
  const chapterStats = getChapterStats(ordered, chapters, subjects)
  const subjectStats = getSubjectGroupStats(ordered, subjects)
  const lastThreeForMistakes = ordered.slice(-3)
  const mistakeTotals = getMistakeTotals(lastThreeForMistakes)
  const totalMistakes = MISTAKE_KEYS.reduce((sum, key) => sum + mistakeTotals[key], 0)

  // ── 1. Trend against the previous three papers ──────────────────────────────
  if (trend) {
    if (trend.deltaPts !== undefined && trend.previousAverage !== undefined) {
      const delta = trend.deltaPts
      const compareCount = pluralize(trend.previousCount, 'paper')
      const evidence = `Latest: ${formatPct(trend.latestPct)}. Average of the previous ${compareCount}: ${formatPct(trend.previousAverage)}.`
      if (delta <= -3) {
        add({
          id: 'trend:down',
          kind: 'trend',
          tone: 'attention',
          priority: 5,
          focusGroup: 'habits',
          title: `Down ${Math.abs(Math.round(delta * 10) / 10)} points from your recent average`,
          body: `Your latest paper, ${latest.title}, scored ${formatPct(trend.latestPct)}. That is below the ${formatPct(trend.previousAverage)} average of the ${compareCount} before it. Look at what changed before the next paper rather than adding more hours blindly.`,
          evidence,
          action: 'Before the next paper, redo every question you lost in this one and tag each loss by mistake type.',
          actionId: 'trend:down',
        })
      } else if (delta >= 3) {
        add({
          id: 'trend:up',
          kind: 'trend',
          tone: 'positive',
          priority: 35,
          focusGroup: 'habits',
          title: `Up ${Math.round(delta * 10) / 10} points from your recent average`,
          body: `Your latest paper, ${latest.title}, scored ${formatPct(trend.latestPct)}, compared with ${formatPct(trend.previousAverage)} across the previous ${compareCount}. Keep the routine that produced it and protect the repair time for your weakest subject.`,
          evidence,
        })
      } else {
        add({
          id: 'trend:steady',
          kind: 'trend',
          tone: 'neutral',
          priority: 36,
          focusGroup: 'habits',
          title: `Holding steady at ${formatPct(trend.latestPct)}`,
          body: `Your latest paper is within three points of your previous ${compareCount} average. To move the line, change one input: repair a weak chapter, tighten accuracy, or attempt more of the paper.`,
          evidence,
        })
      }
    } else {
      add({
        id: 'trend:first',
        kind: 'trend',
        tone: 'neutral',
        priority: 34,
        focusGroup: 'data',
        title: `First paper recorded: ${formatPct(trend.latestPct)}`,
        body: `This is your baseline, not a trend. One more paper will show direction, and a subject breakdown will show where the marks came from.`,
        evidence: `Latest: ${formatPct(trend.latestPct)} from ${latestStats.totalMarks}/${latestStats.totalMax} marks.`,
        action: 'Log your next paper to start the trend line.',
        actionId: 'log:next',
      })
    }
  }

  // ── 2. Attempt strategy: accuracy against attempt rate ─────────────────────
  if (latestWithCounts) {
    const stats = getTestStats(latestWithCounts)
    const accuracy = stats.accuracy
    const attemptRate = stats.attemptRate
    const paperLabel = latestWithCounts.id === latest.id ? 'your latest paper' : latestWithCounts.title
    if (accuracy !== undefined && attemptRate !== undefined && stats.attempted && stats.questions) {
      const evidence = `${titleCaseFirst(paperLabel)}: ${stats.correct} correct from ${stats.attempted} attempted (${formatPct(accuracy)}). You attempted ${stats.attempted} of ${stats.questions} questions (${formatPct(attemptRate)}).`
      if (accuracy < 0.65 && attemptRate > 0.85) {
        add({
          id: 'strategy:accuracy',
          kind: 'strategy',
          tone: 'attention',
          priority: 8,
          focusGroup: 'habits',
          title: `You are attempting ${formatPct(attemptRate)} of the paper, but accuracy is ${formatPct(accuracy)}`,
          body: `In ${paperLabel}, ${stats.correct} of ${stats.attempted} attempted questions were correct. That pace is useful only once accuracy is higher; otherwise negative marking turns extra attempts into lost marks.`,
          evidence,
          action: 'Do one untimed 20-question set this week. Aim for at least 85% accuracy before you add a clock again.',
          actionId: 'strategy:accuracy',
        })
      } else if (attemptRate < 0.7 && accuracy >= 0.75) {
        add({
          id: 'strategy:coverage',
          kind: 'strategy',
          tone: 'attention',
          priority: 28,
          focusGroup: 'habits',
          title: `Accuracy is ${formatPct(accuracy)}, but you left ${stats.questions - stats.attempted} questions unattempted`,
          body: `You attempted ${stats.attempted} of ${stats.questions} questions in ${paperLabel}. Your accuracy shows the knowledge is there; the missed questions are costing marks that a calmer first pass could recover.`,
          evidence,
          action: 'In your next timed section, answer every question you can narrow to two options. Flag the rest and return to them after a first pass.',
          actionId: 'strategy:coverage',
        })
      } else if (attemptRate < 0.7) {
        add({
          id: 'strategy:coverage',
          kind: 'strategy',
          tone: 'attention',
          priority: 29,
          focusGroup: 'habits',
          title: `You skipped ${stats.questions - stats.attempted} of ${stats.questions} questions`,
          body: `In ${paperLabel}, you attempted ${formatPct(attemptRate)} of the paper with ${formatPct(accuracy)} accuracy. Work out whether the skipped questions were unknown, too slow, or left for a second pass that never came.`,
          evidence,
          action: 'Take one timed 20-question set and mark every question as “know”, “unsure” or “skip” before solving.',
          actionId: 'strategy:coverage',
        })
      } else if (accuracy < 0.7) {
        add({
          id: 'strategy:accuracy',
          kind: 'strategy',
          tone: 'attention',
          priority: 30,
          focusGroup: 'habits',
          title: `Accuracy is ${formatPct(accuracy)} on attempted questions`,
          body: `You attempted ${stats.attempted} of ${stats.questions} questions in ${paperLabel}. Attempting more will not help until fewer of those attempts turn into errors.`,
          evidence,
          action: 'Do one untimed 20-question set this week and aim for at least 85% accuracy before adding a clock.',
          actionId: 'strategy:accuracy',
        })
      } else if (accuracy >= 0.8 && attemptRate >= 0.8) {
        add({
          id: 'strategy:strong',
          kind: 'strategy',
          tone: 'positive',
          priority: 52,
          focusGroup: 'habits',
          title: `Strong balance: ${formatPct(accuracy)} accuracy at ${formatPct(attemptRate)} attempt rate`,
          body: `In ${paperLabel}, you attempted ${stats.attempted} of ${stats.questions} questions and got ${stats.correct} right. That is a good exam rhythm to keep.`,
          evidence,
        })
      }
    }
  }

  // ── 3. Subject imbalance across all papers ─────────────────────────────────
  if (subjectStats.length >= 2) {
    const byScore = [...subjectStats].sort((a, b) =>
      a.pct !== b.pct ? a.pct - b.pct : a.label.localeCompare(b.label),
    )
    const weakest = byScore[0] as (typeof subjectStats)[number]
    const strongest = byScore[byScore.length - 1] as (typeof subjectStats)[number]
    const gap = (strongest.pct - weakest.pct) * 100
    if (gap >= 10) {
      const weakChapter = weakChapterForSubject(chapterStats, weakest.subjectId)
      add({
        id: `subject:${weakest.key}`,
        kind: 'subject',
        tone: 'attention',
        priority: 12,
        focusGroup: 'repair',
        title: `${weakest.label} trails ${strongest.label} by ${Math.round(gap)} points`,
        body: `${weakest.label} is averaging ${formatPct(weakest.pct)} across ${pluralize(weakest.testCount, 'paper')}, while ${strongest.label} averages ${formatPct(strongest.pct)}. That is the widest subject gap in your record, so a focused block there should move your total faster than more general revision.`,
        evidence: `${weakest.label}: ${weakest.marksObtained}/${weakest.maxMarks} marks (${formatPct(weakest.pct)}). ${strongest.label}: ${strongest.marksObtained}/${strongest.maxMarks} marks (${formatPct(strongest.pct)}).`,
        action: weakChapter
          ? `Give ${weakest.label} two focused blocks this week. Start with ${weakChapter.title}, then do 15 mixed questions from that subject.`
          : `Give ${weakest.label} two focused blocks this week: repair the lowest-scoring chapter, then do 15 mixed questions from that subject.`,
        actionId: `subject:${weakest.key}`,
      })
    } else if (subjectStats.every((stat) => stat.pct >= 0.75)) {
      add({
        id: 'subject:balanced',
        kind: 'subject',
        tone: 'positive',
        priority: 50,
        focusGroup: 'repair',
        title: 'Every subject is averaging at least 75%',
        body: `${strongest.label} leads ${weakest.label} by ${Math.round(gap)} points, but no subject is pulling the total down. Protect the balance while you work on speed and accuracy.`,
        evidence: subjectStats.map((stat) => `${stat.label} ${formatPct(stat.pct)}`).join(', ') + '.',
      })
    }
  }

  // ── 4. Mistake pattern across the last three papers ────────────────────────
  const weakForErrors = chapterStats.find(
    (stat) => stat.pct < 0.65 && (stat.conceptOnWeakResult || stat.pct < 0.5),
  )
  if (totalMistakes >= 3) {
    const ranked = [...MISTAKE_KEYS].sort((a, b) => mistakeTotals[b] - mistakeTotals[a])
    const topKey = ranked[0]
    const secondKey = ranked[1]
    if (topKey && secondKey && mistakeTotals[topKey] >= 3) {
      const topCount = mistakeTotals[topKey]
      const share = topCount / totalMistakes
      const secondCount = mistakeTotals[secondKey]
      if (share >= 0.35 || topCount >= secondCount + 2) {
        const copy = ERROR_COPY[topKey]
        add({
          id: `errors:${topKey}`,
          kind: 'errors',
          tone: 'attention',
          priority: topKey === 'concept' ? 16 : 34,
          focusGroup: 'habits',
          title: copy.headline(topCount, totalMistakes),
          body: `${topCount} of the ${totalMistakes} errors you logged in your last ${Math.min(3, ordered.length)} papers were ${copy.label.toLowerCase()}. ${topKey === 'concept' ? 'Re-learning the chapter behind them will pay off faster than adding another full mock.' : 'A small, specific routine will stop more marks leaking than another full mock.'}`,
          evidence: mistakeEvidence(mistakeTotals) + '.',
          action: copy.action(weakForErrors),
          actionId: ERROR_ACTION_IDS[topKey],
        })
      }
    }
  }

  // ── 5. Chapters that need re-learning ──────────────────────────────────────
  const weakChapters = chapterStats.filter(
    (stat) =>
      stat.pct < 0.5 || stat.lastPct < 0.4 || (stat.conceptOnWeakResult && stat.pct < 0.65),
  )
  const topWeak = weakChapters.slice(0, 2)
  if (topWeak.length > 0) {
    const first = topWeak[0] as ChapterStat
    const second = topWeak[1]
    const describe = (stat: ChapterStat) =>
      `${stat.title} (${stat.marksObtained}/${stat.maxMarks}, ${formatPct(stat.pct)}${stat.conceptOnWeakResult ? ', with a concept error logged' : ''})`
    add({
      id: `chapter:${first.chapterId}`,
      kind: 'chapter',
      tone: 'attention',
      priority: 20,
      focusGroup: 'repair',
      title:
        topWeak.length === 1
          ? `${first.title} needs re-learning`
          : `${first.title} and ${second?.title} need re-learning`,
      body: `Your chapter results put ${topWeak.map((stat) => stat.title).join(' and ')} below the re-learn line. Start with the first one: ${describe(first)}.`,
      evidence: `Chapter scores in this window: ${topWeak.map(describe).join('; ')}.`,
      action: `Re-learn ${first.title}: read the NCERT chapter, redo its solved examples, then try 10 questions without notes.`,
      actionId: `chapter:${first.chapterId}`,
    })
  }

  // ── 6. Revision queue and re-learn count ───────────────────────────────────
  const queue = getRevisionQueue(progress, chapters, today)
  const tracked = queue.items
  const relearnCount = tracked.filter((item) => item.progress.retention === 'relearn').length
  const reviseCount = tracked.filter((item) => item.progress.retention === 'revise').length

  if (mode === 'full') {
    if (queue.overdue.length > 0) {
      const first = queue.overdue[0]
      const names = queue.overdue
        .slice(0, 3)
        .map((item) => item.chapter.title)
        .join(', ')
      if (first) {
        add({
          id: 'revision:overdue',
          kind: 'revision',
          tone: 'attention',
          priority: 14,
          focusGroup: 'schedule',
          title: `${pluralize(queue.overdue.length, 'chapter')} overdue for revision`,
          body: `Start with ${first.chapter.title}, ${dueLabel(first.dueISO, today).toLowerCase()}. Across your syllabus, ${relearnCount} ${relearnCount === 1 ? 'chapter is' : 'chapters are'} marked Re-learn and ${reviseCount} ${reviseCount === 1 ? 'is' : 'are'} marked for revision.`,
          evidence: `Overdue: ${names}${queue.overdue.length > 3 ? `, plus ${queue.overdue.length - 3} more` : ''}.`,
          action:
            'Clear two overdue chapters today: write a one-page recall sheet from memory, check it against the NCERT text, then mark them revised.',
          actionId: 'revision:overdue',
        })
      }
    } else if (queue.today.length > 0) {
      const first = queue.today[0]
      if (first) {
        add({
          id: 'revision:today',
          kind: 'revision',
          tone: 'attention',
          priority: 24,
          focusGroup: 'schedule',
          title: `${pluralize(queue.today.length, 'chapter')} due for revision today`,
          body: `${first.chapter.title} is due today. A short active recall pass beats rereading: close the book, write what you remember, then check the gaps.`,
          evidence: `Due today: ${queue.today.map((item) => item.chapter.title).join(', ')}.`,
          action: `Revise ${first.chapter.title} today, then mark it revised so the next date is scheduled.`,
          actionId: 'revision:today',
        })
      }
    }
  }

  // ── 7. Syllabus pace against the target exam date ──────────────────────────
  if (mode === 'full') {
    const relevantIds = new Set(goalRelevantSubjectIds(profile.goal))
    const relevant = sortChapters(
      chapters.filter((chapter) => relevantIds.has(chapter.subjectId)),
      subjects,
    )
    const totalRelevant = relevant.length
    const remaining = relevant.filter((chapter) => progress[chapter.id]?.coverage !== 'completed')
    const completedRecent = relevant.filter((chapter) => {
      const completedAt = progress[chapter.id]?.completedAt
      if (!completedAt) return false
      const age = daysBetween(completedAt, today)
      return age >= 0 && age <= 28
    }).length
    const recentPace = completedRecent / 4

    if (remaining.length === 0 && totalRelevant > 0) {
      add({
        id: 'pace:complete',
        kind: 'pace',
        tone: 'positive',
        priority: 58,
        focusGroup: 'schedule',
        title: `Syllabus coverage is complete for ${GOAL_LABELS[profile.goal]}`,
        body: `All ${totalRelevant} chapters in your goal subjects are marked completed. The remaining work is retention: clear the revision queue and keep testing.`,
        evidence: `${totalRelevant} of ${totalRelevant} chapters completed.`,
      })
    } else if (isISODate(profile.targetDate) && totalRelevant > 0) {
      const daysLeft = daysUntil(profile.targetDate, today)
      const nextChapter = pickNextChapter(remaining, profile.activeClass, subjects)
      const evidence = `${remaining.length} of ${totalRelevant} chapters open. ${completedRecent} completed in the last four weeks (${recentPace.toFixed(1)}/week). ${daysLeft} days to target.`
      if (daysLeft <= 0) {
        add({
          id: 'pace:expired',
          kind: 'pace',
          tone: 'attention',
          priority: 23,
          focusGroup: 'schedule',
          title: 'Your target date has passed',
          body: `There are still ${pluralize(remaining.length, 'chapter')} open in your goal subjects. Move the target date in Settings to get an honest weekly pace target.`,
          evidence,
          action: 'Update your target exam date in Settings.',
          actionId: 'pace:date',
        })
      } else {
        const weeksLeft = daysLeft / 7
        const neededPerWeek = remaining.length / weeksLeft
        if (recentPace < neededPerWeek * 0.9) {
          add({
            id: 'pace:behind',
            kind: 'pace',
            tone: 'attention',
            priority: 22,
            focusGroup: 'schedule',
            title: `You need ${formatRate(neededPerWeek)} chapters a week. Recent pace: ${recentPace.toFixed(1)}.`,
            body: `${remaining.length} of ${totalRelevant} chapters in your ${GOAL_LABELS[profile.goal]} subjects are still open and ${pluralize(daysLeft, 'day')} remain. At your last four weeks’ pace you will not finish them before ${formatDate(profile.targetDate)}.`,
            evidence,
            action: nextChapter
              ? `Finish ${Math.max(1, Math.ceil(neededPerWeek))} chapters this week. Start with ${nextChapter.title}.`
              : `Finish ${Math.max(1, Math.ceil(neededPerWeek))} chapters this week.`,
            actionId: 'pace:behind',
          })
        } else {
          add({
            id: 'pace:on-track',
            kind: 'pace',
            tone: 'positive',
            priority: 60,
            focusGroup: 'schedule',
            title: `You are on pace for ${formatDate(profile.targetDate)}`,
            body: `You finished ${pluralize(completedRecent, 'chapter')} in the last four weeks, about ${recentPace.toFixed(1)} a week. You need roughly ${formatRate(neededPerWeek)} a week for the ${remaining.length} chapters still open.`,
            evidence,
          })
        }
      }
    }
  }

  // ── 8. Data notes: what the record cannot tell yet ─────────────────────────
  if (testsWithCounts.length === 0) {
    add({
      id: 'data:counts',
      kind: 'data',
      tone: 'info',
      priority: 88,
      focusGroup: 'data',
      title: 'Add question counts to unlock accuracy feedback',
      body: 'Marks show what you scored, not how much of the paper you attempted or how accurate you were. Total, attempted and correct counts take about 20 seconds to add.',
      action: 'On your next paper, add the question totals and your correct count.',
      actionId: 'data:counts',
    })
  } else if (!latestStats.hasCounts && latestWithCounts) {
    add({
      id: 'data:counts',
      kind: 'data',
      tone: 'info',
      priority: 89,
      focusGroup: 'data',
      title: 'Your latest paper is missing question counts',
      body: `Accuracy and attempt-rate notes currently come from ${latestWithCounts.title}. Adding counts to ${latest.title} will keep the comparison current.`,
      action: 'Edit your latest paper and add total, attempted and correct questions.',
      actionId: 'data:counts',
    })
  }

  if (chapterStats.length === 0) {
    add({
      id: 'data:chapters',
      kind: 'data',
      tone: 'info',
      priority: 90,
      focusGroup: 'data',
      title: 'No chapter-level results yet',
      body: 'Subject scores show where the marks went. A chapter score shows which topic to reopen before the next paper, so re-learning suggestions get more specific.',
      action: 'Add one or two chapter results when you log your next paper.',
      actionId: 'data:chapters',
    })
  }

  const visible = insights
    .filter((insight) => mode === 'full' || (insight.kind !== 'revision' && insight.kind !== 'pace'))
    .sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.id.localeCompare(b.id)))

  const focus = buildFocus(visible)
  const leadInsight = visible[0]

  if (!leadInsight) {
    return {
      hasTests: true,
      insights: [],
      lead: {
        kind: 'data',
        tone: 'neutral',
        title: 'Nothing needs fixing this week.',
        body: 'No subject, error pattern or chapter is asking for attention yet. Log your next paper to keep the record current.',
        ctaPath: '/papers/new',
        ctaLabel: 'Log a paper',
      },
      focus: [],
    }
  }

  return {
    hasTests: true,
    insights: visible,
    lead: {
      kind: leadInsight.kind,
      tone: leadInsight.tone,
      title: leadInsight.title,
      body: leadInsight.body,
      ...(leadInsight.evidence ? { evidence: leadInsight.evidence } : {}),
      ctaPath: '/performance',
      ctaLabel: 'See full analysis',
    },
    focus,
  }
}

function pickNextChapter(remaining: Chapter[], activeClass: Chapter['classLevel'], subjects: Subject[]): Chapter | undefined {
  const sorted = sortChapters(remaining, subjects)
  return sorted.find((chapter) => chapter.classLevel === activeClass) ?? sorted[0]
}

function buildFocus(insights: Insight[]): FocusAction[] {
  const candidates = insights
    .filter((insight): insight is Insight & { action: string; actionId: string } =>
      Boolean(insight.action && insight.actionId),
    )
    .sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.id.localeCompare(b.id)))

  const picked: Insight[] = []
  const usedIds = new Set<string>()
  const usedGroups = new Set<FocusGroup>()

  // First pass: one action per focus group, so the week is not three versions of the same task.
  for (const insight of candidates) {
    if (picked.length >= 3) break
    if (usedIds.has(insight.actionId) || usedGroups.has(insight.focusGroup)) continue
    picked.push(insight)
    usedIds.add(insight.actionId)
    usedGroups.add(insight.focusGroup)
  }
  // Second pass: fill any remaining slots by priority.
  for (const insight of candidates) {
    if (picked.length >= 3) break
    if (usedIds.has(insight.actionId)) continue
    picked.push(insight)
    usedIds.add(insight.actionId)
  }

  return picked.map((insight) => ({
    id: insight.actionId as string,
    text: insight.action as string,
    tone: insight.tone,
    kind: insight.kind,
    group: insight.focusGroup,
    ...(insight.evidence ? { evidence: insight.evidence } : {}),
  }))
}

/** Small helper for tests and UI: the counts the dashboard needs at a glance. */
export function getProgressSnapshot(
  progress: Record<string, ChapterProgress>,
  chapters: Chapter[],
  profile: Profile,
  today: string = todayISO(),
): {
  coveragePct: number
  completed: number
  total: number
  relearn: number
  revise: number
  dueNow: number
  overdue: number
} {
  const relevantIds = new Set(goalRelevantSubjectIds(profile.goal))
  const relevant = chapters.filter((chapter) => relevantIds.has(chapter.subjectId))
  const completed = relevant.filter((chapter) => progress[chapter.id]?.coverage === 'completed').length
  const queue = getRevisionQueue(progress, chapters, today)
  const trackedProgress = relevant
    .map((chapter) => progress[chapter.id])
    .filter((entry): entry is ChapterProgress => Boolean(entry))
  return {
    coveragePct: relevant.length > 0 ? completed / relevant.length : 0,
    completed,
    total: relevant.length,
    relearn: trackedProgress.filter((entry) => entry.retention === 'relearn').length,
    revise: trackedProgress.filter((entry) => entry.retention === 'revise').length,
    dueNow: queue.today.length + queue.overdue.length,
    overdue: queue.overdue.length,
  }
}
