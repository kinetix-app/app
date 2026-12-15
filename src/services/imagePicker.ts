import { Platform } from 'react-native';
import { File as ExpoFile } from 'expo-file-system';
import {
  ImageManipulator,
  SaveFormat,
  type ImageManipulatorContext,
  type ImageRef,
} from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { getMaxImageUploadBytes } from '@/config/environment';

export const DEFAULT_SINGLE_IMAGE_MAX_SIDE = 1024;
export const DEFAULT_MULTIPLE_IMAGE_MAX_SIDE = 1440;

export type ImagePickerErrorReason =
  'permission_denied' | 'too_large' | 'unsupported_type' | 'picker_failed';

export type PickSingleImageOptions = Readonly<{
  allowsEditing?: boolean;
  aspect?: [number, number];
  quality?: number;
  maxBytes?: number;
  maxSide?: number;
}>;

export type SingleImagePickResult =
  | { kind: 'selected'; asset: ImagePicker.ImagePickerAsset }
  | { kind: 'canceled' }
  | { kind: 'error'; reason: ImagePickerErrorReason };

export type PickedImageUpload = Readonly<{
  uri: string;
  name: string;
  type: string;
  file?: File;
}>;

export type PickMultipleImagesOptions = Readonly<{
  selectionLimit: number;
  quality?: number;
  maxBytes?: number;
  maxSide?: number;
}>;

export type MultipleImagePickResult =
  | { kind: 'selected'; accepted: PickedImageUpload[]; rejected: number }
  | { kind: 'canceled' }
  | { kind: 'error'; reason: 'permission_denied' | 'picker_failed' };

const EXTENSION_MIME_TYPES: Readonly<Record<string, string>> = {
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function normalizeMimeType(raw: string | null | undefined): string | undefined {
  const normalized = raw?.split(';', 1)[0]?.trim().toLowerCase();
  return normalized || undefined;
}

function mimeTypeFromPath(source: string | null | undefined): string | undefined {
  if (!source) return undefined;
  const clean = source.split(/[?#]/, 1)[0]?.toLowerCase() ?? '';
  const dot = clean.lastIndexOf('.');
  if (dot === -1) return undefined;
  return EXTENSION_MIME_TYPES[clean.slice(dot)];
}

function getAssetSize(asset: Pick<ImagePicker.ImagePickerAsset, 'fileSize' | 'file'>): number {
  return asset.fileSize ?? asset.file?.size ?? 0;
}

export function isSupportedImageAsset(
  asset: Pick<ImagePicker.ImagePickerAsset, 'mimeType' | 'file'>,
): boolean {
  const type = normalizeMimeType(asset.mimeType) ?? normalizeMimeType(asset.file?.type);
  if (!type) return true;
  return type.startsWith('image/') && type !== 'image/svg+xml';
}

export function inferImageMimeType(
  asset: Pick<ImagePicker.ImagePickerAsset, 'mimeType' | 'file' | 'fileName' | 'uri'>,
): string {
  return (
    normalizeMimeType(asset.mimeType) ??
    normalizeMimeType(asset.file?.type) ??
    mimeTypeFromPath(asset.fileName) ??
    mimeTypeFromPath(asset.uri) ??
    'image/jpeg'
  );
}

export function mapSingleImageResult(
  result: SingleImagePickResult,
  messages: Readonly<Record<ImagePickerErrorReason, string>>,
): { asset: ImagePicker.ImagePickerAsset } | { error: string } | null {
  if (result.kind === 'canceled') return null;
  if (result.kind === 'error') return { error: messages[result.reason] };
  return { asset: result.asset };
}

function replaceExtensionWithJpg(fileName: string | null | undefined): string | undefined {
  if (!fileName) return undefined;
  const dot = fileName.lastIndexOf('.');
  return dot > 0 ? `${fileName.slice(0, dot)}.jpg` : `${fileName}.jpg`;
}

async function resizeNativeAssetIfNeeded(
  asset: ImagePicker.ImagePickerAsset,
  maxSide: number,
  quality: number,
): Promise<ImagePicker.ImagePickerAsset> {
  if (Platform.OS === 'web') return asset;
  const width = asset.width ?? 0;
  const height = asset.height ?? 0;
  if (Math.max(width, height) <= maxSide) return asset;

  let context: ImageManipulatorContext | undefined;
  let rendered: ImageRef | undefined;
  try {
    try {
      context = ImageManipulator.manipulate(asset.uri, {
        maxWidth: maxSide,
        maxHeight: maxSide,
      });
    } catch {
      context = ImageManipulator.manipulate(asset.uri);
    }
    const resize = width >= height ? { width: maxSide } : { height: maxSide };
    rendered = await context.resize(resize).renderAsync();
    const saved = await rendered.saveAsync({
      compress: quality,
      format: SaveFormat.JPEG,
    });
    return {
      ...asset,
      uri: saved.uri,
      width: saved.width,
      height: saved.height,
      mimeType: 'image/jpeg',
      fileName: replaceExtensionWithJpg(asset.fileName),
      fileSize: undefined,
    };
  } catch {
    return asset;
  } finally {
    rendered?.release?.();
    context?.release?.();
  }
}

export async function pickSingleImage(
  options: PickSingleImageOptions = {},
): Promise<SingleImagePickResult> {
  const {
    allowsEditing = false,
    aspect,
    quality = 0.9,
    maxBytes = getMaxImageUploadBytes(),
    maxSide = DEFAULT_SINGLE_IMAGE_MAX_SIDE,
  } = options;
  try {
    if (Platform.OS !== 'web') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return { kind: 'error', reason: 'permission_denied' };
    }
    const pickerOptions: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsMultipleSelection: false,
      allowsEditing,
      quality,
      ...(aspect ? { aspect } : {}),
    };
    const result = await ImagePicker.launchImageLibraryAsync(pickerOptions);
    if (result.canceled) return { kind: 'canceled' };
    const asset = result.assets?.[0];
    if (!asset) return { kind: 'canceled' };
    if (!isSupportedImageAsset(asset)) return { kind: 'error', reason: 'unsupported_type' };
    const prepared = await resizeNativeAssetIfNeeded(asset, maxSide, quality);
    if (getAssetSize(prepared) > maxBytes) return { kind: 'error', reason: 'too_large' };
    return { kind: 'selected', asset: prepared };
  } catch {
    return { kind: 'error', reason: 'picker_failed' };
  }
}

export function filterPickedImages(
  assets: readonly ImagePicker.ImagePickerAsset[],
  maxBytes = getMaxImageUploadBytes(),
): { accepted: PickedImageUpload[]; rejected: number } {
  const accepted: PickedImageUpload[] = [];
  let rejected = 0;
  for (const asset of assets) {
    if (getAssetSize(asset) > maxBytes || !isSupportedImageAsset(asset)) {
      rejected += 1;
      continue;
    }
    accepted.push({
      uri: asset.uri,
      name: asset.fileName ?? `photo-${Date.now()}-${accepted.length + 1}.jpg`,
      type: inferImageMimeType(asset),
      file: Platform.OS === 'web' ? asset.file : undefined,
    });
  }
  return { accepted, rejected };
}

export async function pickMultipleImages(
  options: PickMultipleImagesOptions,
): Promise<MultipleImagePickResult> {
  const {
    selectionLimit,
    quality = 0.85,
    maxBytes = getMaxImageUploadBytes(),
    maxSide = DEFAULT_MULTIPLE_IMAGE_MAX_SIDE,
  } = options;
  if (selectionLimit <= 0) return { kind: 'canceled' };
  try {
    if (Platform.OS !== 'web') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return { kind: 'error', reason: 'permission_denied' };
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit,
      quality,
    });
    if (result.canceled) return { kind: 'canceled' };
    const selected = (result.assets ?? []).slice(0, selectionLimit);
    const prepared: ImagePicker.ImagePickerAsset[] = [];
    for (const asset of selected) {
      prepared.push(
        isSupportedImageAsset(asset)
          ? await resizeNativeAssetIfNeeded(asset, maxSide, quality)
          : asset,
      );
    }
    const { accepted, rejected } = filterPickedImages(prepared, maxBytes);
    return { kind: 'selected', accepted, rejected };
  } catch {
    return { kind: 'error', reason: 'picker_failed' };
  }
}

export function createNativeFormDataFile(uri: string, name: string, type: string) {
  return {
    uri,
    name,
    type,
    bytes: () => new ExpoFile(uri).bytes(),
  };
}

export function appendImageToFormData(
  form: FormData,
  fieldName: string,
  asset: ImagePicker.ImagePickerAsset,
  fallbackName: string,
): FormData {
  const name = asset.fileName ?? fallbackName;
  if (Platform.OS === 'web' && asset.file) {
    form.append(fieldName, asset.file, name);
  } else {
    form.append(
      fieldName,
      createNativeFormDataFile(asset.uri, name, inferImageMimeType(asset)) as unknown as Blob,
    );
  }
  return form;
}

export function createImageFormData(
  asset: ImagePicker.ImagePickerAsset,
  fallbackName: string,
  fieldName = 'file',
): FormData {
  return appendImageToFormData(new FormData(), fieldName, asset, fallbackName);
}
