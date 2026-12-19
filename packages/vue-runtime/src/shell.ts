import { Registry, type RegistryAddOptions } from './registry.js';

/**
 * Progressive shell takeover contract.
 *
 * Native Odoo is always the baseline. The Vue shell only takes over a shell
 * surface when an implementation is registered for it in `shellRegistry`; a
 * surface that is absent falls back to Odoo's native Web Client for that
 * route instead of rendering a stub.
 */
export const SHELL_SURFACES = {
  /** Top navigation bar (waffle, app name, systray, user menu). */
  NAVBAR: 'chrome.navbar',
  /** Full-screen home application switcher. */
  APP_SWITCHER: 'chrome.app_switcher',
  /** Breadcrumbs, search, view switcher and record actions. */
  CONTROL_PANEL: 'chrome.control_panel',
  /** Main action/workspace area. */
  WORKSPACE: 'chrome.workspace',
  /** Stacked dialog / wizard framing. */
  DIALOGS: 'chrome.dialogs',
  /** Standalone login portal (non-addon development mode). */
  LOGIN_PORTAL: 'chrome.login_portal',
} as const;

export type ShellSurfaceId = (typeof SHELL_SURFACES)[keyof typeof SHELL_SURFACES];

/**
 * Surfaces every Vue shell page needs before it may replace the native page.
 * If any of these is not implemented by Vue, the whole page falls back to the
 * native Odoo Web Client. Optional surfaces (for example the standalone login
 * portal) are only rendered through their outlet and fall back individually.
 */
export const CORE_SHELL_SURFACES: readonly string[] = [
  SHELL_SURFACES.NAVBAR,
  SHELL_SURFACES.APP_SWITCHER,
  SHELL_SURFACES.CONTROL_PANEL,
  SHELL_SURFACES.WORKSPACE,
  SHELL_SURFACES.DIALOGS,
];

export interface ShellSurfaceEntry {
  /** Human-readable label used in diagnostics and the fallback notice. */
  label?: string;
  /** Vue component implementing the surface. */
  component?: any;
  /**
   * True when the surface is rendered by the shell's built-in inline markup
   * (the navbar) instead of a dedicated component.
   */
  inline?: boolean;
}

/** Registry of surfaces the Vue shell implements. Absence means "use Odoo". */
export const shellRegistry = new Registry<ShellSurfaceEntry>();

function normalizeShellSurfaceEntry(entry: ShellSurfaceEntry | any): ShellSurfaceEntry {
  if (!entry) return {};
  if (typeof entry === 'function') return { component: entry };
  if (typeof entry === 'object' && ('component' in entry || 'inline' in entry || 'label' in entry)) {
    return { ...entry };
  }
  return { component: entry };
}

/** Register a Vue implementation for a shell surface. */
export function registerShellSurface(
  id: string,
  entry: ShellSurfaceEntry | any,
  options?: RegistryAddOptions
): boolean {
  if (typeof id !== 'string' || !id) return false;
  const normalized = normalizeShellSurfaceEntry(entry);
  if (!normalized.component && !normalized.inline) return false;
  shellRegistry.add(id, normalized, options);
  return true;
}

/** True when Vue implements the surface; false means fall back to Odoo. */
export function isShellSurfaceImplemented(id: string): boolean {
  return typeof id === 'string' && id.length > 0 && shellRegistry.contains(id);
}

/** Core surfaces still missing a Vue implementation. Empty when Vue may boot. */
export function missingCoreShellSurfaces(): string[] {
  return CORE_SHELL_SURFACES.filter((id) => !shellRegistry.contains(id));
}
