import { formatEuroPrice, formatPlanDate, formatResetLabel } from '../format';

describe('subscription formatting helpers', () => {
  it('formats dates and handles null/invalid values', () => {
    expect(formatPlanDate(null, 'en')).toBeNull();
    expect(formatPlanDate(undefined, 'es')).toBeNull();
    expect(formatPlanDate('not-a-date', 'en')).toBeNull();
    expect(formatPlanDate('2026-12-31T10:00:00Z', 'en')).toMatch(/31.*Dec.*2026/);
    expect(formatPlanDate('2026-12-31T10:00:00Z', 'es')).toMatch(/31.*dic.*2026/i);
  });

  it('formats euro prices in English and Spanish and handles invalid input', () => {
    expect(formatEuroPrice('4.99', 'en')).toBe('€4.99');
    expect(formatEuroPrice('4.99', 'es')).toBe('4,99 €');
    expect(formatEuroPrice('invalid', 'en')).toBe('€invalid');
  });

  it('formats reset labels with and without a concrete date', () => {
    expect(formatResetLabel('2027-01-20T10:00:00Z', 30, 'en')).toMatch(/Resets 20.*Jan.*2027/);
    expect(formatResetLabel(null, 30, 'en')).toBe('Resets 30 days after your first result');
    expect(formatResetLabel(undefined, 30, 'es')).toBe(
      'Se reinicia 30 días tras tu primer resultado',
    );
  });
});
