# PRAVAHA — Shared Visual Design System

**Applies to:** Passenger mobile app and operations website.

This document is the common visual contract for both development teams. It defines branding and styling only, not features, navigation, screen layouts, functionality or implementation scope. Both interfaces must look like products from the same brand, while adapting to their own platform and purpose.

## 1. Visual identity

PRAVAHA represents flow, speed and connectivity. The visual direction is modern, premium, minimal and energetic, with a distinctive purple-to-cyan identity and 2.5D isometric illustrations. Prefer clean white surfaces, strong navy typography, generous spacing and restrained colour accents. Avoid generic dashboard aesthetics, excessive gradients, glassmorphism and unnecessary visual clutter.

## 2. Official logo

The approved standalone symbol combines a forward-leaning letter P and a bullet train silhouette using negative space, with tapered motion trails and a purple-to-blue-to-cyan gradient.

- Use the exact approved logo artwork shared with both teams. Do not regenerate, redraw, stretch, rotate or recolour it independently.
- The symbol itself contains no wordmark. Where a brand name is needed, place separate uppercase **PRAVAHA** text beside it, in bold deep indigo, as in the approved reference.
- Preserve proportions, negative space, train windshield and motion trails.
- Prefer a white or neutral background. Maintain clear space of at least one quarter of the symbol height around the mark.
- Recommended displayed symbol height: 36–48 CSS px on web; 28–40 logical units in mobile headers. Scale proportionally.
- For app icons and favicons, use the same symbol centered within a square safe area. Check legibility at small sizes.
- Use a shared transparent PNG or SVG asset when prepared. Until then, use the approved original image on white. Do not treat the train illustration as the logo.

Suggested shared asset names: `pravaha-logo.png` and `pravaha-logo.svg`. These are naming conventions, not claims that production assets already exist.

## 3. Shared colour palette

The following values are the agreed starting design tokens for implementation, carried forward from the visual concept. They are proposed digital specifications rather than exact colour samples of the generated artwork. Both teams should use the same values; any adjustment must be coordinated.

| Token | Hex | Usage |
|---|---|---|
| `brand-purple` | `#7000F5` | Signature gradient, brand accents |
| `brand-blue` | `#3045EE` | Signature gradient midpoint, illustrations |
| `brand-cyan` | `#00CFE8` | Signature gradient, decorative highlights |
| `primary` | `#30229E` | Primary buttons, active controls, wordmark |
| `primary-hover` | `#261A83` | Hover/pressed primary controls |
| `text-primary` | `#101035` | Headings and main text |
| `text-secondary` | `#5F647D` | Supporting text |
| `accent-mint` | `#50F5BB` | Illustration and decorative accents |
| `accent-peach` | `#FFC49E` | Illustration and decorative accents |
| `surface-tint` | `#EDE9FE` | Subtle selection backgrounds |
| `background` | `#FFFFFF` | Main surfaces |
| `surface-secondary` | `#F5F5FA` | Secondary surfaces |
| `border` | `#E5E7EF` | Dividers and decorative borders |
| `control-border` | `#85859C` | Input outlines when needed for contrast |

### Signature gradient

```css
linear-gradient(110deg, #7000F5 0%, #3045EE 50%, #00CFE8 100%)
```

On mobile, reproduce the same three stops in the platform's gradient component. Use the gradient for brand expression and selective decoration, not as the default background for every button, card or screen. Preserve the original gradient embedded in the approved logo asset. Use solid indigo for primary actions, white/off-white for most backgrounds and navy for text. Mint, peach and cyan are supporting accents, not competing primary colours.

### Semantic colours

| State | Text / icon | Soft background |
|---|---|---|
| Success | `#166534` | `#DCFCE7` |
| Warning | `#92400E` | `#FEF3C7` |
| Error | `#B91C1C` | `#FEE2E2` |
| Information | `#1D4ED8` | `#DBEAFE` |

Use semantic colours only for their intended meaning, and pair them with text or icons. These tokens do not imply any particular product feature.

## 4. Typography

Use **Manrope** for headings and **Inter** for body text and UI controls on both platforms. These are recommended shared fonts; the exact font in the concept image is not known. Use a system sans-serif fallback when necessary.

| Role | Web (CSS px) | Mobile (logical units) | Weight |
|---|---:|---:|---:|
| Display | 48–72 | 32–40 | 800 |
| Page heading | 32–40 | 24–32 | 700 |
| Section heading | 24–28 | 20–24 | 700 |
| Body | 16 | 16 | 400 |
| Button / label | 14–16 | 14–16 | 600 |
| Caption | 12–14 | 12–14 | 400–500 |

Use line height around 1.2 for headings and 1.5 for body text. Support platform font scaling. Prefer sentence case for normal interface text; reserve uppercase PRAVAHA for branding. Avoid excessive letter spacing, decorative fonts and arbitrary font weights.

## 5. Shared component styling

| Element | Visual rule |
|---|---|
| Primary button | Solid indigo, white label, medium/bold weight |
| Secondary button | White or transparent, indigo outline and text |
| Text action | Indigo text, visible hover/focus/pressed state |
| Inputs | White background, neutral outline, navy text, indigo focus ring |
| Cards / panels | White or off-white, subtle border, optional restrained shadow |
| Selected state | Pale lavender background with indigo text/icon |
| Icons | Consistent rounded outline icon family, e.g. Lucide; avoid mixing icon styles |
| Dividers | Thin neutral border; no unnecessary decoration |

Use an 8-unit spacing rhythm with the shared scale `4, 8, 12, 16, 24, 32, 48, 64`. Recommended radii: 8 for small controls, 12 for standard components, 16 for larger panels, and full radius for prominent pill-shaped buttons where appropriate. Use subtle shadows only when elevation is meaningful. Maintain consistent icon stroke widths (around 2 units at 24-unit size).

## 6. Illustration and motion

- Use 2.5D isometric railway-inspired artwork with geometric shapes, smooth shading and directional shadows.
- Keep purple, cyan, blue and mint dominant, with peach used sparingly for warmth.
- Use illustrations selectively; do not force them into every interface or screen.
- Keep imagery separate from UI text and controls wherever possible.
- Use restrained transitions around 150–250 ms. Respect reduced-motion settings. Avoid constant decorative animation.

## 7. Accessibility and platform adaptation

Target WCAG AA contrast: at least 4.5:1 for ordinary text, 3:1 for large text and required non-text control boundaries. Test actual colour combinations. Avoid white text on bright cyan or mint; use deep navy instead. Provide visible keyboard focus on web, accessible labels and platform-appropriate touch targets (at least 44 logical units, preferably 48 on Android). Do not rely on colour alone to communicate states.

The app and website need not have identical layouts or component dimensions. They must share the same logo, palette, typography families, icon style and overall visual character. Adapt spacing, density and interactions to each platform. Light mode is the current baseline; no separate dark palette is defined yet.

## 8. Portable design tokens

Both teams should map these same values to their native styling systems. The format below is platform-independent JSON, not a framework requirement.

```json
{
  "colors": {
    "brandPurple": "#7000F5",
    "brandBlue": "#3045EE",
    "brandCyan": "#00CFE8",
    "primary": "#30229E",
    "primaryHover": "#261A83",
    "textPrimary": "#101035",
    "textSecondary": "#5F647D",
    "mint": "#50F5BB",
    "peach": "#FFC49E",
    "surfaceTint": "#EDE9FE",
    "background": "#FFFFFF",
    "surfaceSecondary": "#F5F5FA",
    "border": "#E5E7EF",
    "controlBorder": "#85859C",
    "success": "#166534",
    "successBackground": "#DCFCE7",
    "warning": "#92400E",
    "warningBackground": "#FEF3C7",
    "error": "#B91C1C",
    "errorBackground": "#FEE2E2",
    "info": "#1D4ED8",
    "infoBackground": "#DBEAFE"
  },
  "brandGradient": {
    "colors": ["#7000F5", "#3045EE", "#00CFE8"],
    "stops": [0, 0.5, 1],
    "webAngleDegrees": 110
  },
  "fonts": {"heading": "Manrope", "body": "Inter"},
  "spacing": [4, 8, 12, 16, 24, 32, 48, 64],
  "radius": {"small": 8, "medium": 12, "large": 16, "pill": 999},
  "motionMs": {"fast": 150, "standard": 250}
}
```

## 9. Consistency checklist

Before approving UI changes, both teams should confirm that the approved logo is unchanged, the shared tokens are used instead of arbitrary colours, typography and icons are consistent, visual hierarchy is clear, and accessibility is preserved. Share any changes to the design tokens with the other team before adopting them.

**Reference:** the finalized P/bullet-train logo and approved PRAVAHA landing-page concept. Share those images alongside this document. The logo and visual direction are approved; exact digital tokens, font choices and component measurements are proposed common implementation standards. No product features or screen structures are specified here.
