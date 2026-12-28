import type { BioPart, ExamTrack, PaperType } from '../types'

export type TemplateId = 'blank' | 'weekly' | 'neet' | 'jee'

export interface TemplateSection {
  subjectId: string
  part?: BioPart
  maxMarks: number
  totalQuestions?: number
}

export interface PaperTemplate {
  id: TemplateId
  name: string
  description: string
  paperType: PaperType
  track: ExamTrack
  titleSuggestion: string
  sections: TemplateSection[]
}

export const PAPER_TEMPLATES: PaperTemplate[] = [
  {
    id: 'weekly',
    name: 'Weekly paper',
    description: 'One subject, one score. Add counts later if you have them.',
    paperType: 'Weekly paper',
    track: 'School / CBSE',
    titleSuggestion: 'Weekly paper',
    sections: [{ subjectId: 'physics', maxMarks: 30 }],
  },
  {
    id: 'neet',
    name: 'NEET mock',
    description: 'Four sections: Physics, Chemistry, Botany and Zoology. 180 marks each.',
    paperType: 'Mock exam',
    track: 'NEET',
    titleSuggestion: 'NEET full mock',
    sections: [
      { subjectId: 'physics', maxMarks: 180, totalQuestions: 45 },
      { subjectId: 'chemistry', maxMarks: 180, totalQuestions: 45 },
      { subjectId: 'biology', part: 'Botany', maxMarks: 180, totalQuestions: 45 },
      { subjectId: 'biology', part: 'Zoology', maxMarks: 180, totalQuestions: 45 },
    ],
  },
  {
    id: 'jee',
    name: 'JEE Main mock',
    description: 'Three sections of 100 marks: Physics, Chemistry and Mathematics.',
    paperType: 'Mock exam',
    track: 'JEE Main',
    titleSuggestion: 'JEE Main full mock',
    sections: [
      { subjectId: 'physics', maxMarks: 100, totalQuestions: 25 },
      { subjectId: 'chemistry', maxMarks: 100, totalQuestions: 25 },
      { subjectId: 'mathematics', maxMarks: 100, totalQuestions: 25 },
    ],
  },
]

export const BLANK_TEMPLATE: PaperTemplate = {
  id: 'blank',
  name: 'Blank paper',
  description: 'One empty section. Set the subject, maximum marks and score yourself.',
  paperType: 'Weekly paper',
  track: 'School / CBSE',
  titleSuggestion: '',
  sections: [{ subjectId: 'physics', maxMarks: 0 }],
}

export const TEMPLATE_ORDER: TemplateId[] = ['weekly', 'neet', 'jee', 'blank']

export function getTemplate(id: string | null | undefined): PaperTemplate | undefined {
  if (id === 'blank') return BLANK_TEMPLATE
  return PAPER_TEMPLATES.find((template) => template.id === id)
}
