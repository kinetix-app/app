export type TourTargetId =
  'plus' | 'record' | 'friends' | 'profile' | 'workout' | 'jams' | 'league' | 'finish';

export type TourStage =
  | 'idle'
  | 'welcome'
  | 'step-plus'
  | 'step-record'
  | 'practice-result'
  | 'step-friends'
  | 'step-workout'
  | 'step-jams'
  | 'step-league'
  | 'step-finish';

export type TargetRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type PracticeView = null | 'workout' | 'result' | 'friends' | 'jams' | 'league';

export const TOUR_STEP_ORDER: readonly TourStage[] = [
  'step-plus',
  'step-record',
  'step-friends',
  'step-workout',
  'step-jams',
  'step-league',
  'step-finish',
] as const;

export function tourStepNumber(stage: TourStage): number | null {
  const idx = TOUR_STEP_ORDER.indexOf(stage);
  return idx >= 0 ? idx + 1 : null;
}

export function practiceViewForStage(stage: TourStage): PracticeView {
  switch (stage) {
    case 'step-record':
      return 'workout';
    case 'practice-result':
      return 'result';
    case 'step-workout':
      return 'friends';
    case 'step-league':
      return 'jams';
    case 'step-finish':
      return 'league';
    default:
      return null;
  }
}
