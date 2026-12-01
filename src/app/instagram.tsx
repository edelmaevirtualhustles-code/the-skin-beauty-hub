import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Loading } from '@/components/Loading';
import { AppText, Button, Card, ChoiceList, Notice, Screen, TextField } from '@/components/ui';
import { type AiTool, aiAvailable, runTool } from '@/lib/ai';
import { useAuth } from '@/lib/auth';
import { beforeMore, captionCheck, type Check, deleteDraft, draftVoiceGuide, type DraftKind, fetchDrafts, type IgDraft, profileCheck, saveDraft, saveInstagramProfile, scoreHook, validateHandle } from '@/lib/instagram';
import type { BusinessProfile } from '@/lib/onboarding';
import { copyOrShare } from '@/lib/share';
import { useProfile } from '@/lib/useProfile';
import { space } from '@/theme/theme';

type Flash = { tone: 'success' | 'error' | 'info'; text: string } | null;

const AI_TOOLS: {
  value: Exclude<AiTool, 'carousel'>;
  label: string;
  description: string;
  hint: string;
}[] = [
  {
    value: 'reel',
    label: 'Reel script',
    description: 'Three hooks, the script, on-screen text and timing',
    hint: 'The reel idea, for example: why your skin feels tight after cleansing',
  },
  {
    value: 'caption',
    label: 'Caption',
    description: 'A hook first line, short lines and a next step',
    hint: 'What the post shows and what you want people to do',
  },
  {
    value: 'human',
    label: 'Sound human',
    description: 'Takes the AI sound out of any text',
    hint: 'Paste the text to rewrite',
  },
  {
    value: 'plan',
    label: 'Week plan',
    description: 'Four or five posts for the week ahead',
    hint: 'What is happening this week: offers, events, new treatments',
  },
  {
    value: 'profile',
    label: 'Bio rewrite',
    description: 'Three bio options under 150 characters',
    hint: 'Paste your current bio',
  },
  {
    value: 'reply',
    label: 'Comment replies',
    description: 'Warm replies that never give treatment advice',
    hint: 'Paste the comments, one per line',
  },
  {
    value: 'review',
    label: 'Monthly review',
    description: 'What worked and what to make next',
    hint: 'Type last month’s posts and their reach, saves and shares',
  },
];

const KIND_LABEL: Record<DraftKind, string> = {
  reel: 'Reel script',
  caption: 'Caption',
  human: 'Sound human',
  plan: 'Week plan',
  profile: 'Bio',
  reply: 'Comment replies',
  review: 'Monthly review',
  hook: 'Hook',
};

function Checks({ checks }: { checks: Check[] }) {
  return (
    <View style={{ gap: space.xs }}>
      {checks.map((c) => (
        <AppText key={c.text} variant="supporting">{`${c.ok ? '✓' : '✗'} ${c.text}`}</AppText>
      ))}
    </View>
  );
}

function VoiceForm({ profile, businessId, businessName, businessType, onFlash }: { profile: BusinessProfile | null; businessId: string; businessName: string; businessType: string; onFlash: (f: Flash) => void }) {
  const { client } = useAuth();
  const [handle, setHandle] = useState(profile?.instagram_handle ?? '');
  const [samples, setSamples] = useState<string[]>(() => {
    const s = profile?.voice_samples ?? [];
    return [s[0] ?? '', s[1] ?? '', s[2] ?? ''];
  });
  const [guide, setGuide] = useState(profile?.voice_guide ?? '');
  const [handleError, setHandleError] = useState<string | null>(null);
  const [savingVoice, setSavingVoice] = useState(false);

  async function saveVoice() {
    const err = validateHandle(handle);
    setHandleError(err);
    if (err) return;
    if (guide.length > 3000) {
      onFlash({
        tone: 'error',
        text: 'Keep the voice profile under 3,000 characters.',
      });
      return;
    }
    if (samples.some((s) => s.length > 2200)) {
      onFlash({
        tone: 'error',
        text: 'Keep each sample under 2,200 characters.',
      });
      return;
    }
    setSavingVoice(true);
    onFlash(null);
    try {
      await saveInstagramProfile(client, businessId, {
        instagram_handle: handle,
        voice_guide: guide,
        voice_samples: samples,
      });
      onFlash({
        tone: 'success',
        text: 'Voice profile saved. Every writing tool now uses it.',
      });
    } catch {
      onFlash({
        tone: 'error',
        text: 'We could not save your voice profile. Check your connection and try again.',
      });
    } finally {
      setSavingVoice(false);
    }
  }

  return (
    <>
      <TextField label="Instagram handle" hint="For example: glow.studio" value={handle} onChangeText={setHandle} error={handleError} autoCapitalize="none" autoCorrect={false} maxLength={31} />
      {samples.map((s, i) => (
        <TextField
          key={i}
          label={`Sample ${i + 1}`}
          hint={i === 0 ? 'A caption or script you wrote yourself' : 'Optional'}
          value={s}
          onChangeText={(v) => setSamples((list) => list.map((x, j) => (j === i ? v : x)))}
          multiline
          maxLength={2200}
        />
      ))}
      <Button
        variant="secondary"
        label="Draft from my samples"
        onPress={() =>
          setGuide(
            draftVoiceGuide({
              businessName: businessName,
              businessType: businessType,
              voiceWords: profile?.brand_voice ?? [],
              samples: samples.filter((s) => s.trim()),
            }),
          )
        }
      />
      <TextField label="Voice profile" hint="Words you use, words you never say, who you talk to" value={guide} onChangeText={setGuide} multiline maxLength={3000} />
      <Button label="Save voice profile" loading={savingVoice} onPress={saveVoice} />
    </>
  );
}

export default function InstagramTools() {
  const { client, activeBusiness, session } = useAuth();
  const { profile, state, retry } = useProfile();
  const [aiReady, setAiReady] = useState(false);
  const [flash, setFlash] = useState<Flash>(null);

  // Quick checks
  const [hook, setHook] = useState('');
  const [caption, setCaption] = useState('');
  const [bio, setBio] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [location, setLocation] = useState('');

  // AI tools
  const [tool, setTool] = useState<Exclude<AiTool, 'carousel'>>('reel');
  const [input, setInput] = useState('');
  const [output, setOutput] = useState<{
    tool: DraftKind;
    input: string;
    content: string;
    issues: string[];
    remaining: number;
  } | null>(null);
  const [running, setRunning] = useState(false);

  // Saved drafts
  const [drafts, setDrafts] = useState<IgDraft[] | null>(null);
  const [draftsFailed, setDraftsFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    aiAvailable().then((ok) => live && setAiReady(ok));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!activeBusiness) return;
    let live = true;
    fetchDrafts(client, activeBusiness.id)
      .then((d) => {
        if (!live) return;
        setDrafts(d);
        setDraftsFailed(false);
      })
      .catch(() => live && setDraftsFailed(true));
    return () => {
      live = false;
    };
  }, [client, activeBusiness, attempt]);

  if (!activeBusiness || state === 'loading') return <Loading label="Opening your Instagram tools" />;
  const biz = activeBusiness;
  const canEdit = biz.role === 'owner' || biz.role === 'integrator';
  const hookResult = scoreHook(hook);
  const captionResult = captionCheck(caption);
  const profileResult = profileCheck({
    bio,
    link: link ?? profile?.booking_link ?? '',
    location,
  });
  const toolInfo = AI_TOOLS.find((t) => t.value === tool)!;

  async function act(key: string, fn: () => Promise<void>, failure: string) {
    setBusy(key);
    setFlash(null);
    try {
      await fn();
    } catch (e) {
      setFlash({
        tone: 'error',
        text: e instanceof Error && e.message ? e.message : failure,
      });
    } finally {
      setBusy(null);
    }
  }

  async function run() {
    if (!session) return;
    const text = input.trim();
    if (!text) {
      setFlash({
        tone: 'error',
        text: 'Add something for the tool to work with first.',
      });
      return;
    }
    if (text.length > 4000) {
      setFlash({ tone: 'error', text: 'Keep it under 4,000 characters.' });
      return;
    }
    setRunning(true);
    setFlash(null);
    try {
      const r = await runTool(session.access_token, {
        business_id: biz.id,
        tool,
        input: text,
      });
      setOutput({
        tool,
        input: text,
        content: r.content,
        issues: r.issues,
        remaining: r.remaining,
      });
    } catch (e) {
      setFlash({
        tone: 'error',
        text: e instanceof Error ? e.message : 'AI writing is not available right now. Try again soon.',
      });
    } finally {
      setRunning(false);
    }
  }

  async function keep(kind: DraftKind, title: string, inputText: string, outputText: string, meta?: Record<string, unknown>) {
    await act(
      `save-${kind}`,
      async () => {
        const d = await saveDraft(client, biz.id, {
          kind,
          title,
          input: inputText,
          output: outputText,
          meta,
        });
        setDrafts((list) => [d, ...(list ?? [])]);
        setFlash({ tone: 'success', text: 'Saved to your drafts.' });
      },
      'We could not save that. Check your connection and try again.',
    );
  }

  async function copy(text: string, title: string) {
    await act(
      'copy',
      async () => {
        if ((await copyOrShare(text, title)) === 'copied') setFlash({ tone: 'success', text: 'Copied.' });
      },
      'We could not copy that.',
    );
  }

  const reelHooks = output?.tool === 'reel' ? [...output.content.matchAll(/^Hook \d:\s*(.+)$/gim)].map((m) => m[1]!.trim()) : [];

  return (
    <Screen title="Instagram tools" width="content">
      <Link href="/home" asChild>
        <Button variant="tertiary" label="Back to home" />
      </Link>
      <View style={{ gap: space.sm }}>
        <AppText variant="overline">Create</AppText>
        <AppText variant="pageHeading">Instagram tools</AppText>
        <AppText>Write reels, captions and replies in your own voice, and check hooks, captions and your bio before you post. We write, you post: nothing goes to Instagram on its own.</AppText>
      </View>

      {flash ? <Notice tone={flash.tone} message={flash.text} /> : null}

      <Card>
        <AppText variant="sectionHeading" tone="brand">
          Carousels
        </AppText>
        <AppText>Eight slides in your brand, ready to edit, approve and download.</AppText>
        <Link href="/carousels" asChild>
          <Button variant="secondary" label="Open the carousel editor" />
        </Link>
      </Card>

      <Card tone="white">
        <AppText variant="sectionHeading" tone="brand">
          Your voice profile
        </AppText>
        <AppText variant="supporting">Every writing tool reads this, so your posts sound like you. Paste up to three captions you wrote yourself, then draft the profile from them and edit it.</AppText>
        {state === 'error' ? (
          <View style={{ gap: space.md }}>
            <Notice tone="error" message="We could not load your voice profile. Check your connection and try again." />
            <Button variant="secondary" label="Try again" onPress={retry} />
          </View>
        ) : canEdit ? (
          <VoiceForm key={profile ? 'ready' : 'none'} profile={profile} businessId={biz.id} businessName={biz.name} businessType={biz.business_type} onFlash={setFlash} />
        ) : (
          <AppText>{profile?.voice_guide || 'The owner has not written a voice profile yet.'}</AppText>
        )}
      </Card>

      <Card>
        <AppText variant="sectionHeading" tone="brand">
          Hook scorer
        </AppText>
        <AppText variant="supporting">The first line of a reel or the cover of a carousel. A guide, not a promise.</AppText>
        <TextField label="Hook" hint="For example: The 3 mistakes making your winter skin worse" value={hook} onChangeText={setHook} maxLength={200} />
        {hook.trim() ? (
          <>
            <AppText variant="label">{`Hook score: ${hookResult.score} out of 100`}</AppText>
            <Checks checks={hookResult.checks} />
            {canEdit ? <Button variant="secondary" label="Save hook" loading={busy === 'save-hook'} onPress={() => keep('hook', hook, '', hook, { score: hookResult.score })} /> : null}
          </>
        ) : null}
      </Card>

      <Card>
        <AppText variant="sectionHeading" tone="brand">
          Caption check
        </AppText>
        <TextField label="Caption" value={caption} onChangeText={setCaption} multiline maxLength={2500} />
        {caption.trim() ? (
          <>
            <AppText variant="label">Before “more”</AppText>
            <AppText>{captionResult.preview || ' '}</AppText>
            <Checks checks={captionResult.checks} />
            {captionResult.issues.length ? <Notice tone="error" message={`Check these words: ${captionResult.issues.join(', ')}`} /> : null}
          </>
        ) : null}
      </Card>

      <Card>
        <AppText variant="sectionHeading" tone="brand">
          Profile check
        </AppText>
        <TextField label="Bio" value={bio} onChangeText={setBio} multiline maxLength={300} />
        <TextField label="Booking link" value={link ?? profile?.booking_link ?? ''} onChangeText={setLink} autoCapitalize="none" keyboardType="url" />
        <TextField label="Suburb or town" value={location} onChangeText={setLocation} />
        {bio.trim() ? (
          <>
            <AppText variant="label">{`Profile score: ${profileResult.score} out of 100`}</AppText>
            <Checks checks={profileResult.checks} />
          </>
        ) : null}
      </Card>

      {aiReady && session && canEdit ? (
        <Card tone="white">
          <AppText variant="sectionHeading" tone="brand">
            Write with AI
          </AppText>
          <ChoiceList
            label="Tool"
            value={tool}
            onChange={(v) => {
              setTool(v);
              setOutput(null);
            }}
            options={AI_TOOLS.map(({ value, label, description }) => ({
              value,
              label,
              description,
            }))}
          />
          <TextField label="What to work with" hint={toolInfo.hint} value={input} onChangeText={setInput} multiline maxLength={4000} />
          <Button label={`Write the ${toolInfo.label.toLowerCase()}`} loading={running} onPress={run} />
          {output ? (
            <View style={{ gap: space.sm }}>
              <AppText variant="label">{KIND_LABEL[output.tool]}</AppText>
              <AppText selectable>{output.content}</AppText>
              {reelHooks.length ? (
                <View style={{ gap: space.xs }}>
                  {reelHooks.map((h) => (
                    <AppText key={h} variant="supporting">{`${scoreHook(h).score}/100 · ${h}`}</AppText>
                  ))}
                </View>
              ) : null}
              {output.issues.length ? <Notice tone="error" message={`Check these words before posting: ${output.issues.join(', ')}`} /> : null}
              <AppText variant="supporting">{`${output.remaining} AI writes left today.`}</AppText>
              <Button variant="secondary" label="Copy" onPress={() => copy(output.content, KIND_LABEL[output.tool])} />
              <Button
                variant="secondary"
                label="Save to drafts"
                loading={busy === `save-${output.tool}`}
                onPress={() => keep(output.tool, beforeMore(output.input) || KIND_LABEL[output.tool], output.input, output.content)}
              />
            </View>
          ) : null}
        </Card>
      ) : null}

      <Card tone="white">
        <AppText variant="sectionHeading" tone="brand">
          Saved drafts
        </AppText>
        {draftsFailed ? (
          <View style={{ gap: space.md }}>
            <Notice tone="error" message="We could not load your drafts. Check your connection and try again." />
            <Button variant="secondary" label="Try again" onPress={() => setAttempt((n) => n + 1)} />
          </View>
        ) : !drafts ? (
          <AppText variant="supporting">Loading your drafts…</AppText>
        ) : !drafts.length ? (
          <AppText variant="supporting">Nothing saved yet.</AppText>
        ) : (
          drafts.map((d) => (
            <View key={d.id} style={{ gap: space.xs }}>
              <AppText variant="label">{`${KIND_LABEL[d.kind]}: ${d.title}`}</AppText>
              <AppText variant="supporting" numberOfLines={3}>
                {d.output}
              </AppText>
              <Button variant="secondary" label={`Copy ${d.title}`} onPress={() => copy(d.output, d.title)} />
              {canEdit ? (
                <Button
                  variant="tertiary"
                  label={`Delete ${d.title}`}
                  loading={busy === `del-${d.id}`}
                  onPress={() =>
                    act(
                      `del-${d.id}`,
                      async () => {
                        await deleteDraft(client, d.id);
                        setDrafts((list) => (list ?? []).filter((x) => x.id !== d.id));
                      },
                      'We could not delete that draft.',
                    )
                  }
                />
              ) : null}
            </View>
          ))
        )}
      </Card>
    </Screen>
  );
}
