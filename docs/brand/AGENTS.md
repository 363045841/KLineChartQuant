# KLineChartQuant Brand System — Agent & Contributor Instructions (`AGENTS.md`)

When modifying brand assets, design tokens, icons, watermarks, READMEs, or marketing surfaces in **KLineChartQuant** or hosted product deployments (`apps/kcq`, `apps/kcq-docs`), follow these non-negotiable rules:

## 1. Single Source of Truth
- **Exact Spelling**: Always `KLineChartQuant` (capital `K`, `L`, `C`, `Q`) or monogram `KCQ`. Wrap UI wordmarks in `translate="no"`. Never ship `KlineChartQuant` (lowercase `l`).
- **Canonical Symbol Geometry (Candle-Chevron K)**:
  - `256×256` integer path: `M46 16H78V66H112V190H78V240H46V190H12V66H46ZM180 16H244L178 128L244 240H180L128 152V104Z`
  - `16×16` pixel-snapped path: `M2.875 1H4.875V4.125H7V11.875H4.875V15H2.875V11.875H0.75V4.125H2.875ZM11.25 1H15.25L11.125 8L15.25 15H11.25L8 9.5V6.5Z`
- **Never redraw or hand-tweak the mark** in downstream components:
  - In `KLineChartQuant`, import `BRAND_MARK_PATH`, `BRAND_MARK_VIEWBOX`, and `BRAND_NAME` from `packages/vue/src/brandMark.ts`.
  - In `Nebutra-Sailor`, import `glyphPath()`, `glyphContains()`, `glyphShapes()`, and `glyphDots()` from `apps/kcq/src/public/brand/glyph.ts`.

## 2. Chromatic Discipline & Market Semantic Firewall
- **Neutral Chrome First**: Primary horizontal lockups are **frameless monochrome** (`#0B0C0F` Carbon Obsidian on light, `#FFFFFF` / `#F0F6FC` Optical White on dark). Never place the symbol inside a rounded blue gradient box in horizontal lockups.
- **Singular Brand Accent**: **Instrument Cobalt `#4C77C6`** (OKLCH `0.576 / 0.131 / 261.6`, 4.10:1 dark / 4.05:1 light). Use per-mode text tokens `#537ECD` (dark) and `#456FBD` (light) for WCAG AA ≥4.5:1 text links.
- **Market Semantic Firewall**: Bullish `#089981` and Bearish `#F23645` are strictly reserved for live OHLCV financial data. Never color the KCQ mark or brand chrome with market green or market red.
- **No AI Slop**: Never use purple/magenta brand gradients or four-point sparkle (`✨`) icons for AI Agent UI. Use the `>_` terminal chevron icon and neutral / Instrument Cobalt / safety crimson tiers (`READ` / `PROPOSE` / `EXECUTE`).

## 3. Application Icons & Watermarks
- **Desktop & Mobile OS Icons**: Always generate from `docs/brand/canonical/kcq-app-icon.svg` and `kcq-app-icon-fullbleed.svg` (Optical Axis smoked obsidian glass + vertical Instrument Cobalt candle meridian + pure white Candle-Chevron K) via `node scripts/generate-app-icons.mjs`.
- **Chart Watermark**: Bottom-left anchor (`12px` inset), monochrome `currentColor`, `0.28` opacity on live interactive charts, `0.45` opacity on exported screenshots (`useChartScreenshot.ts`).

## 4. Mandatory CI Verification Gates
Before committing brand or token changes:
```bash
pnpm tokens:build && pnpm tokens:check
node scripts/generate-readmes.mjs --check
pnpm brand:check
```
