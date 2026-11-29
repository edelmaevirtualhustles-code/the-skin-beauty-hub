import { forwardRef, useId, useState } from 'react';
import { Pressable, StyleSheet, TextInput, type TextInputInstance, type TextInputProps, View, type TextStyle } from 'react-native';
import { colors, layout, radius, space, typography } from '@/theme/theme';
import { AppText } from './AppText';

export type TextFieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  /** Short help shown under the label. */
  hint?: string;
  /** Plain-language error shown next to the field. */
  error?: string | null;
  /** Adds a Show/Hide control for passwords. */
  revealable?: boolean;
};

export const TextField = forwardRef<TextInputInstance, TextFieldProps>(function TextField(
  { label, hint, error, revealable, secureTextEntry, onFocus, onBlur, multiline, ...rest },
  ref,
) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const hidden = Boolean(secureTextEntry) && !revealed;
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ');

  return (
    <View style={styles.wrapper}>
      <AppText variant="label" nativeID={`${id}-label`}>
        {label}
      </AppText>
      {hint ? (
        <AppText variant="supporting" tone="muted" nativeID={`${id}-hint`}>
          {hint}
        </AppText>
      ) : null}
      <View style={styles.row}>
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityLabelledBy={`${id}-label`}
          aria-describedby={describedBy || undefined}
          aria-invalid={error ? true : undefined}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.text.muted}
          secureTextEntry={hidden}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            multiline && styles.multiline,
            revealable && styles.inputWithToggle,
            focused && styles.inputFocused,
            error ? styles.inputError : null,
          ]}
          {...rest}
        />
        {revealable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            onPress={() => setRevealed((v) => !v)}
            style={styles.toggle}
          >
            <AppText variant="label" tone="brand">
              {revealed ? 'Hide' : 'Show'}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <AppText variant="supporting" tone="error" nativeID={`${id}-error`} accessibilityLiveRegion="polite" role="alert">
          {error}
        </AppText>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrapper: { gap: space.xs, alignSelf: 'stretch' },
  row: { position: 'relative', justifyContent: 'center' },
  input: {
    ...(typography.body as TextStyle),
    maxWidth: undefined,
    color: colors.text.primary,
    backgroundColor: colors.surface.alt,
    borderColor: colors.border.input,
    borderWidth: 1,
    borderRadius: radius.control,
    minHeight: layout.minTouchTarget,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    marginTop: space.xs,
  },
  multiline: { minHeight: 112, textAlignVertical: 'top' },
  inputWithToggle: { paddingRight: 72 },
  inputFocused: {
    borderColor: colors.border.focus,
    borderWidth: layout.focusRingWidth,
    // Web: the 2px burgundy border is the focus indicator.
    outlineStyle: 'none',
  } as unknown as TextStyle,
  inputError: { borderColor: colors.semantic.error, borderWidth: layout.focusRingWidth },
  toggle: {
    position: 'absolute',
    right: space.xs,
    top: space.xs,
    minHeight: layout.minTouchTarget,
    minWidth: layout.minTouchTarget,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
