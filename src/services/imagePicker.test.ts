import { Platform } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import {
  appendImageToFormData,
  createImageFormData,
  filterPickedImages,
  inferImageMimeType,
  isSupportedImageAsset,
  mapSingleImageResult,
  pickMultipleImages,
  pickSingleImage,
} from './imagePicker';

const mockFileBytes = jest.fn();

jest.mock('expo-file-system', () => ({
  File: jest.fn().mockImplementation((uri: string) => ({
    uri,
    bytes: mockFileBytes,
  })),
}));

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const mockSaveAsync = jest.fn();
const mockRenderRelease = jest.fn();
const mockRenderAsync = jest.fn();
const mockResize = jest.fn();
const mockContextRelease = jest.fn();

jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' },
  ImageManipulator: {
    manipulate: jest.fn(),
  },
}));

const nativePlatform = Platform.OS;
const originalMaxMb = process.env.EXPO_PUBLIC_MAX_IMAGE_UPLOAD_MB;

const baseAsset: ImagePicker.ImagePickerAsset = {
  uri: 'file:///photo.jpg',
  width: 200,
  height: 200,
  mimeType: 'image/jpeg',
  fileSize: 2048,
};

beforeEach(() => {
  jest.resetAllMocks();
  Platform.OS = nativePlatform;
  delete process.env.EXPO_PUBLIC_MAX_IMAGE_UPLOAD_MB;
  jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValue({
    granted: true,
  } as ImagePicker.MediaLibraryPermissionResponse);
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [baseAsset],
  });
  mockSaveAsync.mockResolvedValue({
    uri: 'file:///resized.jpg',
    width: 1024,
    height: 768,
  });
  mockRenderAsync.mockResolvedValue({
    saveAsync: mockSaveAsync,
    release: mockRenderRelease,
  });
  mockResize.mockReturnValue({
    renderAsync: mockRenderAsync,
  });
  jest.mocked(ImageManipulator.manipulate).mockReturnValue({
    resize: mockResize,
    release: mockContextRelease,
  } as unknown as ReturnType<typeof ImageManipulator.manipulate>);
});

afterEach(() => {
  Platform.OS = nativePlatform;
  if (originalMaxMb === undefined) delete process.env.EXPO_PUBLIC_MAX_IMAGE_UPLOAD_MB;
  else process.env.EXPO_PUBLIC_MAX_IMAGE_UPLOAD_MB = originalMaxMb;
  jest.restoreAllMocks();
});

describe('isSupportedImageAsset', () => {
  test.each([
    { mimeType: 'image/jpeg' },
    { mimeType: 'image/png' },
    { mimeType: 'image/webp' },
    { mimeType: 'image/heic' },
    { mimeType: 'image/heif' },
    { mimeType: 'image/avif' },
    { mimeType: 'image/gif' },
    { mimeType: 'image/bmp' },
    { mimeType: 'image/tiff' },
    { mimeType: 'IMAGE/HEIC; charset=binary' },
    { mimeType: undefined, file: new File(['img'], 'photo.heic', { type: '' }) },
    { mimeType: undefined },
  ])('accepts raster and untyped image assets: %o', (asset) => {
    expect(isSupportedImageAsset(asset)).toBe(true);
  });

  test.each([
    { mimeType: 'image/svg+xml' },
    { mimeType: 'IMAGE/SVG+XML; charset=utf-8' },
    { mimeType: 'application/pdf' },
    { mimeType: 'video/mp4' },
    { mimeType: '', file: new File(['pdf'], 'doc.pdf', { type: 'application/pdf' }) },
    { mimeType: undefined, file: new File(['svg'], 'icon.svg', { type: 'image/svg+xml' }) },
  ])('rejects SVG and non-image MIME types: %o', (asset) => {
    expect(isSupportedImageAsset(asset)).toBe(false);
  });
});

describe('inferImageMimeType', () => {
  test('prefers normalized declared mimeType or web file type', () => {
    expect(inferImageMimeType({ uri: 'file:///a.jpg', mimeType: ' IMAGE/PNG; foo=bar ' })).toBe(
      'image/png',
    );
    expect(
      inferImageMimeType({
        uri: 'blob:123',
        file: new File(['x'], 'photo.webp', { type: 'image/webp' }),
      }),
    ).toBe('image/webp');
  });

  test.each([
    [{ uri: 'file:///photo.heic' }, 'image/heic'],
    [{ uri: 'file:///photo.heif?v=1' }, 'image/heif'],
    [{ uri: 'file:///photo.avif' }, 'image/avif'],
    [{ uri: 'file:///photo.webp' }, 'image/webp'],
    [{ uri: 'file:///photo.png' }, 'image/png'],
    [{ uri: 'file:///photo.gif' }, 'image/gif'],
    [{ uri: 'file:///photo.bmp' }, 'image/bmp'],
    [{ uri: 'file:///photo.tif' }, 'image/tiff'],
    [{ uri: 'file:///photo.tiff' }, 'image/tiff'],
    [{ uri: 'file:///photo.jpeg' }, 'image/jpeg'],
    [{ uri: 'content://media/123', fileName: 'IMG_001.HEIC' }, 'image/heic'],
    [{ uri: 'content://media/123' }, 'image/jpeg'],
    [{ uri: 'file:///photo.unknown' }, 'image/jpeg'],
  ])('infers mime type from filename or uri: %o -> %s', (asset, expected) => {
    expect(inferImageMimeType(asset)).toBe(expected);
  });
});

describe('pickSingleImage', () => {
  test('requests permission on native and enforces configured MB limit', async () => {
    Platform.OS = 'ios';
    process.env.EXPO_PUBLIC_MAX_IMAGE_UPLOAD_MB = '2';
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ ...baseAsset, fileSize: 2 * 1024 * 1024 + 1 }],
    });

    await expect(
      pickSingleImage({ allowsEditing: true, aspect: [1, 1], quality: 0.9 }),
    ).resolves.toEqual({ kind: 'error', reason: 'too_large' });
    expect(ImagePicker.requestMediaLibraryPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith({
      mediaTypes: ['images'],
      allowsMultipleSelection: false,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9,
    });
  });

  test('returns permission_denied, canceled, unsupported_type, picker_failed, and selected', async () => {
    Platform.OS = 'android';
    jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValueOnce({
      granted: false,
    } as ImagePicker.MediaLibraryPermissionResponse);
    await expect(pickSingleImage()).resolves.toEqual({
      kind: 'error',
      reason: 'permission_denied',
    });

    jest
      .mocked(ImagePicker.launchImageLibraryAsync)
      .mockResolvedValueOnce({ canceled: true, assets: null });
    await expect(pickSingleImage()).resolves.toEqual({ kind: 'canceled' });

    jest
      .mocked(ImagePicker.launchImageLibraryAsync)
      .mockResolvedValueOnce({ canceled: false, assets: [] });
    await expect(pickSingleImage()).resolves.toEqual({ kind: 'canceled' });

    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ ...baseAsset, mimeType: 'image/svg+xml' }],
    });
    await expect(pickSingleImage()).resolves.toEqual({
      kind: 'error',
      reason: 'unsupported_type',
    });

    jest
      .mocked(ImagePicker.launchImageLibraryAsync)
      .mockRejectedValueOnce(new Error('picker unavailable'));
    await expect(pickSingleImage()).resolves.toEqual({ kind: 'error', reason: 'picker_failed' });

    const heic = { ...baseAsset, uri: 'file:///photo.heic', mimeType: undefined };
    jest
      .mocked(ImagePicker.launchImageLibraryAsync)
      .mockResolvedValueOnce({ canceled: false, assets: [heic] });
    await expect(pickSingleImage()).resolves.toEqual({ kind: 'selected', asset: heic });
  });

  test('skips native permission request on web', async () => {
    Platform.OS = 'web';
    await expect(pickSingleImage()).resolves.toEqual({ kind: 'selected', asset: baseAsset });
    expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
    expect(ImageManipulator.manipulate).not.toHaveBeenCalled();
  });

  test('resizes high-resolution native HEIC images before upload', async () => {
    Platform.OS = 'ios';
    const highResHeic: ImagePicker.ImagePickerAsset = {
      uri: 'file:///IMG_0001.HEIC',
      fileName: 'IMG_0001.HEIC',
      width: 8064,
      height: 6048,
      mimeType: 'image/heic',
      fileSize: 6 * 1024 * 1024,
    };
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [highResHeic],
    });

    await expect(pickSingleImage({ quality: 0.9 })).resolves.toEqual({
      kind: 'selected',
      asset: {
        ...highResHeic,
        uri: 'file:///resized.jpg',
        width: 1024,
        height: 768,
        mimeType: 'image/jpeg',
        fileName: 'IMG_0001.jpg',
        fileSize: undefined,
      },
    });
    expect(ImageManipulator.manipulate).toHaveBeenCalledWith('file:///IMG_0001.HEIC', {
      maxWidth: 1024,
      maxHeight: 1024,
    });
    expect(mockResize).toHaveBeenCalledWith({ width: 1024 });
    expect(mockSaveAsync).toHaveBeenCalledWith({ compress: 0.9, format: SaveFormat.JPEG });
    expect(mockRenderRelease).toHaveBeenCalledTimes(1);
    expect(mockContextRelease).toHaveBeenCalledTimes(1);
  });

  test('falls back to original asset if native resize fails', async () => {
    Platform.OS = 'ios';
    const portraitPhoto: ImagePicker.ImagePickerAsset = {
      uri: 'file:///portrait.avif',
      fileName: 'portrait.avif',
      width: 1500,
      height: 2500,
      mimeType: 'image/avif',
      fileSize: 1024 * 1024,
    };
    mockRenderAsync.mockRejectedValueOnce(new Error('unsupported native decode'));
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [portraitPhoto],
    });

    await expect(pickSingleImage()).resolves.toEqual({
      kind: 'selected',
      asset: portraitPhoto,
    });
    expect(mockResize).toHaveBeenCalledWith({ height: 1024 });
    expect(mockContextRelease).toHaveBeenCalledTimes(1);
  });

  test('falls back to original asset if ImageManipulator.manipulate throws synchronously', async () => {
    Platform.OS = 'ios';
    const largePhoto: ImagePicker.ImagePickerAsset = {
      uri: 'file:///photo.heic',
      fileName: 'photo.heic',
      width: 4000,
      height: 3000,
      mimeType: 'image/heic',
      fileSize: 1024 * 1024,
    };
    jest.mocked(ImageManipulator.manipulate).mockImplementation(() => {
      throw new Error('native manipulator unavailable');
    });
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [largePhoto],
    });

    await expect(pickSingleImage()).resolves.toEqual({
      kind: 'selected',
      asset: largePhoto,
    });
  });
});

describe('filterPickedImages and pickMultipleImages', () => {
  test('filters by raster image type and configurable max bytes', () => {
    Platform.OS = 'ios';
    const maxBytes = 1024 * 1024;
    const result = filterPickedImages(
      [
        { uri: 'file:///a.heic', width: 10, height: 10, fileSize: 500 },
        { uri: 'file:///b.gif', width: 10, height: 10, mimeType: 'image/gif', fileSize: 500 },
        {
          uri: 'file:///c.svg',
          width: 10,
          height: 10,
          mimeType: 'image/svg+xml',
          fileSize: 500,
        },
        {
          uri: 'file:///d.pdf',
          width: 10,
          height: 10,
          mimeType: 'application/pdf',
          fileSize: 500,
        },
        {
          uri: 'file:///big.png',
          width: 10,
          height: 10,
          mimeType: 'image/png',
          fileSize: maxBytes + 1,
        },
      ],
      maxBytes,
    );
    expect(result.rejected).toBe(3);
    expect(result.accepted).toHaveLength(2);
    expect(result.accepted[0]).toMatchObject({
      uri: 'file:///a.heic',
      type: 'image/heic',
      file: undefined,
    });
    expect(result.accepted[1]).toMatchObject({
      uri: 'file:///b.gif',
      type: 'image/gif',
      file: undefined,
    });
  });

  test('preserves web File objects and handles selection limits and errors', async () => {
    await expect(pickMultipleImages({ selectionLimit: 0 })).resolves.toEqual({ kind: 'canceled' });

    Platform.OS = 'web';
    const file = new File(['bmp'], 'pic.bmp', { type: 'image/bmp' });
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [
        { uri: 'blob:1', width: 10, height: 10, fileName: 'pic.bmp', file },
        { uri: 'blob:2', width: 10, height: 10, fileName: 'extra.png', mimeType: 'image/png' },
      ],
    });
    const picked = await pickMultipleImages({ selectionLimit: 1 });
    expect(picked).toEqual({
      kind: 'selected',
      accepted: [{ uri: 'blob:1', name: 'pic.bmp', type: 'image/bmp', file }],
      rejected: 0,
    });
    expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();

    Platform.OS = 'ios';
    jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValueOnce({
      granted: false,
    } as ImagePicker.MediaLibraryPermissionResponse);
    await expect(pickMultipleImages({ selectionLimit: 3 })).resolves.toEqual({
      kind: 'error',
      reason: 'permission_denied',
    });

    jest
      .mocked(ImagePicker.launchImageLibraryAsync)
      .mockResolvedValueOnce({ canceled: true, assets: null });
    await expect(pickMultipleImages({ selectionLimit: 3 })).resolves.toEqual({ kind: 'canceled' });

    jest.mocked(ImagePicker.launchImageLibraryAsync).mockRejectedValueOnce(new Error('fail'));
    await expect(pickMultipleImages({ selectionLimit: 3 })).resolves.toEqual({
      kind: 'error',
      reason: 'picker_failed',
    });

    const largeNativeHeic: ImagePicker.ImagePickerAsset = {
      uri: 'file:///post.heic',
      fileName: 'post.heic',
      width: 5712,
      height: 4284,
      mimeType: 'image/heic',
      fileSize: 4 * 1024 * 1024,
    };
    mockSaveAsync.mockResolvedValueOnce({
      uri: 'file:///post-resized.jpg',
      width: 1440,
      height: 1080,
    });
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [largeNativeHeic],
    });
    await expect(pickMultipleImages({ selectionLimit: 3 })).resolves.toEqual({
      kind: 'selected',
      accepted: [
        {
          uri: 'file:///post-resized.jpg',
          name: 'post.jpg',
          type: 'image/jpeg',
          file: undefined,
        },
      ],
      rejected: 0,
    });
    expect(ImageManipulator.manipulate).toHaveBeenCalledWith('file:///post.heic', {
      maxWidth: 1440,
      maxHeight: 1440,
    });
  });
});

describe('FormData helpers and result mapping', () => {
  test('appends web File or native upload descriptor with inferred mime type', () => {
    const append = jest.spyOn(FormData.prototype, 'append');
    Platform.OS = 'web';
    const file = new File(['img'], 'avatar.avif', { type: 'image/avif' });
    createImageFormData(
      { uri: 'blob:avatar', width: 10, height: 10, fileName: 'avatar.avif', file },
      'profile.jpg',
    );
    expect(append).toHaveBeenCalledWith('file', file, 'avatar.avif');

    append.mockClear();
    Platform.OS = 'android';
    const form = new FormData();
    appendImageToFormData(
      form,
      'photo',
      { uri: 'file:///img.heic', width: 10, height: 10 },
      'cover.jpg',
    );
    expect(append).toHaveBeenCalledWith('photo', {
      uri: 'file:///img.heic',
      name: 'cover.jpg',
      type: 'image/heic',
      bytes: expect.any(Function),
    });
  });

  test('maps SingleImagePickResult outcomes cleanly', () => {
    const messages = {
      permission_denied: 'denied',
      too_large: 'large',
      unsupported_type: 'unsupported',
      picker_failed: 'failed',
    } as const;
    expect(mapSingleImageResult({ kind: 'canceled' }, messages)).toBeNull();
    expect(mapSingleImageResult({ kind: 'error', reason: 'too_large' }, messages)).toEqual({
      error: 'large',
    });
    expect(mapSingleImageResult({ kind: 'selected', asset: baseAsset }, messages)).toEqual({
      asset: baseAsset,
    });
  });
});
