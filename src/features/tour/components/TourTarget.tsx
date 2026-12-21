import React, { useCallback, useEffect, useRef } from 'react';
import { Platform, View, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';
import { radii, usePalette } from '@/theme/tokens';
import type { TargetRect, TourTargetId } from '../types';
import { useOptionalTour } from './TourContext';

/**
 * Registers a real interactive control with the guided tour so it can be highlighted
 * and measured cleanly without replacing or duplicating the underlying control.
 */
export function TourTarget({
  id,
  style,
  borderRadius = radii['radius-md'],
  children,
}: React.PropsWithChildren<{
  id: TourTargetId;
  style?: StyleProp<ViewStyle>;
  borderRadius?: number;
}>) {
  const p = usePalette();
  const tour = useOptionalTour();
  const ref = useRef<ViewInstance | null>(null);
  const highlighted = tour?.activeTarget === id;

  const measure = useCallback((): Promise<TargetRect | null> => {
    return new Promise((resolve) => {
      const node = ref.current;
      if (!node || typeof node.measureInWindow !== 'function') {
        resolve(null);
        return;
      }
      node.measureInWindow((x: number, y: number, width: number, height: number) => {
        if (Number.isFinite(x) && Number.isFinite(y) && width > 0 && height > 0) {
          resolve({ x, y, width, height });
        } else {
          resolve(null);
        }
      });
    });
  }, []);

  useEffect(() => {
    if (!tour) return;
    return tour.registerTarget(id, measure);
  }, [tour, id, measure]);

  // On web, scroll the highlighted target into view if needed.
  useEffect(() => {
    if (!highlighted || Platform.OS !== 'web') return;
    const node = ref.current as unknown as { scrollIntoView?: (arg?: unknown) => void } | null;
    if (node && typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      const timer = setTimeout(() => tour?.remeasureActiveTarget(), 180);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [highlighted, tour]);

  return (
    <View
      ref={ref}
      collapsable={false}
      onLayout={() => {
        if (highlighted) tour?.remeasureActiveTarget();
      }}
      style={[
        style,
        highlighted && {
          borderRadius,
          borderWidth: 3,
          borderColor: p.brand,
          zIndex: 20,
        },
      ]}
    >
      {children}
    </View>
  );
}
