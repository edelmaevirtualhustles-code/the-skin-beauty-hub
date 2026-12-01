import { colors, layout } from './theme';

/**
 * Web-only global CSS: a visible 2px burgundy focus ring for keyboard users
 * on every control (WCAG 2.4.7 / 2.4.11), white on the burgundy sidebar,
 * and reduced motion support.
 */
export function installWebGlobalStyles() {
  if (typeof document === 'undefined' || document.getElementById('sbh-global')) return;
  const style = document.createElement('style');
  style.id = 'sbh-global';
  style.textContent = `
    :focus-visible { outline: ${layout.focusRingWidth}px solid ${colors.border.focus} !important; outline-offset: 2px; }
    input:focus-visible, textarea:focus-visible { outline-offset: 0; }
    [data-on-brand] :focus-visible { outline-color: ${colors.text.onBrand} !important; }
    a { text-decoration: none; }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
    }
  `;
  document.head.appendChild(style);
}
