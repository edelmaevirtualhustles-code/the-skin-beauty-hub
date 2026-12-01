/**
 * App navigation, matching the prototype's shell: a grouped sidebar on
 * desktop and five bottom tabs on phones. Only built pages are listed, so
 * there are no placeholder links. New modules join their group as they ship.
 */

export type NavIcon =
  | 'home'
  | 'events'
  | 'designs'
  | 'carousels'
  | 'instagram'
  | 'invoices'
  | 'settings'
  | 'plan'
  | 'create'
  | 'more';

export type NavItem = { href: string; label: string; icon: NavIcon };
export type NavGroup = { group: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  { group: 'Home', items: [{ href: '/home', label: 'Overview', icon: 'home' }] },
  { group: 'Plan', items: [{ href: '/events', label: 'Events & Community', icon: 'events' }] },
  {
    group: 'Create',
    items: [
      { href: '/designs', label: 'Branded Designs', icon: 'designs' },
      { href: '/carousels', label: 'Carousel Editor', icon: 'carousels' },
      { href: '/instagram', label: 'Instagram Tools', icon: 'instagram' },
    ],
  },
];

/** Pinned to the bottom of the sidebar, as in the prototype. */
export const NAV_FOOTER: NavItem[] = [
  { href: '/invoices', label: 'Invoices', icon: 'invoices' },
  { href: '/settings', label: 'Settings', icon: 'settings' },
  { href: '/plan', label: 'Your Plan and Help', icon: 'plan' },
];

export type TabId = 'home' | 'plan' | 'create' | 'invoices' | 'more';
export type Tab = { id: TabId; href: string; label: string; icon: NavIcon };

export const TABS: Tab[] = [
  { id: 'home', href: '/home', label: 'Home', icon: 'home' },
  { id: 'plan', href: '/events', label: 'Plan', icon: 'events' },
  { id: 'create', href: '/create', label: 'Create', icon: 'create' },
  { id: 'invoices', href: '/invoices', label: 'Money', icon: 'invoices' },
  { id: 'more', href: '/more', label: 'More', icon: 'more' },
];

/** Which bottom tab owns a page, so nested pages keep their tab highlighted. */
export function tabFor(pathname: string): TabId {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (p === '/home') return 'home';
  if (p.startsWith('/events')) return 'plan';
  if (p === '/create' || p === '/designs' || p.startsWith('/carousels') || p === '/instagram') return 'create';
  if (p.startsWith('/invoices') || p.startsWith('/purchases')) return 'invoices';
  return 'more';
}

/** True when a sidebar item is the current page or one of its sub-pages. */
export function isActive(href: string, pathname: string): boolean {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (href === '/invoices' && p.startsWith('/purchases')) return true;
  return p === href || p.startsWith(`${href}/`);
}

/** Pages that never show the shell, even when signed in. */
const NO_SHELL = ['/', '/onboarding', '/reset-password', '/auth/callback', '/design-system', '/sign-in', '/sign-up', '/forgot-password'];

export function showsShell(pathname: string): boolean {
  const p = pathname.replace(/\/+$/, '') || '/';
  return !NO_SHELL.includes(p);
}
