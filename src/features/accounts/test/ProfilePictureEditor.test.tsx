import React, { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import { LanguageProvider, type Language } from '@/i18n/Language';
import { ProfilePictureEditor, type ProfilePictureDraft } from '../components/ProfilePictureEditor';
import { removeProfilePicture, uploadProfilePicture } from '../api';
import { completeAccount } from './fixtures';

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('../api', () => ({ uploadProfilePicture: jest.fn(), removeProfilePicture: jest.fn() }));
const onDraftChange = jest.fn();
const onBusy = jest.fn();
const asset = {
  uri: 'file:///photo.jpg',
  width: 200,
  height: 200,
  mimeType: 'image/jpeg',
  fileSize: 2000,
};
function show(language: Language = 'en', compact = false) {
  function Wrapper() {
    const [draft, setDraft] = useState<ProfilePictureDraft>({ kind: 'keep' });
    return (
      <ProfilePictureEditor
        account={completeAccount}
        compact={compact}
        draft={draft}
        onDraftChange={(value) => {
          onDraftChange(value);
          setDraft(value);
        }}
        onBusy={onBusy}
      />
    );
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LanguageProvider language={language}>
        <Wrapper />
      </LanguageProvider>
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  jest.clearAllMocks();
  jest
    .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
    .mockResolvedValue({ granted: true } as ImagePicker.MediaLibraryPermissionResponse);
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValue({ canceled: false, assets: [asset] });
});

test('Spanish compact editor rejects unsupported photos and stages a valid replacement', async () => {
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ ...asset, mimeType: 'image/svg+xml' }],
  });
  show('es', true);
  fireEvent.press(screen.getByLabelText('Elegir foto'));
  expect(await screen.findByText('Elige una imagen compatible.')).toBeTruthy();
  expect(onDraftChange).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('Elegir foto'));
  expect(await screen.findByText('Nueva foto · Guarda para aplicar')).toBeTruthy();
  expect(screen.getByLabelText('Cambiar foto')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Eliminar foto'));
  expect(screen.getByText('Foto eliminada · Guarda para aplicar')).toBeTruthy();
  expect(uploadProfilePicture).not.toHaveBeenCalled();
});

test('selection previews and removal stay local without format-list copy or upload controls', async () => {
  show();
  expect(screen.queryByText(/JPEG, PNG or WebP/i)).toBeNull();
  fireEvent.press(screen.getByLabelText('Choose picture'));
  await screen.findByText('Picture ready · saved when you confirm');
  expect(screen.getByLabelText('Profile picture').props.source.uri).toBe(asset.uri);
  expect(screen.queryByText('Upload picture')).toBeNull();
  expect(uploadProfilePicture).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('Remove picture'));
  expect(screen.queryByLabelText('Profile picture')).toBeNull();
  expect(removeProfilePicture).not.toHaveBeenCalled();
  expect(onDraftChange).toHaveBeenLastCalledWith({ kind: 'remove' });
});

test('permission denial, cancellation and oversized files never upload', async () => {
  jest
    .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
    .mockResolvedValueOnce({ granted: false } as ImagePicker.MediaLibraryPermissionResponse);
  show();
  fireEvent.press(screen.getByLabelText('Choose picture'));
  await screen.findByText(
    'Photo access is needed to choose a picture. Allow access in Settings, then try again.',
  );
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValueOnce({ canceled: true, assets: null });
  fireEvent.press(screen.getByLabelText('Choose picture'));
  await waitFor(() => expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1));
  await screen.findByLabelText('Choose picture');
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValueOnce({ canceled: false, assets: [{ ...asset, fileSize: 6000000 }] });
  fireEvent.press(screen.getByLabelText('Choose picture'));
  await screen.findByText('Choose an image smaller than 5 MB.');
  expect(uploadProfilePicture).not.toHaveBeenCalled();
  expect(removeProfilePicture).not.toHaveBeenCalled();
});
