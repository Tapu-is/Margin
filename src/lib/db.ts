import Dexie, { type Table } from 'dexie'
import type { AppSettings, Chapter, ChapterProgress, Paper } from '../types'

export class TrackerDatabase extends Dexie {
  settings!: Table<AppSettings, string>
  papers!: Table<Paper, string>
  progress!: Table<ChapterProgress, string>
  customChapters!: Table<Chapter, string>

  constructor() {
    super('margin-tracker')
    this.version(1).stores({
      settings: 'id',
      papers: 'id, date',
      progress: 'chapterId',
      customChapters: 'id',
    })
  }
}

export const db = new TrackerDatabase()

export interface DbSnapshot {
  settings?: AppSettings
  papers: Paper[]
  progress: ChapterProgress[]
  customChapters: Chapter[]
}

export async function loadSnapshot(): Promise<DbSnapshot> {
  const [settings, papers, progress, customChapters] = await Promise.all([
    db.settings.get('app'),
    db.papers.toArray(),
    db.progress.toArray(),
    db.customChapters.toArray(),
  ])
  return {
    ...(settings ? { settings } : {}),
    papers,
    progress,
    customChapters,
  }
}

export async function putSettings(settings: AppSettings): Promise<void> {
  await db.settings.put(settings)
}

export async function putPaper(paper: Paper): Promise<void> {
  await db.papers.put(paper)
}

export async function removePaper(id: string): Promise<void> {
  await db.papers.delete(id)
}

export async function replaceProgress(progress: Record<string, ChapterProgress>): Promise<void> {
  const values = Object.values(progress)
  await db.transaction('rw', db.progress, async () => {
    await db.progress.clear()
    if (values.length > 0) await db.progress.bulkPut(values)
  })
}

export async function putProgressEntry(progress: ChapterProgress): Promise<void> {
  await db.progress.put(progress)
}

export async function putCustomChapter(chapter: Chapter): Promise<void> {
  await db.customChapters.put(chapter)
}

export async function replaceAllData(input: {
  settings: AppSettings
  papers: Paper[]
  progress: Record<string, ChapterProgress>
  customChapters: Chapter[]
}): Promise<void> {
  await db.transaction('rw', db.settings, db.papers, db.progress, db.customChapters, async () => {
    await Promise.all([db.settings.clear(), db.papers.clear(), db.progress.clear(), db.customChapters.clear()])
    await db.settings.put(input.settings)
    if (input.papers.length > 0) await db.papers.bulkPut(input.papers)
    await db.progress.bulkPut(Object.values(input.progress))
    if (input.customChapters.length > 0) await db.customChapters.bulkPut(input.customChapters)
  })
}

export async function clearAllData(): Promise<void> {
  await db.transaction('rw', db.settings, db.papers, db.progress, db.customChapters, async () => {
    await Promise.all([db.settings.clear(), db.papers.clear(), db.progress.clear(), db.customChapters.clear()])
  })
}

/** Removes papers, checklist progress, custom chapters and focus ticks, but keeps the profile. */
export async function clearActivityData(settings: AppSettings): Promise<void> {
  await db.transaction('rw', db.settings, db.papers, db.progress, db.customChapters, async () => {
    await Promise.all([db.papers.clear(), db.progress.clear(), db.customChapters.clear()])
    await db.settings.put(settings)
  })
}
