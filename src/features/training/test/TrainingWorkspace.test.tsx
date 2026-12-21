import React from 'react';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { TrainingWorkspace as Workspace } from '../components/TrainingWorkspace';
import { PrivateQueryProvider } from '@/providers/PrivateQueryProvider';
import { Button } from '../components/ui';
import { SessionProvider, useSession } from '../components/SessionProvider';
import { SessionHost } from '../components/SessionHost';
import { LanguageProvider, type Language } from '@/i18n/Language';
import { ToastProvider } from '@/components/Toast';

import { trainingApi } from '../api';
import { jamsApi } from '@/features/jams/api';
import { ApiError } from '@/services/apiClient';
import { exampleExercise, exampleRoutine } from './fixtures';

async function selectActivityFilter(activity: 'All' | 'Gym' | 'Cardio') {
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  fireEvent.press(await screen.findByRole('button', { name: activity }));
  fireEvent.press(screen.getByLabelText('Save filters'));
}

function TrainingWorkspace(props: {
  accountId: number;
  onSignOut: () => void;
  language?: Language;
}) {
  return (
    <LanguageProvider language={props.language ?? 'en'}>
      <ToastProvider>
        <PrivateQueryProvider key={props.accountId}>
          <SessionProvider {...props}>
            <TrainingContent accountId={props.accountId} />
          </SessionProvider>
        </PrivateQueryProvider>
      </ToastProvider>
    </LanguageProvider>
  );
}

function TrainingContent({ accountId }: { accountId: number }) {
  const [editing, setEditing] = React.useState(false);
  return (
    <SessionHost hideMinimized={editing}>
      <Workspace accountId={accountId} onEditingChange={setEditing} />
      <BlankWorkoutAction />
    </SessionHost>
  );
}

async function openRoutineActions(name = 'Push') {
  fireEvent.press(await screen.findByLabelText(`Routine actions for ${name}`));
  await screen.findByLabelText(`Train ${name}`);
}
async function startRoutine(name = 'Push') {
  await openRoutineActions(name);
  fireEvent.press(screen.getByLabelText(`Train ${name}`));
}
function closeRoutineActions() {
  fireEvent.press(screen.getByLabelText('Close routine actions'));
}

function pullDownWorkout() {
  fireEvent(screen.getByTestId('workout-pull-handle'), 'responderGrant', {
    nativeEvent: { pageY: 10 },
  });
  fireEvent(screen.getByTestId('workout-pull-handle'), 'responderRelease', {
    nativeEvent: { pageY: 100 },
  });
}

// The Home bottom bar owns blank-workout start outside the workspace.
function BlankWorkoutAction() {
  const session = useSession();
  return (
    <Button
      title="Start workout"
      disabled={!session.ready || session.storageError || Boolean(session.draft)}
      onPress={() => session.start()}
    />
  );
}

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
}));
jest.mock(
  '@react-native-async-storage/async-storage',
  () => ({
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
  }),
  { virtual: true },
);

jest.mock('expo-crypto', () => {
  let sequence = 0;
  return { randomUUID: () => `3e17c183-38a9-4b5c-b953-${String(++sequence).padStart(12, '0')}` };
});

jest.mock('react-native-draggable-flatlist', () => {
  const { FlatList } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: ({
      renderItem,
      ...props
    }: import('react-native-draggable-flatlist').DraggableFlatListProps<unknown>) => (
      <FlatList
        {...props}
        renderItem={({ item, index }: { item: unknown; index: number }) =>
          renderItem({
            item,
            getIndex: () => index,
            drag: jest.fn(),
            isActive: false,
          })
        }
      />
    ),
  };
});
jest.mock('expo-video', () => ({
  useVideoPlayer: jest.fn(),
  VideoView: jest.requireActual('react-native').View,
}));
jest.mock('expo-network', () => ({
  useNetworkState: () => ({ isConnected: true, isInternetReachable: true }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const mod = jest.requireActual<{ default?: typeof import('react-native').Modal }>(
    'react-native/Libraries/Modal/Modal',
  );
  const ActualModal = mod.default ?? (mod as unknown as typeof import('react-native').Modal);
  function MockModal(props: React.ComponentProps<typeof ActualModal>) {
    const prevVisibleRef = ReactActual.useRef(Boolean(props.visible));
    ReactActual.useEffect(() => {
      if (prevVisibleRef.current && !props.visible) {
        props.onDismiss?.();
      }
      prevVisibleRef.current = Boolean(props.visible);
    }, [props]);
    if (props.visible === false) return null;
    return ReactActual.createElement(ActualModal, props);
  }
  return { __esModule: true, default: MockModal };
});
jest.mock('../api', () => ({
  trainingApi: {
    complete: jest.fn(),
    draft: jest.fn(),
    saveDraft: jest.fn(),
    finishDraft: jest.fn(),
    discardDraft: jest.fn(),
    sessions: jest.fn(),
    session: jest.fn(),
    routines: jest.fn(),
    routine: jest.fn(),
    exercises: jest.fn(),
    bookmarkExercise: jest.fn(),
    unbookmarkExercise: jest.fn(),
    exercise: jest.fn(),
    lastConfiguration: jest.fn(),
    bodyParts: jest.fn(),
    save: jest.fn(),
    create: jest.fn(),
    removeRoutine: jest.fn(),
    uploadPicture: jest.fn(),
    removePicture: jest.fn(),
    picture: jest.fn(),
  },
}));

jest.mock('@/features/jams/api', () => ({
  ...jest.requireActual('@/features/jams/api'),
  jamLinkUrl: (token: string) => `kinetix://jam/${token}`,
  jamsApi: {
    list: jest.fn(),
    detail: jest.fn(),
    create: jest.fn(),
    link: jest.fn(),
    end: jest.fn(),
    workout: jest.fn(),
    preview: jest.fn(),
    join: jest.fn(),
  },
}));

function collapseExercise() {
  const expanded = screen
    .getAllByLabelText(/^Edit sets for /)
    .find((button) => button.props.accessibilityState.expanded);
  if (!expanded) throw new Error('No exercise is expanded.');
  fireEvent.press(expanded);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(trainingApi.draft).mockResolvedValue(null);
  jest.mocked(trainingApi.saveDraft).mockImplementation(async (id, snapshot) => ({
    ...snapshot,
    client_session_id: id,
    state: 'draft',
  }));
  jest.mocked(trainingApi.discardDraft).mockResolvedValue();
  jest.mocked(trainingApi.lastConfiguration).mockResolvedValue({ exercise_id: 1, sets: [] });
  jest.mocked(trainingApi.routines).mockResolvedValue({
    items: [{ ...exampleRoutine }],
    limit: 20,
    offset: 0,
  });
  jest.mocked(trainingApi.routine).mockResolvedValue(exampleRoutine);
  jest
    .mocked(trainingApi.exercises)
    .mockResolvedValue({ items: [exampleExercise], limit: 20, offset: 0 });
  jest
    .mocked(trainingApi.bookmarkExercise)
    .mockImplementation(async (id) => ({ exercise_id: id, bookmarked: true }));
  jest
    .mocked(trainingApi.unbookmarkExercise)
    .mockImplementation(async (id) => ({ exercise_id: id, bookmarked: false }));
  jest.mocked(trainingApi.exercise).mockResolvedValue(exampleExercise);
  jest.mocked(trainingApi.bodyParts).mockResolvedValue({ items: ['CHEST', 'UPPER ARMS'] });
  jest.mocked(trainingApi.save).mockResolvedValue(exampleRoutine);
  jest.mocked(trainingApi.create).mockResolvedValue(exampleRoutine);
  jest.mocked(trainingApi.removeRoutine).mockResolvedValue();
});

test('loads and edits saved defaults, retains input on failure, then saves with slot identity', async () => {
  jest
    .mocked(trainingApi.save)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(exampleRoutine);
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  const name = await screen.findByLabelText('Routine name');
  fireEvent.changeText(name, 'Updated push');
  expect(screen.getByText('1 set')).toBeTruthy();
  expect(screen.queryByLabelText('Exercise 1 set 1 kg')).toBeNull();
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  expect(screen.getByLabelText('Exercise 1 set 1 kg').props.value).toBe('80.00');
  expect(screen.getByLabelText('Exercise 1 set 1 reps').props.value).toBe('8');
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 kg'), '82.50');
  collapseExercise();
  await screen.findByText('8 reps · 82.5 kg');
  fireEvent.press(screen.getByText('Save'));
  await screen.findByRole('alert');
  expect(screen.getByLabelText('Routine name').props.value).toBe('Updated push');
  expect(screen.getByText('8 reps · 82.5 kg')).toBeTruthy();
  expect(trainingApi.save).toHaveBeenCalledTimes(1);
  expect(trainingApi.save).toHaveBeenCalledWith(
    {
      name: 'Updated push',
      notes: null,
      exercises: [{ id: 20, exercise_id: 1, sets: [{ reps: 8, weight_kg: '82.50' }] }],
    },
    10,
  );
  fireEvent.press(screen.getByText('Save'));
  await screen.findByText('Routine saved.');
}, 10000);

test('creates a routine by selecting exercises, filtering body-parts and adding valid kg/reps sets', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.changeText(screen.getByLabelText('Routine name'), 'New push');
  fireEvent.press(screen.getByText('Add exercise'));
  await screen.findByLabelText('Select Bench press');
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  fireEvent.press(await screen.findByRole('checkbox', { name: 'CHEST' }));
  fireEvent.press(screen.getByLabelText('Save filters'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenCalledWith(['CHEST'], 0, expect.anything(), ''),
  );
  fireEvent.press(await screen.findByLabelText('Select Bench press'));
  await act(async () => {
    fireEvent.press(screen.getByText('Add exercises (1)'));
  });
  await waitFor(() => expect(screen.queryByLabelText('Close exercise picker')).toBeNull());
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  fireEvent.press(screen.getByLabelText('Add set to exercise 1'));
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 kg'), '80.001');
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 reps'), '8');
  fireEvent.press(screen.getByText('Save'));
  await screen.findByText('Enter valid set values.');
  expect(trainingApi.save).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 kg'), '80');
  collapseExercise();
  await screen.findByLabelText('Routine name');
  fireEvent.press(screen.getByText('Save'));
  await screen.findByText('Routine saved.');
  expect(trainingApi.create).toHaveBeenCalledTimes(1);
  const form = jest.mocked(trainingApi.create).mock.calls[0][0];
  expect(JSON.parse(String(form.get('content')))).toEqual({
    name: 'New push',
    notes: null,
    exercises: [{ exercise_id: 1, sets: [{ reps: 8, weight_kg: '80' }] }],
  });
  expect(form.has('file')).toBe(false);
  expect(trainingApi.save).not.toHaveBeenCalled();
});

test('Spanish exercise picker exposes translated filter and selection actions', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} language="es" />);
  fireEvent.press(await screen.findByLabelText('Nueva rutina'));
  fireEvent.changeText(screen.getByLabelText('Nombre de la rutina'), 'Empuje');
  fireEvent.press(screen.getByText('Añadir ejercicio'));
  expect(await screen.findByLabelText('Seleccionar Bench press')).toBeTruthy();
  fireEvent.press(screen.getByLabelText(/^Filtrar zonas musculares/));
  fireEvent.press(await screen.findByRole('checkbox', { name: 'pecho' }));
  fireEvent.press(screen.getByLabelText('Guardar filtros'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenCalledWith(['CHEST'], 0, expect.anything(), ''),
  );
  fireEvent.press(await screen.findByLabelText('Seleccionar Bench press'));
  expect(screen.getByText('Añadir ejercicios (1)')).toBeTruthy();
});

test('cancel confirms dirty changes and account changes discard private forms and queries', async () => {
  const view = render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  fireEvent.changeText(await screen.findByLabelText('Routine name'), 'Private draft');
  fireEvent.press(screen.getByLabelText('Back to routines'));
  expect(screen.getByText('Discard your unsaved changes?')).toBeTruthy();
  expect(screen.getByTestId('discard-backdrop').props.style.backgroundColor).toBeTruthy();
  fireEvent.press(screen.getByText('Keep editing'));
  expect(screen.getByLabelText('Routine name').props.value).toBe('Private draft');
  jest.mocked(trainingApi.routines).mockResolvedValue({ items: [], limit: 20, offset: 0 });
  view.rerender(<TrainingWorkspace accountId={2} onSignOut={jest.fn()} />);
  await screen.findByText('Build your first routine');
  expect(screen.queryByLabelText('Routine name')).toBeNull();
  expect(screen.queryByText('Push')).toBeNull();
});

test('unmount cancels pending private reads and ignores late results', async () => {
  let finish: (value: Awaited<ReturnType<typeof trainingApi.routines>>) => void = () => {};
  jest.mocked(trainingApi.routines).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const view = render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await waitFor(() => expect(trainingApi.routines).toHaveBeenCalled());
  const signal = jest.mocked(trainingApi.routines).mock.calls[0][1];
  view.unmount();
  expect(signal?.aborted).toBe(true);
  await act(async () => {
    finish({
      items: [{ ...exampleRoutine, name: 'Late private routine' }],
      limit: 20,
      offset: 0,
    });
  });
});

test('body-part chips and debounced name search compose, clear and reset pagination', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  fireEvent.press(await screen.findByRole('checkbox', { name: 'UPPER ARMS' }));
  fireEvent.press(screen.getByLabelText('Save filters'));
  fireEvent.changeText(screen.getByLabelText('Search exercises'), ' Press & fly ');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith(
      ['UPPER ARMS'],
      0,
      expect.anything(),
      'Press & fly',
    ),
  );
  fireEvent.press(screen.getByLabelText('Remove UPPER ARMS filter'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), 'Press & fly'),
  );
  fireEvent.changeText(screen.getByLabelText('Search exercises'), '');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), ''),
  );
});

test('routine cards show images and open on-demand details without losing draft input', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  fireEvent.changeText(await screen.findByLabelText('Routine name'), 'Private draft');
  expect(screen.getByLabelText('Bench press').props.source).toEqual({
    uri: exampleExercise.image_url,
  });
  fireEvent.press(screen.getByLabelText('Details for Bench press'));
  await screen.findByText('Lower, then press.');
  expect(trainingApi.exercise).toHaveBeenCalledWith(1, expect.anything());
  fireEvent.press(screen.getByLabelText('Back'));
  expect(screen.getByLabelText('Routine name').props.value).toBe('Private draft');
});

test('drag completion preserves stable slot identities and edited sets in the saved order', async () => {
  const second = {
    ...exampleRoutine.exercises[0],
    id: 21,
    exercise_order: 2,
    exercise: { ...exampleExercise, id: 2, name: 'Row' },
    default_sets: [],
  };
  jest.mocked(trainingApi.routine).mockResolvedValue({
    ...exampleRoutine,
    exercises: [...exampleRoutine.exercises, second],
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.disabled,
    ).toBe(false),
  );
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  fireEvent.changeText(await screen.findByLabelText('Exercise 1 set 1 kg'), '82.50');
  expect(screen.queryByText('CHEST')).toBeNull();
  collapseExercise();
  await screen.findByLabelText('Routine name');
  expect(screen.queryByText('↑ Up')).toBeNull();
  expect(screen.getByLabelText('Reorder Bench press')).toBeTruthy();
  fireEvent(screen.getByTestId('routine-exercises'), 'dragEnd', {
    from: 0,
    to: 1,
  });
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  expect(screen.getByLabelText('Exercise 2 set 1 kg').props.value).toBe('82.50');
  collapseExercise();
  fireEvent.press(await screen.findByText('Save'));
  await waitFor(() =>
    expect(trainingApi.save).toHaveBeenCalledWith(
      {
        name: 'Push',
        notes: null,
        exercises: [
          { id: 21, exercise_id: 2, sets: [] },
          { id: 20, exercise_id: 1, sets: [{ reps: 8, weight_kg: '82.50' }] },
        ],
      },
      10,
    ),
  );
});

test('empty summary pages are explicit while routines can search by name', async () => {
  jest.mocked(trainingApi.exercises).mockResolvedValue({ items: [], limit: 20, offset: 0 });
  const view = render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.changeText(await screen.findByLabelText('Search routines'), ' Push ');
  await waitFor(() =>
    expect(trainingApi.routines).toHaveBeenLastCalledWith(0, expect.anything(), 'Push'),
  );
  fireEvent.press(screen.getByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  await screen.findByText('No exercises found. Try another name or body part.');
  view.unmount();
});

test('body-part option failure permits browsing and retries from the filter modal', async () => {
  jest.mocked(trainingApi.bodyParts).mockRejectedValue(new Error('unavailable'));
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  await screen.findByLabelText('Select Bench press');
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  await screen.findByRole('alert', {}, { timeout: 4000 });
  jest.mocked(trainingApi.bodyParts).mockResolvedValue({ items: ['CHEST'] });
  fireEvent.press(screen.getByText('Retry'));
  expect(await screen.findByRole('checkbox', { name: 'CHEST' })).toBeTruthy();
});

test('overview summarises varied sets and set editor retains changes across back navigation', async () => {
  jest.mocked(trainingApi.routine).mockResolvedValue({
    ...exampleRoutine,
    exercises: [
      {
        ...exampleRoutine.exercises[0],
        default_sets: [
          {
            ...exampleRoutine.exercises[0].default_sets[0],
            set_number: 1,
            reps: 8,
            weight_kg: '40.00',
          },
          {
            ...exampleRoutine.exercises[0].default_sets[0],
            set_number: 2,
            reps: 12,
            weight_kg: '60.00',
          },
        ],
      },
    ],
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  await screen.findByText('2 sets');
  expect(screen.getByText('8–12 reps · 40–60 kg')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  expect(screen.queryByText('PECTORALIS')).toBeNull();
  expect(screen.queryByText('CHEST')).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 2 kg'), '65');
  collapseExercise();
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.expanded,
    ).toBe(false),
  );
  expect(screen.getByText('8–12 reps · 40–65 kg')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  expect(screen.getByLabelText('Exercise 1 set 2 kg').props.value).toBe('65');
  fireEvent.press(screen.getByLabelText('Actions for exercise 1 set 2'));
  fireEvent.press(screen.getByText('Remove set'));
  collapseExercise();
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.expanded,
    ).toBe(false),
  );
  await screen.findByText('1 set');
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  fireEvent.press(screen.getByLabelText('Actions for Bench press'));
  fireEvent.press(screen.getByText('Remove exercise'));
  expect(screen.queryByLabelText('Edit sets for Bench press')).toBeNull();
});

test('multi-select filters apply only on Save, support cancel, badges and clearing', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  await screen.findByLabelText('Select Bench press');
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  fireEvent.press(await screen.findByRole('checkbox', { name: 'CHEST' }));
  fireEvent.press(screen.getByRole('checkbox', { name: 'UPPER ARMS' }));
  expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), '');
  fireEvent.press(screen.getByLabelText('Save filters'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith(
      ['CHEST', 'UPPER ARMS'],
      0,
      expect.anything(),
      '',
    ),
  );
  expect(screen.getByLabelText('Remove CHEST filter')).toBeTruthy();
  expect(screen.getByLabelText('Clear all body part filters')).toBeTruthy();
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  expect(screen.getByRole('checkbox', { name: 'CHEST' }).props.accessibilityState.checked).toBe(
    true,
  );
  fireEvent.press(screen.getByRole('checkbox', { name: 'CHEST' }));
  fireEvent.press(screen.getByText('Cancel'));
  expect(screen.getByLabelText('Remove CHEST filter')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Remove CHEST filter'));
  expect(screen.queryByLabelText('Clear all body part filters')).toBeNull();
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith(
      ['UPPER ARMS'],
      0,
      expect.anything(),
      '',
    ),
  );
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  fireEvent.press(screen.getByText('Clear'));
  fireEvent.press(screen.getByLabelText('Save filters'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), ''),
  );
});

test('clearing all applied body parts preserves the search and staged exercises', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  fireEvent.press(await screen.findByLabelText('Select Bench press'));
  expect(screen.queryByLabelText('Clear all body part filters')).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Search exercises'), 'press');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), 'press'),
  );
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  fireEvent.press(await screen.findByRole('checkbox', { name: 'CHEST' }));
  fireEvent.press(screen.getByRole('checkbox', { name: 'UPPER ARMS' }));
  expect(screen.getByText('2 selected')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Save filters'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith(
      ['CHEST', 'UPPER ARMS'],
      0,
      expect.anything(),
      'press',
    ),
  );
  fireEvent.press(screen.getByLabelText('Clear all body part filters'));
  expect(screen.queryByLabelText('Remove CHEST filter')).toBeNull();
  expect(screen.queryByLabelText('Remove UPPER ARMS filter')).toBeNull();
  expect(screen.queryByLabelText('Clear all body part filters')).toBeNull();
  expect(screen.getByLabelText('Search exercises').props.value).toBe('press');
  expect(screen.getByText('Add exercises (1)')).toBeTruthy();
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  expect(screen.getByRole('checkbox', { name: 'CHEST' }).props.accessibilityState.checked).toBe(
    false,
  );
  expect(
    screen.getByRole('checkbox', { name: 'UPPER ARMS' }).props.accessibilityState.checked,
  ).toBe(false);
  fireEvent.press(screen.getByRole('checkbox', { name: 'CHEST' }));
  fireEvent.press(screen.getByLabelText('Close body part filters'));
  expect(screen.getByText('All body parts')).toBeTruthy();
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  expect(screen.getByRole('checkbox', { name: 'CHEST' }).props.accessibilityState.checked).toBe(
    false,
  );
});

test('end of list automatically fetches once while pending and stops after a short page', async () => {
  let finish: (value: Awaited<ReturnType<typeof trainingApi.exercises>>) => void = () => {};
  jest.mocked(trainingApi.exercises).mockImplementation((_parts, offset) =>
    offset === 0
      ? Promise.resolve({
          items: [exampleExercise, { ...exampleExercise, id: 2, name: 'Row' }],
          limit: 2,
          offset: 0,
        })
      : new Promise((resolve) => {
          finish = resolve;
        }),
  );
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  await screen.findByLabelText('Select Row');
  fireEvent(screen.getByTestId('exercise-catalogue'), 'endReached');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenCalledWith([], 2, expect.anything(), ''),
  );
  fireEvent(screen.getByTestId('exercise-catalogue'), 'endReached');
  expect(trainingApi.exercises).toHaveBeenCalledTimes(2);
  await act(async () => {
    finish({
      items: [{ ...exampleExercise, id: 3, name: 'Squat' }],
      limit: 2,
      offset: 2,
    });
  });
  await screen.findByLabelText('Select Squat');
  fireEvent(screen.getByTestId('exercise-catalogue'), 'endReached');
  expect(trainingApi.exercises).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('More')).toBeNull();
});

test('failed automatic page fetch retains results and waits for explicit retry', async () => {
  jest
    .mocked(trainingApi.exercises)
    .mockImplementation((_parts, offset) =>
      offset === 0
        ? Promise.resolve({ items: [exampleExercise], limit: 1, offset: 0 })
        : Promise.reject(new Error('offline')),
    );
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  await screen.findByLabelText('Select Bench press');
  fireEvent(screen.getByTestId('exercise-catalogue'), 'endReached');
  await screen.findByText('Retry', {}, { timeout: 4000 });
  expect(screen.getByLabelText('Select Bench press')).toBeTruthy();
  const attempts = jest.mocked(trainingApi.exercises).mock.calls.length;
  fireEvent(screen.getByTestId('exercise-catalogue'), 'endReached');
  expect(trainingApi.exercises).toHaveBeenCalledTimes(attempts);
  jest.mocked(trainingApi.exercises).mockResolvedValue({ items: [], limit: 1, offset: 1 });
  await act(async () => {
    fireEvent.press(screen.getByText('Retry'));
  });
  await waitFor(() => expect(screen.queryByText('Retry')).toBeNull(), { timeout: 4000 });
  expect(trainingApi.exercises).toHaveBeenCalledTimes(attempts + 1);
  expect(screen.getByLabelText('Select Bench press')).toBeTruthy();
}, 10000);

test('routine start snapshots guidance with empty actual results, minimize resumes original values and finish retries the same body', async () => {
  jest
    .mocked(trainingApi.finishDraft)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({} as Awaited<ReturnType<typeof trainingApi.finishDraft>>);
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await startRoutine();
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.disabled,
    ).toBe(false),
  );
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  expect(screen.getByLabelText('Exercise 1 set 1 kg').props.value).toBe('');
  expect(screen.getByLabelText('Exercise 1 set 1 reps').props.value).toBe('');
  expect(trainingApi.complete).not.toHaveBeenCalled();
  expect(trainingApi.save).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('Display weight in lb')).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 kg'), '100.00');
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 reps'), '8');
  expect(screen.getByLabelText('Exercise 1 set 1 kg').props.value).toBe('100.00');
  collapseExercise();
  pullDownWorkout();
  await screen.findByLabelText('Resume workout');
  expect(
    screen.getByRole('button', { name: 'Start workout' }).props.accessibilityState.disabled,
  ).toBe(true);
  fireEvent.press(screen.getByLabelText('Resume workout'));
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.disabled,
    ).toBe(false),
  );
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  expect(screen.getByLabelText('Exercise 1 set 1 kg').props.value).toBe('100.00');
  fireEvent.press(screen.getByLabelText('Save exercise 1 set 1'));
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.expanded,
    ).toBe(false),
  );
  fireEvent.press(screen.getByText('Finish'));
  expect(screen.getByText('Update the routine?')).toBeTruthy();
  expect(trainingApi.finishDraft).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText('Keep routine'));
  await screen.findByText('Retry Finish');
  const body = jest.mocked(trainingApi.finishDraft).mock.calls[0].slice(0, 2);
  expect(
    jest.mocked(trainingApi.saveDraft).mock.calls.at(-1)?.[1].exercises[0].sets[0],
  ).toMatchObject({ reps: 8, weight: { value: '100.00', unit: 'kg' }, completed: true });
  fireEvent.press(screen.getByText('Retry Finish'));
  await screen.findByText('Start workout');
  expect(jest.mocked(trainingApi.finishDraft).mock.calls[1].slice(0, 2)).toEqual(body);
});

test('routine save preserves canonical precision while unit toggles create no writes', async () => {
  jest.mocked(trainingApi.routine).mockResolvedValue({
    ...exampleRoutine,
    exercises: [
      {
        ...exampleRoutine.exercises[0],
        default_sets: [
          {
            ...exampleRoutine.exercises[0].default_sets[0],
            weight_kg: '45.359237',
            weight: { value: '45.36', unit: 'kg' },
          },
        ],
      },
    ],
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.disabled,
    ).toBe(false),
  );
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  expect(screen.getByLabelText('Exercise 1 set 1 kg').props.value).toBe('45.36');
  expect(screen.queryByLabelText('Display weight in lb')).toBeNull();
  expect(trainingApi.save).not.toHaveBeenCalled();
  collapseExercise();
  fireEvent.press(await screen.findByText('Save'));
  await waitFor(() =>
    expect(trainingApi.save).toHaveBeenCalledWith(
      expect.objectContaining({
        exercises: [{ id: 20, exercise_id: 1, sets: [{ reps: 8, weight_kg: '45.359237' }] }],
      }),
      10,
    ),
  );
});

test('routine editor saves changes without starting a workout', async () => {
  jest
    .mocked(trainingApi.save)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(exampleRoutine);
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  fireEvent.changeText(await screen.findByLabelText('Routine name'), 'Changed');
  expect(screen.queryByText('Start routine')).toBeNull();
  fireEvent.press(screen.getByText('Save'));
  await screen.findByRole('alert');
  expect(screen.getByLabelText('Routine name').props.value).toBe('Changed');
  fireEvent.press(screen.getByText('Save'));
  await screen.findByText('Routine saved.');
  expect(screen.queryByText('Finish')).toBeNull();
  expect(trainingApi.save).toHaveBeenCalledTimes(2);
  expect(trainingApi.saveDraft).not.toHaveBeenCalled();
});

test('routine editors hide the ongoing panel and restore it after closing without losing the workout', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByText('Start workout'));
  await waitFor(() =>
    expect(screen.getByTestId('workout-pull-handle').props.accessibilityState.disabled).toBe(false),
  );
  pullDownWorkout();
  fireEvent.press(await screen.findByLabelText('New routine'));
  expect(screen.queryByLabelText('Resume workout')).toBeNull();
  expect(screen.queryByTestId('ongoing-workout-card')).toBeNull();
  fireEvent.press(screen.getByLabelText('Back to routines'));
  expect(await screen.findByLabelText('Resume workout')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Edit Push'));
  fireEvent.changeText(await screen.findByLabelText('Routine name'), 'Private unsaved name');
  expect(screen.queryByTestId('ongoing-workout-card')).toBeNull();
  fireEvent.press(screen.getByText('Add exercise'));
  await screen.findByLabelText('Close exercise picker');
  expect(screen.queryByTestId('ongoing-workout-card')).toBeNull();
  fireEvent.press(screen.getByLabelText('Close exercise picker'));
  fireEvent.press(screen.getByLabelText('Back to routines'));
  fireEvent.press(screen.getByText('Keep editing'));
  expect(screen.getByLabelText('Routine name').props.value).toBe('Private unsaved name');
  expect(screen.queryByLabelText('Resume workout')).toBeNull();
  fireEvent.press(screen.getByLabelText('Back to routines'));
  fireEvent.press(screen.getByText('Discard'));
  fireEvent.press(await screen.findByLabelText('Resume workout'));
  await screen.findByText('Finish');
  expect(trainingApi.save).not.toHaveBeenCalled();
  expect(trainingApi.saveDraft).toHaveBeenCalledTimes(1);
});

test('saved routine cards expose Edit and Start and direct start refreshes cached guidance with empty results', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  expect(await screen.findByRole('button', { name: 'Edit Push' })).toBeTruthy();
  expect(screen.getByLabelText('Start Push')).toBeTruthy();
  expect(screen.queryByLabelText('Train Push')).toBeNull();
  await openRoutineActions();
  expect(screen.getByLabelText('Train Push')).toBeTruthy();
  closeRoutineActions();
  expect(screen.queryByText('Edit')).toBeNull();
  expect(screen.queryByText('Start')).toBeNull();
  fireEvent.press(screen.getByLabelText('Edit Push'));
  await screen.findByLabelText('Routine name');
  fireEvent.press(screen.getByLabelText('Back to routines'));
  jest.mocked(trainingApi.routine).mockResolvedValue({
    ...exampleRoutine,
    exercises: [
      {
        ...exampleRoutine.exercises[0],
        exercise: { ...exampleExercise, name: 'Updated bench' },
      },
    ],
  });
  await startRoutine();
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Updated bench').props.accessibilityState.disabled,
    ).toBe(false),
  );
  fireEvent.press(screen.getByLabelText('Edit sets for Updated bench'));
  expect(trainingApi.routine).toHaveBeenCalledTimes(2);
  expect(trainingApi.routine).toHaveBeenLastCalledWith(10, expect.anything());
  expect(screen.getByLabelText('Exercise 1 set 1 kg').props.value).toBe('');
  expect(screen.getByLabelText('Exercise 1 set 1 reps').props.value).toBe('');
  expect(trainingApi.save).not.toHaveBeenCalled();
  expect(trainingApi.complete).not.toHaveBeenCalled();
});

test('routine direct start guards concurrent taps and retries failed reads without entering a workout', async () => {
  let fail: (error: Error) => void = () => {};
  jest.mocked(trainingApi.routine).mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
  );
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await startRoutine();
  await openRoutineActions();
  fireEvent.press(screen.getByLabelText('Train Push'));
  expect(screen.getByLabelText('Train Push').props.accessibilityState.disabled).toBe(true);
  expect(screen.getByLabelText('Train Push').props.accessibilityState.disabled).toBe(true);
  expect(screen.getByLabelText('Edit Push').props.accessibilityState.disabled).toBe(false);
  expect(trainingApi.routine).toHaveBeenCalledTimes(1);
  closeRoutineActions();
  await act(async () => fail(new Error('offline')));
  await screen.findByRole('alert');
  expect(screen.queryByText('Finish')).toBeNull();
  await openRoutineActions();
  expect(screen.getByLabelText('Train Push').props.accessibilityState.disabled).toBe(false);
  closeRoutineActions();
  fireEvent.press(screen.getByText('Retry'));
  await screen.findByLabelText('Edit sets for Bench press');
  expect(trainingApi.routine).toHaveBeenCalledTimes(2);
});

test('all starts remain disabled while an ongoing workout can only resume through its panel', async () => {
  jest.mocked(trainingApi.routines).mockResolvedValue({
    items: [{ ...exampleRoutine }, { ...exampleRoutine, id: 11, name: 'Other routine' }],
    limit: 20,
    offset: 0,
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await startRoutine();
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.disabled,
    ).toBe(false),
  );
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 kg'), '85');
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 reps'), '9');
  collapseExercise();
  pullDownWorkout();
  jest.mocked(trainingApi.routine).mockRejectedValue(new Error('offline'));
  await openRoutineActions('Other routine');
  expect(screen.getByLabelText('Train Other routine').props.accessibilityState.disabled).toBe(true);
  expect(screen.getByText('Finish or discard your ongoing workout to start another.')).toBeTruthy();
  closeRoutineActions();
  await openRoutineActions();
  expect(screen.getByLabelText('Train Push').props.accessibilityState.disabled).toBe(true);
  closeRoutineActions();
  expect(
    screen.getByRole('button', { name: 'Start workout' }).props.accessibilityState.disabled,
  ).toBe(true);
  fireEvent.press(screen.getByLabelText('Resume workout'));
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.disabled,
    ).toBe(false),
  );
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  expect(screen.getByLabelText('Exercise 1 set 1 kg').props.value).toBe('85');
  expect(screen.getByLabelText('Exercise 1 set 1 reps').props.value).toBe('9');
  expect(trainingApi.routine).toHaveBeenCalledTimes(1);
});

test('pending routine start is cancelled on account change and cannot create a late private workout', async () => {
  let finish: (value: typeof exampleRoutine) => void = () => {};
  jest.mocked(trainingApi.routine).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const view = render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await startRoutine();
  const signal = jest.mocked(trainingApi.routine).mock.calls[0][1];
  view.rerender(<TrainingWorkspace accountId={2} onSignOut={jest.fn()} />);
  expect(signal?.aborted).toBe(true);
  await act(async () => finish(exampleRoutine));
  await screen.findByLabelText('Routine actions for Push');
  expect(screen.queryByText('Finish')).toBeNull();
  expect(screen.queryByLabelText('Resume workout')).toBeNull();
});

test('routine start waits for draft restoration and stays disabled after a storage failure', async () => {
  let fail: (error: Error) => void = () => {};
  jest.mocked(AsyncStorage.getItem).mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
  );
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await openRoutineActions();
  const start = screen.getByLabelText('Train Push');
  expect(start.props.accessibilityState.disabled).toBe(true);
  fireEvent.press(start);
  expect(trainingApi.routine).not.toHaveBeenCalled();
  await act(async () => fail(new Error('storage unavailable')));
  closeRoutineActions();
  await screen.findByText('Retry storage');
  await openRoutineActions();
  expect(screen.getByLabelText('Train Push').props.accessibilityState.disabled).toBe(true);
  expect(screen.getByLabelText('Edit Push').props.accessibilityState.disabled).toBe(false);
  closeRoutineActions();
  fireEvent.press(screen.getByText('Retry storage'));
  await openRoutineActions();
  await waitFor(() =>
    expect(screen.getByLabelText('Train Push').props.accessibilityState.disabled).toBe(false),
  );
});

test('inline cards toggle without hiding the routine and the floating workout supports pull, discard confirmation and resume', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  const expand = await screen.findByLabelText('Edit sets for Bench press');
  fireEvent.press(expand);
  expect(screen.getByLabelText('Routine name')).toBeTruthy();
  expect(screen.getByLabelText('Exercise 1 set 1 kg')).toBeTruthy();
  expect(screen.queryByLabelText('Display weight in lb')).toBeNull();
  fireEvent.press(expand);
  expect(screen.queryByLabelText('Exercise 1 set 1 kg')).toBeNull();
  fireEvent.press(screen.getByLabelText('Back to routines'));
  await startRoutine();
  await waitFor(() =>
    expect(screen.getByTestId('workout-pull-handle').props.accessibilityState.disabled).toBe(false),
  );
  expect(screen.queryByText(/^Started /)).toBeNull();
  fireEvent(screen.getByTestId('workout-pull-handle'), 'responderGrant', {
    nativeEvent: { pageY: 10 },
  });
  fireEvent(screen.getByTestId('workout-pull-handle'), 'responderRelease', {
    nativeEvent: { pageY: 100 },
  });
  expect(screen.getByLabelText('Resume workout')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Ongoing workout options'));
  expect(screen.getByText('Discard this workout?')).toBeTruthy();
  fireEvent.press(screen.getByText('Cancel'));
  fireEvent.press(screen.getByLabelText('Resume workout'));
  expect(screen.getByTestId('workout-pull-handle')).toBeTruthy();
});

test('new session exercises load last recorded sets as placeholders while actual values remain empty', async () => {
  jest.mocked(trainingApi.lastConfiguration).mockResolvedValue({
    exercise_id: 1,
    sets: [
      exampleRoutine.exercises[0].sets[0],
      { ...exampleRoutine.exercises[0].sets[0], set_number: 2, weight_kg: '60.000000', reps: 6 },
    ],
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByText('Start workout'));
  await waitFor(() =>
    expect(screen.getByTestId('workout-pull-handle').props.accessibilityState.disabled).toBe(false),
  );
  fireEvent.press(screen.getByText('Add exercise'));
  fireEvent.press(await screen.findByLabelText('Select Bench press'));
  await act(async () => {
    fireEvent.press(screen.getByText('Add exercises (1)'));
  });
  await waitFor(() => expect(screen.queryByLabelText('Close exercise picker')).toBeNull());
  const weight = await screen.findByLabelText('Exercise 1 set 1 kg');
  expect(weight.props.value).toBe('');
  expect(weight.props.placeholder).toBe('90.00');
  expect(screen.getByLabelText('Exercise 1 set 1 reps').props.placeholder).toBe('12');
  expect(screen.getByLabelText('Exercise 1 set 2 kg').props.placeholder).toBe('60.00');
  expect(screen.getByLabelText('Exercise 1 set 2 reps').props.value).toBe('');
  expect(trainingApi.lastConfiguration).toHaveBeenCalledWith(1, expect.anything());
  fireEvent.press(screen.getByLabelText('Save exercise 1 set 1'));
  await screen.findByLabelText('Unsave exercise 1 set 1');
  expect(screen.getByLabelText('Exercise 1 set 1 kg').props.value).toBe('90.00');
  expect(screen.getByLabelText('Exercise 1 set 1 reps').props.value).toBe('12');
  expect(
    jest.mocked(trainingApi.saveDraft).mock.calls.at(-1)?.[1].exercises[0].sets[0],
  ).toMatchObject({
    completed: true,
    reps: 12,
    weight: { value: '90.00', unit: 'kg' },
  });
});
test('routine update prompt can cancel or finish with only saved sets and a frozen update choice', async () => {
  jest
    .mocked(trainingApi.finishDraft)
    .mockResolvedValueOnce({} as Awaited<ReturnType<typeof trainingApi.finishDraft>>);
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await startRoutine();
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.disabled,
    ).toBe(false),
  );
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 kg'), '75');
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 reps'), '7');
  fireEvent.press(screen.getByLabelText('Save exercise 1 set 1'));
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.expanded,
    ).toBe(false),
  );
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  await screen.findByLabelText('Unsave exercise 1 set 1');
  fireEvent.press(screen.getByLabelText('Add set to exercise 1'));
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 2 kg'), 'not valid');
  fireEvent.press(screen.getByText('Finish'));
  await screen.findByText('Update the routine?');
  fireEvent.press(screen.getByText('Cancel'));
  expect(trainingApi.finishDraft).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Exercise 1 set 2 kg').props.value).toBe('not valid');
  fireEvent.press(screen.getByText('Finish'));
  fireEvent.press(await screen.findByText('Update routine'));
  await waitFor(() =>
    expect(trainingApi.finishDraft).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.anything(),
      true,
    ),
  );
  expect(jest.mocked(trainingApi.saveDraft).mock.calls.at(-1)?.[1].exercises[0].sets).toHaveLength(
    1,
  );
  expect(trainingApi.save).not.toHaveBeenCalled();
});

test('saving the final outstanding set advances only after success; all completed cards collapse', async () => {
  const first = exampleRoutine.exercises[0];
  jest.mocked(trainingApi.routine).mockResolvedValue({
    ...exampleRoutine,
    exercises: [
      { ...first, sets: [first.sets[0], { ...first.sets[0], set_number: 2 }] },
      {
        ...first,
        id: 21,
        exercise_order: 2,
        exercise: { ...exampleExercise, id: 2, name: 'Squat' },
      },
    ],
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await startRoutine();
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.disabled,
    ).toBe(false),
  );
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  expect(screen.queryByText('Done')).toBeNull();
  for (let number = 1; number <= 2; number++) {
    fireEvent.changeText(screen.getByLabelText(`Exercise 1 set ${number} kg`), '80');
    fireEvent.changeText(screen.getByLabelText(`Exercise 1 set ${number} reps`), '8');
  }
  fireEvent.press(screen.getByLabelText('Save exercise 1 set 1'));
  await screen.findByLabelText('Unsave exercise 1 set 1');
  expect(screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.expanded).toBe(
    true,
  );
  jest.mocked(trainingApi.saveDraft).mockRejectedValueOnce(new Error('offline'));
  fireEvent.press(screen.getByLabelText('Save exercise 1 set 2'));
  await screen.findByText(
    'Could not save the workout. Your changes are retained. Retry the tick or Sync workout.',
  );
  expect(screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.expanded).toBe(
    true,
  );
  expect(screen.getByLabelText('Edit sets for Squat').props.accessibilityState.expanded).toBe(
    false,
  );
  fireEvent.press(screen.getByLabelText('Save exercise 1 set 2'));
  await waitFor(() =>
    expect(screen.getByLabelText('Edit sets for Squat').props.accessibilityState.expanded).toBe(
      true,
    ),
  );
  expect(screen.queryByLabelText('Exercise 1 set 1 kg')).toBeNull();
  expect(screen.getByLabelText('Exercise 2 set 1 kg').props.value).toBe('');
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  fireEvent.press(screen.getByLabelText('Unsave exercise 1 set 2'));
  await screen.findByLabelText('Save exercise 1 set 2');
  expect(screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.expanded).toBe(
    true,
  );
  fireEvent.press(screen.getByLabelText('Save exercise 1 set 2'));
  await waitFor(() =>
    expect(screen.getByLabelText('Edit sets for Squat').props.accessibilityState.expanded).toBe(
      true,
    ),
  );
  fireEvent.changeText(screen.getByLabelText('Exercise 2 set 1 kg'), '90');
  fireEvent.changeText(screen.getByLabelText('Exercise 2 set 1 reps'), '6');
  fireEvent.press(screen.getByLabelText('Save exercise 2 set 1'));
  await waitFor(() =>
    expect(screen.getByLabelText('Edit sets for Squat').props.accessibilityState.expanded).toBe(
      false,
    ),
  );
  expect(screen.queryByLabelText('Exercise 2 set 1 kg')).toBeNull();
});

test('completion skips finished exercises, wraps to earlier unfinished cards and collapses the last one', async () => {
  const first = exampleRoutine.exercises[0];
  const names = ['Bench press', 'Squat', 'Row', 'Lunge'];
  jest.mocked(trainingApi.routine).mockResolvedValue({
    ...exampleRoutine,
    exercises: names.map((name, index) => ({
      ...first,
      id: 20 + index,
      exercise_order: index + 1,
      exercise: { ...exampleExercise, id: index + 1, name },
    })),
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await startRoutine();
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.disabled,
    ).toBe(false),
  );
  // Complete the third card out of order; the fourth becomes active.
  fireEvent.press(screen.getByLabelText('Edit sets for Row'));
  fireEvent.press(screen.getByLabelText('Save exercise 3 set 1'));
  await waitFor(() =>
    expect(screen.getByLabelText('Edit sets for Lunge').props.accessibilityState.expanded).toBe(
      true,
    ),
  );
  // Finishing the second skips the already completed third card.
  fireEvent.press(screen.getByLabelText('Edit sets for Squat'));
  fireEvent.press(screen.getByLabelText('Save exercise 2 set 1'));
  await waitFor(() =>
    expect(screen.getByLabelText('Edit sets for Lunge').props.accessibilityState.expanded).toBe(
      true,
    ),
  );
  // Completing the final card wraps around to the unfinished first card.
  fireEvent.press(screen.getByLabelText('Save exercise 4 set 1'));
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.expanded,
    ).toBe(true),
  );
  fireEvent.press(screen.getByLabelText('Save exercise 1 set 1'));
  await waitFor(() =>
    expect(
      screen.getByLabelText('Edit sets for Bench press').props.accessibilityState.expanded,
    ).toBe(false),
  );
  expect(
    screen
      .getAllByLabelText(/^Edit sets for /)
      .every((button) => !button.props.accessibilityState.expanded),
  ).toBe(true);
});

test('routine validation blocks missing names and empty exercise lists before saving', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Save'));
  expect(await screen.findByText('Enter a routine name.')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Routine name'), 'Empty routine');
  fireEvent.press(screen.getByText('Save'));
  expect(await screen.findByText('Add at least one exercise.')).toBeTruthy();
  expect(trainingApi.save).not.toHaveBeenCalled();
});

test('incomplete saved defaults display empty fields and require valid reps before saving', async () => {
  jest.mocked(trainingApi.routine).mockResolvedValue({
    ...exampleRoutine,
    exercises: [
      {
        ...exampleRoutine.exercises[0],
        default_sets: [
          {
            set_number: 1,
            reps: null,
            weight_kg: null,
            duration_seconds: null,
            distance_km: null,
          },
        ],
      },
    ],
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  expect(await screen.findByText('— reps · — kg')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Edit sets for Bench press'));
  expect(screen.getByLabelText('Exercise 1 set 1 kg').props.value).toBe('');
  expect(screen.getByLabelText('Exercise 1 set 1 reps').props.value).toBe('');
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 kg'), '0');
  for (const reps of ['abc', '0', '2147483648']) {
    fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 reps'), reps);
    fireEvent.press(screen.getByText('Save'));
    expect(await screen.findByText('Enter valid set values.')).toBeTruthy();
    expect(trainingApi.save).not.toHaveBeenCalled();
  }
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 reps'), '8');
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 kg'), '1');
  fireEvent.press(screen.getByText('Save'));
  expect(await screen.findByText('Routine saved.')).toBeTruthy();
  expect(trainingApi.save).toHaveBeenCalledWith(
    {
      name: 'Push',
      notes: null,
      exercises: [{ id: 20, exercise_id: 1, sets: [{ reps: 8, weight_kg: '1' }] }],
    },
    10,
  );
});

test('compact header and cards show metadata, clamp notes, and editor persists optional notes', async () => {
  jest.mocked(trainingApi.routines).mockResolvedValue({
    items: [
      {
        ...exampleRoutine,
        notes: 'Use controlled reps and rest between sets.',
        last_performed_at: '2026-11-01T10:00:00Z',
      },
    ],
    limit: 20,
    offset: 0,
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await screen.findByText('Workouts');
  expect(screen.getByLabelText('New routine')).toBeTruthy();
  expect(screen.queryByText('History')).toBeNull();
  expect(await screen.findByText('1 exercise')).toBeTruthy();
  expect(screen.getByLabelText(/^Last trained /).props.numberOfLines).toBe(1);
  expect(screen.getByText('Use controlled reps and rest between sets.').props.numberOfLines).toBe(
    2,
  );
  expect(screen.getByLabelText(/^Last trained /)).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Edit Push'));
  await screen.findByLabelText('Routine name');
  expect(screen.queryByLabelText('Routine notes')).toBeNull();
  fireEvent.press(screen.getByLabelText('Add routine notes'));
  fireEvent.changeText(screen.getByLabelText('Routine notes'), 'Keep shoulders stable.');
  fireEvent.press(screen.getByLabelText('Hide routine notes'));
  fireEvent.press(screen.getByLabelText('Save routine'));
  await waitFor(() =>
    expect(trainingApi.save).toHaveBeenCalledWith(
      expect.objectContaining({ notes: 'Keep shoulders stable.' }),
      10,
    ),
  );
  expect(trainingApi.saveDraft).not.toHaveBeenCalled();
});

test('empty routine suggestion opens creation and no-result search offers accurate feedback', async () => {
  jest.mocked(trainingApi.routines).mockResolvedValue({ items: [], limit: 20, offset: 0 });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByText('Create routine'));
  expect(await screen.findByLabelText('Routine name')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Back to routines'));
  fireEvent.changeText(await screen.findByLabelText('Search routines'), 'Missing');
  await screen.findByText('No routines found');
  expect(screen.queryByText('Create routine')).toBeNull();
});

test('routine creation has no cover fields and retries only routine content', async () => {
  jest
    .mocked(trainingApi.create)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(exampleRoutine);
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.changeText(screen.getByLabelText('Routine name'), 'Content retry');
  expect(screen.queryByLabelText('Add routine cover')).toBeNull();
  fireEvent.press(screen.getByText('Add exercise'));
  fireEvent.press(await screen.findByLabelText('Select Bench press'));
  await act(async () => {
    fireEvent.press(screen.getByText('Add exercises (1)'));
  });
  fireEvent.press(screen.getByLabelText('Save routine'));
  await screen.findByRole('alert');
  expect(screen.getByLabelText('Routine name').props.value).toBe('Content retry');
  const first = jest.mocked(trainingApi.create).mock.calls[0][0];
  expect(first.has('file')).toBe(false);
  expect(JSON.parse(String(first.get('content'))).name).toBe('Content retry');
  fireEvent.press(screen.getByLabelText('Save routine'));
  await screen.findByText('Routine saved.');
  expect(trainingApi.uploadPicture).not.toHaveBeenCalled();
});

test('the routine menu uploads a cover directly and retries the same selection without saving routine details', async () => {
  jest
    .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
    .mockResolvedValue({ granted: true } as ImagePicker.MediaLibraryPermissionResponse);
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cover.jpg', mimeType: 'image/jpeg', width: 100, height: 100 }],
  });
  const covered = { ...exampleRoutine, image_url: '/api/v1/routines/10/picture?v=1' };
  jest
    .mocked(trainingApi.uploadPicture)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(covered);
  jest.mocked(trainingApi.routines).mockResolvedValue({ items: [covered], limit: 20, offset: 0 });
  jest
    .mocked(trainingApi.picture)
    .mockRejectedValue(new Error('Cover read unavailable in this test'));
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await openRoutineActions();
  fireEvent.press(screen.getByLabelText('Change cover for Push'));
  await screen.findByText('Could not update the cover. Try again.');
  await act(async () => {
    fireEvent.press(screen.getByLabelText('Retry cover upload'));
  });
  await waitFor(() => expect(screen.queryByLabelText('Close routine actions')).toBeNull());
  expect(screen.getByLabelText('Routine actions for Push').props.accessibilityState.expanded).toBe(
    false,
  );
  await openRoutineActions();
  expect(screen.getByLabelText('Change cover for Push')).toBeTruthy();
  expect(trainingApi.uploadPicture).toHaveBeenCalledTimes(2);
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1);
  expect(trainingApi.uploadPicture).toHaveBeenLastCalledWith(10, expect.any(FormData));
  expect(trainingApi.save).not.toHaveBeenCalled();
  expect(trainingApi.create).not.toHaveBeenCalled();
  expect(screen.queryByText('Save cover')).toBeNull();
});

test('cancelling the cover picker keeps the existing image and menu removal uses only its endpoint', async () => {
  jest
    .mocked(ImagePicker.requestMediaLibraryPermissionsAsync)
    .mockResolvedValue({ granted: true } as ImagePicker.MediaLibraryPermissionResponse);
  jest
    .mocked(ImagePicker.launchImageLibraryAsync)
    .mockResolvedValue({ canceled: true, assets: null });
  jest.mocked(trainingApi.routines).mockResolvedValue({
    items: [{ ...exampleRoutine, image_url: '/api/v1/routines/10/picture?v=1' }],
    limit: 20,
    offset: 0,
  });
  jest
    .mocked(trainingApi.picture)
    .mockRejectedValue(new Error('Cover read unavailable in this test'));
  jest.mocked(trainingApi.removePicture).mockResolvedValue(exampleRoutine);
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await openRoutineActions();
  fireEvent.press(screen.getByLabelText('Change cover for Push'));
  await waitFor(() =>
    expect(screen.getByLabelText('Change cover for Push').props.accessibilityState.disabled).toBe(
      false,
    ),
  );
  expect(trainingApi.uploadPicture).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Remove cover for Push')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Remove cover for Push'));
  expect(await screen.findByLabelText('Add cover for Push')).toBeTruthy();
  expect(trainingApi.removePicture).toHaveBeenCalledWith(10);
  expect(trainingApi.save).not.toHaveBeenCalled();
});

test('routine deletion requires confirmation, preserves the sheet on failure, and retries then refreshes the list', async () => {
  jest
    .mocked(trainingApi.removeRoutine)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce();
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await openRoutineActions();
  expect(screen.getByText('Train')).toBeTruthy();
  expect(screen.queryByText('Routine options')).toBeNull();
  expect(screen.getByText('Edit')).toBeTruthy();
  expect(screen.getByText('Delete')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Delete Push'));
  expect(screen.getByText('Delete routine?')).toBeTruthy();
  expect(trainingApi.removeRoutine).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('Keep routine'));
  fireEvent.press(screen.getByLabelText('Delete Push'));
  fireEvent.press(screen.getByLabelText('Confirm delete Push'));
  await screen.findByText('Could not delete the routine. Try again.');
  expect(screen.getByLabelText('Confirm delete Push')).toBeTruthy();
  jest.mocked(trainingApi.routines).mockResolvedValue({ items: [], limit: 20, offset: 0 });
  fireEvent.press(screen.getByLabelText('Confirm delete Push'));
  await waitFor(() => expect(screen.queryByLabelText('Routine actions for Push')).toBeNull());
  expect(screen.queryByText('Routine deleted.')).toBeNull();
  expect(trainingApi.removeRoutine).toHaveBeenCalledTimes(2);
  expect(trainingApi.removeRoutine).toHaveBeenLastCalledWith(10);
  expect(screen.queryByLabelText('Routine actions for Push')).toBeNull();
});

test('catalogue selection survives search and only appends the confirmed batch in selection order', async () => {
  const row = { ...exampleExercise, id: 2, name: 'Row', body_parts: ['BACK'] };
  jest.mocked(trainingApi.exercises).mockImplementation(async (_parts, offset, _signal, name) => ({
    items: name ? [row] : [exampleExercise, row],
    limit: 20,
    offset,
  }));
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  fireEvent.press(await screen.findByLabelText('Select Bench press'));
  expect(screen.queryByLabelText('Edit sets for Bench press')).toBeNull();
  fireEvent.changeText(screen.getByLabelText('Search exercises'), 'Row');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), 'Row'),
  );
  fireEvent.press(await screen.findByLabelText('Select Row'));
  expect(screen.getByText('Add exercises (2)')).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Clear exercise search'));
  fireEvent.press(await screen.findByLabelText('Deselect Bench press'));
  fireEvent.press(screen.getByLabelText('Select Bench press'));
  await act(async () => {
    fireEvent.press(screen.getByText('Add exercises (2)'));
  });
  const cards = screen.getAllByLabelText(/^Edit sets for /);
  expect(cards.map((card) => card.props.accessibilityLabel)).toEqual([
    'Edit sets for Row',
    'Edit sets for Bench press',
  ]);
});

test('batch addition keeps only failed exercises selected and retries without duplicates', async () => {
  const row = { ...exampleExercise, id: 2, name: 'Row' };
  jest
    .mocked(trainingApi.exercises)
    .mockResolvedValue({ items: [exampleExercise, row], limit: 20, offset: 0 });
  jest
    .mocked(trainingApi.lastConfiguration)
    .mockResolvedValueOnce({ exercise_id: 1, sets: [] })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ exercise_id: 2, sets: [] });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByText('Start workout'));
  await waitFor(() =>
    expect(screen.getByTestId('workout-pull-handle').props.accessibilityState.disabled).toBe(false),
  );
  fireEvent.press(screen.getByText('Add exercise'));
  fireEvent.press(await screen.findByLabelText('Select Bench press'));
  fireEvent.press(screen.getByLabelText('Select Row'));
  await act(async () => {
    fireEvent.press(screen.getByText('Add exercises (2)'));
  });
  expect(screen.getByLabelText('Select Bench press')).toBeTruthy();
  expect(screen.getByLabelText('Deselect Row')).toBeTruthy();
  expect(screen.getByText('Add exercises (1)')).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText('Add exercises (1)'));
  });
  expect(screen.getAllByLabelText(/^Edit sets for /)).toHaveLength(2);
  expect(trainingApi.lastConfiguration).toHaveBeenCalledTimes(3);
  expect(screen.queryByLabelText('Close exercise picker')).toBeNull();
});

test('session menus remove a set from its number and an exercise from its overflow action', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await startRoutine();
  const expand = await screen.findByLabelText('Edit sets for Bench press');
  await waitFor(() => expect(expand.props.accessibilityState.disabled).toBe(false));
  fireEvent.press(expand);
  expect(screen.getByText('Set')).toBeTruthy();
  expect(screen.queryByText(/^Previous \/ planned/)).toBeNull();
  fireEvent.press(screen.getByLabelText('Actions for exercise 1 set 1'));
  fireEvent.press(screen.getByText('Remove set'));
  expect(screen.queryByLabelText('Exercise 1 set 1 kg')).toBeNull();
  fireEvent.press(screen.getByLabelText('Actions for Bench press'));
  fireEvent.press(screen.getByText('Remove exercise'));
  expect(screen.queryByLabelText('Edit sets for Bench press')).toBeNull();
  expect(screen.getByText('Add exercises to record your workout.')).toBeTruthy();
  fireEvent.press(screen.getByText('More actions'));
  expect(screen.getByText('Sync workout')).toBeTruthy();
  expect(screen.getByText('Discard workout')).toBeTruthy();
});

test('the routine save confirmation expires after four seconds without removing the saved routine', async () => {
  jest.useFakeTimers();
  const view = render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  try {
    fireEvent.press(await screen.findByLabelText('Edit Push'));
    await screen.findByLabelText('Routine name');
    fireEvent.press(screen.getByLabelText('Save routine'));
    await screen.findByText('Routine saved.');
    act(() => jest.advanceTimersByTime(3999));
    expect(screen.getByText('Routine saved.')).toBeTruthy();
    act(() => jest.advanceTimersByTime(1));
    expect(screen.queryByText('Routine saved.')).toBeNull();
    expect(screen.getByLabelText('Edit Push')).toBeTruthy();
    expect(trainingApi.save).toHaveBeenCalledTimes(1);
  } finally {
    view.unmount();
    jest.useRealTimers();
  }
});

test('cardio routine accepts zero, rejects incomplete and negative values, and serializes only time and distance', async () => {
  const cardio = { ...exampleExercise, name: 'Cardio test', activity_type: 'cardio' };
  jest.mocked(trainingApi.exercises).mockResolvedValue({ items: [cardio], limit: 20, offset: 0 });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.changeText(screen.getByLabelText('Routine name'), 'Cardio routine');
  fireEvent.press(screen.getByText('Add exercise'));
  await selectActivityFilter('Cardio');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), '', 'cardio'),
  );
  fireEvent.press(await screen.findByLabelText('Select Cardio test'));
  await act(async () => fireEvent.press(screen.getByText('Add exercises (1)')));
  fireEvent.press(await screen.findByLabelText('Edit sets for Cardio test'));
  fireEvent.press(screen.getByLabelText('Add set to exercise 1'));
  fireEvent.press(screen.getByText('Save'));
  await screen.findByText('Enter valid set values.');
  expect(trainingApi.create).not.toHaveBeenCalled();
  for (const name of ['distance', 'time'])
    fireEvent.changeText(screen.getByLabelText(`Exercise 1 set 1 ${name}`), '0');
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 distance'), '-1');
  fireEvent.press(screen.getByText('Save'));
  expect(trainingApi.create).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 distance'), '0');
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(trainingApi.create).toHaveBeenCalledTimes(1));
  const form = jest.mocked(trainingApi.create).mock.calls[0][0];
  expect(JSON.parse(String(form.get('content'))).exercises[0].sets).toEqual([
    { duration_seconds: 0, distance_km: '0' },
  ]);
});

test('editing a reclassified routine retains unchanged legacy defaults and accepts replacement cardio defaults', async () => {
  const cardio = { ...exampleExercise, name: 'Cardio test', activity_type: 'cardio' };
  jest.mocked(trainingApi.routine).mockResolvedValue({
    ...exampleRoutine,
    exercises: [{ ...exampleRoutine.exercises[0], exercise: cardio }],
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  fireEvent.press(await screen.findByLabelText('Edit sets for Cardio test'));
  expect(screen.getByText(/Previous default: 80.00 kg/)).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Routine name'), 'Retained');
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() =>
    expect(trainingApi.save).toHaveBeenCalledWith(
      { name: 'Retained', notes: null, exercises: [{ id: 20, exercise_id: 1 }] },
      10,
    ),
  );
});

test('cardio routine edits restore defaults and save replacement measurements', async () => {
  const cardio = { ...exampleExercise, name: 'Cardio test', activity_type: 'cardio' };
  const measured = {
    set_number: 1,
    reps: null,
    weight_kg: null,
    duration_seconds: 90,
    distance_km: '1.25',
  };
  jest.mocked(trainingApi.routine).mockResolvedValue({
    ...exampleRoutine,
    exercises: [
      {
        ...exampleRoutine.exercises[0],
        exercise: cardio,
        default_sets: [measured],
        sets: [measured],
      },
    ],
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  fireEvent.press(await screen.findByLabelText('Edit sets for Cardio test'));
  expect(screen.getByLabelText('Exercise 1 set 1 distance').props.value).toBe('1.25');
  expect(screen.getByLabelText('Exercise 1 set 1 time').props.value).toBe('01:30');
  expect(screen.getByText('1.25 km · 01:30')).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText('Exercise 1 set 1 distance'), '2.50');
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() =>
    expect(trainingApi.save).toHaveBeenCalledWith(
      {
        name: 'Push',
        notes: null,
        exercises: [
          { id: 20, exercise_id: 1, sets: [{ duration_seconds: 90, distance_km: '2.50' }] },
        ],
      },
      10,
    ),
  );
});

test('switching activity filters requests the first page and resets the selected filter', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  await selectActivityFilter('Cardio');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), '', 'cardio'),
  );
  await selectActivityFilter('Gym');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), '', 'gym'),
  );
  await selectActivityFilter('All');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), ''),
  );
});

test('an unchanged incomplete historical cardio default survives a routine name edit', async () => {
  const cardio = { ...exampleExercise, name: 'Cardio test', activity_type: 'cardio' };
  const partial = {
    set_number: 1,
    reps: null,
    weight_kg: null,
    duration_seconds: null,
    distance_km: '1.25',
  };
  jest.mocked(trainingApi.routine).mockResolvedValue({
    ...exampleRoutine,
    exercises: [{ ...exampleRoutine.exercises[0], exercise: cardio, default_sets: [partial] }],
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('Edit Push'));
  fireEvent.press(await screen.findByLabelText('Edit sets for Cardio test'));
  fireEvent.changeText(screen.getByLabelText('Routine name'), 'Preserved');
  fireEvent.press(screen.getByText('Save'));
  await waitFor(() =>
    expect(trainingApi.save).toHaveBeenCalledWith(
      { name: 'Preserved', notes: null, exercises: [{ id: 20, exercise_id: 1 }] },
      10,
    ),
  );
});

test('switching back to a previous activity starts with a fresh first page', async () => {
  jest.mocked(trainingApi.exercises).mockImplementation(async (_parts, offset) => ({
    items: offset === 0 ? [exampleExercise] : [{ ...exampleExercise, id: 2, name: 'Later page' }],
    limit: 1,
    offset,
  }));
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  await screen.findByLabelText('Select Bench press');
  fireEvent(screen.getByTestId('exercise-catalogue'), 'endReached');
  await screen.findByLabelText('Select Later page');
  await selectActivityFilter('Cardio');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), '', 'cardio'),
  );
  await selectActivityFilter('All');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), ''),
  );
  expect(screen.queryByLabelText('Select Later page')).toBeNull();
});

test('activity and body-part filters apply together and cardio excludes body parts', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  await screen.findByLabelText('Select Bench press');
  expect(screen.queryByRole('button', { name: 'Cardio' })).toBeNull();
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  fireEvent.press(await screen.findByRole('checkbox', { name: 'CHEST' }));
  fireEvent.press(screen.getByRole('button', { name: 'Gym' }));
  expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), '');
  fireEvent.press(screen.getByLabelText('Save filters'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith(
      ['CHEST'],
      0,
      expect.anything(),
      '',
      'gym',
    ),
  );
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  fireEvent.press(screen.getByRole('button', { name: 'Cardio' }));
  expect(screen.queryByRole('checkbox', { name: 'CHEST' })).toBeNull();
  fireEvent.press(screen.getByText('Cancel'));
  expect(screen.getByLabelText('Remove CHEST filter')).toBeTruthy();
  expect(trainingApi.exercises).toHaveBeenLastCalledWith(
    ['CHEST'],
    0,
    expect.anything(),
    '',
    'gym',
  );
  await selectActivityFilter('Cardio');
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), '', 'cardio'),
  );
  expect(screen.queryByLabelText('Remove CHEST filter')).toBeNull();
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  fireEvent.press(screen.getByRole('button', { name: 'All' }));
  fireEvent.press(screen.getByRole('checkbox', { name: 'CHEST' }));
  fireEvent.press(screen.getByLabelText('Save filters'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith(['CHEST'], 0, expect.anything(), ''),
  );
});

test('removing an activity badge preserves search, body parts and staged exercises', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));
  fireEvent.press(await screen.findByLabelText('Select Bench press'));
  fireEvent.changeText(screen.getByLabelText('Search exercises'), 'Bench');
  fireEvent(screen.getByLabelText('Search exercises'), 'submitEditing');
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  fireEvent.press(await screen.findByRole('checkbox', { name: 'CHEST' }));
  fireEvent.press(screen.getByRole('button', { name: 'Gym' }));
  fireEvent.press(screen.getByLabelText('Save filters'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith(
      ['CHEST'],
      0,
      expect.anything(),
      'Bench',
      'gym',
    ),
  );
  fireEvent.press(screen.getByLabelText('Remove Gym filter'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith(
      ['CHEST'],
      0,
      expect.anything(),
      'Bench',
    ),
  );
  expect(screen.queryByLabelText('Remove Gym filter')).toBeNull();
  expect(screen.getByLabelText('Remove CHEST filter')).toBeTruthy();
  expect(screen.getByText('Add exercises (1)')).toBeTruthy();
  await selectActivityFilter('Cardio');
  fireEvent.press(screen.getByLabelText('Remove Cardio filter'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), 'Bench'),
  );
  expect(screen.queryByLabelText('Remove Cardio filter')).toBeNull();
  expect(screen.getByLabelText('Search exercises').props.value).toBe('Bench');
  expect(screen.getByText('Add exercises (1)')).toBeTruthy();
});

test('a routine starts a Jam, shows its link and starts the Jam workout tagged with it', async () => {
  const jam = {
    id: 7,
    title: 'Push',
    creator: { id: 1, display_name: 'Alice', has_picture: false },
    created_at: '2026-12-03T10:00:00Z',
    expires_at: '2026-12-04T10:00:00Z',
    ended_at: null,
    is_open: true,
    is_creator: true,
    participant_count: 1,
    participants: [
      {
        person: { id: 1, display_name: 'Alice', has_picture: false },
        joined_at: '2026-12-03T10:00:00Z',
        finished: false,
      },
    ],
    my_session_id: null,
  };
  jest
    .mocked(jamsApi.create)
    .mockRejectedValueOnce(new ApiError(422))
    .mockResolvedValue({ jam, link: { token: 'abc', expires_at: jam.expires_at } });
  jest.mocked(jamsApi.detail).mockResolvedValue(jam);
  jest.mocked(jamsApi.workout).mockResolvedValue({
    title: 'Push',
    exercises: [
      {
        exercise: exampleExercise,
        sets: [
          { set_number: 1, reps: 8, weight_kg: '60.00', duration_seconds: null, distance_km: null },
        ],
      },
    ],
    skipped_exercises: [],
    unsaved_custom_exercises: [],
  });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  await openRoutineActions();
  fireEvent.press(screen.getByLabelText('Start a Jam with Push'));
  expect(
    await screen.findByText('Add at least one exercise to the routine before starting a Jam.'),
  ).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Start a Jam with Push'));
  expect(await screen.findByText('kinetix://jam/abc')).toBeTruthy();
  expect(jamsApi.create).toHaveBeenLastCalledWith(exampleRoutine.id);
  // The harness renders its own blank-workout button after the workspace.
  fireEvent.press(screen.getAllByRole('button', { name: 'Start workout' })[0]);
  await waitFor(() =>
    expect(trainingApi.saveDraft).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ jam_id: 7, routine_id: null, name: 'Push' }),
      expect.anything(),
    ),
  );
});

test('the Jams button lists Jams and back returns to the routines', async () => {
  jest.mocked(jamsApi.list).mockResolvedValue({ items: [] });
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByRole('button', { name: 'Jams' }));
  expect(await screen.findByText(/No Jams yet/)).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Back to workouts'));
  expect(await screen.findByLabelText('Routine actions for Push')).toBeTruthy();
});

test('toggles exercise bookmarks with confirmed state and handles failure in routine picker', async () => {
  jest
    .mocked(trainingApi.bookmarkExercise)
    .mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce({ exercise_id: 1, bookmarked: true });

  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));

  const saveButton = await screen.findByLabelText('Save Bench press');
  expect(saveButton.props.accessibilityState.selected).toBe(false);

  // Failed request keeps unsaved state and displays alert.
  fireEvent.press(saveButton);
  expect(await screen.findByText('Could not update saved exercise. Try again.')).toBeTruthy();
  expect(screen.getByLabelText('Save Bench press').props.accessibilityState.selected).toBe(false);

  // Successful save switches icon state to bookmarked and clears alert.
  fireEvent.press(screen.getByLabelText('Save Bench press'));
  const unsaveButton = await screen.findByLabelText('Remove Bench press from saved');
  expect(unsaveButton.props.accessibilityState.selected).toBe(true);
  expect(screen.queryByText('Could not update saved exercise. Try again.')).toBeNull();
  expect(trainingApi.bookmarkExercise).toHaveBeenCalledWith(1);

  // Clicking again unbookmarks and switches back to unsaved.
  fireEvent.press(unsaveButton);
  const restored = await screen.findByLabelText('Save Bench press');
  expect(restored.props.accessibilityState.selected).toBe(false);
  expect(trainingApi.unbookmarkExercise).toHaveBeenCalledWith(1);
});

test('filters saved exercises via filter popup in both routine and workout pickers', async () => {
  const savedExercise = { ...exampleExercise, id: 2, name: 'Saved squat', bookmarked: true };
  jest
    .mocked(trainingApi.exercises)
    .mockImplementation(async (_parts, offset, _signal, _name, _activity, bookmarked) => ({
      items: bookmarked ? [savedExercise] : [exampleExercise, savedExercise],
      limit: 20,
      offset,
    }));

  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByText('Start workout'));
  fireEvent.press(await screen.findByText('Add exercise'));
  expect(await screen.findByLabelText('Save Bench press')).toBeTruthy();
  expect(screen.getByLabelText('Remove Saved squat from saved')).toBeTruthy();

  // Cancel in filter popup leaves saved filter unchanged.
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  const checkbox = await screen.findByRole('checkbox', { name: 'Saved exercises only' });
  expect(checkbox.props.accessibilityState.checked).toBe(false);
  fireEvent.press(checkbox);
  fireEvent.press(screen.getByText('Cancel'));
  expect(screen.queryByLabelText('Remove saved exercises filter')).toBeNull();

  // Save in filter popup requests bookmarked=true and displays active Saved badge.
  fireEvent.press(screen.getByLabelText(/^Filter body parts/));
  fireEvent.press(await screen.findByRole('checkbox', { name: 'Saved exercises only' }));
  fireEvent.press(screen.getByLabelText('Save filters'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), '', '', true),
  );
  expect(screen.getByLabelText('Filter body parts (1 active)')).toBeTruthy();
  expect(screen.getByLabelText('Remove saved exercises filter')).toBeTruthy();
  expect(await screen.findByText('Saved squat')).toBeTruthy();
  expect(screen.queryByText('Bench press')).toBeNull();

  // Unbookmarking the only saved exercise while saved filter is active removes it and shows empty state.
  fireEvent.press(screen.getByLabelText('Remove Saved squat from saved'));
  expect(await screen.findByText('No saved exercises match your filters.')).toBeTruthy();

  // Removing the Saved filter badge restores unfiltered list.
  fireEvent.press(screen.getByLabelText('Remove saved exercises filter'));
  await waitFor(() =>
    expect(trainingApi.exercises).toHaveBeenLastCalledWith([], 0, expect.anything(), ''),
  );
  expect(screen.queryByLabelText('Remove saved exercises filter')).toBeNull();
});

test('selects exercise by tapping its row body and opens details by tapping its image', async () => {
  render(<TrainingWorkspace accountId={1} onSignOut={jest.fn()} />);
  fireEvent.press(await screen.findByLabelText('New routine'));
  fireEvent.press(screen.getByText('Add exercise'));

  const exerciseTitle = await screen.findByText('Bench press');
  fireEvent.press(exerciseTitle);
  expect(screen.getByLabelText('Deselect Bench press')).toBeTruthy();
  expect(screen.getByText('Add exercises (1)')).toBeTruthy();

  fireEvent.press(exerciseTitle);
  expect(screen.getByLabelText('Select Bench press')).toBeTruthy();
  expect(screen.queryByText('Add exercises (1)')).toBeNull();

  fireEvent.press(screen.getByLabelText('Details for Bench press'));
  expect(await screen.findByText('Press with control.')).toBeTruthy();
  expect(screen.queryByText('Add exercises (1)')).toBeNull();
});
