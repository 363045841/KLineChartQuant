# KLineChartQuant (KCQ) — Visual Identity & Brand Constitution

- **Version**: 2.0 (Unified Core + Hosted Product VI)
- **Date**: 2026-11-30
- **Brand Architecture**: Standalone Open-Source Brand (`KLineChartQuant` / `KCQ`); Endorsed Commercial Workbench (`KLineChartQuant by Nebutra` outside workspace chrome)
- **Scope**: Unified brand identity governing both upstream core (`363045841/KLineChartQuant`: core tokens, Vue/React/Angular components, chart/screenshot watermarks, Electron desktop app, Expo mobile app, README/docs) and Nebutra hosted product (`kcq.nebutra.com`: `apps/kcq`, `apps/kcq-docs`, landing, OG cards, boot shell).

---

## 1. Evidence Level & Repo Diagnosis

| Fact / Constraint | Evidence Level | Source |
|---|---|---|
| Core product: open-source financial charting & quantitative research engine where AI agents operate the chart via first-class primitives (Canvas/WebGL/WebGPU hybrid renderer, script engine, MCP/Pi agent tools). | Repo evidence | `363045841/KLineChartQuant` README, `packages/core`, `packages/agent-runtime`, `apps/kcq/src/public/messages.ts` |
| Canonical spelling is `KLineChartQuant` (capital `L`), shorthand `KCQ`. Upstream currently exhibits spelling drift (`KlineChartQuant` lowercase `l` in `KLineChart.vue`, `useChartScreenshot.ts`, `kcq-logo.svg`, READMEs). | Repo evidence | `KLineChart.vue:105`, `useChartScreenshot.ts:33`, `.trellis/tasks/10-09-frontend-design-system/research/brand-assets.md` |
| Upstream `packages/core/src/foundation/tokens/dtcg/foundation/brand.tokens.json` already specifies Instrument Cobalt `#4C77C6` (`--klc-brand-accent`), dark text `#537ECD`, light text `#456FBD` via 28-competitor OKLCH + CVD research. | Research-backed repo evidence | `brand.tokens.json`, `competitor-brand-colors.md` (2026-10-09) |
| Upstream commit `1eedf70c` introduced a brand-green disc (`#35784A`→`#2E6B3A`) with double white zigzag polylines (`brandMark.ts`, `kcq-logo.svg`), contradicting `brand.tokens.json` and colliding with market-semantic green (up internationally / down in CN). | Repo evidence | `363045841/KLineChartQuant` commits `1eedf70c`, `2a42121d`, `cb43dcef` |
| `Nebutra-Sailor/apps/kcq` uses an interim 2-rectangle candle glyph (`M7 1h2v14h-2zM4 4h8v8h-8z`) + Instrument Cobalt `#4C77C6` + Outfit 600 wordmark, causing a live visual split on `kcq.nebutra.com/app` between the favicon/boot/landing mark and the chart canvas bottom-left zigzag watermark. | Repo evidence + user screenshot | `apps/kcq/src/public/brand/glyph.ts`, user screenshot `kcq.nebutra.com/app` |
| Market colors `#089981` (up) and `#F23645` (down) are strictly semantic and must never be used as brand identity color. Parent Nebutra `#0033FE` (云毓蓝) must remain distinct (`ΔE_ok = 0.184`). | Repo evidence | `2026-10-09-kcq-brand-architecture.md`, `competitor-brand-colors.md` |
| Trademark & legal clearance for final marks is not claimed by this design system. | External handoff | Requires qualified trademark counsel before commercial trademark registration |

---

## 2. Strategy & Brand Identity Prism

### One-Sentence Buyer Test
> **KLineChartQuant** is the precision coordinate instrument where human quantitative researchers and autonomous AI agents inspect, measure, and act on the exact same live market canvas.

### Kapferer Brand Identity Prism
- **Physique**: Razor-sharp architectural geometry; dark obsidian and crisp technical alabaster surfaces punctuated by calibrated Instrument Cobalt; tabular monospaced coordinates; zero decorative noise.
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
   - **Primary Brand Mark & Lockup Polarity (2026 Unicorn Minimalism)**: Stark Carbon Obsidian **`#0B0C0F`** on light surfaces; Pure Optical White **`#FFFFFF`** on dark surfaces. Horizontal lockups (README, Web Nav, Footer, Docs, Chart Watermark) are always **naked (zero rounded badge box)**.
   - **Desktop & Mobile App Icon (Optical Axis System)**: Smoked Obsidian Glass (`#141822` → `#07080B`) with a physically calibrated vertical **Instrument Cobalt (`#4C77C6` / `#5C8FF0`) optical light axis** aligned strictly along the candlestick meridian behind the pure white Candle-Chevron K mark — directly linking to KCQ's WebGPU radiance hero field.
   - **Dark Ground (Workstation Primary)**: Carbon Obsidian `#0B0C0F` / Chart Canvas `#151619` / Elevated Surface `#1C1F26` / Hairline `#2A2E39`.
   - **Light Ground (Editorial / Light Mode)**: Pure Optical White `#FFFFFF` / Technical Alabaster `#F5F5F7` / Anodized Mist `#E6E9F0` / Hairline `#D5DAE4`.
   - **Brand Container Surface Tokens (`--klc-color-ui-brand-surface` / `--klc-color-ui-brand-on`)**:
     - Dark mode: `#181B22` with `#FFFFFF` foreground (**17.5:1 AAA**; replaces stray market-green `#35784A`).
     - Light mode: `#0B0C0F` with `#FFFFFF` foreground (**19.7:1 AAA**; replaces stray market-green `#2E6B3A`).
   - **Calibrated Singular Functional Signal — Instrument Cobalt (ADR 0007)**:
     - `--klc-brand-accent`: **`#4C77C6`** (OKLCH `0.576 / 0.131 / 261.6`; **4.10:1** on `#151619`, **4.05:1** on `#F5F5F7` — UI/focus/selection, Favicon signal, 21×21 dot-matrix wave, WebGPU hero radiance).
     - `--klc-brand-accent-text` (Dark): **`#537ECD`** (≥ 4.5:1 on `#151619`).
     - `--klc-brand-accent-text` (Light): **`#456FBD`** (≥ 4.5:1 on `#F5F5F7`).
   - **Reserved Market Semantics (NEVER used as brand identity)**: Up `#089981`, Down `#F23645`.
3. **Lighting & Lens Temperament**: Crisp cool-neutral architectural daylight / Swiss industrial softbox (`5400K–5600K`), clean specular rolloff, honest contact shadows, `50mm`/`85mm` prime optical clarity. Zero warm amber sunset tint, zero glowing neon rims.
4. **Physical Material Vocabulary**: Bead-blasted dark anodized aluminum, matte brushed stainless steel, architectural concrete/slate, bright-white uncoated 350gsm technical stock (*Mohawk Superfine Ultra White*), low-iron optical glass.
5. **Editorial Layout Grammar**: Swiss International Typographic Style (*Müller-Brockmann / Dieter Rams / Karl Gerstner*) — 1px hairline structure, asymmetric split-polarity grids, monumental scale contrast, tabular coordinate indices, 45–55% breathing negative space.

---

## 5. Form Derivation Chain (For Autonomous 90+ Iconic Mark Exploration)

1. **Business Truth**: Human researchers and autonomous AI agents share one precision financial coordinate frame (price × time × structure).
2. **Core Tension**: Continuous volatile price action × deterministic geometric measurement (and Dual Operator: Human Eye + Autonomous Agent acting on one axis).
3. **Formal Behavior**: Architectural interlocking strokes with controlled negative-space apertures — directional tension held inside an immovable calibrated datum.
4. **Formal Operations to Explore (Pure Single-Color Black on White First)**:
   - *Archetype A (Monogram / Letter-Fused Wit)*: Precision geometric `K` whose vertical datum stem and notched/angled caliper arms encode both the initial `K` and a calibrated candlestick/price-range cross-section in negative space.
   - *Archetype B (Monogram Ligature `KQ` / `KCQ`)*: Continuous interlocking monogram fusing `K` and `Q` (or `K·C·Q`) into a tight Swiss modernist seal with unmistakable optical rhythm.
   - *Archetype C (Topological Interlock / Op-Art Continuity)*: Two counter-balanced architectural candlestick/caliper ribbons woven around a central meridian axis — expressing human + agent parity with continuous eye movement (no generic zigzag, no 2-piece tangram!).
   - *Archetype D (Heraldic Radial / Kamon Crest)*: Octagonal or circular precision instrument *Kamon* combining four interlocking coordinate calipers around a central candle meridian aperture.
   - *Archetype E (Optical Bar-Sequence / Logo Modernism)*: Rhythmic stepped precision bars (IBM / Grignani lineage) whose negative-space cut reveals an unmistakable `K` / candlestick silhouette.
5. **Hard Constraints**:
   - Must stand as **one unified single-color monochrome silhouette** (NO 2-color patchwork splits, NO gradients needed to read).
   - Must remain razor-sharp at **14px** (chart bottom-left watermark at 30% opacity) and **16px** (browser favicon), as well as **21×21 dot-matrix boot grid** and **1024px desktop/mobile app icon**.
   - Must survive clean mathematical vectorization (`.svg`) with minimal, exact Bezier/rect control points so `brandMark.ts`, `kcq-logo.svg`, `favicon.svg`, `glyph.ts`, and `useChartScreenshot.ts` share **one exact geometric truth**.
   - **Banned readings**: generic upward zigzag stock-chart arrow, dollar sign, rocket/bull/bear cliché, AI sparkle/star, 2-piece tangram cutout, Looka patchwork gradient.
