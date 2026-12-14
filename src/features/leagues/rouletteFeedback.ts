import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const tickAsset = require('./assets/roulette-tick.wav') as number;
const revealAsset = require('./assets/roulette-reveal.wav') as number;

type WebAudioContext = {
  currentTime: number;
  state?: string;
  resume?: () => Promise<void>;
  close?: () => Promise<void>;
  destination: unknown;
  createOscillator: () => {
    type: string;
    frequency: { setValueAtTime: (value: number, time: number) => void };
    connect: (target: unknown) => void;
    start: (time?: number) => void;
    stop: (time?: number) => void;
  };
  createGain: () => {
    gain: {
      setValueAtTime: (value: number, time: number) => void;
      exponentialRampToValueAtTime: (value: number, time: number) => void;
    };
    connect: (target: unknown) => void;
  };
};

type WebAudioWindow = typeof globalThis & {
  AudioContext?: new () => WebAudioContext;
  webkitAudioContext?: new () => WebAudioContext;
};

export interface RouletteFeedback {
  tick: (progress: number, soundEnabled: boolean) => void;
  reveal: (soundEnabled: boolean) => void;
  release: () => void;
}

function getWebAudioConstructor(): (new () => WebAudioContext) | undefined {
  const scope = globalThis as WebAudioWindow;
  return scope.AudioContext ?? scope.webkitAudioContext;
}

function playWebTick(context: WebAudioContext, progress: number) {
  const now = context.currentTime;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(980 - progress * 220, now);
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
  osc.connect(gain);
  gain.connect(context.destination);
  osc.start(now);
  osc.stop(now + 0.035);
}

function playWebReveal(context: WebAudioContext) {
  const now = context.currentTime;
  const notes = [
    { freq: 659.25, offset: 0, duration: 0.28 },
    { freq: 880, offset: 0.08, duration: 0.36 },
  ];
  for (const note of notes) {
    const start = now + note.offset;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(note.freq, start);
    gain.gain.setValueAtTime(0.18, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + note.duration);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(start);
    osc.stop(start + note.duration + 0.02);
  }
}

function replayNativePlayer(player: AudioPlayer | null) {
  if (!player) return;
  try {
    void player.seekTo(0).then(
      () => {
        try {
          player.play();
        } catch {
          // Ignore playback failures when native audio is unavailable.
        }
      },
      () => {
        try {
          player.play();
        } catch {
          // Ignore playback failures when native audio is unavailable.
        }
      },
    );
  } catch {
    // Ignore playback failures when native audio is unavailable.
  }
}

export function createRouletteFeedback(): RouletteFeedback {
  let webContext: WebAudioContext | null = null;
  let tickPlayer: AudioPlayer | null = null;
  let revealPlayer: AudioPlayer | null = null;
  let nativeAudioPrepared = false;

  function ensureWebAudio(): WebAudioContext | null {
    if (Platform.OS !== 'web') return null;
    if (!webContext) {
      const AudioCtor = getWebAudioConstructor();
      if (!AudioCtor) return null;
      try {
        webContext = new AudioCtor();
      } catch {
        return null;
      }
    }
    if (webContext.state === 'suspended') {
      void webContext.resume?.().catch(() => undefined);
    }
    return webContext;
  }

  function ensureNativeAudio() {
    if (Platform.OS === 'web' || nativeAudioPrepared) return;
    nativeAudioPrepared = true;
    try {
      void setAudioModeAsync({
        playsInSilentMode: false,
        interruptionMode: 'mixWithOthers',
      }).catch(() => undefined);
      tickPlayer = createAudioPlayer(tickAsset);
      revealPlayer = createAudioPlayer(revealAsset);
    } catch {
      tickPlayer = null;
      revealPlayer = null;
    }
  }

  return {
    tick(progress, soundEnabled) {
      if (Platform.OS !== 'web') {
        try {
          if (progress >= 0.75) {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
          } else {
            void Haptics.selectionAsync().catch(() => undefined);
          }
        } catch {
          // Ignore haptics errors on unsupported devices or unlinked dev builds.
        }
      }
      if (!soundEnabled) return;
      if (Platform.OS === 'web') {
        const ctx = ensureWebAudio();
        if (ctx) {
          try {
            playWebTick(ctx, progress);
          } catch {
            // Ignore Web Audio errors.
          }
        }
        return;
      }
      ensureNativeAudio();
      replayNativePlayer(tickPlayer);
    },

    reveal(soundEnabled) {
      if (Platform.OS !== 'web') {
        try {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
            () => undefined,
          );
        } catch {
          // Ignore haptics errors on unsupported devices or unlinked dev builds.
        }
      }
      if (!soundEnabled) return;
      if (Platform.OS === 'web') {
        const ctx = ensureWebAudio();
        if (ctx) {
          try {
            playWebReveal(ctx);
          } catch {
            // Ignore Web Audio errors.
          }
        }
        return;
      }
      ensureNativeAudio();
      replayNativePlayer(revealPlayer);
    },

    release() {
      try {
        tickPlayer?.remove();
      } catch {
        // Ignore cleanup errors.
      }
      try {
        revealPlayer?.remove();
      } catch {
        // Ignore cleanup errors.
      }
      tickPlayer = null;
      revealPlayer = null;
      if (webContext) {
        void webContext.close?.().catch(() => undefined);
        webContext = null;
      }
    },
  };
}
