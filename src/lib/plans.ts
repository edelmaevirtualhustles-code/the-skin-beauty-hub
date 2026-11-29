/**
 * Membership pricing and the "simple pricing" promise, in one place so every
 * screen (and the landing page copy) says the same thing. Prices are USD.
 * Decided by Edel on 29 Nov 2026: $149 one-time setup, then $59 a week.
 */
export const SETUP_FEE = 149;
export const WEEKLY_PRICE = 59;

/** 52 weeks over 12 months, rounded to whole dollars: $59 a week is about $256 a month. */
export function monthlyEquivalent(weeklyPrice: number): number {
  return Math.round((weeklyPrice * 52) / 12);
}

const usd = (n: number) => '$' + String(n);

export const PRICE_LINE = `${usd(WEEKLY_PRICE)} a week, about ${usd(monthlyEquivalent(WEEKLY_PRICE))} a month`;
export const SETUP_FEE_LINE = `One-time setup: ${usd(SETUP_FEE)}`;

/** The three promises shown wherever price appears. */
export const PRICING_PROMISES = [
  'Cancel any time, straight from Settings',
  'No contract',
  'No add-ons and no per-message fees',
] as const;

export const START_NOW = {
  title: 'Start today',
  body: 'You start as soon as you finish setup. Your place in the next cohort’s 4-week guided activation is a bonus, not a waitlist.',
} as const;

export const FOUNDERS_LINE = 'Founding members keep their price and their bonuses for as long as they stay a member.';

export const SUPPORT = {
  email: 'admin@virtualhustles.com',
  replyTime: 'We reply within 24 to 48 hours.',
} as const;
