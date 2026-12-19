import { reactive, defineComponent, computed, h } from 'vue';
import { OdooChatter } from './OdooChatter.js';

export const modelCapabilityCache = reactive<Record<string, { chatter: boolean; activity: boolean }>>({});

export function checkModelChatterSupport(modelFields: Record<string, any>): boolean {
  if (!modelFields || typeof modelFields !== 'object') return false;
  const hasMsgIds = 'message_ids' in modelFields && modelFields.message_ids?.relation === 'mail.message';
  const hasFollowerIds = 'message_follower_ids' in modelFields && modelFields.message_follower_ids?.relation === 'mail.followers';
  return hasMsgIds && hasFollowerIds;
}

export function checkModelActivitySupport(modelFields: Record<string, any>): boolean {
  if (!modelFields || typeof modelFields !== 'object') return false;
  return 'activity_ids' in modelFields && modelFields.activity_ids?.relation === 'mail.activity';
}

export const OdooCollaborationDock = defineComponent({
  name: 'OdooCollaborationDock',
  props: {
    record: { type: Object, required: true },
    isOpen: { type: Boolean, default: true },
    activeTab: { type: String, default: 'context' },
    modelFields: { type: Object, default: () => ({}) },
    initialMessages: { type: Array, default: () => [] },
    initialActivities: { type: Array, default: () => [] }
  },
  emits: ['close', 'tab-change'],
  setup(props, { emit }) {
    const isChatterSupported = computed(() => {
      const model = props.record?.modelName;
      if (model && modelCapabilityCache[model]?.chatter === false) return false;
      return checkModelChatterSupport(props.modelFields);
    });

    const isActivitySupported = computed(() => {
      const model = props.record?.modelName;
      if (model && modelCapabilityCache[model]?.activity === false) return false;
      return checkModelActivitySupport(props.modelFields);
    });

    return () => {
      if (!props.isOpen) return null;

      const dockStyle = `
        width: 380px;
        height: 100%;
        background: rgba(255, 255, 255, 0.88);
        backdrop-filter: blur(12px);
        border-left: 1px solid #e2e8f0;
        display: flex;
        flex-direction: column;
        box-shadow: -4px 0 20px rgba(0,0,0,0.05);
        transition: all 0.25s ease-in-out;
      `;

      return h('div', { class: 'o_collaboration_dock', style: dockStyle }, [
        // Tab Selector Row
        h('div', { style: 'display: flex; gap: 4px; padding: 10px 16px; border-bottom: 1px solid #f1f5f9; background: #f8fafc;' }, [
          h('button', {
            style: `border: none; padding: 6px 14px; border-radius: 9999px; font-size: 11px; font-weight: 600; cursor: pointer; ${props.activeTab === 'context' ? 'background: #714B67; color: white;' : 'background: white; border: 1px solid #e2e8f0; color: #64748b;'}`,
            onClick: () => emit('tab-change', 'context')
          }, '🎯 单据随动'),
          h('button', {
            style: `border: none; padding: 6px 14px; border-radius: 9999px; font-size: 11px; font-weight: 600; cursor: pointer; ${props.activeTab === 'discuss' ? 'background: #714B67; color: white;' : 'background: white; border: 1px solid #e2e8f0; color: #64748b;'}`,
            onClick: () => emit('tab-change', 'discuss')
          }, '💬 讨论 (IM)')
        ]),

        // Tab Content Display Area
        props.activeTab === 'context'
          ? (isChatterSupported.value
              ? h(OdooChatter, {
                  record: props.record,
                  isOpen: true,
                  initialMessages: props.initialMessages,
                  initialActivities: props.initialActivities,
                  onClose: () => emit('close')
                })
              : h('div', { style: 'padding: 30px; text-align: center; color: #94a3b8; font-size: 12px; display: flex; flex-direction: column; align-items: center; gap: 8px;' }, [
                  h('span', { style: 'font-size: 20px;' }, '⚠️'),
                  h('span', { style: 'font-weight: 500;' }, `当前模型 (${props.record?.modelName || 'Unknown'}) 未启用沟通历史`)
                ]))
          : h('div', { style: 'padding: 40px; text-align: center; color: #64748b; font-size: 12px;' }, '💬 IM Discuss 讨论区 - 保持聊天畅通中...')
      ]);
    };
  }
});
