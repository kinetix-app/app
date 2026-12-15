import type * as ImagePicker from 'expo-image-picker';
import { getMaxImageUploadMb } from '@/config/environment';
import { getTranslation } from '@/i18n/catalog';
import type { Language } from '@/i18n/Language';
import { createImageFormData, mapSingleImageResult, pickSingleImage } from '@/services/imagePicker';

export async function pickRoutinePicture(
  language: Language = 'en',
): Promise<{ asset: ImagePicker.ImagePickerAsset } | { error: string } | null> {
  const t = getTranslation(language);
  const result = await pickSingleImage({ quality: 0.9 });
  return mapSingleImageResult(result, {
    permission_denied: t('training.allowPhotoAccessInSettingsToChoose_e96f35'),
    too_large: t('training.chooseACoverSmallerThanLimit', { maxMb: getMaxImageUploadMb() }),
    unsupported_type: t('training.chooseASupportedCoverImage'),
    picker_failed: t('training.couldNotOpenYourPhotosTryAgain_1be001'),
  });
}

export function routinePictureForm(asset: ImagePicker.ImagePickerAsset) {
  return createImageFormData(asset, 'routine.jpg');
}
