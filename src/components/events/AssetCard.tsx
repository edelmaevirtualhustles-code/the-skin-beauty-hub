import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Card, ChoiceList, Notice, TextField } from '@/components/ui';
import { rewriteAsset } from '@/lib/ai';
import { useAuth } from '@/lib/auth';
import {
  approveAsset,
  assetLabel,
  buildKit,
  createTask,
  type EventAsset,
  type EventRecord,
  type Role,
  safeguardIssues,
  saveAssets,
  type Task,
  taskInstructions,
} from '@/lib/events';
import { ROLE_LABELS } from '@/lib/growth';
import { copyOrShare } from '@/lib/share';
import { space } from '@/theme/theme';

const STATUS: Record<EventAsset['status'], string> = { draft: 'Draft', needs_review: 'Needs your review', approved: 'Approved' };
const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as Role[]).map((r) => ({ value: r, label: ROLE_LABELS[r] }));
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** One piece of the campaign kit: copy, edit, regenerate, AI rewrite, approve and assign. */
export function AssetCard({
  asset,
  event,
  businessName,
  canEdit,
  isOwner,
  aiReady,
  onSaved,
  onTask,
}: {
  asset: EventAsset;
  event: EventRecord;
  businessName: string;
  canEdit: boolean;
  isOwner: boolean;
  aiReady: boolean;
  onSaved: (a: EventAsset) => void;
  onTask: (t: Task) => void;
}) {
  const { client, session, activeBusiness } = useAuth();
  const label = assetLabel(asset.kind);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(asset.content);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [aiIssues, setAiIssues] = useState<string[]>([]);
  const [assigning, setAssigning] = useState(false);
  const [role, setRole] = useState<Role>('front_of_house');
  const [due, setDue] = useState(event.event_date);
  const [dueError, setDueError] = useState<string | null>(null);

  const issues = safeguardIssues(asset.content);

  async function run(name: string, fn: () => Promise<void>, failure: string) {
    setBusy(name);
    setMessage(null);
    try {
      await fn();
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error && name === 'ai' ? e.message : failure });
    } finally {
      setBusy(null);
    }
  }

  const save = (content: string, done: string) =>
    run(
      'save',
      async () => {
        const [saved] = await saveAssets(client, event.id, [{ kind: asset.kind, content }], event.services);
        if (saved) onSaved(saved);
        setEditing(false);
        setAiIssues([]);
        setMessage({ tone: 'success', text: done });
      },
      'We could not save that. Check your connection and try again.',
    );

  function startEdit(text = asset.content) {
    setDraft(text);
    setEditing(true);
  }

  return (
    <Card>
      <View style={{ gap: space.xs }}>
        <AppText variant="sectionHeading" tone="brand">{label}</AppText>
        <AppText variant="supporting">{STATUS[asset.status]}</AppText>
      </View>
      {editing ? (
        <TextField label={`Edit ${label}`} value={draft} onChangeText={setDraft} multiline maxLength={6000} />
      ) : (
        <AppText selectable>{asset.content}</AppText>
      )}
      {issues.length && !editing ? <Notice tone="warning" title="Change this before approving" message={issues.join(' ')} /> : null}
      {aiIssues.length && editing ? <Notice tone="warning" title="Check the AI draft" message={aiIssues.join(' ')} /> : null}
      {message ? <Notice tone={message.tone} message={message.text} /> : null}

      {editing ? (
        <View style={{ gap: space.sm }}>
          <Button label={`Save ${label}`} loading={busy === 'save'} disabled={!draft.trim()} onPress={() => save(draft.trim(), 'Saved.')} />
          <Button variant="tertiary" label="Cancel" disabled={!!busy} onPress={() => { setEditing(false); setAiIssues([]); }} />
        </View>
      ) : (
        <View style={{ gap: space.sm }}>
          <Button
            variant="secondary"
            label={`Copy ${label}`}
            onPress={() =>
              run(
                'copy',
                async () => {
                  const r = await copyOrShare(asset.content, label);
                  if (r === 'copied') setMessage({ tone: 'success', text: 'Copied. Paste it wherever you need it.' });
                },
                'We could not copy that. Select the text and copy it instead.',
              )
            }
          />
          {canEdit ? (
            <>
              <Button variant="tertiary" label={`Edit ${label}`} onPress={() => startEdit()} />
              <Button
                variant="tertiary"
                label={`Rewrite from event details: ${label}`}
                loading={busy === 'save'}
                onPress={() => save(buildKit(event, { businessName, bookingLink: event.booking_link })[asset.kind], 'Rewritten from your event details.')}
              />
              {aiReady && session ? (
                <Button
                  variant="tertiary"
                  label={`Rewrite with AI: ${label}`}
                  loading={busy === 'ai'}
                  onPress={() =>
                    run(
                      'ai',
                      async () => {
                        const r = await rewriteAsset(session.access_token, { business_id: event.business_id, event_id: event.id, kind: asset.kind, current: asset.content });
                        startEdit(r.content);
                        setAiIssues(r.issues);
                        setMessage({ tone: 'info', text: `Here is the AI draft. Read it, change anything, then save. ${r.remaining} AI rewrites left today.` });
                      },
                      'AI writing is not available right now. Try again soon.',
                    )
                  }
                />
              ) : null}
            </>
          ) : null}
          {isOwner && asset.status !== 'approved' ? (
            <Button
              variant="secondary"
              label={`Approve ${label}`}
              disabled={issues.length > 0}
              loading={busy === 'approve'}
              onPress={() =>
                run(
                  'approve',
                  async () => {
                    onSaved(await approveAsset(client, asset.id));
                    setMessage({ tone: 'success', text: 'Approved and ready to share.' });
                  },
                  'We could not approve that. Try again.',
                )
              }
            />
          ) : null}
          {canEdit && !assigning ? <Button variant="tertiary" label={`Assign ${label}`} onPress={() => setAssigning(true)} /> : null}
        </View>
      )}

      {assigning && !editing ? (
        <View style={{ gap: space.md }}>
          <ChoiceList label={`Who posts or uses “${label}”?`} value={role} onChange={setRole} options={ROLE_OPTIONS} />
          <TextField label="Due date" hint="Year-month-day, like 2027-03-10." value={due} onChangeText={setDue} error={dueError} />
          <Button
            label="Add task"
            loading={busy === 'task'}
            onPress={() => {
              if (!isDay(due.trim())) {
                setDueError('Enter the date as year-month-day, like 2027-03-10.');
                return;
              }
              setDueError(null);
              run(
                'task',
                async () => {
                  const t = await createTask(client, activeBusiness!.id, {
                    event_id: event.id,
                    title: `${label} for ${event.name}`,
                    instructions: taskInstructions(asset.kind, event.name),
                    copy_text: asset.content,
                    links: event.booking_link ? [event.booking_link] : [],
                    due_date: due.trim(),
                    assignee: role,
                    needs_approval: asset.status !== 'approved',
                  });
                  onTask(t);
                  setAssigning(false);
                  setMessage({ tone: 'success', text: `Task added for ${ROLE_LABELS[role]}.` });
                },
                'We could not add that task. Try again.',
              );
            }}
          />
          <Button variant="tertiary" label="Cancel" onPress={() => setAssigning(false)} />
        </View>
      ) : null}
    </Card>
  );
}
