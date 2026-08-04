import { ref, reactive, computed } from 'vue';
import { RecordProxy, Domain } from '@odoo/sdk';

export type OdooViewType =
  | 'list'
  | 'kanban'
  | 'form'
  | 'search'
  | 'graph'
  | 'pivot'
  | 'calendar'
  | 'gantt'
  | 'cohort'
  | 'map'
  | 'activity'
  | 'hierarchy'
  | 'grid'
  | 'qweb';

export const partnerRecords = reactive<RecordProxy[]>([]);
export const activeAction = ref<any>(null);
export const activeContext = ref<Record<string, any>>({});
export const activeViewType = ref<OdooViewType>('list');
export const selectedRecord = ref<RecordProxy | null>(null);
export const readonlyMode = ref(true);
export const isDockOpen = ref(true);
export const activeDockTab = ref<'context' | 'discuss'>('context');

export const currentOffset = ref(0);
export const currentLimit = ref(20);
export const totalRecordsCount = ref(0);
export const searchQuery = ref('');

// Dynamic metadata-driven arch store for all standard Odoo view types
export const viewArchs = ref<Record<string, any>>({});
export const activeModelFields = ref<Record<string, any>>({});

export const listArch = computed(() => viewArchs.value.list || { type: 'list', children: [] });
export const formArch = computed(() => viewArchs.value.form || { type: 'form', children: [] });
export const kanbanArch = computed(() => viewArchs.value.kanban || { type: 'kanban', children: [] });
export const searchArch = ref<any>({ type: 'search', children: [] });
export const searchPanelDomain = ref<any[]>([]);

export const filteredRecords = computed(() => {
  let records = partnerRecords;

  // Evaluate the active searchPanelDomain locally on our records using `@odoo/sdk`'s Domain engine!
  if (searchPanelDomain.value && searchPanelDomain.value.length > 0) {
    try {
      const ast = Domain.parse(searchPanelDomain.value);
      records = records.filter(r => Domain.evaluate(ast, r as any));
    } catch (e) {
      console.warn('Failed to evaluate search panel domain locally:', e);
    }
  }

  return records;
});

export const globalActivities = ref<any[]>([]);

export async function reloadGlobalActivities(rpc: any) {
  try {
    const res = await rpc.silent_call('mail.activity', 'search_read', [
      [['user_id', '=', rpc.session?.uid || 2]], // fallback to default user ID if unconnected
      ['id', 'res_model', 'res_id', 'summary', 'date_deadline', 'activity_type_id']
    ]);
    if (Array.isArray(res)) {
      globalActivities.value = res.map((a: any) => {
        const today = new Date().toISOString().split('T')[0];
        const status = a.date_deadline < today ? 'overdue' : (a.date_deadline === today ? 'today' : 'planned');
        return {
          id: a.id,
          res_model: a.res_model,
          res_id: a.res_id,
          summary: a.summary || '无摘要说明',
          date_deadline: a.date_deadline || today,
          activity_type_id: a.activity_type_id || [1, 'todo'],
          status
        };
      });
    }
  } catch (e) {
    console.warn('Failed to load global activities:', e);
  }
}

