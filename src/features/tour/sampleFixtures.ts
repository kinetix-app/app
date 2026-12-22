import type { Language } from '@/i18n/Language';
import type { AnalysisView } from '@/features/formcheck';
import type { ActualSet } from '@/features/training/sessionDraft';

export type AssessedView = Extract<AnalysisView, { kind: 'assessed' }>;

export const TOUR_SAMPLE_SET: ActualSet = {
  id: 'tour-sample-set-1',
  value: '40',
  unit: 'kg',
  reps: '8',
  saved: false,
};

export function getTourSampleResult(language: Language): AssessedView {
  const es = language === 'es';
  return {
    kind: 'assessed',
    repCount: 8,
    score: 88,
    verdict: es ? 'Buena técnica general' : 'Solid overall technique',
    reps: [
      { index: 1, ok: true, label: es ? 'Bien' : 'Good', start: null },
      { index: 2, ok: true, label: es ? 'Bien' : 'Good', start: null },
      { index: 3, ok: true, label: es ? 'Bien' : 'Good', start: null },
      { index: 4, ok: true, label: es ? 'Bien' : 'Good', start: null },
      { index: 5, ok: false, label: es ? 'Profundidad' : 'Depth', start: null },
      { index: 6, ok: true, label: es ? 'Bien' : 'Good', start: null },
      { index: 7, ok: true, label: es ? 'Bien' : 'Good', start: null },
      { index: 8, ok: false, label: es ? 'Profundidad' : 'Depth', start: null },
    ],
    praise: es
      ? ['Ritmo controlado en la bajada', 'Espalda neutra durante toda la serie']
      : ['Controlled lowering tempo', 'Neutral back throughout the set'],
    issues: [
      {
        id: 'depth',
        label: es ? 'Profundidad' : 'Depth',
        reps: [5, 8],
        title: es
          ? 'Baja un poco más en las últimas repeticiones'
          : 'Go slightly deeper on the last reps',
        explanation: es
          ? 'En las repeticiones 5 y 8 la cadera quedó ligeramente por encima del paralelo.'
          : 'On reps 5 and 8 your hips stopped slightly above parallel.',
        finding: es
          ? 'En 2 de 8 repeticiones la cadera se quedó ~3 cm por encima de la rodilla.'
          : 'In 2 of 8 reps your hips stayed ~3 cm above your knees.',
        tip: es
          ? 'Mantén las rodillas alineadas y controla el fondo antes de subir.'
          : 'Keep your knees tracking smoothly and pause briefly at depth before driving up.',
        primary: false,
        start: null,
      },
    ],
    notMeasured: [],
  };
}

export const TOUR_SAMPLE_FRIENDS = [
  { id: 'sample-1', name: 'Maya Chen' },
  { id: 'sample-2', name: 'Alex Vega' },
] as const;

export const TOUR_SAMPLE_JAM_PARTICIPANTS = [
  { id: 'sample-1', name: 'Maya Chen', completed: 2, total: 3 },
  { id: 'sample-2', name: 'Alex Vega', completed: 1, total: 3 },
] as const;

export type SampleStandingRow = {
  rank: number;
  name?: string;
  isYou?: boolean;
  points: number;
};

export const TOUR_SAMPLE_STANDINGS: readonly SampleStandingRow[] = [
  { rank: 1, name: 'Maya Chen', points: 4 },
  { rank: 2, name: 'Alex Vega', points: 3 },
  { rank: 3, isYou: true, points: 2 },
];
