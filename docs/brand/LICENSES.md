# KLineChartQuant Brand Assets & Typography Licenses

This document records the exact licensing terms for all canonical brand assets, visual specifications, and typography bundled or referenced by the **KLineChartQuant (KCQ)** visual identity system (Edition 02, 2026).

| Asset / Component | License | Attribution & Conditions |
|---|---|---|
| **KCQ Core & Vue Packages** (`packages/core`, `packages/vue`, `packages/desktop`, `packages/mobile`) | **Apache License 2.0** | Upstream repository `363045841/KLineChartQuant`. |
| **Hosted Web & Docs Surface** (`apps/kcq`, `apps/kcq-docs` in `Nebutra-Sailor`) | **GNU AGPL-3.0-or-later** | Product deployment surface (`kcq.nebutra.com`). |
| **Canonical Brand Vectors & Monograph** (`canonical/*.svg`, `canonical/kcq-brand-tokens.dtcg.json`, `BRAND_BOOK.pdf`, `BRAND_HUB.html`) | **CC BY-ND 4.0** (Brand Trademark Guidelines apply) | Canonical geometry (`Candle-Chevron K`), aspect ratio, clearspace (`2x`), and wordmark spelling (`KLineChartQuant`) must not be altered, stretched, recolored with market semantic green/red, or paired with misleading endorsements. |
| **Outfit (Weight 600)** | **SIL Open Font License 1.1** | Copyright 2021 The Outfit Project Authors. Used exclusively for the `KLineChartQuant` brand wordmark and edition cover titles (`-0.02em` tracking). |
| **Geist & Geist Mono** | **SIL Open Font License 1.1** | Copyright Vercel Inc. Used on web and documentation UI and tabular telemetry (`tabular-nums`). |
| **JetBrains Mono** | **SIL Open Font License 1.1** | Copyright JetBrains s.r.o. Used in core workspace tabular price axes and monospace code panels. |
| **HarmonyOS Sans SC** (`HarmonyOS_Sans_SC_Subset.woff2`) | **HarmonyOS Sans Fonts License Agreement** | Copyright 2021 Huawei Device Co., Ltd. Bundled as GBK Level-1 + UI subset. Notice and `HarmonyOS-Sans-LICENSE.txt` must be retained in distributions; font files may not be modified or redistributed standalone. |

## Trademark & Endorsement Boundaries

- **Standalone Core (`KLineChartQuant` / `KCQ`)**: All open-source library packages, chart watermarks, exported snapshots, GitHub READMEs, and desktop/mobile OS binaries carry the standalone `KLineChartQuant` brand without parent endorsement.
- **Endorsed Hosting (`KLineChartQuant by Nebutra`)**: Permitted strictly outside chart workspace chrome (landing hero/footer, documentation portal footer, legal colophon).
- **White-Label Integrators**: Downstream brokerage or quantitative platforms embedding `@klinechart/core` may retain the default bottom-left `KLineChartQuant` watermark or replace it with their own brand mark, but must never combine third-party brokerage marks with `by Nebutra`.
