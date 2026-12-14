import { AnchoredPicker } from '@/components/AnchoredPicker';
import { getTranslation } from '@/i18n/catalog';
import { useLanguage } from '@/i18n/Language';
import { textStyles, usePalette } from '@/theme/tokens';
import React from 'react';
import { Text } from 'react-native';
import { roundFrequencyOptions } from '../roundSchedule';
import type { RoundFrequency } from '../schemas';

export function LeagueFrequencyPicker({
  value,
  onChange,
  disabled,
}: Readonly<{
  value: RoundFrequency;
  onChange: (value: RoundFrequency) => void;
  disabled: boolean;
}>) {
  const language = useLanguage();
  const t = getTranslation(language);
  const p = usePalette();
  return (
    <>
      <Text style={[textStyles.label, { color: p.ink }]}>{t('leagues.roundFrequency')}</Text>
      <AnchoredPicker
        selection={value}
        options={roundFrequencyOptions(language)}
        onSelect={onChange}
        labelPrefix={t('leagues.roundFrequency')}
        fallbackLabel={t('leagues.roundFrequency')}
        closeLabel={t('leagues.closeRoundFrequency')}
        icon="calendar-outline"
        disabled={disabled}
      />
    </>
  );
}
