import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Card, ChoiceList, Notice, Screen, StepIndicator, TextField } from '@/components/ui';
import { contrastRatio } from '@/theme/contrast';
import { colors, radius, space, typography, type TypographyRole } from '@/theme/theme';

const swatches: { token: string; name: string; hex: string; use: string }[] = [
  { token: 'brand.primary', name: 'Signature Burgundy', hex: colors.brand.primary, use: 'Primary buttons, selected nav, key headings' },
  { token: 'brand.deep', name: 'Deep Burgundy', hex: colors.brand.deep, use: 'Sidebar, hover and pressed states' },
  { token: 'surface.base', name: 'Pure White', hex: colors.surface.base, use: 'Page background, text on burgundy' },
  { token: 'surface.blush', name: 'Soft Blush', hex: colors.surface.blush, use: 'Secondary cards' },
  { token: 'surface.alt', name: 'Off White', hex: colors.surface.alt, use: 'Input fills, table stripes' },
  { token: 'text.primary', name: 'Black', hex: colors.text.primary, use: 'Body text' },
  { token: 'border.soft', name: 'Soft Border', hex: colors.border.soft, use: 'Decorative dividers only' },
  { token: 'text.muted', name: 'Muted Grey', hex: colors.text.muted, use: 'Labels on white only; input borders' },
  { token: 'semantic.error', name: 'Error (proposed)', hex: colors.semantic.error, use: 'Errors, with icon and text' },
  { token: 'semantic.success', name: 'Success (proposed)', hex: colors.semantic.success, use: 'Confirmations, with icon and text' },
  { token: 'semantic.warning', name: 'Warning (proposed)', hex: colors.semantic.warning, use: 'Warnings, with icon and text' },
];

const typeRoles: [TypographyRole, string][] = [
  ['pageHeading', 'Main page heading'],
  ['sectionHeading', 'Section heading'],
  ['cardHeading', 'Card heading'],
  ['body', 'Body text for reading'],
  ['label', 'Field and supporting label'],
  ['supporting', 'Supporting text'],
  ['overline', 'Overline'],
];

/** Living documentation of the tokens and components, rendered from the real code. */
export default function DesignSystem() {
  const [choice, setChoice] = useState<'a' | 'b' | null>('a');
  const [text, setText] = useState('');
  const [errorText, setErrorText] = useState('');
  const [secret, setSecret] = useState('example-password');
  const [busy, setBusy] = useState(false);

  return (
    <Screen title="Design system" width="content">
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Design system</AppText>
        <AppText variant="pageHeading">The Skin &amp; Beauty Hub</AppText>
        <AppText>Every screen uses these tokens and components. Values come straight from src/theme/theme.ts.</AppText>
      </View>

      <AppText variant="sectionHeading">Colour</AppText>
      <View style={styles.grid}>
        {swatches.map((s) => {
          const onWhite = contrastRatio(s.hex, colors.surface.base);
          return (
            <Card key={s.token} style={styles.swatchCard}>
              <View style={[styles.swatch, { backgroundColor: s.hex }]} accessibilityElementsHidden importantForAccessibility="no" />
              <AppText variant="cardHeading">{s.name}</AppText>
              <AppText variant="label">
                {s.hex} · {s.token}
              </AppText>
              <AppText variant="supporting">{s.use}</AppText>
              <AppText variant="supporting" tone="muted">
                {onWhite.toFixed(1)}:1 on white
              </AppText>
            </Card>
          );
        })}
      </View>

      <AppText variant="sectionHeading">Typography</AppText>
      <Card>
        {typeRoles.map(([role, sample]) => (
          <View key={role} style={{ gap: space.xs }}>
            <AppText variant={role}>{sample}</AppText>
            <AppText variant="supporting" tone="muted">
              {role}: {['pageHeading', 'sectionHeading', 'cardHeading'].includes(role) ? 'Heading font (Elegant or Modern)' : 'Poppins'} {typography[role].fontWeight}, {typography[role].fontSize}/{typography[role].lineHeight}
            </AppText>
          </View>
        ))}
      </Card>

      <AppText variant="sectionHeading">Buttons</AppText>
      <Card>
        <Button label="Primary action" onPress={() => setBusy((b) => !b)} />
        <Button label="Secondary action" variant="secondary" onPress={() => setBusy((b) => !b)} />
        <Button label="Tertiary link" variant="tertiary" onPress={() => setBusy((b) => !b)} />
        <Button label="Saving" loading={busy} onPress={() => undefined} />
        <Button label="Unavailable" disabled onPress={() => undefined} />
        <AppText variant="supporting" tone="muted">
          Press any of the first three to toggle the loading example.
        </AppText>
      </Card>

      <AppText variant="sectionHeading">Form controls</AppText>
      <Card>
        <TextField label="Text field" hint="Hints sit under the label." value={text} onChangeText={setText} />
        <TextField
          label="Field with an error"
          value={errorText}
          onChangeText={setErrorText}
          error={errorText ? null : 'Plain-language error next to the field. Type to clear it.'}
        />
        <TextField label="Password" value={secret} secureTextEntry revealable onChangeText={setSecret} />
        <ChoiceList
          label="Choice list"
          value={choice}
          onChange={setChoice}
          options={[
            { value: 'a', label: 'First option', description: 'With a short description' },
            { value: 'b', label: 'Second option' },
          ]}
        />
        <StepIndicator current={2} total={5} title="Example" />
      </Card>

      <AppText variant="sectionHeading">Notices</AppText>
      <Notice tone="error" message="What happened, and what to do next." />
      <Notice tone="success" message="Saved to your profile." />
      <Notice tone="warning" message="Check this before you continue." />
      <Notice tone="info" message="A helpful note." />

      <AppText variant="sectionHeading">Cards, spacing and corners</AppText>
      <Card tone="blush">
        <AppText variant="cardHeading">Blush card</AppText>
        <AppText variant="supporting">Secondary content. Muted grey text is not allowed here.</AppText>
      </Card>
      <Card>
        <AppText variant="supporting">
          Spacing: {Object.values(space).join(', ')}. Corners: controls {radius.control}, cards {radius.card}, sheets{' '}
          {radius.sheet}.
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  swatchCard: { flexBasis: 200, flexGrow: 1, gap: space.xs },
  swatch: { height: 56, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border.soft },
});
