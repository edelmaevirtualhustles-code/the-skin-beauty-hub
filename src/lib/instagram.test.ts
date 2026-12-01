import { beforeMore, captionCheck, draftVoiceGuide, favouriteWords, profileCheck, scoreHook, validateHandle } from './instagram';

describe('Instagram checks', () => {
  test('scores a strong hook higher than a weak one', () => {
    const strong = scoreHook('The 3 mistakes making your winter skin worse');
    expect(strong.score).toBe(100);
    const weak = scoreHook('Hello everyone, welcome back to the amazing ultimate studio channel today');
    expect(weak.score).toBeLessThan(40);
    expect(weak.checks.find((c) => !c.ok)?.text).toBeDefined();
    expect(scoreHook('').score).toBe(0);
  });

  test('shows what appears before "more" and checks the caption', () => {
    const long = `${'Winter skin needs a gentler routine than you think '.repeat(4)}\nSecond line`;
    expect(beforeMore(long).length).toBeLessThanOrEqual(126);
    expect(beforeMore(long).endsWith('…')).toBe(true);
    const r = captionCheck('Why your skin feels tight after cleansing\nBook through the link in our bio\n#skincare #facials');
    expect(r.hashtags).toBe(2);
    expect(r.checks.every((c) => c.ok)).toBe(true);
    expect(captionCheck('#skin').checks.find((c) => /first line/.test(c.text))?.ok).toBe(false);
    expect(captionCheck('Guaranteed results in one session. Book now').issues.length).toBeGreaterThan(0);
  });

  test('scores a bio with fixes', () => {
    const good = profileCheck({ bio: 'Skin clinic in Paddington for calm, healthy skin. Book below', link: 'https://book.example.com', location: 'Paddington' });
    expect(good.score).toBe(100);
    const bad = profileCheck({ bio: 'Hi!', link: '', location: 'Paddington' });
    expect(bad.score).toBeLessThan(30);
    expect(bad.checks.map((c) => c.text)).toContain('Add your booking link to your profile');
  });

  test('drafts a voice profile from the member’s own words', () => {
    expect(favouriteWords(['Calm skin starts with calm routines', 'Your skin, calm and glowing'])).toEqual(['calm', 'skin']);
    const guide = draftVoiceGuide({ businessName: 'Glow Studio', businessType: 'beauty_salon', voiceWords: ['warm', 'clear'], samples: ['Calm skin, calm you 🌿', 'Calm skin all winter'] });
    expect(guide).toContain('How Glow Studio sounds: warm, clear.');
    expect(guide).toContain('Words we use: calm, skin.');
    expect(guide).toContain('one emoji at most');
    expect(guide).toContain('We are a beauty salon');
  });

  test('checks the handle', () => {
    expect(validateHandle('@glow.studio')).toBeNull();
    expect(validateHandle('')).toBeNull();
    expect(validateHandle('glow studio!')).not.toBeNull();
  });
});
