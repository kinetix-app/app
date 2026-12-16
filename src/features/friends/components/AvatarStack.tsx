import React from 'react';
import { View } from 'react-native';
import { radii, usePalette } from '@/theme/tokens';
import { PersonAvatar } from './PersonAvatar';

type StackPerson = Readonly<{ id: number; display_name: string | null; has_picture?: boolean }>;

/** Overlapping profile pictures, the first one on top, as on a collaborative post. */
export function AvatarStack({
  accountId,
  people,
  size = 32,
  max = 2,
}: Readonly<{ accountId: number; people: readonly StackPerson[]; size?: number; max?: number }>) {
  const p = usePalette();
  const shown = people.slice(0, max);
  const overlap = Math.round(size * 0.35);
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ flexDirection: 'row' }}
    >
      {shown.map((person, position) => (
        <View
          key={person.id}
          style={{
            marginLeft: position ? -overlap : 0,
            zIndex: shown.length - position,
            borderRadius: radii['radius-pill'],
            borderWidth: 2,
            borderColor: p['surface-200'],
          }}
        >
          <PersonAvatar accountId={accountId} person={person} size={size} />
        </View>
      ))}
    </View>
  );
}
