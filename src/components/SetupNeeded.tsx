import { AppText, BrandMark, Card, Screen } from './ui';

/** Shown instead of the app when the public Supabase config is missing from the build. */
export function SetupNeeded({ missing }: { missing: string[] }) {
  return (
    <Screen title="Setup needed">
      <BrandMark />
      <AppText variant="pageHeading">Setup needed</AppText>
      <AppText>
        This copy of the app was built without its Supabase connection details, so sign in is switched off until
        they are added.
      </AppText>
      <Card tone="blush">
        <AppText variant="cardHeading">Missing settings</AppText>
        {missing.map((m) => (
          <AppText key={m} variant="label">
            {m}
          </AppText>
        ))}
        <AppText variant="supporting">
          Add them in Netlify under Site configuration, then Environment variables, and redeploy. For local
          development, copy .env.example to .env.
        </AppText>
      </Card>
    </Screen>
  );
}
