import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { LanguageProvider, type Language } from '@/i18n/Language';
import { LeaguePictureEditor, type LeaguePictureDraft } from '../components/LeaguePictureEditor';
import { pickLeaguePicture } from '../components/leaguePicture';

jest.mock('../components/leaguePicture', () => ({ pickLeaguePicture: jest.fn() }));
jest.mock('../components/LeagueAvatar', () => ({ LeagueAvatar: () => null }));

function PictureField({ language = 'en' }: Readonly<{ language?: Language }>) {
  const [draft, setDraft] = useState<LeaguePictureDraft>();
  return (
    <LanguageProvider language={language}>
      <LeaguePictureEditor
        accountId={1}
        name="Early birds"
        draft={draft}
        onChange={setDraft}
        onBusy={() => {}}
      />
    </LanguageProvider>
  );
}

afterEach(() => jest.clearAllMocks());

test('selection and removal stage a picture without format-list copy or separate save actions', async () => {
  jest
    .mocked(pickLeaguePicture)
    .mockResolvedValue({ asset: { uri: 'file:///picture.png', width: 64, height: 64 } });
  render(<PictureField />);
  expect(screen.queryByText(/JPEG, PNG or WebP/i)).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Choose league picture' }));
  expect(pickLeaguePicture).toHaveBeenCalledWith('en');
  expect(await screen.findByRole('button', { name: 'Replace league picture' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Save picture' })).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'Remove league picture' }));
  expect(screen.getByRole('button', { name: 'Choose league picture' })).toBeTruthy();
});

test('passes active language to the picker and surfaces returned errors', async () => {
  jest
    .mocked(pickLeaguePicture)
    .mockResolvedValueOnce({ error: 'Elige una imagen de menos de 5 MB.' });
  render(<PictureField language="es" />);
  fireEvent.press(screen.getByRole('button', { name: 'Elegir imagen de la liga' }));
  expect(pickLeaguePicture).toHaveBeenCalledWith('es');
  expect(await screen.findByText('Elige una imagen de menos de 5 MB.')).toBeTruthy();
});
