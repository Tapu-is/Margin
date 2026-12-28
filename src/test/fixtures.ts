import { emptyMistakes } from '../lib/metrics'
import type { MistakeCounts, Paper, PaperSection } from '../types'

type SectionInput = Omit<Partial<PaperSection>, 'mistakes'> &
  Pick<PaperSection, 'subjectId' | 'maxMarks' | 'marksObtained'> & {
    mistakes?: Partial<MistakeCounts>
  }

export function makeSection(input: SectionInput): PaperSection {
  return {
    id: `${input.subjectId}-${input.maxMarks}-${input.marksObtained}`,
    chapterResults: [],
    ...input,
    mistakes: { ...emptyMistakes(), ...input.mistakes },
  }
}

type PaperInput = Partial<Paper> & Pick<Paper, 'id' | 'date' | 'sections'>

export function makePaper(input: PaperInput): Paper {
  return {
    title: `Paper ${input.id}`,
    classLevel: 12,
    paperType: 'Weekly paper',
    track: 'School / CBSE',
    createdAt: `${input.date}T09:00:00.000Z`,
    updatedAt: `${input.date}T09:00:00.000Z`,
    ...input,
  }
}
