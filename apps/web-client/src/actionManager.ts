import { ActionManager } from '@odoo/sdk';

/** Single action service shared through Vue provide/inject. */
export const actionManager = new ActionManager();
