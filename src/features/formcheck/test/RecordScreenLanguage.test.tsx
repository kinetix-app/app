import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { LanguageProvider } from '@/i18n/Language';
import { RecordScreen } from '../components/RecordScreen';
import { formCheckProfiles, profileById } from '../profiles';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('expo-camera', () => ({ CameraView: jest.requireActual('react-native').View }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));

function renderIn(language: 'es' | 'en', profileId: string) {
  render(
    <LanguageProvider language={language}>
      <RecordScreen
        profile={profileById(profileId)!}
        exerciseName="Diamond Push up"
        setNumber={1}
        onCancel={jest.fn()}
        onFinish={jest.fn()}
      />
    </LanguageProvider>,
  );
}

test('a variant shows its family camera hint in Spanish', () => {
  renderIn('es', 'diamond-push-up');
  expect(screen.getByText(/Coloca el teléfono en el suelo a 2 m de lado/)).toBeTruthy();
});

test('a family profile keeps its own camera hint in Spanish', () => {
  renderIn('es', 'back-squat');
  expect(screen.getByText(/a la altura de la cadera/)).toBeTruthy();
});

test('a variant shows the English camera hint in English', () => {
  renderIn('en', 'diamond-push-up');
  expect(screen.getByText(profileById('diamond-push-up')!.camera.hint)).toBeTruthy();
});

test('a new exercise without a hard-coded hint uses its spec camera text in Spanish', () => {
  renderIn('es', 'triceps-dip');
  expect(screen.getByText(/a la altura del banco/)).toBeTruthy();
});

test.each(formCheckProfiles.map((profile) => [profile.id]))(
  '%s shows every checklist chip in Spanish',
  (profileId) => {
    renderIn('es', profileId);
    for (const item of profileById(profileId)!.camera.checklist) {
      expect(screen.queryByText(item)).toBeNull();
    }
  },
);
