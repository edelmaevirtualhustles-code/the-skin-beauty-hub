/**
 * The Skin & Beauty Hub design tokens.
 *
 * This is the single source of truth for colour, type, spacing, radius and
 * elevation on web, PWA and native. Screens and components must read from
 * here; no screen hard-codes a colour or font size.
 */

export const colors = {
  brand: {
    /** Signature Burgundy: primary buttons, selected nav, key headings. */
    primary: '#650D28',
    /** Deep Burgundy: sidebar background, hover and pressed states. */
    deep: '#400919',
  },
  surface: {
    /** Pure White: primary background, text on burgundy. */
    base: '#FFFFFF',
    /** Soft Blush: secondary cards and subtle section backgrounds. */
    blush: '#F8F3F4',
    /** Off White: input fills and table stripes. */
    alt: '#F8F8F8',
  },
  text: {
    /** Black: readable body text. */
    primary: '#000000',
    /** Muted Grey: supporting labels on Pure White only (fails AA on blush). */
    muted: '#757575',
    /** Text placed on burgundy surfaces. */
    onBrand: '#FFFFFF',
  },
  border: {
    /** Soft Border: decorative dividers and card outlines only (1.4:1). */
    soft: '#E6DADF',
    /** Input, checkbox and radio boundaries (needs 3:1). */
    input: '#757575',
    /** Focus ring colour, always drawn 2px wide. */
    focus: '#650D28',
  },
  /** Proposed semantic colours (awaiting approval, see spec Open questions). */
  semantic: {
    error: '#B3261E',
    success: '#1E7B4A',
    warning: '#8A5A00',
  },
} as const;

/** Montserrat font family names, as registered by expo-font. */
export const fontFamily = {
  regular: 'Montserrat_400Regular',
  medium: 'Montserrat_500Medium',
  semibold: 'Montserrat_600SemiBold',
} as const;

type TypeRole = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight: '400' | '500' | '600';
};

/**
 * Type scale. React Native sizes are density-independent and follow the
 * system font scale; on web they are converted to rem by react-native-web
 * styles when the user zooms. Nothing renders below 13.
 */
export const typography = {
  pageHeading: { fontFamily: fontFamily.semibold, fontSize: 30, lineHeight: 38, fontWeight: '600' },
  sectionHeading: { fontFamily: fontFamily.semibold, fontSize: 22, lineHeight: 29, fontWeight: '600' },
  cardHeading: { fontFamily: fontFamily.semibold, fontSize: 17, lineHeight: 23, fontWeight: '600' },
  body: { fontFamily: fontFamily.regular, fontSize: 16, lineHeight: 26, fontWeight: '400' },
  label: { fontFamily: fontFamily.medium, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  supporting: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 19, fontWeight: '400' },
  button: { fontFamily: fontFamily.medium, fontSize: 16, lineHeight: 20, fontWeight: '500' },
  overline: { fontFamily: fontFamily.semibold, fontSize: 13, lineHeight: 18, fontWeight: '600' },
} as const satisfies Record<string, TypeRole>;

export type TypographyRole = keyof typeof typography;

/** 4px base spacing scale. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  huge: 64,
} as const;

export const radius = {
  control: 8,
  card: 12,
  sheet: 16,
  pill: 999,
} as const;

export const layout = {
  gutterMobile: 16,
  gutterDesktop: 32,
  /** Sidebar layout switches on at this width. */
  desktopBreakpoint: 1024,
  /** About 70 characters of body text. */
  maxTextWidth: 640,
  /** Comfortable width for forms and onboarding. */
  maxFormWidth: 480,
  minTouchTarget: 48,
  focusRingWidth: 2,
} as const;

/** The only shadow allowed: floating menus. */
export const elevation = {
  floating: {
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
} as const;

export const theme = { colors, fontFamily, typography, space, radius, layout, elevation } as const;
export type Theme = typeof theme;
