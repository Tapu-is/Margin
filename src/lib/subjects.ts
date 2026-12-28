import { FIXED_SUBJECTS } from '../data/curriculum'
import type { BioPart, Chapter, PaperSection, Subject, Subject as SubjectType } from '../types'

export function allSubjects(customSubjects: Subject[]): Subject[] {
  return [...FIXED_SUBJECTS, ...customSubjects]
}

export function findSubject(subjects: SubjectType[], id: string): SubjectType | undefined {
  return subjects.find((subject) => subject.id === id)
}

export function subjectName(subjects: SubjectType[], id: string): string {
  return findSubject(subjects, id)?.name ?? id
}

export function subjectColor(subjects: SubjectType[], id: string): string {
  return findSubject(subjects, id)?.color ?? '#7AA7FF'
}

export function sectionGroupKey(section: Pick<PaperSection, 'subjectId' | 'part'>): string {
  return `${section.subjectId}::${section.part ?? ''}`
}

/** Group label for a section: "Botany" for NEET-style split sections, otherwise the subject name. */
export function sectionLabel(subject: SubjectType | undefined, part?: BioPart): string {
  return part ?? subject?.name ?? 'Subject'
}

export function sectionGroupLabel(subjects: SubjectType[], key: string): string {
  const [subjectId, part] = key.split('::')
  const subject = findSubject(subjects, subjectId ?? '')
  return part ? part : subject?.name ?? subjectId ?? 'Subject'
}

export function chapterMatchesPart(chapter: Chapter, part?: BioPart): boolean {
  if (!part) return true
  return !chapter.parts || chapter.parts.includes(part)
}

/** Stable sort order: class, subject order, then chapter order. */
export function sortChapters(chapters: Chapter[], subjects: SubjectType[]): Chapter[] {
  const subjectIndex = new Map(subjects.map((subject, index) => [subject.id, index]))
  return [...chapters].sort((a, b) => {
    if (a.classLevel !== b.classLevel) return a.classLevel - b.classLevel
    const sa = subjectIndex.get(a.subjectId) ?? 999
    const sb = subjectIndex.get(b.subjectId) ?? 999
    if (sa !== sb) return sa - sb
    if (a.order !== b.order) return a.order - b.order
    return a.title.localeCompare(b.title)
  })
}
