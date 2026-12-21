import { Feather } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';

export type ToastVariant = 'success' | 'error';

type ToastContextValue = Readonly<{
  showToast: (message: string, duration?: number, variant?: ToastVariant) => void;
  dismissToast: () => void;
}>;

const ToastContext = createContext<ToastContextValue>({
  showToast: () => undefined,
  dismissToast: () => undefined,
});

export function ToastProvider({ children }: Readonly<React.PropsWithChildren>) {
  const [toast, setToast] = useState<{
    id: number;
    message: string;
    duration?: number;
    variant?: ToastVariant;
  } | null>(null);
  const showToast = useCallback((message: string, duration?: number, variant?: ToastVariant) => {
    setToast({ id: Date.now(), message, duration, variant });
  }, []);
  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);
  const contextValue = useMemo(() => ({ showToast, dismissToast }), [showToast, dismissToast]);

  return (
    <ToastContext.Provider value={contextValue}>
      <View style={styles.providerRoot}>
        {children}
        {toast ? (
          <Toast
            key={toast.id}
            message={toast.message}
            duration={toast.duration}
            variant={toast.variant}
            onDismiss={dismissToast}
          />
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

export function Toast({
  message,
  onDismiss,
  duration = 4000,
  variant = 'success',
}: Readonly<{
  message: string;
  onDismiss: () => void;
  duration?: number;
  variant?: ToastVariant;
}>) {
  const p = usePalette();
  const t = useTranslation();
  const insets = useSafeAreaInsets();
  const isError = variant === 'error';
  const accent = isError ? p.danger : p.success;
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
    const timeout = setTimeout(onDismiss, duration);
    return () => clearTimeout(timeout);
  }, [duration, message, onDismiss]);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { bottom: insets.bottom + spacing['space-3'] }]}
    >
      <View style={[styles.toast, { backgroundColor: p['surface-200'], borderColor: accent }]}>
        <Feather name={isError ? 'alert-circle' : 'check-circle'} color={accent} size={20} />
        <Text
          role={isError ? 'alert' : 'status'}
          accessibilityLiveRegion={isError ? 'assertive' : 'polite'}
          style={[styles.message, { color: p.ink }]}
        >
          {message}
        </Text>
        <Pressable
          accessibilityLabel={t('accountsUi.dismiss_notification')}
          accessibilityRole="button"
          onPress={onDismiss}
          style={styles.dismiss}
        >
          <Feather name="x" color={p['ink-muted']} size={17} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  providerRoot: { flex: 1 },
  overlay: {
    position: 'absolute',
    left: spacing['space-4'],
    right: spacing['space-4'],
    alignItems: 'center',
    zIndex: 5,
  },
  toast: {
    width: '100%',
    maxWidth: 360,
    paddingLeft: spacing['space-3'],
    paddingRight: spacing['space-1'],
    gap: spacing['space-2'],
    borderRadius: radii['radius-md'],
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  message: { ...textStyles.label, flex: 1 },
  dismiss: {
    width: sizes['tap-min'],
    height: sizes['tap-min'],
    alignItems: 'center',
    justifyContent: 'center',
  },
});
