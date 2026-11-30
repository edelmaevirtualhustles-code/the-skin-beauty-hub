import { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Card, Notice } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatEventDate, setTaskDone, type Task } from '@/lib/events';
import { ROLE_LABELS } from '@/lib/growth';
import { copyOrShare } from '@/lib/share';
import { space } from '@/theme/theme';
import { CheckRow } from './CheckRow';

/** The event's shared tasks. Anyone in the team can tick one off. */
export function TaskList({ tasks, onChange }: { tasks: Task[]; onChange: (t: Task) => void }) {
  const { client } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  async function toggle(t: Task) {
    const done = t.status !== 'done';
    onChange({ ...t, status: done ? 'done' : 'todo' });
    setError(null);
    try {
      await setTaskDone(client, t.id, done);
    } catch {
      onChange(t);
      setError('We could not update that task. Try again.');
    }
  }

  return (
    <Card tone="white">
      <AppText variant="sectionHeading" tone="brand">Team tasks</AppText>
      {!tasks.length ? <AppText variant="supporting">No tasks yet. Use Assign on any piece of the kit to give it to someone in your team.</AppText> : null}
      {error ? <Notice tone="error" message={error} /> : null}
      {tasks.map((t) => (
        <View key={t.id} style={{ gap: space.xs }}>
          <CheckRow
            label={t.title}
            checked={t.status === 'done'}
            onToggle={() => toggle(t)}
            detail={[t.assignee ? `For: ${ROLE_LABELS[t.assignee]}` : 'Not assigned', t.due_date ? `due ${formatEventDate(t.due_date)}` : null, t.needs_approval ? 'wait for the owner to approve the copy' : null]
              .filter(Boolean)
              .join(', ')}
          />
          <AppText variant="supporting">{t.instructions}</AppText>
          {t.copy_text ? (
            <Button
              variant="tertiary"
              label={copied === t.id ? 'Copied' : `Copy the words for ${t.title}`}
              onPress={() =>
                copyOrShare(t.copy_text, t.title)
                  .then((r) => r === 'copied' && setCopied(t.id))
                  .catch(() => setError('We could not copy that. Open the kit above and copy it from there.'))
              }
            />
          ) : null}
        </View>
      ))}
    </Card>
  );
}
