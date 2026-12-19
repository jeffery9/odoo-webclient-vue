import { SHELL_SURFACES, registerShellSurface, OdooDialogOutlet } from '@odoo/vue-runtime';
import { AppSwitcher } from '../layout/AppSwitcher.js';
import { ControlPanel } from '../layout/ControlPanel.js';
import { LoginPortal } from '../auth/LoginPortal.js';
import { MainWorkspace } from '../workspace/MainWorkspace.js';
import { NavbarSurface } from './NavbarSurface.js';

const BUILTIN_VUE_SURFACES: Record<string, any> = {
  [SHELL_SURFACES.NAVBAR]: { label: 'Vue navigation bar', component: NavbarSurface },
  [SHELL_SURFACES.APP_SWITCHER]: { label: 'Vue app switcher', component: AppSwitcher },
  [SHELL_SURFACES.CONTROL_PANEL]: { label: 'Vue control panel', component: ControlPanel },
  [SHELL_SURFACES.WORKSPACE]: { label: 'Vue workspace', component: MainWorkspace },
  [SHELL_SURFACES.DIALOGS]: { label: 'Vue dialog outlet', component: OdooDialogOutlet },
  [SHELL_SURFACES.LOGIN_PORTAL]: { label: 'Vue login portal', component: LoginPortal },
};

/**
 * Register the shell surfaces the Vue shell implements out of the box.
 * Calling this before the addon bridge installs lets addon scripts loaded from
 * `webclient_vue.assets_custom` override a surface (for example through
 * `window.odooWebclientVue.registerShellSurface`). Surfaces that are removed
 * or never registered are rendered by Odoo's native Web Client instead.
 */
export function registerVueShellSurfaces(): void {
  for (const [surface, entry] of Object.entries(BUILTIN_VUE_SURFACES)) {
    registerShellSurface(surface, entry);
  }
}
