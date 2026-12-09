import Ionicons from '@expo/vector-icons/Ionicons';
import { useLanguage, useTranslation } from '@/i18n/Language';
import { sizes, textStyles, usePalette } from '@/theme/tokens';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { ScoringFormula, ScoringRules } from '../schemas';
import {
  dailyCreditSummary,
  scoringFormulaExplanation,
  scoringFormulaLabel,
} from '../scoringRules';
import { LeagueDialog } from './LeagueDialog';
import { LeagueCard, leagueStyles } from './LeagueUI';

export function LeagueFormulaDialog({
  formula,
  rules,
  onClose,
}: Readonly<{ formula: ScoringFormula; rules?: ScoringRules; onClose: () => void }>) {
  const language = useLanguage();
  const p = usePalette();
  return (
    <LeagueDialog title={scoringFormulaLabel(formula, language)} onClose={onClose}>
      <Text style={[textStyles.body, { color: p.ink }]}>
        {scoringFormulaExplanation(formula, language)}
      </Text>
      {rules ? (
        <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
          {dailyCreditSummary(rules, language)}
        </Text>
      ) : null}
    </LeagueDialog>
  );
}

export function LeagueFormulaInfo({
  formula,
  rules,
}: Readonly<{ formula: ScoringFormula; rules?: ScoringRules }>) {
  const language = useLanguage();
  const t = useTranslation();
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const label = scoringFormulaLabel(formula, language);
  return (
    <LeagueCard>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('leagues.aboutScoringFormula', { formula: label })}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          leagueStyles.row,
          { minHeight: sizes['tap-min'], opacity: pressed ? 0.65 : 1 },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[textStyles.label, { color: p.ink }]}>{label}</Text>
          {rules ? (
            <Text style={[textStyles['body-sm'], { color: p['ink-muted'] }]}>
              {dailyCreditSummary(rules, language)}
            </Text>
          ) : null}
        </View>
        <Ionicons name="information-circle-outline" size={20} color={p['ink-muted']} />
      </Pressable>
      {open ? (
        <LeagueFormulaDialog formula={formula} rules={rules} onClose={() => setOpen(false)} />
      ) : null}
    </LeagueCard>
  );
}
