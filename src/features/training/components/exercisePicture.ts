import type * as ImagePicker from 'expo-image-picker';
import { getMaxImageUploadMb } from '@/config/environment';
import { getTranslation } from '@/i18n/catalog';
import type { Language } from '@/i18n/Language';
import {
  appendImageToFormData,
  mapSingleImageResult,
  pickSingleImage,
} from '@/services/imagePicker';

export async function pickExercisePicture(
  language: Language = 'en',
): Promise<{ asset: ImagePicker.ImagePickerAsset } | { error: string } | null> {
  const t = getTranslation(language);
  const result = await pickSingleImage({ quality: 0.9 });
  return mapSingleImageResult(result, {
    permission_denied: t('training.allowExercisePhotoAccess'),
    too_large: t('training.exercisePhotoTooLarge', { maxMb: getMaxImageUploadMb() }),
    unsupported_type: t('training.exercisePhotoUnsupported'),
    picker_failed: t('training.exercisePhotoFailed'),
  });
}

export function customExerciseForm(
  content: Record<string, unknown>,
  asset?: ImagePicker.ImagePickerAsset | null,
) {
  const form = new FormData();
  form.append('content', JSON.stringify(content));
  if (asset) {
    appendImageToFormData(form, 'file', asset, 'exercise.jpg');
  }
  return form;
}
