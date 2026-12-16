import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { radii, spacing, textStyles, usePalette } from '@/theme/tokens';

type InvitationProps = Readonly<{ accountId: number; leagueId?: number }>;

export function InvitePerson(_props: InvitationProps) {
  return null;
}

export function IncomingLeagueInvitations({ accountId: _accountId }: InvitationProps) {
  return null;
}

export function DirectInvitationDetail({
  accountId: _accountId,
  id: _id,
  onBack,
}: Readonly<{ accountId: number; id: number; onBack: () => void }>) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, padding: spacing['space-4'], gap: spacing['space-4'] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={onBack}
        style={{
          minHeight: 44,
          minWidth: 44,
          borderRadius: radii['radius-pill'],
          justifyContent: 'center',
        }}
      >
        <Text style={[textStyles['body-md'], { color: p.ink }]}>← Back</Text>
      </Pressable>
      <Text style={[textStyles['title-lg'], { color: p.ink }]}>League invitation</Text>
      <Text style={[textStyles['body-md'], { color: p['ink-muted'] }]}>
        Invitation unavailable.
      </Text>
    </View>
  );
}
