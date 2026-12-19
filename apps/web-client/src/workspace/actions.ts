import { RecordProxy, ArchCompiler, Context, Domain, actionDialogInfo } from '@odoo/sdk';
import { ActionDialog, dialogService, showWarningDialog, modelFieldRegistry, formatFieldValue, extractSearchDefaults } from '@odoo/vue-runtime';
import { activeClient, isConnecting } from '../auth/state.js';
import { addNotification } from '../layout/notification.js';
import { activeCompany } from '../auth/company.js';
import { menus, activeMenu } from '../layout/state.js';

export const WIDGET_EXTRA_FIELDS: Record<string, string[]> = {
  res_user_group_ids: ['view_group_hierarchy'],
  additional_identifiers_button: ['available_additional_identifiers_metadata'],
  additional_identifiers_list: ['available_additional_identifiers_metadata'],
  many2one_avatar_user: ['write_date'],
  many2one_avatar_employee: ['write_date'],
  many2one_avatar: ['write_date'],
};

export const extractFieldsFromAST = (node: any, fieldsSet: Set<string>) => {
  if (!node) return;
  if (node.tag === 'field' && node.attrs && node.attrs.name) {
    fieldsSet.add(node.attrs.name);
    const widgetName = node.attrs.widget;
    if (widgetName && WIDGET_EXTRA_FIELDS[widgetName]) {
      for (const extra of WIDGET_EXTRA_FIELDS[widgetName]) {
        fieldsSet.add(extra);
      }
    }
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
  searchViewDomain,
  searchQuery,
  viewArchs,
  activeModelFields,
  activeSelectFields,
  activeRelationPlans,
  activeGroupByFields,
  recordGroups,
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


const collectX2ManyPlans = (
  viewArchsMap: Record<string, any>,
  modelFields: Record<string, any>
): Record<string, { relation: string; fields: string[] }> => {
  const plans: Record<string, { relation: string; fields: string[] }> = {};
  const visit = (node: any) => {
    if (!node) return;
    if (node.tag === 'field' && node.attrs?.name) {
      const name = node.attrs.name;
      const meta = modelFields[name] || {};
      if ((meta.type === 'one2many' || meta.type === 'many2many') && meta.relation) {
        const plan = plans[name] || (plans[name] = { relation: meta.relation, fields: [] });
        const subFields = new Set<string>();
        for (const child of node.children || []) {
          if (!child) continue;
          if (child.tag === 'list' || child.tag === 'tree' || child.tag === 'kanban' || child.tag === 'card') {
            for (const sub of child.children || []) {
              if (sub && sub.tag === 'field' && sub.attrs?.name) subFields.add(sub.attrs.name);
            }
          }
        }
        subFields.forEach((f) => {
          if (!plan.fields.includes(f)) plan.fields.push(f);
        });
      }
      return;
    }
    (node.children || []).forEach((child: any) => visit(child));
  };
  Object.values(viewArchsMap || {}).forEach((arch) => visit(arch));
  return plans;
};

const enrichRelationRecords = async (
  records: any[],
  plans: Record<string, { relation: string; fields: string[] }>,
  client: any,
  context: Record<string, any>
): Promise<void> => {
  if (!records || records.length === 0) return;
  for (const [fieldName, plan] of Object.entries(plans)) {
    const ids = new Set<number>();
    for (const rec of records) {
      const val = rec?.[fieldName];
      if (!Array.isArray(val)) continue;
      for (const item of val) {
        if (typeof item === 'number') ids.add(item);
        else if (Array.isArray(item) && typeof item[0] === 'number') ids.add(item[0]);
        else if (item && typeof item === 'object' && typeof item.id === 'number') ids.add(item.id);
      }
    }
    if (ids.size === 0) continue;
    const childFields = Array.from(new Set(['display_name', ...plan.fields])).filter((f) => f && f !== 'id');
    let children: any[] = [];
    try {
      children = await client.search_read(
        plan.relation,
        [['id', 'in', Array.from(ids)]],
        childFields,
        undefined,
        0,
        context
      );
    } catch (e) {
      children = [];
    }
    const byId = new Map<number, any>();
    for (const child of children || []) {
      if (child && typeof child.id === 'number') byId.set(child.id, child);
    }
    for (const rec of records) {
      const val = rec?.[fieldName];
      if (!Array.isArray(val)) continue;
      rec[fieldName] = val.map((item: any) => {
        let id: number | null = null;
        let fallbackName = '';
        if (typeof item === 'number') id = item;
        else if (Array.isArray(item)) { id = item[0]; fallbackName = item[1] || ''; }
        else if (item && typeof item === 'object') { id = item.id ?? null; fallbackName = item.display_name || item.name || ''; }
        if (id === null || id === undefined) return item;
        const child = byId.get(id);
        if (child) return new RecordProxy(plan.relation, child, client);
        return new RecordProxy(plan.relation, { id, display_name: fallbackName || String(id) }, client);
      });
    }
  }
};

const formatGroupLabel = (value: any, meta: any): string => {
  if (value === false || value === null || value === undefined) return 'None';
  const formatted = formatFieldValue(value, meta);
  return formatted === '' ? 'None' : formatted;
};

let groupKeySeq = 0;

const buildGroupUnfoldSpec = (groupFields: string[]): Record<string, any> => {
  const spec: Record<string, any> = {};
  for (const f of activeSelectFields.value) {
    if (f === 'id') continue;
    const meta = activeModelFields.value[f];
    if (meta && ['one2many', 'many2many', 'binary'].includes(meta.type)) continue;
    spec[f] = {};
  }
  for (const gf of groupFields) {
    const baseField = gf.split(':')[0];
    if (!spec[baseField]) spec[baseField] = {};
  }
  return spec;
};

const AGGREGATE_OPERATIONS = ['sum', 'avg', 'max', 'min', 'count'];

const collectAggregateSpecs = (): string[] => {
  const specs = new Set<string>(['__count']);
  const arch = viewArchs.value['list'];
  const visit = (node: any) => {
    if (!node || !Array.isArray(node.children)) return;
    for (const child of node.children) {
      if (!child) continue;
      if (child.tag === 'field') {
        const name = child.attrs?.name;
        if (name) {
          const operations = new Set<string>();
          for (const operation of AGGREGATE_OPERATIONS) {
            if (child.attrs?.[operation] !== undefined && child.attrs[operation] !== '') {
              operations.add(operation);
            }
          }
          const defaultOperation = activeModelFields.value[name]?.group_operator;
          if (AGGREGATE_OPERATIONS.includes(defaultOperation)) operations.add(defaultOperation);
          for (const operation of operations) specs.add(`${name}:${operation}`);
        }
      }
      visit(child);
    }
  };
  visit(arch);
  return Array.from(specs);
};

const buildAggregateMap = (rawGroup: any): Record<string, any> => {
  const aggregates: Record<string, any> = {};
  if (rawGroup && typeof rawGroup === 'object') {
    if (typeof rawGroup.__count === 'number') aggregates.__count = rawGroup.__count;
    for (const [key, value] of Object.entries(rawGroup)) {
      if (key.includes(':')) aggregates[key] = value;
    }
  }
  return aggregates;
};

const buildServerGroups = async (
  model: string,
  rawGroups: any[],
  fieldsAtLevel: string[],
  parentDomain: any[],
  client: any,
  context: Record<string, any>,
): Promise<any[]> => {
  const groupField = fieldsAtLevel[0];
  if (!groupField) return [];
  const groupBase = groupField.split(':')[0];
  const meta = activeModelFields.value[groupBase] || {};
  const groups: any[] = [];
  for (const g of rawGroups) {
    const value = g[groupBase] !== undefined ? g[groupBase] : g[groupField];
    const extraDomain = Array.isArray(g.__extra_domain) ? g.__extra_domain : [];
    const fullDomain = [...parentDomain, ...extraDomain];
    const group: any = {
      // Unique, stable key across levels for rendering and tests.
      key: `${groupField}:${groupKeySeq++}:${JSON.stringify(value)}`,
      field: groupField,
      value,
      label: formatGroupLabel(value, meta),
      count: typeof g.__count === 'number' ? g.__count : 0,
      aggregates: buildAggregateMap(g),
      domain: extraDomain,
      baseDomain: parentDomain,
      fullDomain,
      unfolded: false,
      loaded: false,
      records: [],
      children: null,
      remainingGroupBy: fieldsAtLevel.slice(1),
    };
    if (Array.isArray(g.__records)) {
      const rawRecords = g.__records;
      await enrichRelationRecords(rawRecords, activeRelationPlans.value, client, context);
      group.records = rawRecords.map((r: any) => new RecordProxy(model, r, client));
      group.count = typeof g.__count === 'number' ? g.__count : group.records.length;
      group.unfolded = true;
      group.loaded = true;
    } else if (fieldsAtLevel.length > 1 && g.__groups && Array.isArray(g.__groups.groups)) {
      group.children = await buildServerGroups(model, g.__groups.groups, fieldsAtLevel.slice(1), fullDomain, client, context);
      // First-level groups come back opened from web_read_group, showing subgroup rows.
      group.unfolded = true;
      group.loaded = false;
    }
    groups.push(group);
  }
  return groups;
};

const fetchGroupedRecords = async (
  model: string,
  domain: any[],
  client: any,
  context: Record<string, any>
): Promise<any[] | null> => {
  const requestedFields = activeGroupByFields.value.filter((f) => typeof f === 'string' && f.trim() !== '');
  if (requestedFields.length === 0) return null;
  // Grouped kanban columns only expose the first grouping level for now.
  const groupFields = activeViewType.value === 'kanban' ? requestedFields.slice(0, 1) : requestedFields;
  const spec = buildGroupUnfoldSpec(groupFields);
  const result = await client.call(model, 'web_read_group', [], {
    domain,
    groupby: groupFields,
    aggregates: collectAggregateSpecs(),
    limit: 80,
    offset: 0,
    auto_unfold: true,
    unfold_read_specification: spec,
    unfold_read_default_limit: 80,
    context,
  });
  const rawGroups = Array.isArray(result?.groups) ? result.groups : [];
  return await buildServerGroups(model, rawGroups, groupFields, domain, client, context);
};

export const toggleRecordGroup = async (group: any) => {
  if (!group) return;
  if (group.unfolded) {
    group.unfolded = false;
    return;
  }
  if (Array.isArray(group.children) && group.children.length > 0) {
    group.unfolded = true;
    return;
  }
  const client = activeClient.value;
  const action = activeAction.value;
  const model = action?.res_model;
  if (!client || !model) return;
  const domain = Array.isArray(group.fullDomain)
    ? group.fullDomain
    : [...(group.baseDomain || []), ...(group.domain || [])];
  const remainingGroupBy: string[] = Array.isArray(group.remainingGroupBy)
    ? group.remainingGroupBy.filter((f: any) => typeof f === 'string' && f.trim() !== '')
    : [];
  try {
    // Intermediate level that Odoo returned folded: load its subgroups on demand.
    if (!group.loaded && remainingGroupBy.length > 0 && group.children === null) {
      const spec = buildGroupUnfoldSpec(remainingGroupBy);
      const result = await client.call(model, 'web_read_group', [], {
        domain,
        groupby: remainingGroupBy,
        aggregates: collectAggregateSpecs(),
        limit: 80,
        offset: 0,
        auto_unfold: true,
        unfold_read_specification: spec,
        unfold_read_default_limit: 80,
        context: activeContext.value,
      });
      const children = await buildServerGroups(
        model,
        Array.isArray(result?.groups) ? result.groups : [],
        remainingGroupBy,
        domain,
        client,
        activeContext.value,
      );
      if (children.length > 0) {
        group.children = children;
        group.loaded = true;
        group.unfolded = true;
        return;
      }
      group.children = [];
    }
    if (!group.loaded) {
      const rows = await client.search_read(model, domain, activeSelectFields.value, 80, 0, activeContext.value);
      await enrichRelationRecords(rows, activeRelationPlans.value, client, activeContext.value);
      group.records = rows.map((r: any) => new RecordProxy(model, r, client));
      group.loaded = true;
    }
  } catch (err: any) {
    addNotification(`Odoo Backend Search Error: ${err?.message || String(err)}`, 'error');
    return;
  }
  group.unfolded = true;
};

export const loadRecordForForm = async (model: string, id: number): Promise<RecordProxy | null> => {
  const client = activeClient.value;
  if (!client) return null;
  const fields = activeSelectFields.value.length > 0 ? activeSelectFields.value : ['id', 'display_name'];
  try {
    const rows = await client.search_read(model, [['id', '=', id]], fields, 1, 0, { ...activeContext.value, active_test: false });
    if (!rows || rows.length === 0) return null;
    await enrichRelationRecords(rows, activeRelationPlans.value, client, activeContext.value);
    return new RecordProxy(model, rows[0], client);
  } catch (_error) {
    return null;
  }
};

export interface ActionExecuteOptions {
  resetOffset?: boolean;
}

const buildActionRawDomain = (action: any, modelFields: Record<string, any>): any[] => {
  let actionDomain: any[] = [];
  if (action?.domain) {
    if (typeof action.domain === 'string') {
      actionDomain = Domain.parseString(action.domain, activeContext.value);
    } else if (Array.isArray(action.domain)) {
      actionDomain = action.domain;
    }
  }
  const rawDomain = [...actionDomain, ...searchPanelDomain.value, ...searchViewDomain.value];
  if (searchQuery.value && searchQuery.value.trim() !== '') {
    const q = searchQuery.value.trim();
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
  return rawDomain;
};

export interface RefreshRecordsOptions {
  resetOffset?: boolean;
}

export const refreshRecords = async (options?: RefreshRecordsOptions) => {
  const client = activeClient.value;
  const action = activeAction.value;
  if (!client || !action || action.type !== 'ir.actions.act_window' || !action.res_model) return;
  if (options?.resetOffset) {
    currentOffset.value = 0;
  }
  const model = action.res_model;
  isConnecting.value = true;
  try {
    const rawDomain = buildActionRawDomain(action, activeModelFields.value);
    const domain = await resolveSafeDomain(model, rawDomain, client, activeContext.value);
    if (activeGroupByFields.value.length > 0 && ['list', 'kanban'].includes(activeViewType.value)) {
      const groups = await fetchGroupedRecords(model, domain, client, activeContext.value);
      if (groups) {
        recordGroups.value = groups;
        totalRecordsCount.value = groups.length;
        const flat = groups.flatMap((g: any) => g.records);
        partnerRecords.splice(0, partnerRecords.length, ...flat);
        if (selectedRecord.value && typeof selectedRecord.value.id === 'number') {
          const match = flat.find((p: any) => p.id === selectedRecord.value?.id);
          if (match) selectedRecord.value = match;
          else if (!['list', 'kanban'].includes(activeViewType.value)) selectedRecord.value = flat[0] || null;
        } else if (!selectedRecord.value) {
          selectedRecord.value = flat[0] || null;
        }
        return;
      }
    }
    recordGroups.value = [];
    totalRecordsCount.value = await client.call(model, 'search_count', [domain], { context: activeContext.value });
    const fields = activeSelectFields.value.length > 0 ? activeSelectFields.value : ['id', 'display_name'];
    const recordsData = await client.search_read(
      model,
      domain,
      fields,
      currentLimit.value,
      currentOffset.value,
      activeContext.value
    );
    await enrichRelationRecords(recordsData, activeRelationPlans.value, client, activeContext.value);
    const proxies = recordsData.map((d: any) => new RecordProxy(model, d, client));
    partnerRecords.splice(0, partnerRecords.length, ...proxies);
    if (selectedRecord.value && typeof selectedRecord.value.id === 'number') {
      const match = proxies.find((p) => p.id === selectedRecord.value?.id);
      if (match) {
        selectedRecord.value = match;
      } else if (!['list', 'kanban'].includes(activeViewType.value)) {
        selectedRecord.value = proxies[0] || null;
      }
    } else if (!selectedRecord.value) {
      selectedRecord.value = proxies[0] || null;
    }
  } catch (err: any) {
    addNotification(`Odoo Backend Search Error: ${err?.message || String(err)}`, 'error');
    showWarningDialog({ title: '⚠️ 检索错误', message: err?.message || String(err) });
  } finally {
    isConnecting.value = false;
  }
};

export const executeAction = async (actionId: number | string | any, options?: ActionExecuteOptions) => {
  if (!activeClient.value) return;
  isConnecting.value = true;
  if (options?.resetOffset) {
    currentOffset.value = 0;
  }

  try {
    let action = actionId;
    if (typeof actionId === 'number' || typeof actionId === 'string') {
      action = await activeClient.value.loadAction(actionId);
      if (!action) {
        throw new Error(`Odoo action ${actionId} could not be loaded.`);
      }
    }
    if (!action || typeof action !== 'object') {
      throw new Error('Odoo returned an empty action.');
    }
    await executeActionDescriptor(action, options);
  } catch (err: any) {
    showWarningDialog({ title: '⚠️ 动态加载错误', message: err?.message || String(err) });
  } finally {
    isConnecting.value = false;
  }
};

export const executeActionDescriptor = async (action: any, options?: ActionExecuteOptions) => {
  if (!action || typeof action !== 'object') return;
  if (typeof action.type !== 'string') return;

  if (action.type === 'ir.actions.act_window_close') {
    dialogService.closeTop();
    return;
  }

  if (action.type === 'ir.actions.server') {
    const client = activeClient.value;
    if (!client || !action.id) return;
    const context = Context.merge([action.context || {}], {});
    const result = await client.runAction(action.id, context);
    if (result) {
      await executeActionDescriptor(result, options);
    }
    return;
  }

  if (action.type === 'ir.actions.act_window' && action.target === 'new') {
    const client = activeClient.value;
    if (!client) return;
    const info = actionDialogInfo(action, activeContext.value) || {
      title: action.name || 'Odoo',
      size: 'sm',
    };
    const evaluatedContext = Context.merge(
      [action.context || {}],
      {
        uid: (client as any).uid || 1,
        ...activeContext.value,
      }
    );
    const dialogId = `action_dialog_${action.id ?? 'new'}_${Date.now()}_${Math.floor(Math.random() * 1e5)}`;
    dialogService.open({
      id: dialogId,
      title: info.title || action.name || 'Odoo',
      size: (info.size || 'sm') as any,
      component: ActionDialog,
      props: {
        action,
        client,
        context: evaluatedContext,
        dialogId,
        onSaved: () => {
          const current = activeAction.value;
          if (current && current.type === 'ir.actions.act_window' && current.target !== 'new') {
            Promise.resolve(executeAction(current)).catch(() => {});
          }
        },
      },
      hideFooter: true,
      confirmLabel: 'Save',
      cancelLabel: 'Discard',
    });
    return;
  }

  const previousAction = activeAction.value;
  const actionChanged = !previousAction
    || previousAction.id !== action.id
    || previousAction.res_model !== action.res_model
    || previousAction.type !== action.type;
  activeAction.value = action;
  if (actionChanged) {
    activeGroupByFields.value = [];
    recordGroups.value = [];
    searchPanelDomain.value = [];
    searchViewDomain.value = [];
    searchQuery.value = '';
  }

  const evaluatedContext = Context.merge(
    [action.context || {}],
    { uid: (activeClient.value as any)?.uid || 1 }
  );
  activeContext.value = {
    ...evaluatedContext,
    company_id: activeCompany.value.id,
    allowed_company_ids: [activeCompany.value.id]
  };

  if (action.type === 'ir.actions.client' || action.type === 'ir.actions.report') {
    return;
  }

  // Progressive takeover: action types Vue does not implement (for example
  // `ir.actions.act_url`) stay active only so the workspace can hand the route
  // to Odoo's native Web Client instead of failing with a model error.
  if (action.type !== 'ir.actions.act_window') {
    return;
  }

  const defaultView = resolveDefaultViewType(action);
  activeViewType.value = defaultView;

  if (!action.res_model) {
    throw new Error(`Odoo action ${action.id ?? action.name ?? ''} specifies no valid model.`);
  }
  const model = action.res_model;
  if (!activeClient.value) return;

    // Load all views declared in action dynamically, along with the search view
    const viewModes = action.view_mode ? action.view_mode.split(',').map((m: string) => m.trim()) : ['list', 'form', 'kanban'];
    const actionViews: Array<[any, string]> = Array.isArray((action as any).views) ? (action as any).views : [];
    const viewIdFor = (mode: string): number | false => {
      const normalized = mode === 'tree' ? 'list' : mode;
      for (const entry of actionViews) {
        if (!Array.isArray(entry)) continue;
        const [id, type] = entry;
        const normalizedType = type === 'tree' ? 'list' : type;
        if (normalizedType === normalized && typeof id === 'number' && id > 0) return id;
      }
      return false;
    };
    const viewsToLoad: [number | boolean, string][] = viewModes.map((m: string) => [viewIdFor(m), m === 'list' ? 'tree' : m]);
    const searchViewRef = (action as any).search_view_id;
    const searchViewId = Array.isArray(searchViewRef) && typeof searchViewRef[0] === 'number' && searchViewRef[0] > 0
      ? searchViewRef[0]
      : (typeof searchViewRef === 'number' && searchViewRef > 0 ? searchViewRef : false);
    viewsToLoad.push([searchViewId, 'search']);

    const viewsResponse = await activeClient.value.loadViews(model, viewsToLoad);
    const viewsMap = viewsResponse?.fields_views || {};

    // 1. Dynamic compilation of all loaded views (performed before fetching records so that
    // search-view defaults from the action context can be applied to the initial domain)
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

    if (actionChanged) {
      const defaults = extractSearchDefaults(
        searchArch.value,
        evaluatedContext,
        viewsResponse?.models?.[model]?.fields || {}
      );
      searchViewDomain.value = defaults.state.domain;
      activeGroupByFields.value = defaults.state.groupBy;
    }

    // Merge search panel/search view domain filters with base action domain
    const rawDomain = buildActionRawDomain(action, viewsResponse?.models?.[model]?.fields || {});
    const domain = await resolveSafeDomain(model, rawDomain, activeClient.value, activeContext.value);

    totalRecordsCount.value = await activeClient.value.call(model, 'search_count', [domain], { context: activeContext.value });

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
    for (const [mname, mdata] of Object.entries(viewsResponse?.models || {})) {
      const mfields = (mdata as any)?.fields || {};
      for (const [fname, fmeta] of Object.entries(mfields)) {
        modelFieldRegistry.add(`${mname}/${fname}`, fmeta as any);
      }
    }
    activeRelationPlans.value = collectX2ManyPlans(viewArchs.value, modelFields);
    const fieldsToSelect = Array.from(fieldsSet).filter(f => !!modelFields[f]);
    for (const extraFields of Object.values(WIDGET_EXTRA_FIELDS)) {
      for (const extra of extraFields) {
        if (fieldsSet.has(extra) && !fieldsToSelect.includes(extra)) {
          fieldsToSelect.push(extra);
        }
      }
    }

    // Guarantee fallback metadata field representation
    ['display_name', 'name'].forEach(f => {
      if (modelFields[f] && !fieldsToSelect.includes(f)) {
        fieldsToSelect.push(f);
      }
    });
    activeSelectFields.value = fieldsToSelect;

    const useGrouping = activeGroupByFields.value.length > 0 && ['list', 'kanban'].includes(activeViewType.value);
    if (useGrouping) {
      const groups = await fetchGroupedRecords(model, domain, activeClient.value, activeContext.value);
      if (groups) {
        recordGroups.value = groups;
        totalRecordsCount.value = groups.length;
        const flat = groups.flatMap((g: any) => g.records);
        partnerRecords.splice(0, partnerRecords.length, ...flat);
        selectedRecord.value = flat[0] || null;
        return;
      }
    }
    recordGroups.value = [];

    const recordsData = model === 'res.config.settings'
      ? []
      : await activeClient.value.search_read(
          model,
          domain,
          fieldsToSelect,
          currentLimit.value,
          currentOffset.value,
          activeContext.value
        );
    if (recordsData.length > 0) {
      await enrichRelationRecords(recordsData, activeRelationPlans.value, activeClient.value, activeContext.value);
    }

    const proxies = recordsData.map((d: any) => new RecordProxy(model, d, activeClient.value!));
    if (proxies.length === 0 && activeViewType.value === 'form') {
      const spec: Record<string, any> = {};
      fieldsToSelect.forEach((f) => { if (f !== 'id') spec[f] = {}; });
      let defaults: Record<string, any> = {};
      try {
        const onchangeResult = await activeClient.value.call(
          model,
          'onchange',
          [[], {}, [], spec],
          { context: activeContext.value }
        );
        if (onchangeResult && typeof onchangeResult === 'object' && onchangeResult.value && typeof onchangeResult.value === 'object') {
          defaults = onchangeResult.value;
        }
      } catch (e) {
        defaults = {};
      }
      proxies.push(new RecordProxy(model, { id: null, ...defaults }, activeClient.value));
      readonlyMode.value = false;
    }
    partnerRecords.splice(0, partnerRecords.length, ...proxies);
    selectedRecord.value = partnerRecords[0] || null;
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
    if (selectedRecord.value && selectedRecord.value.modelName === 'res.config.settings') {
      const client = activeClient.value;
      if (!client) throw new Error('No active RPC client for settings save.');
      const values = selectedRecord.value.toRawJSON();
      delete values.id;
      const newId = await client.call('res.config.settings', 'create', [values], { context: activeContext.value });
      const execResult = typeof newId === 'number'
        ? await client.call('res.config.settings', 'execute', [[newId]], { context: activeContext.value })
        : null;
      selectedRecord.value.discard();
      addNotification('Settings saved.', 'success');
      if (execResult && execResult.type && !(execResult.type === 'ir.actions.client' && execResult.tag === 'reload')) {
        await executeActionDescriptor(execResult);
      } else if (activeAction.value) {
        await executeAction(activeAction.value.id ?? activeAction.value, { resetOffset: true });
      }
      return;
    }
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

