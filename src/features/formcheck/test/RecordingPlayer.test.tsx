import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { RecordingPlayer } from '../components/RecordingPlayer';
import type { PoseTrack } from '../schemas';

const mockPlayer: Record<string, unknown> = { status: 'readyToPlay' };
jest.mock('expo-video', () => ({
  useVideoPlayer: () => mockPlayer,
  VideoView: jest.requireActual('react-native').View,
}));
jest.mock('expo', () => ({
  useEvent: (_player: unknown, _event: string, initial: object) => ({
    ...initial,
    status: 'readyToPlay',
  }),
}));

const pose: PoseTrack = {
  width: 640,
  height: 480,
  joints: ['left_shoulder', 'left_hip'],
  t: [0, 0.1],
  frames: [
    [0.5, 0.3, 0.5, 0.6],
    [0.5, 0.3, null, null],
  ],
  reps: [{ start: 0, end: 0.1, faultJoints: ['left_hip'] }],
};

describe('RecordingPlayer', () => {
  it('offers to hide and show the joints when the analysis kept them', () => {
    render(
      <RecordingPlayer
        uri="file:///set.mp4"
        title="Push-up · set 1"
        pose={pose}
        onBack={jest.fn()}
      />,
    );
    expect(screen.getByText('Joints turn red during a rep with a fault there.')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Hide joints' }));
    expect(screen.getByRole('button', { name: 'Show joints' })).toBeTruthy();
    expect(screen.queryByText('Joints turn red during a rep with a fault there.')).toBeNull();
  });

  it('has no joint controls for results without poses', () => {
    render(<RecordingPlayer uri="file:///set.mp4" title="Push-up · set 1" onBack={jest.fn()} />);
    expect(screen.queryByRole('button', { name: 'Hide joints' })).toBeNull();
  });
});

describe('RecordingPlayer start time', () => {
  it('starts half a second before the requested moment, once', () => {
    const player = jest.requireMock('expo-video').useVideoPlayer();
    player.seekBy = jest.fn();
    player.play = jest.fn();
    player.currentTime = 0;
    const view = render(
      <RecordingPlayer
        uri="file:///set.mp4"
        title="Push-up · set 1"
        startAt={4}
        onBack={jest.fn()}
      />,
    );
    view.rerender(
      <RecordingPlayer
        uri="file:///set.mp4"
        title="Push-up · set 1"
        startAt={4}
        onBack={jest.fn()}
      />,
    );
    expect(player.seekBy).toHaveBeenCalledTimes(1);
    expect(player.seekBy).toHaveBeenCalledWith(3.5);
    expect(player.play).toHaveBeenCalledTimes(1);
  });

  it('never seeks before zero', () => {
    const player = jest.requireMock('expo-video').useVideoPlayer();
    player.seekBy = jest.fn();
    player.play = jest.fn();
    player.currentTime = 0;
    render(
      <RecordingPlayer
        uri="file:///set.mp4"
        title="Push-up · set 1"
        startAt={0.2}
        onBack={jest.fn()}
      />,
    );
    expect(player.seekBy).toHaveBeenCalledWith(0);
  });

  it('plays from the beginning without seeking when no time is given', () => {
    const player = jest.requireMock('expo-video').useVideoPlayer();
    player.seekBy = jest.fn();
    player.play = jest.fn();
    render(<RecordingPlayer uri="file:///set.mp4" title="Push-up · set 1" onBack={jest.fn()} />);
    expect(player.seekBy).not.toHaveBeenCalled();
    expect(player.play).not.toHaveBeenCalled();
  });
});
