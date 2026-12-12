import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { customExerciseForm, pickExercisePicture } from '../components/exercisePicture';

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const nativePlatform = Platform.OS;
const asset = { uri: 'file:///exercise.jpg', width: 200, height: 200 };

beforeEach(() => {
  jest.resetAllMocks();
  Platform.OS = nativePlatform;
  jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValue({
    granted: true,
  } as ImagePicker.MediaLibraryPermissionResponse);
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [asset],
  });
});

afterEach(() => {
  Platform.OS = nativePlatform;
});

test('maps picker permission, size, type and cancellation outcomes for exercise photos', async () => {
  Platform.OS = 'ios';
  jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValueOnce({
    granted: false,
  } as ImagePicker.MediaLibraryPermissionResponse);
  expect(await pickExercisePicture('en')).toEqual({
    error: 'Allow photo access in Settings to choose an exercise photo.',
  });

  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: true,
    assets: null,
  });
  expect(await pickExercisePicture('es')).toBeNull();

  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ ...asset, fileSize: 5 * 1024 * 1024 + 1 }],
  });
  expect(await pickExercisePicture('en')).toEqual({
    error: 'Choose an exercise photo smaller than 5 MB.',
  });

  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ ...asset, mimeType: 'image/svg+xml' }],
  });
  expect(await pickExercisePicture('en')).toEqual({
    error: 'Choose a supported image format (JPG, PNG, WebP or HEIC).',
  });

  expect(await pickExercisePicture('en')).toEqual({ asset });
});

test('builds multipart form data with JSON content and optional image', () => {
  const append = jest.spyOn(FormData.prototype, 'append');
  customExerciseForm({ name: 'Pull-up', activity_type: 'gym' });
  expect(append).toHaveBeenCalledWith(
    'content',
    JSON.stringify({ name: 'Pull-up', activity_type: 'gym' }),
  );
  expect(append).toHaveBeenCalledTimes(1);

  append.mockClear();
  customExerciseForm({ name: 'Pull-up', activity_type: 'gym' }, asset);
  expect(append).toHaveBeenCalledWith('file', {
    uri: asset.uri,
    name: 'exercise.jpg',
    type: 'image/jpeg',
    bytes: expect.any(Function),
  });
  append.mockRestore();
});
