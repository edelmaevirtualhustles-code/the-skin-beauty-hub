import { colors } from './theme';
import { AA_LARGE_OR_UI, AA_TEXT, contrastRatio } from './contrast';

/**
 * Every foreground/background pairing the components actually use.
 * CI fails if a token change breaks WCAG 2.2 AA.
 */
const textPairs: [string, string, string][] = [
  ['body text on white', colors.text.primary, colors.surface.base],
  ['body text on blush', colors.text.primary, colors.surface.blush],
  ['body text on off white', colors.text.primary, colors.surface.alt],
  ['muted label on white', colors.text.muted, colors.surface.base],
  ['burgundy heading on white', colors.brand.primary, colors.surface.base],
  ['burgundy text on blush', colors.brand.primary, colors.surface.blush],
  ['white on burgundy button', colors.text.onBrand, colors.brand.primary],
  ['white on deep burgundy', colors.text.onBrand, colors.brand.deep],
  ['error text on white', colors.semantic.error, colors.surface.base],
  ['success text on white', colors.semantic.success, colors.surface.base],
  ['warning text on white', colors.semantic.warning, colors.surface.base],
  ['error text on blush', colors.semantic.error, colors.surface.blush],
  ['success text on blush', colors.semantic.success, colors.surface.blush],
  ['warning text on blush', colors.semantic.warning, colors.surface.blush],
];

const uiPairs: [string, string, string][] = [
  ['input border on white', colors.border.input, colors.surface.base],
  ['input border on off white', colors.border.input, colors.surface.alt],
  ['focus ring on white', colors.border.focus, colors.surface.base],
  ['focus ring on blush', colors.border.focus, colors.surface.blush],
];

describe('colour contrast (WCAG 2.2 AA)', () => {
  test.each(textPairs)('%s passes 4.5:1', (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  test.each(uiPairs)('%s passes 3:1', (_name, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_LARGE_OR_UI);
  });

  test('muted grey on blush is known to fail, so it must never be used there', () => {
    expect(contrastRatio(colors.text.muted, colors.surface.blush)).toBeLessThan(AA_TEXT);
  });

  test('soft border is decorative only and too faint for input boundaries', () => {
    expect(contrastRatio(colors.border.soft, colors.surface.base)).toBeLessThan(AA_LARGE_OR_UI);
  });

  test('matches the ratios published in the spec', () => {
    expect(contrastRatio(colors.brand.primary, colors.surface.base)).toBeCloseTo(12.8, 0);
    expect(contrastRatio(colors.text.primary, colors.surface.base)).toBeCloseTo(21, 0);
  });
});
