import { RPCClient } from '../rpc/client.js';
import { Domain } from '../domain/parser.js';
import { admitActionHandlers, admitReportHandlers, viewTypeFor, actionDialogInfo } from '../extensions/index.js';

export interface ActionDescriptor {
  id?: number;
  xmlid?: string;
  path?: string;
  name: string;
  type: string;
  tag?: string;
  res_model?: string;
  views?: [any, string][];
  view_mode?: string;
  target?: 'current' | 'new';
  res_id?: number;
  // Report Action fields
  report_name?: string;
  report_type?: 'qweb-pdf' | 'qweb-html' | string;
  context?: Record<string, any>;
  data?: any;
  params?: Record<string, any>;
  [key: string]: any;
}

export interface ActionButtonParams {
  resModel: string;
  resId?: number | null;
  resIds?: number[];
  name: string;
  type?: string;
  args?: string;
  context?: Record<string, any>;
  special?: boolean;
}

export type ActionHandler = (action: ActionDescriptor, env: { actionManager: ActionManager; client: RPCClient | null }) => any;
export type ActionDispatcher = (action: ActionDescriptor) => Promise<any> | any;

export class ActionManager {
  stack: ActionDescriptor[] = [];
  dialogStack: ActionDescriptor[] = [];

  private client: RPCClient | null = null;
  private dispatcher: ActionDispatcher | null = null;
  private actionHandlers = new Map<string, ActionHandler>();
  private reportHandlers = new Map<string, ActionHandler>();

  setClient(client: RPCClient | null): void {
    this.client = client;
  }

  getClient(): RPCClient | null {
    return this.client;
  }

  /** The UI shell can install its own renderer for resolved actions. */
  setDispatcher(dispatcher: ActionDispatcher | null): void {
    this.dispatcher = dispatcher;
  }

  /** Register an action handler for one action type, or `"*"` as fallback. */
  registerActionHandler(type: string, handler: ActionHandler): this {
    if (typeof type === 'string' && type && typeof handler === 'function') {
      this.actionHandlers.set(type, handler);
    }
    return this;
  }

  unregisterActionHandler(type: string): this {
    this.actionHandlers.delete(type);
    return this;
  }

  /** Register an `ir.actions.report` handler; returns an action or a truthy result to short-circuit. */
  registerReportHandler(key: string, handler: ActionHandler): this {
    if (typeof key === 'string' && key && typeof handler === 'function') {
      this.reportHandlers.set(key, handler);
    }
    return this;
  }

  getActionHandlerEntries(): Array<[string, ActionHandler]> {
    return Array.from(this.actionHandlers.entries());
  }

  getReportHandlerEntries(): Array<[string, ActionHandler]> {
    return Array.from(this.reportHandlers.entries());
  }

  get breadcrumbs(): string[] {
    return this.stack.map(action => action.name);
  }

  get currentAction(): ActionDescriptor | null {
    if (this.stack.length === 0) return null;
    return this.stack[this.stack.length - 1];
  }

  getReportDownloadUrl(action: ActionDescriptor, activeIds: number[] | string = []): string {
    const reportType = action.report_type === 'qweb-html' ? 'html' : 'pdf';
    const ids = Array.isArray(activeIds) ? activeIds.join(',') : activeIds;
    const reportUrl = `/report/${reportType}/${action.report_name}/${ids}`;
    const downloadData = [reportUrl, reportType];
    return `/report/download?data=${encodeURIComponent(JSON.stringify(downloadData))}`;
  }

  /** Load an action through the Odoo endpoint by id, xmlid or path. */
  async loadAction(actionId: number | string, context?: Record<string, any>): Promise<any> {
    if (!this.client) {
      throw new Error('Cannot load an Odoo action: no RPCClient attached.');
    }
    return this.client.loadAction(actionId, context);
  }

  /** Execute an action through registered `action_handlers`, the shell
   *  dispatcher, or the local stack fallback. */
  async doAction(action: ActionDescriptor): Promise<any> {
    if (!action || typeof action !== 'object') return null;

    const registered = admitActionHandlers(this.getActionHandlerEntries(), action.type);
    for (const handler of registered) {
      const result = await handler.invoke(action, { actionManager: this, client: this.client });
      if (result === undefined || result === null || result === false) continue;
      if (typeof result === 'object') {
        if (result === action) break;
        return this.doAction(result as ActionDescriptor);
      }
      return result;
    }

    if (this.dispatcher) {
      return this.dispatcher(action);
    }

    if (action.target === 'new') {
      this.dialogStack.push(action);
    } else {
      this.stack.push(action);
    }
    return action;
  }

  /** Resolve a widget/button click against the Odoo `call_button` route and
   *  dispatch the returned action, if any. */
  async doActionButton(params: ActionButtonParams): Promise<any> {
    if (!params || typeof params !== 'object' || !params.resModel || !params.name) return null;

    if (params.special) {
      return { type: 'ir.actions.act_window_close', infos: { special: true } };
    }

    if (!this.client) {
      throw new Error(`Cannot execute button "${params.name}": no RPCClient attached.`);
    }

    const baseContext: Record<string, any> = { ...(params.context || {}) };
    const extra: Record<string, any> = {};
    const hasResId = params.resId !== undefined && params.resId !== null;
    if (hasResId) {
      baseContext.active_id = params.resId;
      baseContext.active_ids = params.resIds || [params.resId];
      baseContext.active_model = params.resModel;
    } else if (params.resIds) {
      baseContext.active_ids = params.resIds;
      baseContext.active_model = params.resModel;
    }

    if (params.type === 'action') {
      const action = await this.client.loadAction(params.name, baseContext);
      if (!action) return null;
      return this.doAction(action as ActionDescriptor);
    }

    if (params.type && params.type !== 'object') {
      throw new Error(`Unsupported button type "${params.type}" on "${params.name}".`);
    }

    let args: any[] = [hasResId ? [params.resId] : (params.resIds || [])];
    if (params.args) {
      try {
        const parsed = Domain.parseString(params.args.trim());
        if (Array.isArray(parsed)) args = args.concat(parsed);
      } catch {
        // Odoo ignores malformed button args as well.
      }
    }

    const result = await this.client.callButton(params.resModel, params.name, args, {
      context: Object.assign(baseContext, extra),
    });

    if (result && typeof result === 'object') {
      await this.doAction(result as ActionDescriptor);
      return result;
    }
    return false;
  }

  getActionDialogInfo(action: ActionDescriptor, additionalContext?: Record<string, any>): any {
    return actionDialogInfo(action, additionalContext);
  }

  getViewTypeFor(action: ActionDescriptor, options?: Record<string, any>): string {
    return viewTypeFor(action, options);
  }

  get reportHandlerEntries(): Array<{ key: string; invoke: Function }> {
    return admitReportHandlers(this.getReportHandlerEntries());
  }

  goBack(): void {
    if (this.stack.length > 0) {
      this.stack.pop();
    }
  }

  closeDialog(): void {
    if (this.dialogStack.length > 0) {
      this.dialogStack.pop();
    }
  }
}
