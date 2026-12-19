// Polymorphic field widget resolution rules shared with Odoo-compatible addons.

export const FIELD_VIEW_CONTEXTS = Object.freeze(['form', 'list', 'card']);

export const CODE_FIELD_MODES = Object.freeze([
  'text', 'javascript', 'xml', 'qweb', 'scss', 'python', 'json', 'bash', 'lua',
]);

export interface FieldOccurrence {
  kind?: string;
  widget?: string;
  options?: Record<string, any>;
}

/** Admitted code editor mode of a field occurrence; `xml` maps to `qweb`. */
export function codeFieldMode(field: FieldOccurrence | null | undefined): string {
  const raw = field && typeof field === 'object' ? field.options?.mode : undefined;
  if (raw === undefined || raw === null) return 'qweb';
  if (typeof raw !== 'string' || !(CODE_FIELD_MODES as readonly string[]).includes(raw)) return 'text';
  return raw === 'xml' ? 'qweb' : raw;
}

/** A field occurrence takes its behavior from its type when no explicit widget wins. */
export function fieldKind(field: FieldOccurrence | null | undefined): string {
  return field && typeof field.kind === 'string' && field.kind.trim() ? field.kind.trim() : 'char';
}

export function fieldRequestedWidget(field: FieldOccurrence | null | undefined): string {
  if (field && typeof field.widget === 'string' && field.widget.trim()) return field.widget.trim();
  return fieldKind(field);
}

/** A widget declares the field types it renders through `kinds`; descriptors
 *  without a usable list are generic. Hostile descriptors never match. */
export function widgetAcceptsKind(descriptor: any, kind: string): boolean {
  if (!descriptor || typeof descriptor !== 'object') return false;
  const kinds = descriptor.kinds;
  if (!Array.isArray(kinds) || kinds.length === 0) return true;
  return kinds.includes(kind);
}

/** Ordered lookup keys for one field occurrence in one view: jsClass and view
 *  scoped bindings first, then the requested widget, then the type default,
 *  then the generic `char` fallback. Deterministic and deduplicated. */
export function fieldWidgetKeyCandidates(
  field: FieldOccurrence | null | undefined,
  viewContext = 'form',
  jsClass = ''
): string[] {
  const kind = fieldKind(field);
  const requested = fieldRequestedWidget(field);
  const context = typeof viewContext === 'string' && viewContext.trim() ? viewContext.trim() : 'form';
  const klass = typeof jsClass === 'string' && jsClass.trim() ? jsClass.trim() : '';
  const keys: string[] = [];
  const push = (key: string) => { if (key && !keys.includes(key)) keys.push(key); };
  if (klass) push(`${klass}.${requested}`);
  push(`${context}.${requested}`);
  push(requested);
  if (requested !== kind) {
    if (klass) push(`${klass}.${kind}`);
    push(`${context}.${kind}`);
    push(kind);
  }
  if (klass) push(`${klass}.char`);
  push(`${context}.char`);
  push('char');
  return keys;
}

export interface FieldWidgetResolution {
  key: string;
  widget: any;
  kind: string;
  requested: string;
}

/** Pick the first registered widget compatible with the field type. `lookup`
 *  returns a descriptor or a missing value; incompatible explicit widgets or
 *  unknown widget names fall back to the type default. */
export function resolveFieldWidgetEntry(
  field: FieldOccurrence | null | undefined,
  viewContext: string,
  lookup: (key: string) => any,
  jsClass = ''
): FieldWidgetResolution {
  if (typeof lookup !== 'function') {
    throw new Error('Field widget lookup is required.');
  }
  const kind = fieldKind(field);
  const requested = fieldRequestedWidget(field);
  for (const key of fieldWidgetKeyCandidates(field, viewContext, jsClass)) {
    const widget = lookup(key);
    if (widget === undefined || widget === null) continue;
    if (!widgetAcceptsKind(widget, kind)) continue;
    return { key, widget, kind, requested };
  }
  throw new Error(`Unknown field widget: ${requested}.`);
}
