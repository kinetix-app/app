import type { ImagePickerAsset } from 'expo-image-picker';
import { useRef, useState } from 'react';

export type SingleImageSelection = { asset: ImagePickerAsset } | { error: string } | null;

type UseSingleImagePickerOptions = Readonly<{
  disabled?: boolean;
  onBusy: (busy: boolean) => void;
  onSelect: (asset: ImagePickerAsset) => void;
  pick: () => Promise<SingleImageSelection>;
  fallbackError: string;
}>;

export function useSingleImagePicker({
  disabled = false,
  onBusy,
  onSelect,
  pick,
  fallbackError,
}: UseSingleImagePickerOptions) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);

  function setBusy(value: boolean) {
    busy.current = value;
    setPending(value);
    onBusy(value);
  }

  async function choose() {
    if (busy.current || disabled) return;
    setBusy(true);
    setError('');
    try {
      const result = await pick();
      if (!result) return;
      if ('error' in result) {
        setError(result.error);
        return;
      }
      onSelect(result.asset);
    } catch {
      setError(fallbackError);
    } finally {
      setBusy(false);
    }
  }

  function clearError() {
    setError('');
  }

  return { pending, error, choose, clearError };
}
