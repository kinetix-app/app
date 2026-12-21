import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PageHeader } from '@/components/PageHeader';
import { spacing, textStyles, usePalette } from '@/theme/tokens';
import { ui } from '@/features/training/components/ui';

/**
 * Shared frame of every form-check step using the app's standard PageHeader convention:
 * optional sticky back header, scrolling body, and bottom action footer.
 */
export function FormCheckScreen({
  overline,
  title,
  onBack,
  backLabel,
  navigationLabel,
  footer,
  scroll = true,
  children,
}: React.PropsWithChildren<{
  overline?: string;
  title?: string;
  onBack?: () => void;
  backLabel?: string;
  navigationLabel?: string;
  /** Kept for compatibility; PageHeader uses the standard chevron-back convention. */
  backIcon?: 'arrow-left' | 'x';
  footer?: React.ReactNode;
  scroll?: boolean;
}>) {
  const p = usePalette();
  const body = scroll ? (
    <ScrollView contentContainerStyle={ui.content} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={[ui.content, { flex: 1 }]}>{children}</View>
  );
  const showHeader = Boolean(onBack || title || overline);
  return (
    <SafeAreaView style={[ui.screen, { backgroundColor: p['surface-100'] }]}>
      {showHeader ? (
        <PageHeader
          sticky
          title={title ?? ''}
          meta={
            overline ? (
              <Text style={[textStyles.overline, { color: p['ink-muted'] }]}>{overline}</Text>
            ) : undefined
          }
          onBack={onBack}
          backLabel={backLabel}
          navigationLabel={navigationLabel ?? backLabel}
        />
      ) : null}
      <View style={ui.screen}>{body}</View>
      {footer ? (
        <View
          style={{
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
            padding: spacing['space-4'],
            gap: spacing['space-2'],
          }}
        >
          {footer}
        </View>
      ) : null}
    </SafeAreaView>
  );
}
