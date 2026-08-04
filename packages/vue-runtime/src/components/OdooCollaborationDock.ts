import { defineComponent, h, ref, reactive, computed } from 'vue';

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
