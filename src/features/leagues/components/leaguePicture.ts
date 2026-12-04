import { Platform } from 'react-native';
import type * as ImagePicker from 'expo-image-picker';
import { getMaxImageUploadMb } from '@/config/environment';
import { getTranslation } from '@/i18n/catalog';
import type { Language } from '@/i18n/Language';
import { createImageFormData, mapSingleImageResult, pickSingleImage } from '@/services/imagePicker';

export async function pickLeaguePicture(
  language: Language = 'en',
): Promise<{ asset: ImagePicker.ImagePickerAsset } | { error: string } | null> {
  const t = getTranslation(language);
  const result = await pickSingleImage({
    allowsEditing: Platform.OS !== 'web',
    aspect: [1, 1],
    quality: 0.9,
  });
  return mapSingleImageResult(result, {
    permission_denied: t('socialAdditional.leaguePicturePermissionDenied'),
    too_large: t('socialAdditional.leaguePictureTooLarge', { maxMb: getMaxImageUploadMb() }),
    unsupported_type: t('socialAdditional.leaguePictureUnsupported'),
    picker_failed: t('socialAdditional.couldNotOpenYourPhotosTry_1be001'),
  });
}

export function leaguePictureForm(asset: ImagePicker.ImagePickerAsset) {
  return createImageFormData(asset, 'league.jpg');
}

export function leagueConfigurationForm(data: object, asset?: ImagePicker.ImagePickerAsset) {
  const form = asset ? leaguePictureForm(asset) : new FormData();
  form.append('data', JSON.stringify(data));
  return form;
}
