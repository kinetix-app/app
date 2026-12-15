import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useSingleImagePicker, type SingleImageSelection } from './useSingleImagePicker';

const sampleAsset: ImagePickerAsset = { uri: 'file:///photo.webp', width: 100, height: 100 };

function Harness({
  disabled = false,
  onBusy,
  onSelect,
  pick,
}: Readonly<{
  disabled?: boolean;
  onBusy: (busy: boolean) => void;
  onSelect: (asset: ImagePickerAsset) => void;
  pick: () => Promise<SingleImageSelection>;
}>) {
  const { pending, error, choose, clearError } = useSingleImagePicker({
    disabled,
    onBusy,
    onSelect,
    pick,
    fallbackError: 'Fallback error',
  });
  return (
    <View>
      <Text testID="pending">{pending ? 'yes' : 'no'}</Text>
      {error ? <Text testID="error">{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Choose"
        onPress={() => void choose()}
      />
      <Pressable accessibilityRole="button" accessibilityLabel="Clear" onPress={clearError} />
    </View>
  );
}

test('prevents duplicate launches while busy, selects assets, and exposes fallback errors', async () => {
  let resolvePick: (value: SingleImageSelection) => void = () => {};
  const pick = jest.fn(
    () =>
      new Promise<SingleImageSelection>((resolve) => {
        resolvePick = resolve;
      }),
  );
  const onBusy = jest.fn();
  const onSelect = jest.fn();
  render(<Harness onBusy={onBusy} onSelect={onSelect} pick={pick} />);

  fireEvent.press(screen.getByRole('button', { name: 'Choose' }));
  fireEvent.press(screen.getByRole('button', { name: 'Choose' }));
  expect(pick).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('pending').props.children).toBe('yes');
  expect(onBusy).toHaveBeenCalledWith(true);

  resolvePick({ asset: sampleAsset });
  await waitFor(() => expect(screen.getByTestId('pending').props.children).toBe('no'));
  expect(onSelect).toHaveBeenCalledWith(sampleAsset);
  expect(onBusy).toHaveBeenLastCalledWith(false);

  pick.mockRejectedValueOnce(new Error('unexpected'));
  fireEvent.press(screen.getByRole('button', { name: 'Choose' }));
  expect(await screen.findByText('Fallback error')).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: 'Clear' }));
  expect(screen.queryByTestId('error')).toBeNull();
});

test('ignores choose when disabled and handles cancel and returned error', async () => {
  const pick = jest.fn().mockResolvedValueOnce({ error: 'Too large' }).mockResolvedValueOnce(null);
  const onBusy = jest.fn();
  const onSelect = jest.fn();
  const view = render(<Harness disabled onBusy={onBusy} onSelect={onSelect} pick={pick} />);
  fireEvent.press(screen.getByRole('button', { name: 'Choose' }));
  expect(pick).not.toHaveBeenCalled();

  view.rerender(<Harness onBusy={onBusy} onSelect={onSelect} pick={pick} />);
  fireEvent.press(screen.getByRole('button', { name: 'Choose' }));
  expect(await screen.findByText('Too large')).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: 'Choose' }));
  await waitFor(() => expect(pick).toHaveBeenCalledTimes(2));
  expect(screen.queryByTestId('error')).toBeNull();
  expect(onSelect).not.toHaveBeenCalled();
});
