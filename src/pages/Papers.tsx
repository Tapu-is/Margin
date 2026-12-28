import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { PaperRow } from '../components/PaperRow'
import { getDeltasById, getTestsNewestFirst } from '../lib/metrics'
import { useApp } from '../state/AppContext'
import type { Paper } from '../types'

type FilterId = 'all' | 'weekly' | 'test' | 'mock' | 'other'

const FILTERS: Array<{ id: FilterId; label: string; match: (paper: Paper) => boolean }> = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'weekly', label: 'Weekly papers', match: (paper) => paper.paperType === 'Weekly paper' },
  {
    id: 'test',
    label: 'Tests & exams',
    match: (paper) => paper.paperType === 'Unit test' || paper.paperType === 'Monthly test' || paper.paperType === 'School exam',
  },
  { id: 'mock', label: 'Mock exams', match: (paper) => paper.paperType === 'Mock exam' },
  { id: 'other', label: 'Other', match: (paper) => paper.paperType === 'Other' },
]

export function Papers() {
  const { papers } = useApp()
  const [filter, setFilter] = useState<FilterId>('all')

  const newest = getTestsNewestFirst(papers)
  const deltas = getDeltasById(papers)
  const activeFilter = FILTERS.find((entry) => entry.id === filter) ?? FILTERS[0]
  const visible = newest.filter((paper) => activeFilter?.match(paper))

  return (
    <>
      <div className="page-head">
        <div className="page-head-main">
          <p className="eyebrow">Paper record</p>
          <h1 className="page-title">Papers</h1>
          <p className="page-sub">
            Every test you log, newest first. Weekly quizzes, unit tests and full mocks sit in one list; open any paper
            to see its subject breakdown and chapter results.
          </p>
        </div>
        <div className="page-head-actions">
          <Link to="/papers/new" className="btn btn--primary">
            <Plus size={18} aria-hidden="true" />
            Log a paper
          </Link>
        </div>
      </div>

      {newest.length === 0 ? (
        <div className="empty-state">
          <strong>Your paper record is empty</strong>
          <span>
            Log the next test you get back. You need a title, a date, one subject, maximum marks and your marks. Add
            question counts or chapter scores only when you have them.
          </span>
          <Link to="/papers/new" className="btn btn--primary">
            Log your first paper
          </Link>
        </div>
      ) : (
        <>
          <div className="chip-row" role="group" aria-label="Filter papers by type" style={{ marginBottom: 18 }}>
            {FILTERS.map((entry) => {
              const count = newest.filter((paper) => entry.match(paper)).length
              if (entry.id !== 'all' && count === 0) return null
              return (
                <button
                  key={entry.id}
                  type="button"
                  className="chip"
                  aria-pressed={filter === entry.id}
                  onClick={() => setFilter(entry.id)}
                >
                  {entry.label}
                  <span className="num" aria-hidden="true">
                    {count}
                  </span>
                </button>
              )
            })}
          </div>

          {visible.length === 0 ? (
            <div className="empty-state">
              <strong>No papers in this group</strong>
              <span>Choose another filter, or log a paper of this type.</span>
              <button type="button" className="btn btn--sm" onClick={() => setFilter('all')}>
                Show all papers
              </button>
            </div>
          ) : (
            <div className="panel panel--flush">
              <div className="panel-pad-x" style={{ paddingTop: 0, paddingBottom: 6 }}>
                <div className="paper-list" style={{ borderTop: 0 }}>
                  <div className="paper-row-head" aria-hidden="true">
                    <span>Date</span>
                    <span>Paper</span>
                    <span>Score</span>
                    <span>vs prior avg</span>
                    <span />
                  </div>
                  {visible.map((paper) => (
                    <PaperRow key={paper.id} paper={paper} delta={deltas[paper.id]} />
                  ))}
                </div>
              </div>
            </div>
          )}

          <p className="chart-note">
            Showing {visible.length} of {newest.length} {newest.length === 1 ? 'paper' : 'papers'}. The comparison column
            is each paper’s percentage-point change from the average of the up to three papers logged before it. Weekly
            papers and full mocks use different maximums, so read the percentages rather than raw marks.
          </p>
        </>
      )}
    </>
  )
}
