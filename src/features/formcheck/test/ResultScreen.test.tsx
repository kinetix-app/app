import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ResultScreen } from '../components/ResultScreen';
import type { AnalysisView } from '../view';

type Assessed = Extract<AnalysisView, { kind: 'assessed' }>;

const issue = {
  label: 'Depth',
  explanation: 'Your hips stayed higher than your knees at the bottom.',
  finding: 'In 2 of 3 reps your hips stayed ~4 cm above your knees.',
  tip: 'Sit down between your heels.',
};
const view: Assessed = {
  kind: 'assessed',
  repCount: 3,
  score: 72,
  verdict: 'Solid set',
  praise: ['You kept your chest up.'],
  reps: [
    { index: 1, ok: true, label: 'Good', start: 0.4 },
    { index: 2, ok: false, label: 'High', start: 2 },
    { index: 3, ok: false, label: 'Lean', start: null },
  ],
  issues: [
    {
      ...issue,
      id: 'hips_first',
      label: 'Hips first',
      title: 'Reps 2 and 3 leaned too far forward',
      tip: 'Drive your chest up.',
      reps: [2, 3],
      primary: true,
      start: 2,
    },
    {
      ...issue,
      id: 'depth',
      title: 'Rep 2 stopped above parallel',
      reps: [2],
      primary: false,
      start: 2,
    },
  ],
  notMeasured: [
    {
      id: 'heels',
      label: 'Heels',
      text: 'Heels was not checked: the camera could not see your heel clearly.',
    },
  ],
};

function show(hasVideo: boolean, onWatchVideo = jest.fn()) {
  render(
    <ResultScreen
      view={view}
      exerciseName="Back squat"
      setNumber={1}
      isDemo={false}
      hasVideo={hasVideo}
      onWatchVideo={onWatchVideo}
      onRecordAgain={jest.fn()}
      onDone={jest.fn()}
    />,
  );
  return onWatchVideo;
}

describe('ResultScreen detailed feedback', () => {
  it('explains every fault, how to fix it, and flags the one to fix first', () => {
    show(false);
    expect(screen.getByText('FIX THIS FIRST · ISSUE · HIPS FIRST')).toBeTruthy();
    expect(screen.getByText('ISSUE · DEPTH')).toBeTruthy();
    expect(screen.getAllByText(issue.finding)).toHaveLength(2);
    expect(screen.getByText('How to fix it: Drive your chest up.')).toBeTruthy();
    expect(screen.getByText('How to fix it: Sit down between your heels.')).toBeTruthy();
  });

  it('lists what could not be measured apart from what went well', () => {
    show(false);
    expect(screen.getByText('NOT MEASURED')).toBeTruthy();
    expect(screen.getByText(view.notMeasured[0].text)).toBeTruthy();
    expect(screen.getByText('You kept your chest up.')).toBeTruthy();
  });

  it('opens the recording at a fault or a rep when there is one to play', () => {
    const onWatch = show(true);
    expect(screen.getAllByRole('button', { name: 'Watch rep 2' })).toHaveLength(2);
    fireEvent.press(screen.getAllByRole('button', { name: 'Watch rep 2' })[0]);
    expect(onWatch).toHaveBeenLastCalledWith(2);
    fireEvent.press(screen.getByRole('button', { name: 'Rep 1: no issues' }));
    expect(onWatch).toHaveBeenLastCalledWith(0.4);
    // A rep without a known start is not a button.
    expect(screen.queryByRole('button', { name: 'Rep 3: Lean' })).toBeNull();
    fireEvent.press(screen.getByText('Watch recording'));
    expect(onWatch).toHaveBeenLastCalledWith();
  });

  it('offers no jumps when the recording cannot be played', () => {
    show(false);
    expect(screen.queryByRole('button', { name: /Watch rep/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rep 1: no issues' })).toBeNull();
  });
});
