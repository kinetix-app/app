import React from 'react';
import { LanguageProvider, useTranslation } from '@/i18n/Language';
import { Text, View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ProfileEditor } from '../components/ProfileEditor';
import { ActivityEditor } from '../components/ActivityEditor';
import * as ImagePicker from 'expo-image-picker';
import { removeProfilePicture, uploadProfilePicture, updateProfile } from '../api';
import { completeAccount, incompleteAccount } from './fixtures';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('../api', () => ({
  updateProfile: jest.fn(),
  uploadProfilePicture: jest.fn(),
  removeProfilePicture: jest.fn(),
}));
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(View.prototype, 'measureInWindow').mockImplementation((measure) => {
    if (typeof measure === 'function') measure(16, 160, 358, 64);
  });
});

function pickOption(prefix: string, optionLabel: string) {
  fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${prefix}: `) }));
  fireEvent.press(screen.getByRole('button', { name: optionLabel }));
}

test('activity editor updates only the activity category', async () => {
  const onSaved = jest.fn();
  jest.mocked(updateProfile).mockResolvedValueOnce(completeAccount);
  render(<ActivityEditor account={completeAccount} onSaved={onSaved} onCancel={jest.fn()} />);
  expect(screen.getByRole('radio', { name: /^Moderate\b/ }).props.accessibilityState.checked).toBe(
    true,
  );
  fireEvent.press(screen.getByRole('radio', { name: /^Light\b/ }));
  fireEvent.press(screen.getByText('Save activity'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(completeAccount));
  expect(updateProfile).toHaveBeenCalledWith(expect.anything(), { activity_level: 'light' });
});

function show(
  account = completeAccount,
  onSaved = jest.fn(),
  onCancel?: () => void,
  mode: 'onboarding' | 'edit' = 'onboarding',
) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ProfileEditor account={account} onSaved={onSaved} onCancel={onCancel} mode={mode} />
    </QueryClientProvider>,
  );
  return onSaved;
}

function next() {
  fireEvent.press(screen.getByText('Continue'));
}

function review() {
  next();
  next();
  next();
}

test('activity step requires a category and saves it with the profile', async () => {
  jest.mocked(updateProfile).mockResolvedValueOnce(completeAccount);
  show({ ...completeAccount, profile: { ...completeAccount.profile, activity_level: null } });
  next();
  next();
  expect(screen.getByText('Step 3 of 4 · Usual activity')).toBeTruthy();
  next();
  expect(screen.getByText('Choose your usual activity level.')).toBeTruthy();
  fireEvent.press(screen.getByRole('radio', { name: /^Moderate\b/ }));
  next();
  expect(screen.getByText('Step 4 of 4 · Confirmation')).toBeTruthy();
  fireEvent.press(screen.getByText('Save profile'));
  await waitFor(() =>
    expect(updateProfile).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ activity_level: 'moderate' }),
    ),
  );
});

test('step validation requires explicit units and header back retains values without bottom previous button', async () => {
  show(incompleteAccount);
  expect(screen.queryByRole('button', { name: 'Previous' })).toBeNull();
  next();
  expect(screen.getByText('Enter your name.')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Name'), 'Updated name');
  next();
  expect(screen.queryByLabelText('Name')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Previous' })).toBeNull();
  expect(screen.getByLabelText('Back')).toBeTruthy();
  next();
  expect(screen.getByText('Enter an age from 1 to 120.')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Age (years)'), '25');
  next();
  expect(screen.getByText('Choose Metric or Imperial.')).toBeTruthy();
  pickOption('Measurement system', 'Metric');
  fireEvent.changeText(screen.getByLabelText('Weight'), '70');
  fireEvent.changeText(screen.getByLabelText('Height (cm)'), '170');
  pickOption('Sex', 'Female');
  next();
  fireEvent.press(screen.getByRole('radio', { name: /^Moderate\b/ }));
  next();
  expect(screen.getByText('Confirmation')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Previous' })).toBeNull();
  fireEvent.press(screen.getByLabelText('Back'));
  fireEvent.press(screen.getByLabelText('Back'));
  expect(screen.getByLabelText('Age (years)').props.value).toBe('25');
  fireEvent.press(screen.getByLabelText('Back'));
  expect(screen.getByLabelText('Name').props.value).toBe('Updated name');
  expect(updateProfile).not.toHaveBeenCalled();
});

test('failed save retains entries and retry omits picture field', async () => {
  jest
    .mocked(updateProfile)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(completeAccount);
  const onSaved = show();
  fireEvent.changeText(screen.getByLabelText('Name'), 'Updated name');
  next();
  pickOption('Measurement system', 'Imperial');
  fireEvent.changeText(screen.getByLabelText('Weight'), '100');
  next();
  next();
  fireEvent.press(screen.getByText('Save profile'));
  await screen.findByText(
    'Could not save your profile. Your details and picture choice are kept. Try again.',
  );
  const patch = jest.mocked(updateProfile).mock.calls[0][1];
  expect(patch).toMatchObject({
    display_name: 'Updated name',
    weight_kg: '45.359237',
    measurement_system: 'imperial',
  });
  expect(patch).not.toHaveProperty('picture_url');
  fireEvent.press(screen.getByText('Save profile'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(completeAccount));
});

test('pending profile save prevents duplicates and preserves persisted precision', async () => {
  let resolve: (account: typeof completeAccount) => void = () => {};
  jest.mocked(updateProfile).mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const onSaved = show({
    ...completeAccount,
    profile: { ...completeAccount.profile, weight_kg: '45.359237', measurement_system: 'imperial' },
  });
  review();
  fireEvent.press(screen.getByText('Save profile'));
  await screen.findByText('Saving…');
  fireEvent.press(screen.getByText('Saving…'));
  expect(updateProfile).toHaveBeenCalledTimes(1);
  expect(jest.mocked(updateProfile).mock.calls[0][1]).toMatchObject({ weight_kg: '45.359237' });
  await act(async () => resolve(completeAccount));
  expect(onSaved).toHaveBeenCalledTimes(1);
});

test('measurement system converts displayed height and weight to two decimals', () => {
  show();
  next();
  pickOption('Measurement system', 'Imperial');
  expect(screen.getByLabelText('Weight').props.value).toBe('154.32');
  expect(screen.getByLabelText('Height (feet)').props.value).toBe('5');
  expect(screen.getByLabelText('Height (inches)').props.value).toBe('6.93');
  pickOption('Measurement system', 'Metric');
  expect(screen.getByLabelText('Weight').props.value).toBe('70.00');
  expect(screen.getByLabelText('Height (cm)').props.value).toBe('170.00');
});

test('switching systems without editing preserves canonical height and weight precision', async () => {
  jest.mocked(updateProfile).mockResolvedValue(completeAccount);
  show({
    ...completeAccount,
    profile: { ...completeAccount.profile, height_cm: '182.87', weight_kg: '70.123456' },
  });
  next();
  pickOption('Measurement system', 'Imperial');
  expect(screen.getByLabelText('Height (feet)').props.value).toBe('6');
  expect(screen.getByLabelText('Height (inches)').props.value).toBe('0.00');
  pickOption('Measurement system', 'Metric');
  expect(screen.getByLabelText('Height (cm)').props.value).toBe('182.87');
  next();
  next();
  fireEvent.press(screen.getByText('Save profile'));
  await waitFor(() => expect(updateProfile).toHaveBeenCalled());
  expect(jest.mocked(updateProfile).mock.calls[0][1]).toMatchObject({
    height_cm: '182.87',
    weight_kg: '70.123456',
    measurement_system: 'metric',
  });
});

test('choosing a first system for an existing incomplete profile converts its saved mass', () => {
  show({ ...completeAccount, profile: { ...completeAccount.profile, measurement_system: null } });
  next();
  pickOption('Measurement system', 'Imperial');
  expect(screen.getByLabelText('Weight').props.value).toBe('154.32');
  expect(screen.getByLabelText('Height (inches)').props.value).toBe('6.93');
});

test('photo stays local until confirmation; upload failure retains preview and successful upload is not repeated after profile failure', async () => {
  jest
    .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
    .mockResolvedValue({ granted: true } as ImagePicker.MediaLibraryPermissionResponse);
  const asset = {
    uri: 'file:///selected.jpg',
    width: 200,
    height: 200,
    mimeType: 'image/jpeg',
    fileSize: 1000,
  };
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValue({ canceled: false, assets: [asset] });
  jest
    .mocked(uploadProfilePicture)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(completeAccount);
  jest
    .mocked(updateProfile)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(completeAccount);
  const onSaved = show();
  expect(screen.queryByText('Sign out')).toBeNull();
  fireEvent.press(screen.getByLabelText('Choose picture'));
  await screen.findByText('Picture ready · saved when you confirm');
  expect(uploadProfilePicture).not.toHaveBeenCalled();
  review();
  expect(screen.getByLabelText('Profile picture').props.source.uri).toBe(asset.uri);
  fireEvent.press(screen.getByText('Save profile'));
  await screen.findByText(
    'Could not save your profile. Your details and picture choice are kept. Try again.',
  );
  expect(updateProfile).not.toHaveBeenCalled();
  expect(onSaved).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Save profile'));
  await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1));
  await screen.findByText(
    'Could not save your profile. Your details and picture choice are kept. Try again.',
  );
  fireEvent.press(screen.getByText('Save profile'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(completeAccount));
  expect(uploadProfilePicture).toHaveBeenCalledTimes(2);
  expect(removeProfilePicture).not.toHaveBeenCalled();
});

test('photo deletion is staged locally until the final confirmation', async () => {
  jest.mocked(removeProfilePicture).mockResolvedValue(completeAccount);
  jest.mocked(updateProfile).mockResolvedValue(completeAccount);
  show({
    ...completeAccount,
    profile: { ...completeAccount.profile, picture_url: 'https://example.test/photo.jpg' },
  });
  fireEvent.press(screen.getByLabelText('Remove picture'));
  expect(removeProfilePicture).not.toHaveBeenCalled();
  review();
  expect(screen.queryByLabelText('Profile picture')).toBeNull();
  fireEvent.press(screen.getByText('Save profile'));
  await waitFor(() => expect(updateProfile).toHaveBeenCalled());
  expect(removeProfilePicture).toHaveBeenCalledTimes(1);
});

test('cancel discards a selected picture without server mutations', async () => {
  jest
    .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
    .mockResolvedValue({ granted: true } as ImagePicker.MediaLibraryPermissionResponse);
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///local.jpg', width: 100, height: 100, mimeType: 'image/jpeg' }],
  });
  const onCancel = jest.fn();
  show(completeAccount, jest.fn(), onCancel);
  fireEvent.press(screen.getByLabelText('Choose picture'));
  await screen.findByText('Picture ready · saved when you confirm');
  fireEvent.press(screen.getByText('Cancel'));
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(uploadProfilePicture).not.toHaveBeenCalled();
  expect(removeProfilePicture).not.toHaveBeenCalled();
  expect(updateProfile).not.toHaveBeenCalled();
});

test('editing presents profile fields without weekly activity and saves directly without onboarding steps', async () => {
  jest.mocked(updateProfile).mockResolvedValue(completeAccount);
  const onSaved = show(completeAccount, jest.fn(), jest.fn(), 'edit');
  expect(screen.queryByText('Continue')).toBeNull();
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.queryByRole('radiogroup', { name: 'Usual activity' })).toBeNull();
  expect(screen.getByLabelText('Age (years)').props.value).toBe('25');
  expect(screen.getByLabelText('Weight').props.value).toBe('70.00');
  expect(screen.getByRole('button', { name: 'Measurement system: Metric' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Sex: Female' })).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Name'), 'Updated name');
  fireEvent.changeText(screen.getByLabelText('Age (years)'), '');
  fireEvent.press(screen.getByRole('button', { name: 'Save profile' }));
  await screen.findByText('Enter an age from 1 to 120.');
  expect(updateProfile).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Age (years)'), '26');
  fireEvent.press(screen.getByRole('button', { name: 'Save profile' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(completeAccount));
  const patch = jest.mocked(updateProfile).mock.calls[0][1];
  expect(patch).toMatchObject({
    display_name: 'Updated name',
    age: 26,
    weight_kg: '70.000000',
  });
  expect(patch).not.toHaveProperty('activity_level');
});

test.each(['onboarding', 'edit'] as const)(
  'selects and persists a language in %s',
  async (mode) => {
    jest.mocked(updateProfile).mockResolvedValueOnce({
      ...completeAccount,
      profile: { ...completeAccount.profile, language: 'es' },
    });
    const onSaved = show(completeAccount, jest.fn(), jest.fn(), mode);
    expect(screen.getByRole('button', { name: 'Language: English' })).toBeTruthy();
    pickOption('Language', 'Español');
    expect(screen.getByRole('button', { name: 'Language: Español' })).toBeTruthy();
    if (mode === 'onboarding') {
      review();
      fireEvent.press(screen.getByText('Save profile'));
    } else {
      fireEvent.press(screen.getByRole('button', { name: 'Save profile' }));
    }
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(updateProfile).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ language: 'es' }),
    );
  },
);

test('renders profile editing labels in the saved Spanish language', () => {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { gcTime: 0 }, mutations: { gcTime: 0 } } })
      }
    >
      <LanguageProvider language="es">
        <ProfileEditor account={completeAccount} onSaved={jest.fn()} mode="edit" />
      </LanguageProvider>
    </QueryClientProvider>,
  );
  expect(screen.getByText('Editar perfil')).toBeTruthy();
  expect(
    screen.queryByText(
      'No se pudo guardar tu perfil. Conservamos tus datos y la foto elegida. Inténtalo de nuevo.',
    ),
  ).toBeNull();
  expect(screen.getByRole('button', { name: 'Idioma: English' })).toBeTruthy();
  expect(screen.getByLabelText('Nombre')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Guardar perfil' })).toBeTruthy();
});

test('failed language save retains the draft and retries explicitly', async () => {
  jest
    .mocked(updateProfile)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({
      ...completeAccount,
      profile: { ...completeAccount.profile, language: 'es' },
    });
  const onSaved = show(completeAccount, jest.fn(), jest.fn(), 'edit');
  pickOption('Language', 'Español');
  fireEvent.press(screen.getByRole('button', { name: 'Save profile' }));
  await screen.findByText(
    'Could not save your profile. Your details and picture choice are kept. Try again.',
  );
  expect(onSaved).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Language: Español' })).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Save profile' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalled());
  expect(updateProfile).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.objectContaining({ language: 'es' }),
  );
});

test('previews language immediately, keeps it after a failed save, and restores it on cancel', async () => {
  jest.mocked(updateProfile).mockRejectedValueOnce(new Error('offline'));
  function Preview() {
    const [editing, setEditing] = React.useState(true);
    return (
      <LanguageProvider language="en">
        <PreviewLabel />
        {editing ? (
          <ProfileEditor
            account={completeAccount}
            onSaved={jest.fn()}
            onCancel={() => setEditing(false)}
            mode="edit"
          />
        ) : null}
      </LanguageProvider>
    );
  }
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Preview />
    </QueryClientProvider>,
  );
  expect(screen.getByText('Main navigation')).toBeTruthy();
  pickOption('Language', 'Español');
  expect(screen.getByText('Navegación principal')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Guardar perfil' })).toBeTruthy();
  expect(updateProfile).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Guardar perfil' }));
  await screen.findByText(
    'No se pudo guardar tu perfil. Conservamos tus datos y la foto elegida. Inténtalo de nuevo.',
  );
  expect(screen.getByText('Navegación principal')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Volver al perfil' }));
  expect(screen.getByText('Main navigation')).toBeTruthy();
});

function PreviewLabel() {
  const t = useTranslation();
  return <Text>{t('navigation.main')}</Text>;
}

test('keeps the previewed language after a successful save', async () => {
  jest.mocked(updateProfile).mockReset();
  const saved = {
    ...completeAccount,
    profile: { ...completeAccount.profile, language: 'es' as const },
  };
  jest.mocked(updateProfile).mockResolvedValueOnce(saved);
  function Preview() {
    const [account, setAccount] = React.useState(completeAccount);
    const [editing, setEditing] = React.useState(true);
    return (
      <LanguageProvider language={account.profile.language ?? 'en'}>
        <PreviewLabel />
        {editing ? (
          <ProfileEditor
            account={account}
            onSaved={(next) => {
              setAccount(next);
              setEditing(false);
            }}
            mode="edit"
          />
        ) : null}
      </LanguageProvider>
    );
  }
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <Preview />
    </QueryClientProvider>,
  );
  pickOption('Language', 'Español');
  fireEvent.press(screen.getByRole('button', { name: 'Guardar perfil' }));
  await waitFor(() => expect(updateProfile).toHaveBeenCalled(), { timeout: 10000 });
  await waitFor(
    () => expect(screen.queryByRole('button', { name: 'Idioma: Español' })).toBeNull(),
    {
      timeout: 10000,
    },
  );
  expect(screen.getByText('Navegación principal')).toBeTruthy();
  expect(updateProfile).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ language: 'es' }),
  );
}, 20000);
