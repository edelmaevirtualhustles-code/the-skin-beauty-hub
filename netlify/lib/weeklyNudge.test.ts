import { buildNudgeEmail, DEFAULT_FROM, type Recipient, runWeeklyNudge, upcomingMonday } from './weeklyNudge';

const recipient: Recipient = {
  business_id: 'b1',
  business_name: 'Rose & <Glow>',
  owner_email: 'owner@example.com',
  booking_link: 'https://book.example.com/rose',
  bookings_last_week: 3,
  actions: ['Post this week’s campaign post', 'Send one message', 'Check in'],
};

const env = {
  SUPABASE_URL: 'https://db.example.supabase.co/',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  RESEND_API_KEY: 're_test',
  APP_URL: 'https://app.example.com/',
};

function reply(body: unknown, ok = true, status = 200) {
  return { ok, status, json: async () => body, text: async () => JSON.stringify(body) };
}

describe('upcomingMonday', () => {
  test('Sunday evening UTC becomes the next day', () => {
    expect(upcomingMonday(new Date('2026-11-29T21:00:00Z'))).toBe('2026-11-30');
  });
  test('Monday stays Monday, and midweek rolls forward', () => {
    expect(upcomingMonday(new Date('2026-11-30T08:00:00Z'))).toBe('2026-11-30');
    expect(upcomingMonday(new Date('2026-12-02T08:00:00Z'))).toBe('2026-12-07');
  });
});

describe('buildNudgeEmail', () => {
  test('includes bookings, actions, a tracked link and the switch-off link, and escapes HTML', () => {
    const mail = buildNudgeEmail(recipient, 'https://app.example.com/');
    expect(mail.from).toBe(DEFAULT_FROM);
    expect(mail.to).toEqual(['owner@example.com']);
    expect(mail.reply_to).toBe('admin@virtualhustles.com');
    expect(mail.subject).toBe('3 bookings last week, and your 3 actions');
    expect(mail.text).toContain('Your campaigns brought in 3 bookings last week.');
    expect(mail.text).toContain('1. Post this week’s campaign post');
    expect(mail.text).toContain('utm_campaign=reactivation');
    expect(mail.text).toContain('utm_medium=email');
    expect(mail.text).toContain('https://app.example.com/settings');
    expect(mail.text).toContain('We reply within 24 to 48 hours.');
    expect(mail.html).toContain('Rose &amp; &lt;Glow&gt;');
    expect(mail.html).not.toContain('<Glow>');
    expect(mail.headers['List-Unsubscribe']).toContain('https://app.example.com/settings');
  });

  test('handles no bookings and no booking link', () => {
    const mail = buildNudgeEmail({ ...recipient, bookings_last_week: 0, booking_link: null }, 'https://app.example.com');
    expect(mail.subject).toBe('Your 3 marketing actions this week');
    expect(mail.text).toContain('No bookings were recorded');
    expect(mail.text).toContain('Reply to book a time that suits you.');
  });
});

describe('runWeeklyNudge', () => {
  test('stops when environment variables are missing, without calling anything', async () => {
    const fetchFn = jest.fn();
    const result = await runWeeklyNudge({}, fetchFn);
    expect(result).toEqual({
      ok: false,
      error: 'Missing environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, APP_URL',
      sent: 0,
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  test('loads recipients, sends one Resend batch and records it', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(reply([recipient, { ...recipient, business_id: 'b2', owner_email: 'two@example.com' }]))
      .mockResolvedValueOnce(reply({ data: [{ id: 'e1' }, { id: 'e2' }] }))
      .mockResolvedValueOnce(reply(null, true, 201));
    const result = await runWeeklyNudge(env, fetchFn, new Date('2026-11-29T21:00:00Z'));
    expect(result).toEqual({ ok: true, week: '2026-11-30', sent: 2, recipients: 2, failures: [] });

    const [rpcUrl, rpc] = fetchFn.mock.calls[0];
    expect(rpcUrl).toBe('https://db.example.supabase.co/rest/v1/rpc/weekly_nudge_recipients');
    expect(JSON.parse(rpc.body)).toEqual({ p_week_start: '2026-11-30' });

    const [mailUrl, mail] = fetchFn.mock.calls[1];
    expect(mailUrl).toBe('https://api.resend.com/emails/batch');
    expect(mail.headers.Authorization).toBe('Bearer re_test');
    expect(mail.headers['Idempotency-Key']).toBe('weekly-nudge-2026-11-30-0');
    expect(JSON.parse(mail.body).map((m: { to: string[] }) => m.to[0])).toEqual(['owner@example.com', 'two@example.com']);

    const [logUrl, log] = fetchFn.mock.calls[2];
    expect(logUrl).toBe('https://db.example.supabase.co/rest/v1/nudge_sends');
    expect(JSON.parse(log.body)).toEqual([
      { business_id: 'b1', week_start: '2026-11-30' },
      { business_id: 'b2', week_start: '2026-11-30' },
    ]);
  });

  test('reports a failed batch and does not record it', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(reply([recipient]))
      .mockResolvedValueOnce(reply({ message: 'Domain not verified' }, false, 403));
    const result = await runWeeklyNudge(env, fetchFn, new Date('2026-11-29T21:00:00Z'));
    expect(result.ok).toBe(false);
    expect(result.sent).toBe(0);
    expect(('failures' in result && result.failures?.[0]) || '').toContain('Resend batch 1 failed (403)');
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});
