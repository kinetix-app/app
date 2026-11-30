import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { LeagueRules } from '../components/LeagueRules';
import { legacyScoringRules, nameSchema } from '../schemas';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);

test('opens dismissible rule tips without adding details to the rule rows', () => {
  render(
    <LeagueRules
      timezone="Europe/Madrid"
      currentRound={{
        id: 2,
        start_at: '2026-11-15T23:00:00Z',
        end_at: '2026-11-22T23:00:00Z',
        round_frequency: 'weekly',
        scoring_rules: legacyScoringRules,
      }}
      configuredFrequency="monthly"
    />,
  );
  expect(screen.getByRole('header', { name: 'League rules' })).toBeTruthy();
  expect(screen.getByText('Daily credit')).toBeTruthy();
  expect(screen.queryByText(/confirmed repetitions × weight in kg/)).toBeNull();
  fireEvent.press(screen.getByRole('button', { name: 'About score' }));
  expect(screen.getByText(/confirmed repetitions × weight in kg/)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Dismiss rule tip' }));
  expect(screen.queryByText(/confirmed repetitions × weight in kg/)).toBeNull();
  expect(screen.getByText('Weekly · Nov 16, 2026 – Nov 22, 2026')).toBeTruthy();
  expect(screen.getByText('Next round: Monthly')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'About round schedule' }));
  expect(screen.getByText(/Closes Monday at 00:00/)).toBeTruthy();
  expect(screen.getByText(/League timezone: Europe\/Madrid/)).toBeTruthy();
});

test('allows names up to the backend limit', () => {
  expect(nameSchema.safeParse('a'.repeat(200)).success).toBe(true);
  expect(nameSchema.safeParse('a'.repeat(201)).success).toBe(false);
});
