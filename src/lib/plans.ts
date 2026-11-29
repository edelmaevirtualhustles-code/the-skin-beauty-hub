/**
 * Membership pricing and the "simple pricing" promise, in one place so every
 * screen (and the landing page copy) says the same thing. Prices are USD.
 * Source: the Demand, Gaps and App Review, recommendations 1 to 3.
 */
export const ONBOARDING_FEE = 149;

export type PlanId = 'weekly' | 'monthly';

export type Plan = { id: PlanId; name: string; price: number; per: 'week' | 'month'; summary: string };

/** 52 weeks over 12 months, rounded to whole dollars: $49 a week is about $212 a month. */
export function monthlyEquivalent(weeklyPrice: number): number {
  return Math.round((weeklyPrice * 52) / 12);
}

const usd = (n: number) => '$' + String(n);

export const PLANS: readonly Plan[] = [
  { id: 'weekly', name: 'Weekly', price: 49, per: 'week', summary: `${usd(49)} a week, about ${usd(monthlyEquivalent(49))} a month` },
  { id: 'monthly', name: 'Monthly', price: 179, per: 'month', summary: `${usd(179)} a month` },
];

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

export const ONBOARDING_FEE_LINE = `One-time onboarding: ${usd(ONBOARDING_FEE)}`;
