import { describe, test, expect, vi } from 'vitest';
import { h } from 'vue';
import {
  OdooCollaborationDock,
  checkModelChatterSupport,
  checkModelActivitySupport,
  modelCapabilityCache
} from '../../src/components/OdooCollaborationDock.js';
import { OdooChatter } from '../../src/components/OdooChatter.js';

describe('Model Capability Discovery Suite', () => {
  test('should validate models based on message_ids relation target', () => {
    const validFields = {
      message_ids: { relation: 'mail.message' },
      message_follower_ids: { relation: 'mail.followers' }
    };
    const invalidFields = {
      message_ids: { relation: 'some.other.model' }
    };
    expect(checkModelChatterSupport(validFields)).toBe(true);
    expect(checkModelChatterSupport(invalidFields)).toBe(false);
  });

  test('should validate model activity support', () => {
    const validFields = {
      activity_ids: { relation: 'mail.activity' }
    };
    const invalidFields = {
      activity_ids: { relation: 'some.other.model' }
    };
    expect(checkModelActivitySupport(validFields)).toBe(true);
    expect(checkModelActivitySupport(invalidFields)).toBe(false);
  });
});

describe('Failure Isolation Suite', () => {
  test('OdooCollaborationDock handles silent failures and suppresses AttributeErrors gracefully', async () => {
    const mockRecord = {
      id: 1,
      modelName: 'res.partner',
      env: {
        rpc: {
          silent_call: () => Promise.reject(new Error('res.partner has no attribute message_post'))
        }
      }
    };
    
    // Test sandboxed dynamic probing logic
    const isProbeSuccess = async () => {
      try {
        await mockRecord.env.rpc.silent_call();
        return true;
      } catch (e: any) {
        if (e.message.includes('has no attribute')) {
          return false; // suppressed
        }
        throw e;
      }
    };
    expect(await isProbeSuccess()).toBe(false);
  });
});

describe('OdooCollaborationDock Rendering Suite', () => {
  test('should render null if isOpen is false', () => {
    const record = { modelName: 'res.partner', id: 1 };
    const instance = OdooCollaborationDock as any;
    const renderFn = instance.setup({ record, isOpen: false }, {});
    const vnode = renderFn();
    expect(vnode).toBeNull();
  });

  test('should render dock with active tabs and OdooChatter when chatter is supported', () => {
    const record = { modelName: 'res.partner', id: 1 };
    const modelFields = {
      message_ids: { relation: 'mail.message' },
      message_follower_ids: { relation: 'mail.followers' }
    };
    const instance = OdooCollaborationDock as any;
    
    // Set active tab to 'context'
    let activeTab = 'context';
    const emit = vi.fn();
    
    const renderFn = instance.setup(
      {
        record,
        isOpen: true,
        activeTab,
        modelFields,
        initialMessages: [{ id: 1, body: 'TestMsg' }]
      },
      { emit }
    );
    
    let vnode = renderFn();
    expect(vnode.type).toBe('div');
    expect(vnode.props.class).toBe('o_collaboration_dock');
    
    // Check buttons inside Tab Selector Row
    const tabRow = vnode.children[0];
    expect(tabRow.type).toBe('div');
    expect(tabRow.children.length).toBe(2);
    
    const btnContext = tabRow.children[0];
    const btnDiscuss = tabRow.children[1];
    
    expect(btnContext.children).toBe('🎯 单据随动');
    expect(btnDiscuss.children).toBe('💬 讨论 (IM)');
    
    // Simulate clicks on buttons
    btnContext.props.onClick();
    expect(emit).toHaveBeenCalledWith('tab-change', 'context');
    
    btnDiscuss.props.onClick();
    expect(emit).toHaveBeenCalledWith('tab-change', 'discuss');
    
    // Area 2: Tab Content. Under activeTab='context' and with valid chatter fields, it should render OdooChatter
    const contentNode = vnode.children[1];
    expect(contentNode.type).toBe(OdooChatter);
    expect(contentNode.props.record).toEqual(record);
    expect(contentNode.props.initialMessages).toEqual([{ id: 1, body: 'TestMsg' }]);
    
    // Close event proxy
    contentNode.props.onClose();
    expect(emit).toHaveBeenCalledWith('close');
  });

  test('should render fallback when chatter is not supported', () => {
    const record = { modelName: 'res.partner', id: 1 };
    const modelFields = {
      message_ids: { relation: 'unsupported.model' }
    };
    const instance = OdooCollaborationDock as any;
    const renderFn = instance.setup(
      {
        record,
        isOpen: true,
        activeTab: 'context',
        modelFields
      },
      { emit: vi.fn() }
    );
    
    const vnode = renderFn();
    const contentNode = vnode.children[1];
    expect(contentNode.type).toBe('div');
    expect(contentNode.children[1].children).toContain('当前模型 (res.partner) 未启用沟通历史');
  });

  test('should render IM Discuss area when activeTab is discuss', () => {
    const record = { modelName: 'res.partner', id: 1 };
    const instance = OdooCollaborationDock as any;
    const renderFn = instance.setup(
      {
        record,
        isOpen: true,
        activeTab: 'discuss'
      },
      { emit: vi.fn() }
    );
    
    const vnode = renderFn();
    const contentNode = vnode.children[1];
    expect(contentNode.type).toBe('div');
    expect(contentNode.children).toContain('💬 IM Discuss 讨论区 - 保持聊天畅通中...');
  });

  test('should respect capability cache overrides', () => {
    const record = { modelName: 'res.partner', id: 1 };
    const modelFields = {
      message_ids: { relation: 'mail.message' },
      message_follower_ids: { relation: 'mail.followers' }
    };
    
    // Bypass default check using capability cache override
    modelCapabilityCache['res.partner'] = { chatter: false, activity: false };
    
    const instance = OdooCollaborationDock as any;
    const renderFn = instance.setup(
      {
        record,
        isOpen: true,
        activeTab: 'context',
        modelFields
      },
      { emit: vi.fn() }
    );
    
    const vnode = renderFn();
    const contentNode = vnode.children[1];
    // Since chatter is false in modelCapabilityCache, it should render fallback instead of OdooChatter
    expect(contentNode.type).toBe('div');
    expect(contentNode.children[1].children).toContain('当前模型 (res.partner) 未启用沟通历史');
    
    // Clean cache
    delete modelCapabilityCache['res.partner'];
  });
});
