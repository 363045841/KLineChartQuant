## 📋 Component Props

`KlineWorkbench` is the only published component. Its own props control feature switches and
data selection; chart configuration belongs in the `chart` object, which the workbench forwards
to the chart component.

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `agent` | `boolean` | `true` | Show the Agent panel; `false` skips creating the browser Agent host |
| `scripts` | `boolean` | `true` | Load built-in script indicators and the alert panel; `false` skips creating the script Worker pool |
| `initialAgentPanelOpen` | `boolean` | `false` | Whether the Agent panel starts expanded |
| `agentContextActive` | `boolean` | `true` | Whether this workbench is the active chart tab that writes to the Agent context |
| `instrument` | `{ source: string; id: string }` | — | Source id + stable instrument id |
| `period` | `KLinePeriod` | — | Initial K-line period |
| `restoreLayout` | `boolean` | `true` | Restore the active layout from storage on mount |
| `layoutStorageId` | `string` | — | Stable layout-archive identity; use one per tab |
| `chart` | chart config (see below) | — | Chart options forwarded to the chart component |

<details>
<summary><code>chart</code> options</summary>

`chart` accepts the chart component's props except `runtime`, `scriptsEnabled` and `symbols`,
which the workbench supplies itself. Commonly used options:

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `settings` | `Partial<ChartSettings>` | — | Chart settings, e.g. `theme` (`'light' \| 'dark' \| 'auto'`) and `rendererBackend` (`'webgl' \| 'webgpu' \| 'canvas'`) |
| `timezone` | `string` | `'Asia/Shanghai'` | Time zone for date/time display |
| `yPaddingPx` | `number` | `20` | Y-axis padding in pixels |
| `minKWidth` | `number` | `1` | Minimum K-line width (logical pixels) |
| `maxKWidth` | `number` | `200` | Maximum K-line width (logical pixels) |
| `rightAxisWidth` | `number` | `0` | Right price axis width |
| `leftAxisWidth` | `number` | `0` | Left price axis width (`0` = hidden) |
| `bottomAxisHeight` | `number` | `24` | Bottom time axis height |
| `priceLabelWidth` | `number` | `60` | Extra price-label width for the change percentage |
| `zoomLevels` | `number` | `80` | Total number of zoom levels |
| `initialZoomLevel` | `number` | `3` | Initial zoom level (1 ~ zoomLevels) |
| `indicators` | `ReadonlyArray<{ definitionId, enabled, params? }>` | — | Controlled indicator instance list |
| `legend` | `LegendOptions` | — | Main-chart legend configuration |

</details>

<details>
<summary>Events and exposed handle</summary>

| Event | Payload | Description |
|-------|---------|-------------|
| `controller-ready` | `ChartController` | Fired once the chart controller is available |
| `theme-change` | `'light' \| 'dark'` | Fired when the effective theme changes |
| `error` | `Error` | Fired for a captured component error |

A template ref on `KlineWorkbench` exposes `getController(): ChartController | null`.

</details>
