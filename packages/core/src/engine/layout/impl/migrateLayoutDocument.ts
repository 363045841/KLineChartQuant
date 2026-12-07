/** Versioned content migrations shared by archive upgrades and layout imports. */
import { migrateDrawingsV7, migrateDrawingsV8, type DrawingsDocument } from '../../drawing/index.js'
import { LAYOUT_DOCUMENT_VERSION, LEGACY_LAYOUT_DOCUMENT_VERSION, type LayoutDocument } from '../types.js'
import { withLegacyLayoutSymbol } from './layoutSymbol.js'
import { migrateLayoutDrawingLabels } from './migrateDrawingLabels.js'
import { migrateLayoutPeriods } from './migratePeriods.js'

type VersionedDocument = DrawingsDocument & { readonly version?: unknown; readonly currentSymbol?: unknown }

export function documentVersion(document: VersionedDocument): number {
  return typeof document.version === 'number' ? document.version : 0
}

/** Historical label and period formats must be converted before the Fib and text migrations. */
export function migrateLayoutDocument<T extends VersionedDocument>(
  document: T,
  target: number = LAYOUT_DOCUMENT_VERSION,
  legacyTabSymbol?: unknown,
): T {
  const version = documentVersion(document)
  if (version >= target) return document
  let current = document
  if (version === LEGACY_LAYOUT_DOCUMENT_VERSION) {
    current = withLegacyLayoutSymbol(current, legacyTabSymbol ?? current.currentSymbol)
  }
  if (version <= LEGACY_LAYOUT_DOCUMENT_VERSION) {
    current = migrateLayoutPeriods(migrateLayoutDrawingLabels(current as unknown as LayoutDocument)) as unknown as T
  }
  if (version < 7 && target >= 7) current = migrateDrawingsV7(current)
  if (version < 8 && target >= 8) current = migrateDrawingsV8(current)
  return { ...current, version: target }
}
