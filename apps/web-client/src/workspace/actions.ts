import { RecordProxy, ArchCompiler, Context, Domain } from '@odoo/sdk';
import { showWarningDialog } from '@odoo/vue-runtime';
import { activeClient, isConnecting } from '../auth/state.js';
import { addNotification } from '../layout/notification.js';
import { activeCompany } from '../auth/company.js';
import { menus, activeMenu } from '../layout/state.js';

export const extractFieldsFromAST = (node: any, fieldsSet: Set<string>) => {
  if (!node) return;
  if (node.tag === 'field' && node.attrs && node.attrs.name) {
    fieldsSet.add(node.attrs.name);
  }
  if (node.children && Array.isArray(node.children)) {
    node.children.forEach((child: any) => extractFieldsFromAST(child, fieldsSet));
  }
};
import {
  partnerRecords,
  activeAction,
  activeContext,
  activeViewType,
  selectedRecord,
  readonlyMode,
  currentOffset,
  currentLimit,
  totalRecordsCount,
  listArch,
  formArch,
  kanbanArch,
  searchArch,
  searchPanelDomain,
  searchQuery,
  viewArchs,
  activeModelFields,
  OdooViewType,
  isDockOpen,
  activeDockTab
} from './state.js';

const resolveSafeDomain = async (
  model: string,
  rawDomain: any[],
  client: any,
  context: any
): Promise<any[]> => {
  // Safe-substitute Python environment variables in the query domain
  const domain = rawDomain.map((term) => {
    if (Array.isArray(term)) {
      const [field, op, val] = term;
      let resolvedVal = val;
      if (val === 'allowed_company_ids') {
        resolvedVal = context?.allowed_company_ids || [context?.company_id || 1];
      } else if (val === 'current_company_id') {
        resolvedVal = context?.company_id || 1;
      } else if (val === 'uid') {
        resolvedVal = context?.uid || 1;
      }
      return [field, op, resolvedVal];
    }
    return term;
  });

  const fieldCompareTuples: any[] = [];
  const standardDomain: any[] = [];

  domain.forEach((term) => {
    if (Array.isArray(term)) {
      const [field, op, val] = term;
      if (typeof val === 'string' && val.startsWith('$field:')) {
        fieldCompareTuples.push(term);
      } else {
        standardDomain.push(term);
      }
    } else {
      standardDomain.push(term);
    }
  });

  if (fieldCompareTuples.length === 0) {
    return domain;
  }

  const involvedFields = new Set<string>(['id']);
  fieldCompareTuples.forEach(([field, op, val]) => {
    involvedFields.add(field);
    involvedFields.add(val.substring(7));
  });

  try {
    const rawRecords = await client.search_read(
      model,
      standardDomain,
      Array.from(involvedFields),
      undefined,
      undefined,
      context
    );

    const matchedIds = rawRecords
      .filter((rec: any) => {
        return fieldCompareTuples.every(([field, op, val]) => {
          const recordVal = rec[field];
          const compareField = val.substring(7);
          const compareVal = rec[compareField];

          switch (op) {
            case '=': return recordVal === compareVal;
            case '!=': return recordVal !== compareVal;
            case '>': return recordVal > compareVal;
            case '>=': return recordVal >= compareVal;
            case '<': return recordVal < compareVal;
            case '<=': return recordVal <= compareVal;
            default: return recordVal === compareVal;
          }
        });
      })
      .map((r: any) => r.id);

    if (matchedIds.length === 0) {
      return [['id', '=', 0]];
    }

    return [['id', 'in', matchedIds]];
  } catch (e) {
    return standardDomain;
  }
};

export const executeAction = async (actionId: number, options?: { resetOffset?: boolean }) => {
  if (!activeClient.value) return;
  isConnecting.value = true;
  if (options?.resetOffset) {
    currentOffset.value = 0;
  }

  try {
    const action = await activeClient.value.loadAction(actionId);
    if (!action) {
      throw new Error(`Odoo action ${actionId} could not be loaded.`);
    }

    activeAction.value = action;

    const evaluatedContext = Context.merge(
      [action.context || {}],
      { uid: (activeClient.value as any).uid || 1 }
    );
    activeContext.value = {
      ...evaluatedContext,
      company_id: activeCompany.value.id,
      allowed_company_ids: [activeCompany.value.id]
    };

    if (action.type === 'ir.actions.client' || action.type === 'ir.actions.report') {
      isConnecting.value = false;
      return;
    }

    const defaultView = resolveDefaultViewType(action);
    activeViewType.value = defaultView;

    if (!action.res_model) {
      throw new Error(`Odoo action ${actionId} specifies no valid model.`);
    }
    const model = action.res_model;

    // Load all views declared in action dynamically, along with the search view
    const viewModes = action.view_mode ? action.view_mode.split(',').map((m: string) => m.trim()) : ['list', 'form', 'kanban'];
    const viewsToLoad: [number | boolean, string][] = viewModes.map((m: string) => [false, m === 'list' ? 'tree' : m]);
    viewsToLoad.push([false, 'search']);

    const viewsResponse = await activeClient.value.loadViews(model, viewsToLoad);
    const viewsMap = viewsResponse?.fields_views || {};

    // Merge search panel domain filters with base action domain
    let actionDomain: any[] = [];
    if (action.domain) {
      if (typeof action.domain === 'string') {
        actionDomain = Domain.parseString(action.domain);
      } else if (Array.isArray(action.domain)) {
        actionDomain = action.domain;
      }
    }
    const rawDomain = [...actionDomain, ...searchPanelDomain.value];
    if (searchQuery.value && searchQuery.value.trim() !== '') {
      const q = searchQuery.value.trim();
      const modelFields = viewsResponse?.models?.[model]?.fields || {};
      const searchTerms: any[] = [];
      if (modelFields.name) searchTerms.push(['name', 'ilike', q]);
      if (modelFields.default_code) searchTerms.push(['default_code', 'ilike', q]);
      if (modelFields.display_name && !modelFields.name) searchTerms.push(['display_name', 'ilike', q]);

      if (searchTerms.length > 0) {
        if (searchTerms.length === 1) {
          rawDomain.push(searchTerms[0]);
        } else if (searchTerms.length === 2) {
          rawDomain.push('|', searchTerms[0], searchTerms[1]);
        } else {
          const prefixOrs = Array(searchTerms.length - 1).fill('|');
          rawDomain.push(...prefixOrs, ...searchTerms);
        }
      }
    }
    const domain = await resolveSafeDomain(model, rawDomain, activeClient.value, activeContext.value);

    totalRecordsCount.value = await activeClient.value.call(model, 'search_count', [domain], { context: activeContext.value });

    // 1. Dynamic compilation of all loaded views (performed early to extract field requirements)
    viewArchs.value = {};
    for (const [vType, vData] of Object.entries(viewsMap)) {
      const xmlArch = (vData as any)?.arch || '';
      if (xmlArch) {
        const targetType = vType === 'tree' ? 'list' : vType;
        const compiled = ArchCompiler.compile(xmlArch);
        if (targetType === 'search') {
          searchArch.value = compiled;
        } else {
          viewArchs.value[targetType] = compiled;
        }
      }
    }

    // 2. Extract selected field requirements dynamically from the compiled view ASTs
    const fieldsSet = new Set<string>();
    fieldsSet.add('id'); // ID is always required

    const activeViewAST = viewArchs.value[activeViewType.value as OdooViewType];
    if (activeViewAST) {
      extractFieldsFromAST(activeViewAST, fieldsSet);
    }
    const listAST = viewArchs.value['list'];
    if (listAST) {
      extractFieldsFromAST(listAST, fieldsSet);
    }
    const formAST = viewArchs.value['form'];
    if (formAST) {
      extractFieldsFromAST(formAST, fieldsSet);
    }

    // Filter extracted field names against physically existing model fields from get_views schema metadata
    const modelFields = viewsResponse?.models?.[model]?.fields || {};
    activeModelFields.value = modelFields;
    const fieldsToSelect = Array.from(fieldsSet).filter(f => !!modelFields[f]);

    // Guarantee fallback metadata field representation
    ['display_name', 'name'].forEach(f => {
      if (modelFields[f] && !fieldsToSelect.includes(f)) {
        fieldsToSelect.push(f);
      }
    });

    const recordsData = await activeClient.value.search_read(
      model,
      domain,
      fieldsToSelect,
      currentLimit.value,
      currentOffset.value,
      activeContext.value
    );

    const proxies = recordsData.map((d: any) => new RecordProxy(model, d, activeClient.value!));
    partnerRecords.splice(0, partnerRecords.length, ...proxies);
    selectedRecord.value = partnerRecords[0] || null;
  } catch (err: any) {
    showWarningDialog({ title: '⚠️ 动态加载错误', message: err.message });
  } finally {
    isConnecting.value = false;
  }
};

export const handleCreate = () => {
  const model = activeAction.value?.res_model || 'res.partner';
  const defaultValues: Record<string, any> = {};
  if (activeContext.value) {
    for (const [key, value] of Object.entries(activeContext.value)) {
      if (key.startsWith('default_')) {
        const fieldName = key.substring(8);
        defaultValues[fieldName] = value;
      }
    }
  }

  if (activeClient.value) {
    selectedRecord.value = new RecordProxy(
      model,
      { id: null, name: 'New Record', ...defaultValues },
      activeClient.value
    );
  }
  activeViewType.value = 'form';
  readonlyMode.value = false;

  addNotification('Pre-populated new record template with contextual defaults.', 'info');
};

export const saveChanges = async () => {
  try {
    if (selectedRecord.value) {
      const isNew = selectedRecord.value.id === null;
      await selectedRecord.value.save(activeContext.value);
      if (isNew) {
        partnerRecords.push(selectedRecord.value);
      }
      
      const recordName = selectedRecord.value.get('name') || selectedRecord.value.get('display_name') || 'New Record';
      addNotification(`Successfully saved record "${recordName}" to Odoo backend.`, 'success');
    }
    readonlyMode.value = true;
  } catch (err: any) {
    addNotification(`Odoo Backend Save Error: ${err.message}`, 'error');
    showWarningDialog({ title: '⚠️ 保存错误', message: err.message });
  }
};

export const discardChanges = () => {
  if (selectedRecord.value) {
    selectedRecord.value.discard();
  }
  readonlyMode.value = true;
};

export const resolveDefaultViewType = (action: any): OdooViewType => {
  if (!action) return 'list';

  // Support comma-separated view_mode (e.g., 'kanban,tree,form')
  if (action.view_mode && typeof action.view_mode === 'string') {
    const modes = action.view_mode.split(',').map((m: string) => m.trim());
    for (const m of modes) {
      if (m === 'tree' || m === 'list') return 'list';
      return m as OdooViewType;
    }
  }

  // Fallback to views array list if available
  if (Array.isArray(action.views) && action.views.length > 0) {
    const firstType = action.views[0][1];
    return firstType === 'tree' ? 'list' : (firstType as OdooViewType);
  }

  return 'list';
};

export const focusActivityRecord = async (activity: any, rpc: any) => {
  const matchedMenu = menus.value.find((m: any) => m.model === activity.res_model);
  if (matchedMenu) {
    activeMenu.value = matchedMenu;
  }
  activeViewType.value = 'form';
  selectedRecord.value = new RecordProxy(activity.res_model, { id: activity.res_id }, rpc);
  isDockOpen.value = true;
  activeDockTab.value = 'context';
};

export const duplicateRecord = async () => {
  const rec = selectedRecord.value;
  if (!rec || !rec.client || !rec.id) return;
  try {
    const newId = await rec.client.call(rec.model, 'copy', [rec.id], { context: activeContext.value });
    selectedRecord.value = new RecordProxy(rec.model, { id: newId }, rec.client);
    await selectedRecord.value.read(activeContext.value);
    readonlyMode.value = true;
    addNotification(`Successfully duplicated record. New ID: ${newId}`, 'success');
  } catch (err: any) {
    addNotification(`Duplicate Error: ${err.message}`, 'error');
    showWarningDialog({ title: '⚠️ 复制错误', message: err.message });
  }
};

export const archiveRecord = async () => {
  const rec = selectedRecord.value;
  if (!rec || !rec.client || !rec.id) return;
  try {
    const currentActive = rec.get('active') !== false;
    await rec.client.write(rec.model, [rec.id], { active: !currentActive }, activeContext.value);
    await rec.read(activeContext.value);
    addNotification(currentActive ? 'Successfully archived record.' : 'Successfully unarchived record.', 'success');
  } catch (err: any) {
    addNotification(`Archive Error: ${err.message}`, 'error');
    showWarningDialog({ title: '⚠️ 归档错误', message: err.message });
  }
};

export const deleteRecord = async () => {
  const rec = selectedRecord.value;
  if (!rec || !rec.client || !rec.id) return;
  if (!confirm('Are you sure you want to delete this record?')) return;
  try {
    await rec.client.unlink(rec.model, [rec.id], activeContext.value);
    addNotification('Successfully deleted record.', 'success');
    activeViewType.value = resolveDefaultViewType(activeAction.value);
    readonlyMode.value = true;
    window.location.reload();
  } catch (err: any) {
    addNotification(`Delete Error: ${err.message}`, 'error');
    showWarningDialog({ title: '⚠️ 删除错误', message: err.message });
  }
};

