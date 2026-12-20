import { Feather } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTranslation } from '@/i18n/Language';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';

type ToastContextValue = Readonly<{
  showToast: (message: string, duration?: number) => void;
  dismissToast: () => void;
}>;

const ToastContext = createContext<ToastContextValue>({
  showToast: () => undefined,
  dismissToast: () => undefined,
});

export function ToastProvider({ children }: Readonly<React.PropsWithChildren>) {
  const [toast, setToast] = useState<{ id: number; message: string; duration?: number } | null>(
    null,
  );
  const showToast = useCallback((message: string, duration?: number) => {
    setToast({ id: Date.now(), message, duration });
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
}: Readonly<{ message: string; onDismiss: () => void; duration?: number }>) {
  const p = usePalette();
  const t = useTranslation();
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
    const timeout = setTimeout(onDismiss, duration);
    return () => clearTimeout(timeout);
  }, [duration, message, onDismiss]);

  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      <View style={[styles.toast, { backgroundColor: p['surface-200'], borderColor: p.success }]}>
        <Feather name="check-circle" color={p.success} size={20} />
        <Text
          role="status"
          accessibilityLiveRegion="polite"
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
    bottom: spacing['space-3'],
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
