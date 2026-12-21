import { getTranslation } from '@/i18n/catalog';
import type { Language } from '@/i18n/Language';

export function formatPlanDate(iso: string | null | undefined, language: Language): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  const locale = language === 'es' ? 'es-ES' : 'en-GB';
  return parsed.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatEuroPrice(rawPrice: string, language: Language): string {
  const numeric = Number(rawPrice);
  if (!Number.isFinite(numeric)) return `€${rawPrice}`;
  const formatted = numeric.toFixed(2);
  if (language === 'es') return `${formatted.replace('.', ',')} €`;
  return `€${formatted}`;
}

export function formatResetLabel(
  resetsAt: string | null | undefined,
  billingDays: number,
  language: Language,
): string {
  const t = getTranslation(language);
  const formatted = formatPlanDate(resetsAt, language);
  if (formatted) return t('subscriptions.resetsOnDate', { date: formatted });
  return t('subscriptions.resetsAfterFirstResult', { days: billingDays });
}
