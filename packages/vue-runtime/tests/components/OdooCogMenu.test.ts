import { describe, test, expect, vi } from 'vitest';
import { h } from 'vue';
import { OdooCogMenu } from '../../src/components/OdooCogMenu.js';

describe('OdooCogMenu Component Suite', () => {
  test('should return null if no active record or record id is null', () => {
    const cpInstance = OdooCogMenu as any;
    
    const renderNull = cpInstance.setup({ record: null }, {});
    expect(renderNull()).toBeNull();

    const mockNewRecord = { id: null };
    const renderNew = cpInstance.setup({ record: mockNewRecord }, {});
    expect(renderNew()).toBeNull();
  });

  test('should render COG gear button with dropdown controls for active record', () => {
    const mockRecord = {
      id: 42,
      model: 'res.partner',
      get: (key: string) => true
    };

    const cpInstance = OdooCogMenu as any;
    const renderFn = cpInstance.setup({
      record: mockRecord,
      onDuplicate: vi.fn(),
      onArchive: vi.fn(),
      onDelete: vi.fn()
    }, {});

    const vnode = renderFn();
    expect(vnode.type).toBe('div');
    expect(vnode.props.class).toBe('o_cp_cog_dropdown');

    const triggerBtn = vnode.children[0];
    expect(triggerBtn.type).toBe('button');
    expect(triggerBtn.children).toBe('⚙ ▽');
  });
});
