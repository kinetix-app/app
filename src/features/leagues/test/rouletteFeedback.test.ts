import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { createRouletteFeedback } from '../rouletteFeedback';

jest.mock('expo-audio', () => ({
  createAudioPlayer: jest.fn(),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Warning: 'warning' },
  impactAsync: jest.fn().mockResolvedValue(undefined),
  selectionAsync: jest.fn().mockResolvedValue(undefined),
  notificationAsync: jest.fn().mockResolvedValue(undefined),
}));

const mockCreatePlayer = jest.mocked(createAudioPlayer);
const mockSetAudioMode = jest.mocked(setAudioModeAsync);

function makePlayer() {
  return {
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn(),
  };
}

function setPlatform(os: 'ios' | 'android' | 'web') {
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
}

function makeWebAudioContext(state: 'running' | 'suspended' = 'running') {
  const osc = {
    type: '',
    frequency: { setValueAtTime: jest.fn() },
    connect: jest.fn(),
    start: jest.fn(),
    stop: jest.fn(),
  };
  const gain = {
    gain: { setValueAtTime: jest.fn(), exponentialRampToValueAtTime: jest.fn() },
    connect: jest.fn(),
  };
  return {
    currentTime: 1,
    state,
    destination: {},
    resume: jest.fn().mockResolvedValue(undefined),
    close: jest.fn().mockResolvedValue(undefined),
    createOscillator: jest.fn(() => osc),
    createGain: jest.fn(() => gain),
    osc,
    gain,
  };
}

const originalOs = Platform.OS;

afterEach(() => {
  setPlatform(originalOs as 'ios' | 'android' | 'web');
  delete (globalThis as Record<string, unknown>).AudioContext;
  delete (globalThis as Record<string, unknown>).webkitAudioContext;
  jest.clearAllMocks();
});

test('plays native haptics, audio ticks, reveal, and cleans up players on iOS/Android', async () => {
  setPlatform('android');
  const tickPlayer = makePlayer();
  const revealPlayer = makePlayer();
  mockCreatePlayer
    .mockReturnValueOnce(tickPlayer as never)
    .mockReturnValueOnce(revealPlayer as never);

  const feedback = createRouletteFeedback();
  feedback.tick(0.2, true);
  feedback.tick(0.8, false);
  feedback.reveal(true);
  feedback.reveal(false);

  await Promise.resolve();
  expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
  expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Light);
  expect(Haptics.notificationAsync).toHaveBeenCalledWith(Haptics.NotificationFeedbackType.Warning);
  expect(mockSetAudioMode).toHaveBeenCalledTimes(1);
  expect(mockCreatePlayer).toHaveBeenCalledTimes(2);
  expect(tickPlayer.seekTo).toHaveBeenCalledWith(0);
  expect(tickPlayer.play).toHaveBeenCalledTimes(1);
  expect(revealPlayer.seekTo).toHaveBeenCalledWith(0);
  expect(revealPlayer.play).toHaveBeenCalledTimes(1);

  feedback.release();
  expect(tickPlayer.remove).toHaveBeenCalledTimes(1);
  expect(revealPlayer.remove).toHaveBeenCalledTimes(1);
});

test('handles native audio errors and seek rejections without throwing', async () => {
  setPlatform('ios');
  const failingPlayer = makePlayer();
  failingPlayer.seekTo.mockRejectedValueOnce(new Error('seek failed'));
  failingPlayer.play.mockImplementationOnce(() => {
    throw new Error('play failed');
  });
  failingPlayer.remove.mockImplementation(() => {
    throw new Error('remove failed');
  });
  mockCreatePlayer.mockReturnValue(failingPlayer as never);
  jest.mocked(Haptics.selectionAsync).mockImplementationOnce(() => {
    throw new Error('no haptics');
  });
  jest.mocked(Haptics.notificationAsync).mockImplementationOnce(() => {
    throw new Error('no haptics');
  });

  const feedback = createRouletteFeedback();
  expect(() => feedback.tick(0.1, true)).not.toThrow();
  expect(() => feedback.reveal(true)).not.toThrow();
  await Promise.resolve();
  await Promise.resolve();
  expect(() => feedback.release()).not.toThrow();

  mockCreatePlayer.mockImplementationOnce(() => {
    throw new Error('audio init failed');
  });
  const uninitialized = createRouletteFeedback();
  expect(() => uninitialized.tick(0.5, true)).not.toThrow();
  expect(() => uninitialized.release()).not.toThrow();
});

test('synthesizes Web Audio ticks and reveal chime, resumes suspended context, and closes on release', () => {
  setPlatform('web');
  const ctx = makeWebAudioContext('suspended');
  (globalThis as Record<string, unknown>).AudioContext = jest.fn(() => ctx);

  const feedback = createRouletteFeedback();
  feedback.tick(0.5, false);
  expect(ctx.createOscillator).not.toHaveBeenCalled();

  feedback.tick(0.5, true);
  expect(ctx.resume).toHaveBeenCalledTimes(1);
  expect(ctx.createOscillator).toHaveBeenCalledTimes(1);
  expect(ctx.osc.start).toHaveBeenCalledTimes(1);

  feedback.reveal(true);
  expect(ctx.createOscillator).toHaveBeenCalledTimes(3);

  feedback.release();
  expect(ctx.close).toHaveBeenCalledTimes(1);
});

test('gracefully skips Web Audio when unavailable or throwing', () => {
  setPlatform('web');
  const feedback = createRouletteFeedback();
  expect(() => feedback.tick(0.3, true)).not.toThrow();
  expect(() => feedback.reveal(true)).not.toThrow();

  (globalThis as Record<string, unknown>).webkitAudioContext = jest.fn(() => {
    throw new Error('blocked');
  });
  const broken = createRouletteFeedback();
  expect(() => broken.tick(0.3, true)).not.toThrow();
  expect(() => broken.release()).not.toThrow();
});
