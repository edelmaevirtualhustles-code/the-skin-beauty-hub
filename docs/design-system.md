# Design system

All values live in `src/theme/theme.ts`. Screens never hard-code a colour or
font size. A live, interactive version of this page is at `/design-system`
in the running app.

## Colour

| Token | Name | Hex | Use |
| --- | --- | --- | --- |
| brand.primary | Signature Burgundy | #650D28 | Primary buttons, selected nav, key headings |
| brand.deep | Deep Burgundy | #400919 | Sidebar, hover and pressed states |
| surface.base | Pure White | #FFFFFF | Page background, text on burgundy |
| surface.blush | Soft Blush | #F8F3F4 | Secondary cards |
| surface.alt | Off White | #F8F8F8 | Input fills, table stripes |
| text.primary | Black | #000000 | Body text |
| border.soft | Soft Border | #E6DADF | Decorative dividers and card outlines only |
| text.muted / border.input | Muted Grey | #757575 | Labels on white only; input borders |
| semantic.error | Error (proposed) | #B3261E | Errors, always with icon and text |
| semantic.success | Success (proposed) | #1E7B4A | Confirmations |
| semantic.warning | Warning (proposed) | #8A5A00 | Warnings |

Rules enforced by `src/theme/contrast.test.ts` (runs in CI):

- Every text pairing the components use passes WCAG 2.2 AA (4.5:1).
- Input borders and the focus ring pass 3:1.
- Muted Grey on Soft Blush fails AA, so it is never used there.
- Soft Border is too faint for input boundaries, so inputs use #757575.

## Type

Body text is always Poppins Regular (labels Poppins Medium). Headings follow
the business's **font style**, chosen in Brand settings:

- **Elegant** (default): Libre Baskerville Bold headings, Poppins Regular text.
- **Modern**: Poppins Bold headings, Poppins Regular text.

Fonts are bundled with the app (no Google Fonts request). `FontStyleProvider`
(`src/theme/FontStyle.tsx`) supplies the style and `AppText` swaps the heading
family. Invoices can follow the business style or pick their own.

| Role | Size / line height | Weight |
| --- | --- | --- |
| pageHeading | 30 / 40 | 700 |
| sectionHeading | 22 / 30 | 700 |
| cardHeading | 17 / 24 | 700 |
| body | 16 / 26 (max 640px wide) | 400 |
| label | 14 / 20 | 500 |
| supporting | 13 / 19 | 400 |
| button | 16 / 20 | 500 |
| overline | 13 / 18, uppercase | 600 |

## Spacing, corners, elevation

- Spacing: 4, 8, 12, 16, 24, 32, 48, 64.
- Gutters: 16 on mobile, 32 from 1024px.
- Corners: 8 controls, 12 cards, 16 sheets.
- One soft shadow only, for floating menus.
- Touch targets at least 48 x 48.

## Components (`src/components/ui`)

| Component | Notes |
| --- | --- |
| AppText | All text. `variant` picks the type role; headings get heading semantics. |
| Button | primary, secondary, tertiary. `loading` blocks repeat presses and announces busy. |
| TextField | Label, hint, error next to the field, optional Show/Hide for passwords. |
| ChoiceList | Radio group with large targets and full ARIA on web. |
| Card | White (with Soft Border) or blush. |
| Notice | error, success, warning, info. Icon plus title plus message, announced to screen readers. |
| StepIndicator | "Step 2 of 5" plus a progress bar. |
| Screen | Page container: safe areas, gutters, max width, browser tab title. |
| BrandMark | Text wordmark until the monogram artwork is approved. |

On web every focusable control shows a 2px Signature Burgundy focus ring, and
animations stop when the device asks for reduced motion.
