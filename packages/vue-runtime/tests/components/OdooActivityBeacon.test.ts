import { describe, test, expect, vi } from 'vitest';
import { h } from 'vue';
import { OdooActivityBeacon } from '../../src/components/OdooActivityBeacon.js';
import { RecordProxy } from '@odoo/sdk';

describe('OdooActivityBeacon Widget Suite', () => {
  test('should render appropriate clock colors and support click to reveal popover', async () => {
    const record = new RecordProxy('res.partner', { id: 1, name: 'John Doe' });
    const activity = { id: 123, summary: 'Send Invoice Draft', date_deadline: '2026-08-04', status: 'today' as const };
    const instance = OdooActivityBeacon as any;
    
    // Test initial render
    const renderFn = instance.setup({ record, activity }, { emit: () => {} });
    let vnode = renderFn();
    expect(vnode.type).toBe('div');
    expect(vnode.props.style).toContain('position: relative;');
    
    // Clock dot has appropriate background
    const clockDot = vnode.children[0];
    expect(clockDot.props.style).toContain('background: #E9A12E'); // 'today' status color
    
    // Popover is initially null
    expect(vnode.children[1]).toBeNull();
  });

  test('should trigger action_feedback RPC and emit action-completed on button click', async () => {
    const mockSilentCall = vi.fn().mockResolvedValue(true);
    const mockRead = vi.fn().mockResolvedValue({});
    const mockEmit = vi.fn();

    const record = {
      id: 1,
      modelName: 'res.partner',
      read: mockRead,
      env: {
        rpc: {
          silent_call: mockSilentCall
        }
      }
    } as any;

    const activity = { id: 456, summary: 'Send Invoice Draft', date_deadline: '2026-08-04', status: 'overdue' as const };
    const instance = OdooActivityBeacon as any;
    
    const renderFn = instance.setup({ record, activity }, { emit: mockEmit });
    
    // Simulate initial render and click to open popover
    let vnode = renderFn();
    const clickHandler = vnode.props.onClick;
    const stopPropagationMock = vi.fn();
    clickHandler({ stopPropagation: stopPropagationMock });

    // Now re-render and popover should be open
    vnode = renderFn();
    const popover = vnode.children[1];
    expect(popover).not.toBeNull();
    expect(popover.type).toBe('div');
    expect(popover.props.style).toContain('position: absolute;');

    // Verify dot color for overdue is #ef4444
    const clockDot = vnode.children[0];
    expect(clockDot.props.style).toContain('background: #ef4444');

    // Find the button (checkmark '✓ 标记完成')
    const button = popover.children[2];
    expect(button.type).toBe('button');
    expect(button.children).toBe('✓ 标记完成');

    // Click the button to trigger completeActivity
    await button.props.onClick();

    // Verify silent_call was called with correct parameters
    expect(mockSilentCall).toHaveBeenCalledWith(
      'mail.activity',
      'action_feedback',
      [[456]],
      { feedback: 'Completed via UI Beacon' }
    );

    // Verify emit was called
    expect(mockEmit).toHaveBeenCalledWith('action-completed', 456);

    // Verify record.read was triggered
    expect(mockRead).toHaveBeenCalled();
  });
});
