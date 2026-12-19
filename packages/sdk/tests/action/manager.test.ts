import { describe, test, expect, vi } from 'vitest';
import { ActionManager, ActionDescriptor } from '../../src/action/manager.js';
import { RPCClient } from '../../src/rpc/client.js';

describe('Odoo Action Manager & Stack-based Navigation', () => {
  test('should push window action to main stack and generate breadcrumbs', async () => {
    const manager = new ActionManager();

    const action1: ActionDescriptor = {
      name: 'Sale Orders',
      res_model: 'sale.order',
      type: 'ir.actions.act_window',
      views: [[false, 'list'], [false, 'form']],
      target: 'current'
    };

    await manager.doAction(action1);

    expect(manager.stack.length).toBe(1);
    expect(manager.breadcrumbs).toEqual(['Sale Orders']);
    expect(manager.currentAction?.res_model).toBe('sale.order');
  });

  test('should handle breadcrumb accumulation with sequential target current actions', async () => {
    const manager = new ActionManager();

    const listAction: ActionDescriptor = {
      name: 'Partners',
      res_model: 'res.partner',
      type: 'ir.actions.act_window',
      views: [[false, 'list']],
      target: 'current'
    };

    const formAction: ActionDescriptor = {
      name: 'Mitchell Admin',
      res_model: 'res.partner',
      type: 'ir.actions.act_window',
      views: [[false, 'form']],
      target: 'current',
      res_id: 2
    };

    await manager.doAction(listAction);
    await manager.doAction(formAction);

    expect(manager.stack.length).toBe(2);
    expect(manager.breadcrumbs).toEqual(['Partners', 'Mitchell Admin']);

    // Pop back
    manager.goBack();
    expect(manager.stack.length).toBe(1);
    expect(manager.breadcrumbs).toEqual(['Partners']);
  });

  test('should isolate target new wizard actions in a separate dialog stack', async () => {
    const manager = new ActionManager();

    const listAction: ActionDescriptor = {
      name: 'Sale Orders',
      res_model: 'sale.order',
      type: 'ir.actions.act_window',
      views: [[false, 'list']],
      target: 'current'
    };

    const wizardAction: ActionDescriptor = {
      name: 'Create Invoice Wizard',
      res_model: 'sale.advance.payment.inv',
      type: 'ir.actions.act_window',
      views: [[false, 'form']],
      target: 'new'
    };

    await manager.doAction(listAction);
    await manager.doAction(wizardAction);

    // Main breadcrumbs and stack should remain untouched
    expect(manager.stack.length).toBe(1);
    expect(manager.breadcrumbs).toEqual(['Sale Orders']);

    // Dialog stack should capture the wizard
    expect(manager.dialogStack.length).toBe(1);
    expect(manager.dialogStack[0].name).toBe('Create Invoice Wizard');

    // Closing dialog clears dialog stack
    manager.closeDialog();
    expect(manager.dialogStack.length).toBe(0);
  });

  test('should route doActionButton through call_button and dispatch returned actions', async () => {
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const callButtonSpy = vi.spyOn(client, 'callButton').mockResolvedValue({
      type: 'ir.actions.act_window_close',
      infos: { special: true },
    });
    const manager = new ActionManager();
    manager.setClient(client);
    const dispatcher = vi.fn();
    manager.setDispatcher(dispatcher);

    const result = await manager.doActionButton({
      resModel: 'sale.order',
      resId: 42,
      name: 'action_confirm',
      type: 'object',
      args: "['extra']",
      context: { partner_id: 7 },
    });

    expect(callButtonSpy).toHaveBeenCalledWith(
      'sale.order',
      'action_confirm',
      [[42], 'extra'],
      { context: { partner_id: 7, active_id: 42, active_ids: [42], active_model: 'sale.order' } }
    );
    expect(dispatcher).toHaveBeenCalledWith(result);
  });

  test('should invoke registered action_handlers and wildcard fallback', async () => {
    const manager = new ActionManager();
    const handler = vi.fn().mockReturnValue(undefined);
    manager.registerActionHandler('ir.actions.client', handler);
    manager.registerActionHandler('*', vi.fn());

    const action: ActionDescriptor = { name: 'Discuss', type: 'ir.actions.client', tag: 'mail.client_action' };
    await manager.doAction(action);

    expect(handler).toHaveBeenCalledWith(action, { actionManager: manager, client: null });
  });

  test('should invoke action handlers even when a shell dispatcher is installed', async () => {
    const manager = new ActionManager();
    const resolvedAction: ActionDescriptor = {
      name: 'Resolved Contact',
      type: 'ir.actions.act_window',
      res_model: 'res.partner',
      views: [[false, 'form']],
    };
    const handler = vi.fn().mockReturnValue(resolvedAction);
    const dispatcher = vi.fn().mockResolvedValue('dispatched');
    manager.registerActionHandler('ir.actions.act_window', handler);
    manager.setDispatcher(dispatcher);

    const incoming: ActionDescriptor = {
      name: 'Contact Wizard',
      type: 'ir.actions.act_window',
      res_model: 'res.partner',
      target: 'new',
    };
    const result = await manager.doAction(incoming);

    expect(handler).toHaveBeenCalledWith(incoming, { actionManager: manager, client: null });
    expect(dispatcher).toHaveBeenCalledWith(resolvedAction);
    expect(result).toBe('dispatched');
  });

  test('should fall through to the dispatcher when a handler returns undefined', async () => {
    const manager = new ActionManager();
    const handler = vi.fn().mockReturnValue(undefined);
    const dispatcher = vi.fn().mockResolvedValue('fallback');
    manager.registerActionHandler('ir.actions.client', handler);
    manager.setDispatcher(dispatcher);

    const action: ActionDescriptor = { name: 'Discuss', type: 'ir.actions.client', tag: 'mail.client_action' };
    expect(await manager.doAction(action)).toBe('fallback');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(dispatcher).toHaveBeenCalledWith(action);
  });

  test('should preserve apostrophes in button args and inject active_id for resId zero', async () => {
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const callButtonSpy = vi.spyOn(client, 'callButton').mockResolvedValue(false);
    const manager = new ActionManager();
    manager.setClient(client);

    await manager.doActionButton({
      resModel: 'res.partner',
      resId: 0,
      name: 'action_confirm',
      type: 'object',
      args: "['O\\'Brien', 'X']",
    });

    expect(callButtonSpy).toHaveBeenCalledWith(
      'res.partner',
      'action_confirm',
      [[0], "O'Brien", 'X'],
      { context: { active_id: 0, active_ids: [0], active_model: 'res.partner' } }
    );
  });

  test('should load actions by xmlid string through the attached client', async () => {
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const loadSpy = vi.spyOn(client, 'loadAction').mockResolvedValue({ type: 'ir.actions.act_window', name: 'Contacts' });
    const manager = new ActionManager();
    manager.setClient(client);

    const action = await manager.loadAction('crm.crm_lead_opportunities');

    expect(loadSpy).toHaveBeenCalledWith('crm.crm_lead_opportunities', undefined);
    expect(action.type).toBe('ir.actions.act_window');
  });
});
