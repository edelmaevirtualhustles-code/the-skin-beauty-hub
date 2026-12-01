import { isActive, NAV_FOOTER, NAV_GROUPS, showsShell, TABS, tabFor } from './nav';

describe('app navigation', () => {
  it('keeps nested pages under their bottom tab', () => {
    expect(tabFor('/home')).toBe('home');
    expect(tabFor('/events/abc')).toBe('plan');
    expect(tabFor('/carousels/abc')).toBe('create');
    expect(tabFor('/designs')).toBe('create');
    expect(tabFor('/instagram')).toBe('create');
    expect(tabFor('/purchases/new')).toBe('invoices');
    expect(tabFor('/invoices/1/edit')).toBe('invoices');
    expect(tabFor('/settings')).toBe('more');
    expect(tabFor('/plan')).toBe('more');
  });

  it('highlights a sidebar item on its sub-pages only', () => {
    expect(isActive('/events', '/events/123')).toBe(true);
    expect(isActive('/invoices', '/purchases/new')).toBe(true);
    expect(isActive('/home', '/homework')).toBe(false);
    expect(isActive('/plan', '/plan/')).toBe(true);
  });

  it('hides the shell on sign-in, onboarding and auth pages', () => {
    for (const p of ['/', '/onboarding', '/auth/callback', '/reset-password', '/design-system']) expect(showsShell(p)).toBe(false);
    for (const p of ['/home', '/events/1', '/more', '/create']) expect(showsShell(p)).toBe(true);
  });

  it('lists only built pages, each with a unique label', () => {
    const items = [...NAV_GROUPS.flatMap((g) => g.items), ...NAV_FOOTER];
    expect(new Set(items.map((i) => i.label)).size).toBe(items.length);
    expect(new Set(items.map((i) => i.href)).size).toBe(items.length);
    expect(TABS).toHaveLength(5);
  });
});
