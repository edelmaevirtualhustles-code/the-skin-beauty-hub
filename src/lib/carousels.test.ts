import {
  approvalProblems,
  blankSlide,
  duplicateSlide,
  layoutCarousel,
  layoutSlide,
  MAX_SLIDES,
  moveSlide,
  recipe,
  removeSlide,
  type Slide,
  slideFileName,
  slideWarnings,
  validatePhoto,
} from './carousels';

const ctx = { accent: '#650D28', fontStyle: 'elegant' as const, handle: 'glow.studio', photos: {}, logo: null };
const texts = (d: ReturnType<typeof layoutSlide>) => d.shapes.flatMap((s) => (s.type === 'text' ? [s.text] : []));
const filled = (s: Slide, i: number): Slide => ({ ...s, label: s.label.replace(/\[|\]/g, ''), headline: `Real headline ${i}`, body: 'Real words here.', stat: s.kind === 'stat' ? '3x' : '' });

describe('carousel recipe', () => {
  test('makes the 8-slide recipe: burgundy cover and close, the steps between', () => {
    const r = recipe('4 steps to calmer winter skin');
    expect(r.map((s) => s.kind)).toEqual(['cover', 'stat', 'step', 'step', 'step', 'step', 'proof', 'cta']);
    expect(r[0]).toMatchObject({ background: 'brand', headline: '4 steps to calmer winter skin', label: '(4 steps to calmer winter skin)' });
    expect(r[7]!.background).toBe('brand');
    expect(r.slice(1, 7).every((s) => s.background !== 'brand')).toBe(true);
  });

  test('example text blocks approval, real text does not', () => {
    const r = recipe('Winter skin');
    const problems = approvalProblems(r, 'Book through the link in our bio');
    expect(problems).toContain('Slides 2, 3, 4, 5, 6 and 7 still have example text in [square brackets].');
    expect(approvalProblems(r.map(filled), 'Book through the link in our bio')).toEqual([]);
  });

  test('risky claims and slide counts block approval', () => {
    const slides = recipe('x').map(filled);
    expect(approvalProblems(slides, 'Guaranteed results!').length).toBeGreaterThan(0);
    expect(approvalProblems(slides.slice(0, 1), '')).toContain('A carousel has 2 to 10 slides.');
  });

  test('warns about long text, a missing headline and photos without alt text', () => {
    const long = { ...blankSlide('step'), headline: 'Tip', body: Array(45).fill('word').join(' ') };
    const empty = { ...blankSlide('step'), headline: '' };
    const photo = { ...blankSlide('step'), headline: 'Tip', body: 'Short', image_path: 'b/photo.jpg' };
    const w = slideWarnings([long, empty, photo]);
    expect(w).toEqual([
      { slide: 1, message: 'The text is 45 words. Keep it to 40 or fewer.' },
      { slide: 2, message: 'This slide has no headline.' },
      { slide: 3, message: 'Add a short description of the photo for people using screen readers.' },
    ]);
  });
});

describe('carousel layout', () => {
  test('every slide is 1080 x 1350 with a counter, steps are numbered', () => {
    const designs = layoutCarousel(recipe('Winter skin'), ctx);
    expect(designs).toHaveLength(8);
    designs.forEach((d, i) => {
      expect([d.width, d.height]).toEqual([1080, 1350]);
      expect(texts(d)).toContain(`${i + 1} / 8`);
    });
    expect(texts(designs[2]!)).toContain('1');
    expect(texts(designs[5]!)).toContain('4');
    expect(texts(designs[7]!).join(' ')).toContain('@glow.studio');
  });

  test('the cover uses the brand colour', () => {
    const d = layoutSlide(recipe('x')[0]!, 0, 8, { ...ctx, accent: '#123456' });
    expect(d.shapes[0]).toMatchObject({ type: 'rect', fill: '#123456' });
  });

  test('file names are tidy and numbered', () => {
    expect(slideFileName('Winter skin: 4 steps!', 0, 'png')).toMatch(/^winter-skin-4-steps-slide-01\.png$/);
  });
});

describe('slide editing', () => {
  const s = recipe('x');
  test('move, duplicate and delete keep within 2 to 10 slides', () => {
    expect(moveSlide(s, 0, 1).map((x) => x.kind).slice(0, 2)).toEqual(['stat', 'cover']);
    expect(duplicateSlide(s, 2)).toHaveLength(9);
    const ten = [...s, blankSlide('step'), blankSlide('step')];
    expect(duplicateSlide(ten, 0)).toHaveLength(MAX_SLIDES);
    expect(removeSlide(s, 0)).toHaveLength(7);
    expect(removeSlide(s.slice(0, 2), 0)).toHaveLength(2);
  });

  test('photos must be a small PNG, JPEG or WebP', () => {
    expect(validatePhoto({ mimeType: 'image/jpeg', size: 1000 })).toBeNull();
    expect(validatePhoto({ mimeType: 'image/gif', size: 1000 })).not.toBeNull();
    expect(validatePhoto({ mimeType: 'image/png', size: 6 * 1024 * 1024 })).not.toBeNull();
  });
});
