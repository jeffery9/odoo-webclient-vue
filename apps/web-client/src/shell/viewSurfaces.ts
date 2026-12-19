import {
  rendererRegistry,
  actionRegistry,
  ListRenderer,
  KanbanRenderer,
  GraphRenderer,
  PivotRenderer,
  CalendarRenderer,
  ActivityRenderer,
  GanttRenderer,
  QWebRenderer,
} from '@odoo/vue-runtime';
// Imported from its source module rather than the package barrel: the form
// renderer participates in a circular re-export with the barrel, which makes
// the star-exported binding undefined under Vite's dev/test transform.
import { FormRenderer } from '../../../../packages/vue-runtime/src/renderers/FormRenderer.js';

/**
 * Built-in Vue implementations per Odoo view type. `map` intentionally has no
 * default: the app registers its Leaflet adapter in `rendererRegistry`, and
 * without it the view falls back to Odoo's native Web Client.
 */
const BUILTIN_VIEW_COMPONENTS: Record<string, any> = {
  list: ListRenderer,
  form: FormRenderer,
  kanban: KanbanRenderer,
  graph: GraphRenderer,
  pivot: PivotRenderer,
  calendar: CalendarRenderer,
  activity: ActivityRenderer,
  gantt: GanttRenderer,
  qweb: QWebRenderer,
  map: null,
};

export interface ViewSurfaceResolution {
  surface: string;
  viewType: string;
  component: any;
}

/**
 * Resolve the Vue component that implements `viewType`. Returns `null` when
 * Vue has no implementation; callers then hand the route to Odoo's native Web
 * Client instead of rendering a placeholder.
 */
export function resolveViewSurface(viewType: string): ViewSurfaceResolution | null {
  const key = String(viewType || '') === 'tree' ? 'list' : String(viewType || '');
  if (!key) return null;
  const registered = rendererRegistry.contains(key) ? rendererRegistry.get(key) : null;
  const component = registered || BUILTIN_VIEW_COMPONENTS[key] || null;
  if (!component) return null;
  return { surface: `view.${key}`, viewType: key, component };
}

/**
 * Resolve a Vue implementation for an `ir.actions.client` tag. Returns `null`
 * when the tag is not registered with the Vue shell action registry; the
 * caller hands the route to Odoo's native Web Client.
 */
export function resolveClientActionSurface(
  tag: string
): { surface: string; component: any; entry: any } | null {
  if (!tag || !actionRegistry.contains(tag)) return null;
  const entry: any = actionRegistry.get(tag);
  const component =
    typeof entry === 'function' || entry?.setup || entry?.render
      ? entry
      : entry?.component || entry?.Component || null;
  if (!component) return null;
  return { surface: `action.${tag}`, component, entry };
}
