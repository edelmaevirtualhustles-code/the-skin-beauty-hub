import { Text, type TextProps, type TextStyle } from 'react-native';
import { useFontStyle } from '@/theme/FontStyle';
import { colors, headingFamily, layout, typography, type TypographyRole } from '@/theme/theme';

type Tone = 'default' | 'muted' | 'brand' | 'onBrand' | 'error' | 'success' | 'warning';

const toneColor: Record<Tone, string> = {
  default: colors.text.primary,
  muted: colors.text.muted,
  brand: colors.brand.primary,
  onBrand: colors.text.onBrand,
  error: colors.semantic.error,
  success: colors.semantic.success,
  warning: colors.semantic.warning,
};

const headingRoles: TypographyRole[] = ['pageHeading', 'sectionHeading', 'cardHeading'];

export type AppTextProps = TextProps & {
  variant?: TypographyRole;
  /** Muted is only allowed on Pure White backgrounds. */
  tone?: Tone;
};

export function AppText({ variant = 'body', tone, style, children, ...rest }: AppTextProps) {
  const fontStyle = useFontStyle();
  const isHeading = headingRoles.includes(variant);
  const resolvedTone: Tone = tone ?? (variant === 'pageHeading' || variant === 'overline' ? 'brand' : 'default');
  const base: TextStyle = {
    ...typography[variant],
    ...(isHeading ? { fontFamily: headingFamily(fontStyle) } : null),
    color: toneColor[resolvedTone],
    ...(variant === 'body' ? { maxWidth: layout.maxTextWidth } : null),
    ...(variant === 'overline' ? { textTransform: 'uppercase', letterSpacing: 1 } : null),
  };
  return (
    <Text
      accessibilityRole={isHeading ? 'header' : undefined}
      // aria-level gives web screen readers a proper heading outline.
      aria-level={variant === 'pageHeading' ? 1 : variant === 'sectionHeading' ? 2 : variant === 'cardHeading' ? 3 : undefined}
      style={[base, style]}
      {...rest}
    >
      {children}
    </Text>
  );
}
