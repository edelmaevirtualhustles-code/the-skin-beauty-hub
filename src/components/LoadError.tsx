import { useState } from 'react';
import { AppText, BrandMark, Button, Notice, Screen } from './ui';

/** Shown when a signed-in user's business could not be loaded, so we never send them back through onboarding by mistake. */
export function LoadError({ message, onRetry, onSignOut }: { message: string; onRetry: () => Promise<void>; onSignOut: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <Screen title="Connection problem">
      <BrandMark />
      <AppText variant="pageHeading">We couldn’t load your workspace</AppText>
      <Notice tone="error" message={message} />
      <Button
        label="Try again"
        loading={busy}
        fullWidth
        onPress={async () => {
          setBusy(true);
          await onRetry();
          setBusy(false);
        }}
      />
      <Button label="Sign out" variant="tertiary" onPress={onSignOut} />
    </Screen>
  );
}
