import { componentRegistry, modelFieldRegistry } from '../registry.js';

interface WidgetContract {
  fields: string[];
  views: string[];
}

export const WIDGET_COMPATIBILITY_MAP: Record<string, WidgetContract> = {
  'boolean': { fields: ['boolean'], views: ['form', 'list', 'kanban'] },
  'integer': { fields: ['integer', 'float', 'monetary'], views: ['form', 'list', 'kanban'] },
  'float': { fields: ['integer', 'float', 'monetary'], views: ['form', 'list', 'kanban'] },
  'monetary': { fields: ['integer', 'float', 'monetary'], views: ['form', 'list', 'kanban'] },
  'progressbar': { fields: ['integer', 'float', 'monetary'], views: ['form', 'list', 'kanban'] },
  'percentage': { fields: ['integer', 'float', 'monetary'], views: ['form', 'list', 'kanban'] },
  'priority': { fields: ['integer', 'selection', 'char'], views: ['form', 'list', 'kanban'] },
  'badge': { fields: ['selection', 'char', 'integer'], views: ['form', 'list', 'kanban'] },
  'tag': { fields: ['many2many', 'one2many', 'char'], views: ['form', 'list', 'kanban'] },
  'many2many_tags': { fields: ['many2many', 'one2many', 'char'], views: ['form', 'list', 'kanban'] },
  'many2one': { fields: ['many2one', 'char'], views: ['form', 'list', 'kanban'] },
  'one2many': { fields: ['one2many', 'many2many', 'char'], views: ['form'] },
  'many2many': { fields: ['many2many', 'one2many', 'char'], views: ['form'] },
  'date': { fields: ['date', 'datetime', 'char'], views: ['form', 'list', 'kanban'] },
  'datetime': { fields: ['datetime', 'date', 'char'], views: ['form', 'list', 'kanban'] },
  'image': { fields: ['binary', 'char', 'text'], views: ['form', 'kanban'] },
  'avatar': { fields: ['many2one', 'char', 'integer'], views: ['list', 'kanban'] },
  'url': { fields: ['char', 'text'], views: ['form', 'list', 'kanban'] },
  'email': { fields: ['char', 'text'], views: ['form', 'list', 'kanban'] },
  'phone': { fields: ['char', 'text'], views: ['form', 'list', 'kanban'] },
  'handle': { fields: ['integer'], views: ['list'] },
  'selection': { fields: ['selection', 'many2one'], views: ['form', 'list', 'kanban'] },
  'filterable_selection': { fields: ['selection'], views: ['form', 'list'] },
  'many2many_tags_avatar': { fields: ['many2many', 'one2many'], views: ['form', 'list', 'kanban'] },
  'color': { fields: ['char', 'text'], views: ['form', 'list'] },
  'badges_selection': { fields: ['selection'], views: ['form', 'list'] },
  'badges_many2one': { fields: ['many2one'], views: ['form', 'list'] },
  'iframe_wrapper': { fields: ['text', 'html'], views: ['form'] },
  'boolean_toggle': { fields: ['boolean'], views: ['form', 'list'] },
  'radio': { fields: ['selection'], views: ['form', 'list'] },
  'password': { fields: ['char'], views: ['form'] },
  'code': { fields: ['char', 'text'], views: ['form', 'list'] },
  'code_ir_ui_view': { fields: ['char', 'text'], views: ['form'] },
  'color_picker': { fields: ['integer'], views: ['form', 'list', 'kanban'] },
  'label_selection': { fields: ['selection'], views: ['form', 'list', 'kanban'] },
  'CopyClipboardButton': { fields: ['char', 'text'], views: ['form', 'list'] },
  'CopyClipboardField': { fields: ['char', 'text'], views: ['form', 'list'] },
  'CopyClipboardChar': { fields: ['char', 'text'], views: ['form', 'list'] },
  'CopyClipboardURL': { fields: ['char', 'text'], views: ['form', 'list'] },
  'additional_identifiers_button': { fields: ['json', 'char', 'text'], views: ['form', 'list'] },
  'additional_identifiers_list': { fields: ['json', 'char', 'text'], views: ['form', 'list'] },
  'contact_statistics': { fields: ['json', 'char', 'text'], views: ['form', 'list', 'kanban'] },
  'reference': { fields: ['char', 'many2one_reference'], views: ['form', 'list'] },
  'many2one_reference_integer': { fields: ['many2one_reference', 'integer'], views: ['form', 'list'] },
  'res_user_group_ids': { fields: ['many2many', 'one2many'], views: ['form'] },
  'many2one_avatar_user': { fields: ['many2one'], views: ['form', 'list', 'kanban'] },
  'many2one_avatar_employee': { fields: ['many2one'], views: ['form', 'list', 'kanban'] },
  'many2one_avatar': { fields: ['many2one'], views: ['form', 'list', 'kanban'] },
  'res_partner_many2one': { fields: ['many2one'], views: ['form', 'list', 'kanban'] },
  'many2many_avatar_user': { fields: ['many2many', 'one2many'], views: ['form', 'list', 'kanban'] },
  'float_time': { fields: ['float'], views: ['form', 'list', 'kanban'] },
  'relative_date': { fields: ['date', 'datetime'], views: ['form', 'list', 'kanban'] },
  'boolean_favorite': { fields: ['boolean'], views: ['form', 'list', 'kanban'] },
  'many2many_checkboxes': { fields: ['many2many', 'one2many'], views: ['form', 'list'] },
  'timezone_mismatch': { fields: ['selection', 'char'], views: ['form', 'list'] },
  'upgrade_boolean': { fields: ['boolean'], views: ['form', 'list'] },
  'tour_start_widget': { fields: ['char'], views: ['form', 'list'] },
  'profiling_qweb_view': { fields: ['text', 'char'], views: ['form'] },
  'properties': { fields: ['properties'], views: ['form', 'list', 'kanban'] },
  'property_selection': { fields: ['char'], views: ['form'] },
  'field_selector': { fields: ['char'], views: ['form'] },
};

export function getFieldType(fieldName: string, record: any): string {
  const modelName = record?.modelName || '';
  const registryKey = `${modelName}/${fieldName}`;
  if (modelName && modelFieldRegistry.has(registryKey)) {
    return modelFieldRegistry.get(registryKey);
  }
  if (fieldName.endsWith('_ids')) return 'many2many';
  if (fieldName.endsWith('_id')) return 'many2one';
  if (fieldName === 'comment' || fieldName === 'note' || fieldName === 'description') return 'text';
  if (record?.get) {
    const val = record.get(fieldName);
    if (typeof val === 'boolean') return 'boolean';
    if (typeof val === 'number') return Number.isInteger(val) ? 'integer' : 'float';
    if (Array.isArray(val)) return 'one2many';
  }
  return 'char';
}

/** Resolve the visible widget using Odoo's registry lookup order:
 *  js_class scope, then view scope, then unscoped. An explicit widget that is
 *  found is final; unsupported types only produce a warning. */
export function resolveFieldWidget(
  fieldName: string,
  record: any,
  nodeAttrs: any,
  viewType: string = 'form',
  jsClass: string = '',
  fieldTypeOverride?: string
): string {
  const fieldType = fieldTypeOverride || getFieldType(fieldName, record);
  const attrs = nodeAttrs || {};
  const explicitWidget = attrs.widget || attrs.type;
  const prefixes = [jsClass.trim(), viewType.trim(), ''];
  const findInRegistry = (key: string): string | null => {
    for (const prefix of prefixes) {
      const candidate = prefix ? `${prefix}.${key}` : key;
      if (componentRegistry.has(candidate)) return candidate;
    }
    return null;
  };

  if (explicitWidget) {
    const registered = findInRegistry(String(explicitWidget));
    if (registered) {
      const descriptor = componentRegistry.get(registered) as any;
      const supportedTypes = Array.isArray(descriptor?.supportedTypes) ? descriptor.supportedTypes : null;
      const contract = WIDGET_COMPATIBILITY_MAP[String(explicitWidget)];
      const isUnsupported = supportedTypes
        ? !supportedTypes.includes(fieldType)
        : Boolean(contract && !contract.fields.includes(fieldType));
      if (isUnsupported) {
        console.warn(
          `[Odoo Compatibility Warning] The widget: ${explicitWidget} doesn't support the type: ${fieldType}.`
        );
      }
      return registered;
    }
    console.warn(
      `[Odoo Compatibility Warning] Missing widget: ${explicitWidget}. Falling back to field type "${fieldType}".`
    );
  }

  const byFieldType = findInRegistry(fieldType);
  if (byFieldType) return byFieldType;
  return componentRegistry.has('char') ? 'char' : fieldType;
}

export * from './FormRenderer.js';
export * from './ListRenderer.js';
export * from './KanbanRenderer.js';
export * from './QWebRenderer.js';
export * from './SearchView.js';
export * from './complex/GraphRenderer.js';
export * from './complex/PivotRenderer.js';
export * from './complex/CalendarRenderer.js';
export * from './complex/ActivityRenderer.js';
export * from './complex/GanttRenderer.js';
