# KLineChartQuant (KCQ) — Visual Identity & Brand Constitution

- **Version**: 3.0 (Leaf Green Lockup Standard)
- **Date**: 2026-12-02
- **Brand Architecture**: Standalone Open-Source Brand (`KLineChartQuant` / `KCQ`); Endorsed Commercial Workbench (`KLineChartQuant by Nebutra` outside workspace chrome)
- **Scope**: Unified brand identity governing both upstream core (`363045841/KLineChartQuant`: core tokens, Vue/React/Angular components, chart/screenshot watermarks, Electron desktop app, Android mobile app, README/docs) and Nebutra hosted product (`kcq.nebutra.com`: `apps/kcq`, `apps/kcq-docs`, landing, OG cards, boot shell).

---

## 1. Evidence Level & Repo Diagnosis

| Fact / Constraint | Evidence Level | Source |
|---|---|---|
| Core product: open-source financial charting & quantitative research engine where AI agents operate the chart via first-class primitives (Canvas/WebGL/WebGPU hybrid renderer, script engine, MCP/Pi agent tools). | Repo evidence | `363045841/KLineChartQuant` README, `packages/core`, `packages/agent-runtime`, `apps/kcq/src/public/messages.ts` |
| Canonical spelling is `KLineChartQuant` (capital `L`), shorthand `KCQ`. Upstream exhibits spelling drift (`KlineChartQuant` lowercase `l`) in legacy assets and fragments. | Repo evidence | `.trellis/tasks/10-09-frontend-design-system/research/brand-assets.md`, `scripts/brand-check.mjs` |
| Upstream `packages/core/src/foundation/tokens/dtcg/foundation/brand.tokens.json` specifies Instrument Cobalt `#4C77C6` (`--klc-brand-accent`), dark text `#537ECD`, light text `#456FBD` via 28-competitor OKLCH + CVD research. | Research-backed repo evidence | `brand.tokens.json`, `competitor-brand-colors.md` (2026-10-09) |
| **Leaf Green** (`#2E6B3A`) solid disc with a faint frosted-glass Candle-Chevron K is the canonical lockup treatment for the workspace menu button, AboutDialog and all README / web horizontal lockups. The disc stays solid; the mark uses only a subtle vertical cool-white gradient (`0.97` → `0.86`) and a `0.18` hairline rim — no glow or bloom. | Brand decision (v3.0) | `docs/brand/canonical/kcq-button-mark-green.svg`, `docs/Pics/kcq-logo-horizontal.svg` |
| `Nebutra-Sailor/apps/kcq` uses an interim 2-rectangle candle glyph (`M7 1h2v14h-2zM4 4h8v8h-8z`) + Instrument Cobalt `#4C77C6` + Outfit 600 wordmark, which must be migrated to the canonical Candle-Chevron K geometry. | Repo evidence + user screenshot | `apps/kcq/src/public/brand/glyph.ts`, user screenshot `kcq.nebutra.com/app` |
| Market colors `#089981` (up) and `#F23645` (down) are strictly reserved for live OHLCV data. Leaf Green `#2E6B3A` is a separate brand hue and must never be substituted with market greens. Parent Nebutra `#0033FE` (云毓蓝) remains distinct (`ΔE_ok = 0.184`). | Repo evidence | `2026-10-09-kcq-brand-architecture.md`, `competitor-brand-colors.md` |
| Trademark & legal clearance for final marks is not claimed by this design system. | External handoff | Requires qualified trademark counsel before commercial trademark registration |

---

## 2. Strategy & Brand Identity Prism

### One-Sentence Buyer Test
> **KLineChartQuant** is the precision coordinate instrument where human quantitative researchers and autonomous AI agents inspect, measure, and act on the exact same live market canvas.

### Kapferer Brand Identity Prism
- **Physique**: Razor-sharp architectural Candle-Chevron K on a solid Leaf Green disc; dark obsidian and crisp technical alabaster surfaces punctuated by Instrument Cobalt; tabular monospaced coordinates; zero decorative noise.
- **Personality**: Disciplined, transparent, high-frequency calm, engineering-honest, never theatrical or speculative.
- **Culture**: Swiss precision instrumentation meets open-source quantitative engineering (Canvas/WebGL/WebGPU craft, reproducible benchmarks, inspectable tool-safety levels).
- **Relationship**: Equal-standing instrument between human analyst and machine agent — never a black-box oracle, never a retail gambling casino.
- **Reflection**: Serious quantitative developers, brokerage platform architects, algorithmic traders, and AI-finance builders.
- **Self-Image**: "I build and trade with institutional-grade optical clarity, full source ownership, and verifiable execution."

### Brand Architecture
- **Upstream Open-Source Engine & Desktop/Mobile Apps**: `KLineChartQuant` (monogram `KCQ`). Zero parent company lockup inside core library chrome.
- **Hosted Product Workbench (`kcq.nebutra.com`)**: `KLineChartQuant` inside workspace chrome; `KLineChartQuant by Nebutra` endorsement in public landing header/footer, docs footer, auth handoff, and social cards.

---

## 3. Verbal Identity

- **Canonical Name**: `KLineChartQuant` (exact capitalization: capital `K`, capital `L`, capital `C`, capital `Q`; never translated; always `translate="no"` in HTML).
- **Shorthand / Monogram**: `KCQ` (used in compact labels, CLI/package contexts, technical indices, and monogram slots).
- **Forbidden Spellings**: `KlineChartQuant`, `KLineChart Quant`, `K-LineChartQuant`, `klinechartquant` (except npm package scopes and URLs).
- **Voice**: Precise, measured, matter-of-fact, verifiable.
- **Tone Rules**:
  1. Name exact measurements, data sources, and safety tiers — never use vague hype ("revolutionary AI", "next-gen magic").
  2. Never fabricate prices, connectivity, or AI certainty; expose real state and provenance.
  3. Keep UI labels concise and tabular; keep errors actionable with explicit recovery steps.
  4. Treat the AI Agent as an inspectable chart operator, never an anthropomorphic mascot.

---

## 4. Subject-Native Aesthetic Register (5-Axis Calibration)

*Passes the 1-Second Blind Category-Read Test as institutional quantitative software & Swiss precision instrumentation (never lifestyle/fashion beige/Songti, never cyberpunk purple-blue neon).*

1. **Typographic Skeleton**:
   - **Wordmark**: `KLineChartQuant` — geometric humanist display (`Outfit` SemiBold 600 lineage with custom optical refinement & `-0.02em` tracking).
   - **UI & Editorial Copy**: `Geist` (Latin) + `HarmonyOS Sans` / `Noto Sans SC` (CJK) — crisp modern Neo-Grotesk / Hei-ti.
   - **Data, Coordinates & Code**: `Geist Mono` / `JetBrains Mono` with `font-variant-numeric: tabular-nums`.
2. **Chromatic Temperature & Signal Physics** (65% Ground / 20% Structural Neutral / 10% Authoritative Ink / 5% Calibrated Signal):
   - **Primary Brand Lockup — Solid Leaf Green + Faint Glass Mark**: The workspace menu button, AboutDialog and horizontal lockups (README, Web Nav, Footer, Docs, social cards) use a solid Leaf Green disc (`#2E6B3A`) with a faint frosted-glass Candle-Chevron K (vertical cool-white gradient `0.97` → `0.86`, `0.18` white hairline rim), without glow or bloom. The wordmark follows the host theme (`#0B0C0F` light / `#F0F6FC` dark). The lockup is a canonical vector asset, never a locally recolored path.
   - **Desktop & Mobile App Icon (Solid Obsidian + Faint Glass Mark)**: A solid `#0B0D12` obsidian tile or squircle with a centered faint frosted-glass Candle-Chevron K (same vertical cool-white gradient and hairline rim as the green lockup). No optical axis, bloom or highlight. Android adaptive background, foreground and monochrome layers keep their solid fills.
   - **Dark Ground (Workstation Primary)**: Carbon Obsidian `#0B0C0F` / Chart Canvas `#151619` / Elevated Surface `#1C1F26` / Hairline `#2A2E39`.
   - **Light Ground (Editorial / Light Mode)**: Pure Optical White `#FFFFFF` / Technical Alabaster `#F5F5F7` / Anodized Mist `#E6E9F0` / Hairline `#D5DAE4`.
   - **Neutral UI Container Tokens (`--klc-color-ui-brand-surface` / `--klc-color-ui-brand-on`)**: Generic avatar containers stay high-contrast neutral (dark `#F5F5F7` with `#0B0C0F`, light `#0B0C0F` with `#FFFFFF`); they are not the brand lockup color.
   - **Calibrated Singular Functional Signal — Instrument Cobalt (ADR 0007)**:
     - `--klc-brand-accent`: **`#4C77C6`** (OKLCH `0.576 / 0.131 / 261.6`; **4.10:1** on `#151619`, **4.05:1** on `#F5F5F7` — UI/focus/selection, Favicon signal, 21×21 dot-matrix wave, WebGPU hero radiance).
     - `--klc-brand-accent-text` (Dark): **`#537ECD`** (≥ 4.5:1 on `#151619`).
     - `--klc-brand-accent-text` (Light): **`#456FBD`** (≥ 4.5:1 on `#F5F5F7`).
   - **Reserved Market Semantics (NEVER used as brand identity)**: Up `#089981`, Down `#F23645`. Leaf Green `#2E6B3A` / `#35784A` is the reserved brand hue and is always distinct from these OHLCV tokens.
3. **Lighting & Lens Temperament**: Crisp cool-neutral architectural daylight / Swiss industrial softbox (`5400K–5600K`), clean specular rolloff, honest contact shadows, `50mm`/`85mm` prime optical clarity. Zero warm amber sunset tint, zero glowing neon rims.
4. **Physical Material Vocabulary**: Bead-blasted dark anodized aluminum, matte brushed stainless steel, architectural concrete/slate, bright-white uncoated 350gsm technical stock (*Mohawk Superfine Ultra White*), low-iron optical glass.
5. **Editorial Layout Grammar**: Swiss International Typographic Style (*Müller-Brockmann / Dieter Rams / Karl Gerstner*) — 1px hairline structure, asymmetric split-polarity grids, monumental scale contrast, tabular coordinate indices, 45–55% breathing negative space.

---

## 5. Form Derivation Chain (For Autonomous 90+ Iconic Mark Exploration)

1. **Business Truth**: Human researchers and autonomous AI agents share one precision financial coordinate frame (price × time × structure).
2. **Core Tension**: Continuous volatile price action × deterministic geometric measurement (and Dual Operator: Human Eye + Autonomous Agent acting on one axis).
3. **Formal Behavior**: Architectural interlocking strokes with controlled negative-space apertures — directional tension held inside an immovable calibrated datum.
4. **Formal Operations to Explore**:
   - *Archetype A (Monogram / Letter-Fused Wit)*: Precision geometric `K` whose vertical datum stem and notched/angled caliper arms encode both the initial `K` and a calibrated candlestick/price-range cross-section in negative space.
   - *Archetype B (Monogram Ligature `KQ` / `KCQ`)*: Continuous interlocking monogram fusing `K` and `Q` (or `K·C·Q`) into a tight Swiss modernist seal with unmistakable optical rhythm.
   - *Archetype C (Topological Interlock / Op-Art Continuity)*: Two counter-balanced architectural candlestick/caliper ribbons woven around a central meridian axis — expressing human + agent parity with continuous eye movement.
   - *Archetype D (Heraldic Radial / Kamon Crest)*: Octagonal or circular precision instrument *Kamon* combining four interlocking coordinate calipers around a central candle meridian aperture.
   - *Archetype E (Optical Bar-Sequence / Logo Modernism)*: Rhythmic stepped precision bars whose negative-space cut reveals an unmistakable `K` / candlestick silhouette.
5. **Hard Constraints**:
   - The Candle-Chevron K is one exact geometric path shared by `brandMark.ts`, canonical SVGs, favicon, app glyph and screenshot watermark; never redraw or hand-tweak it downstream.
   - Brand lockups use the canonical solid Leaf Green disc + faint frosted-glass mark; the OS app icon uses a solid obsidian tile with the same faint glass mark; monochrome `currentColor` is reserved for the live chart watermark.
   - Lockups must remain razor-sharp at **14px** (chart bottom-left watermark at 30% opacity) and **16px** (browser favicon), as well as **21×21 dot-matrix boot grid** and **1024px desktop/mobile app icon**.
   - Every lockup must survive clean mathematical vectorization (`.svg`) so the canonical path, `BRAND_NAME` and theme variants share one exact source of truth.
   - **Banned readings**: generic upward zigzag stock-chart arrow, dollar sign, rocket/bull/bear cliché, AI sparkle/star, 2-piece tangram cutout, Looka patchwork gradient.
