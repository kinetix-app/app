import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AppAction } from '@/components/AppAction';
import { IconButton } from '@/components/IconButton';
import { SurfaceCard } from '@/components/SurfaceCard';
import { LeagueAvatar } from './LeagueAvatar';
import { radii, sizes, spacing, textStyles, usePalette } from '@/theme/tokens';

export function LeagueCard({ children }: Readonly<React.PropsWithChildren>) {
  return <SurfaceCard>{children}</SurfaceCard>;
}

export function LeagueIconButton({
  label,
  icon,
  onPress,
  disabled = false,
}: Readonly<{
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
  disabled?: boolean;
}>) {
  return <IconButton label={label} icon={icon} onPress={onPress} disabled={disabled} />;
}

export function LeagueAction({
  label,
  onPress,
  disabled = false,
  variant = 'neutral',
  icon,
  compact = false,
  fill = false,
}: Readonly<{
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'positive' | 'neutral' | 'danger';
  compact?: boolean;
  fill?: boolean;
  icon?: ComponentProps<typeof Ionicons>['name'];
}>) {
  return (
    <AppAction
      label={label}
      onPress={onPress}
      disabled={disabled}
      variant={variant}
      icon={icon}
      compact={compact}
      fill={fill}
    />
  );
}

export function LeagueRankingRow({
  row,
  current = false,
  lastRoundLoser = false,
  losingStreak = 0,
  accountId,
  onPress,
}: Readonly<{
  row: {
    position: number;
    display_name: string | null;
    score: string;
    picture_url?: string | null;
  };
  accountId: number;
  current?: boolean;
  lastRoundLoser?: boolean;
  losingStreak?: number;
  onPress?: () => void;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  const memberName = row.display_name ?? t('leagues.member');
  let accessibilityHint: string | undefined;
  if (onPress) accessibilityHint = t('leagues.opensMemberScoreHistory');
  const selfLabel = rankingSelfLabel(current, language);
  const effectiveStreak = losingStreak > 0 ? losingStreak : lastRoundLoser ? 1 : 0;
  const showPenalizedBadge = effectiveStreak > 0;
  let loserLabel = '';
  if (effectiveStreak > 1) {
    loserLabel = t('leaguePenaltyDraw.lastRoundLoserStreakA11y', { count: effectiveStreak });
  } else if (showPenalizedBadge) {
    loserLabel = t('leaguePenaltyDraw.lastRoundLoserA11y');
  }
  const loserBadgeText =
    effectiveStreak > 1
      ? t('leaguePenaltyDraw.lastRoundLoserStreakBadge', { count: effectiveStreak })
      : t('leaguePenaltyDraw.lastRoundLoserBadge');
  const Row = onPress ? Pressable : View;
  return (
    <Row
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityHint={accessibilityHint}
      accessible
      accessibilityLabel={`#${row.position} ${memberName}: ${row.score} ${getTranslation(language)('leagues.points')}${selfLabel}${loserLabel}`}
      style={[
        leagueStyles.ranking,
        { backgroundColor: current ? p['brand-soft'] : p['surface-300'] },
      ]}
    >
      <Text
        style={[textStyles['title-md'], { color: p['brand-ink'], fontVariant: ['tabular-nums'] }]}
      >
        #{row.position}
      </Text>
      <LeagueAvatar
        accountId={accountId}
        path={row.picture_url}
        name={memberName}
        member
        size={36}
      />
      <View style={{ flex: 1, minWidth: 0, gap: spacing['space-1'] }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: spacing['space-2'],
          }}
        >
          <Text style={[textStyles.label, { color: p.ink }]}>{memberName}</Text>
          {showPenalizedBadge ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing['space-1'],
                paddingHorizontal: spacing['space-2'],
                paddingVertical: 2,
                borderRadius: radii['radius-pill'],
                borderWidth: 1,
                borderColor: p.warning,
                backgroundColor: p['surface-200'],
              }}
            >
              <Ionicons name="flame" size={12} color={p.warning} />
              <Text style={[textStyles.caption, { color: p.warning }]}>{loserBadgeText}</Text>
            </View>
          ) : null}
        </View>
        {current ? (
          <Text style={[textStyles['body-sm'], { color: p['brand-ink'] }]}>
            {getTranslation(language)('leagues.you_715a9a')}
          </Text>
        ) : null}
      </View>
      <View style={{ flexShrink: 1, alignItems: 'flex-end' }}>
        <Text
          style={[
            textStyles.label,
            { color: p.ink, fontVariant: ['tabular-nums'], textAlign: 'right' },
          ]}
        >
          {row.score}
        </Text>
        <Text style={[textStyles.caption, { color: p['ink-muted'] }]}>
          {getTranslation(language)('leagues.points')}
        </Text>
      </View>
      {onPress ? <Ionicons name="chevron-forward" size={16} color={p['ink-muted']} /> : null}
    </Row>
  );
}

function rankingSelfLabel(current: boolean, language: 'en' | 'es') {
  if (!current) return '';
  return getTranslation(language)('leagues.you_491fd8');
}

export const leagueStyles = StyleSheet.create({
  card: { padding: spacing['space-4'], borderRadius: radii['radius-lg'], gap: spacing['space-4'] },
  section: { gap: spacing['space-3'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing['space-3'] },
  action: {
    minHeight: sizes['control-height'],
    borderRadius: radii['radius-md'],
    borderWidth: 1,
    paddingHorizontal: spacing['space-4'],
    paddingVertical: spacing['space-3'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing['space-2'],
  },
  ranking: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing['space-3'],
    padding: spacing['space-3'],
    borderRadius: radii['radius-md'],
  },
});

export function LeagueDropdownTrigger({
  label,
  value,
  detail,
  icon,
  expanded,
  disabled,
  onPress,
}: Readonly<{
  label: string;
  value: string;
  detail?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  expanded: boolean;
  disabled?: boolean;
  onPress: () => void;
}>) {
  const p = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        leagueStyles.row,
        {
          minHeight: sizes['control-height'],
          padding: spacing['space-3'],
          borderRadius: radii['radius-md'],
          backgroundColor: p['surface-300'],
          borderWidth: 1,
          borderColor: p['line-strong'],
        },
      ]}
    >
      {icon ? <Ionicons name={icon} size={20} color={p['brand-ink']} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[textStyles.label, { color: p.ink }]}>{value}</Text>
        {detail ? (
          <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>{detail}</Text>
        ) : null}
      </View>
      <Ionicons name="chevron-down" size={18} color={p['ink-muted']} />
    </Pressable>
  );
}
