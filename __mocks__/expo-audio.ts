export function createAudioPlayer() {
  return {
    play: jest.fn(),
    pause: jest.fn(),
    seekTo: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn(),
  };
}

export const setAudioModeAsync = jest.fn().mockResolvedValue(undefined);
