import type { BioPart, Chapter, ClassLevel, ExamKey, Subject } from '../types'

export const FIXED_SUBJECTS: Subject[] = [
  { id: 'physics', name: 'Physics', short: 'Phy', color: '#7AA7FF', group: 'PCM' },
  { id: 'chemistry', name: 'Chemistry', short: 'Chem', color: '#F2A65A', group: 'PCM' },
  { id: 'mathematics', name: 'Mathematics', short: 'Math', color: '#62C9A8', group: 'PCM' },
  { id: 'biology', name: 'Biology', short: 'Bio', color: '#F08CA6', group: 'PCB' },
]

export const SUBJECT_COLOR_POOL = ['#C7A6FF', '#5FD0D8', '#E5C76B', '#F29E8E', '#9FD67A', '#D6A4E8']

const DEFAULT_EXAMS: Record<string, ExamKey[]> = {
  physics: ['cbse', 'neet', 'jee'],
  chemistry: ['cbse', 'neet', 'jee'],
  mathematics: ['cbse', 'jee'],
  biology: ['cbse', 'neet'],
}

interface RawChapter {
  title: string
  parts?: BioPart[]
}

interface RawUnit {
  unit: string
  chapters: RawChapter[]
}

interface RawBlock {
  prefix: string
  classLevel: ClassLevel
  subjectId: string
  units: RawUnit[]
}

const botany: BioPart[] = ['Botany']
const zoology: BioPart[] = ['Zoology']

const ch = (title: string, parts?: BioPart[]): RawChapter => ({ title, parts })
const unit = (name: string, chapters: RawChapter[]): RawUnit => ({ unit: name, chapters })

const BLOCKS: RawBlock[] = [
  // ───────────────────────── Physics 11 ─────────────────────────
  {
    prefix: 'phy',
    classLevel: 11,
    subjectId: 'physics',
    units: [
      unit('Units and Measurements', [ch('Units and Measurements')]),
      unit('Kinematics', [ch('Motion in a Straight Line'), ch('Motion in a Plane')]),
      unit('Laws of Motion', [ch('Laws of Motion')]),
      unit('Work, Energy and Power', [ch('Work, Energy and Power')]),
      unit('Rotational Motion and Gravitation', [
        ch('System of Particles and Rotational Motion'),
        ch('Gravitation'),
      ]),
      unit('Properties of Bulk Matter', [
        ch('Mechanical Properties of Solids'),
        ch('Mechanical Properties of Fluids'),
        ch('Thermal Properties of Matter'),
      ]),
      unit('Thermodynamics and Kinetic Theory', [ch('Thermodynamics'), ch('Kinetic Theory')]),
      unit('Oscillations and Waves', [ch('Oscillations'), ch('Waves')]),
    ],
  },
  // ───────────────────────── Physics 12 ─────────────────────────
  {
    prefix: 'phy',
    classLevel: 12,
    subjectId: 'physics',
    units: [
      unit('Electrostatics', [ch('Electric Charges and Fields'), ch('Electrostatic Potential and Capacitance')]),
      unit('Current Electricity', [ch('Current Electricity')]),
      unit('Magnetic Effects of Current and Magnetism', [ch('Moving Charges and Magnetism'), ch('Magnetism and Matter')]),
      unit('Electromagnetic Induction and Alternating Current', [
        ch('Electromagnetic Induction'),
        ch('Alternating Current'),
      ]),
      unit('Electromagnetic Waves', [ch('Electromagnetic Waves')]),
      unit('Optics', [ch('Ray Optics and Optical Instruments'), ch('Wave Optics')]),
      unit('Dual Nature of Matter and Radiation', [
        ch('Dual Nature of Radiation and Matter'),
        ch('Atoms'),
        ch('Nuclei'),
      ]),
      unit('Electronic Devices', [ch('Semiconductor Electronics: Materials, Devices and Simple Circuits')]),
    ],
  },
  // ───────────────────────── Chemistry 11 ─────────────────────────
  {
    prefix: 'chem',
    classLevel: 11,
    subjectId: 'chemistry',
    units: [
      unit('Basic Concepts and Atomic Structure', [ch('Some Basic Concepts of Chemistry'), ch('Structure of Atom')]),
      unit('Periodicity and Chemical Bonding', [
        ch('Classification of Elements and Periodicity in Properties'),
        ch('Chemical Bonding and Molecular Structure'),
      ]),
      unit('Thermodynamics and Equilibrium', [ch('Thermodynamics'), ch('Equilibrium')]),
      unit('Redox Reactions', [ch('Redox Reactions')]),
      unit('Organic Chemistry', [ch('Organic Chemistry: Some Basic Principles and Techniques'), ch('Hydrocarbons')]),
    ],
  },
  // ───────────────────────── Chemistry 12 ─────────────────────────
  {
    prefix: 'chem',
    classLevel: 12,
    subjectId: 'chemistry',
    units: [
      unit('Solutions', [ch('Solutions')]),
      unit('Electrochemistry', [ch('Electrochemistry')]),
      unit('Chemical Kinetics', [ch('Chemical Kinetics')]),
      unit('The d- and f-Block Elements', [ch('The d- and f-Block Elements')]),
      unit('Coordination Compounds', [ch('Coordination Compounds')]),
      unit('Haloalkanes and Haloarenes', [ch('Haloalkanes and Haloarenes')]),
      unit('Alcohols, Phenols and Ethers', [ch('Alcohols, Phenols and Ethers')]),
      unit('Aldehydes, Ketones and Carboxylic Acids', [ch('Aldehydes, Ketones and Carboxylic Acids')]),
      unit('Amines', [ch('Amines')]),
      unit('Biomolecules', [ch('Biomolecules')]),
    ],
  },
  // ───────────────────────── Mathematics 11 ─────────────────────────
  {
    prefix: 'math',
    classLevel: 11,
    subjectId: 'mathematics',
    units: [
      unit('Sets and Functions', [
        ch('Sets'),
        ch('Relations and Functions'),
        ch('Trigonometric Functions'),
      ]),
      unit('Algebra', [
        ch('Complex Numbers and Quadratic Equations'),
        ch('Linear Inequalities'),
        ch('Permutations and Combinations'),
        ch('Binomial Theorem'),
        ch('Sequences and Series'),
      ]),
      unit('Coordinate Geometry', [
        ch('Straight Lines'),
        ch('Conic Sections'),
        ch('Introduction to Three Dimensional Geometry'),
      ]),
      unit('Calculus', [ch('Limits and Derivatives')]),
      unit('Statistics and Probability', [ch('Statistics'), ch('Probability')]),
    ],
  },
  // ───────────────────────── Mathematics 12 ─────────────────────────
  {
    prefix: 'math',
    classLevel: 12,
    subjectId: 'mathematics',
    units: [
      unit('Relations and Functions', [ch('Relations and Functions'), ch('Inverse Trigonometric Functions')]),
      unit('Algebra', [ch('Matrices'), ch('Determinants')]),
      unit('Calculus', [
        ch('Continuity and Differentiability'),
        ch('Application of Derivatives'),
        ch('Integrals'),
        ch('Application of Integrals'),
        ch('Differential Equations'),
      ]),
      unit('Vectors and Three Dimensional Geometry', [ch('Vector Algebra'), ch('Three Dimensional Geometry')]),
      unit('Linear Programming', [ch('Linear Programming')]),
      unit('Probability', [ch('Probability')]),
    ],
  },
  // ───────────────────────── Biology 11 ─────────────────────────
  {
    prefix: 'bio',
    classLevel: 11,
    subjectId: 'biology',
    units: [
      unit('Diversity in the Living World', [
        ch('The Living World', botany),
        ch('Biological Classification', botany),
        ch('Plant Kingdom', botany),
        ch('Animal Kingdom', zoology),
      ]),
      unit('Structural Organisation in Animals and Plants', [
        ch('Morphology of Flowering Plants', botany),
        ch('Anatomy of Flowering Plants', botany),
        ch('Structural Organisation in Animals', zoology),
      ]),
      unit('Cell: Structure and Function', [
        ch('Cell: The Unit of Life', botany),
        ch('Biomolecules', botany),
        ch('Cell Cycle and Cell Division', botany),
      ]),
      unit('Plant Physiology', [
        ch('Photosynthesis in Higher Plants', botany),
        ch('Respiration in Plants', botany),
        ch('Plant Growth and Development', botany),
      ]),
      unit('Human Physiology', [
        ch('Breathing and Exchange of Gases', zoology),
        ch('Body Fluids and Circulation', zoology),
        ch('Excretory Products and their Elimination', zoology),
        ch('Locomotion and Movement', zoology),
        ch('Neural Control and Coordination', zoology),
        ch('Chemical Coordination and Integration', zoology),
      ]),
    ],
  },
  // ───────────────────────── Biology 12 ─────────────────────────
  {
    prefix: 'bio',
    classLevel: 12,
    subjectId: 'biology',
    units: [
      unit('Reproduction', [
        ch('Sexual Reproduction in Flowering Plants', botany),
        ch('Human Reproduction', zoology),
        ch('Reproductive Health', zoology),
      ]),
      unit('Genetics and Evolution', [
        ch('Principles of Inheritance and Variation', botany),
        ch('Molecular Basis of Inheritance', botany),
        ch('Evolution', zoology),
      ]),
      unit('Biology and Human Welfare', [ch('Human Health and Disease', zoology), ch('Microbes in Human Welfare', botany)]),
      unit('Biotechnology and its Applications', [
        ch('Biotechnology: Principles and Processes', botany),
        ch('Biotechnology and its Applications', botany),
      ]),
      unit('Ecology and Environment', [
        ch('Organisms and Populations', botany),
        ch('Ecosystem', botany),
        ch('Biodiversity and Conservation', botany),
      ]),
    ],
  },
]

export function makeSeedChapterId(prefix: string, classLevel: ClassLevel, order: number): string {
  return `${prefix}-${classLevel}-${String(order).padStart(2, '0')}`
}

function buildSeedChapters(): Chapter[] {
  const chapters: Chapter[] = []
  for (const block of BLOCKS) {
    let order = 0
    for (const section of block.units) {
      for (const raw of section.chapters) {
        order += 1
        chapters.push({
          id: makeSeedChapterId(block.prefix, block.classLevel, order),
          classLevel: block.classLevel,
          subjectId: block.subjectId,
          unit: section.unit,
          title: raw.title,
          order,
          exams: DEFAULT_EXAMS[block.subjectId] ?? ['cbse'],
          ...(raw.parts ? { parts: raw.parts } : {}),
        })
      }
    }
  }
  return chapters
}

/** Class 11 & 12 PCMB chapter map, aligned to the rationalised CBSE/NCERT chapter list. */
export const SEED_CHAPTERS: Chapter[] = buildSeedChapters()

export const CURRICULUM_NOTE =
  'Chapter map aligned to the rationalised CBSE/NCERT senior secondary chapter list (2026–27). Always confirm details with your school’s current curriculum.'
