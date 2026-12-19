import { defineComponent, h, inject, ref, onMounted } from 'vue';
import { ArchCompiler, RecordProxy, Context } from '@odoo/sdk';
import type { RPCClient } from '@odoo/sdk';
import { FormRenderer } from '../renderers/FormRenderer.js';
import { dialogService, showWarningDialog } from './OdooDialog.js';
import { ACTION_MANAGER_KEY } from '../di.js';

function collectFieldNames(node: any, names: Set<string>): void {
  if (!node || typeof node !== 'object') return;
  if (node.tag === 'field' && node.attrs?.name) names.add(node.attrs.name);
  if (Array.isArray(node.children)) {
    for (const child of node.children) collectFieldNames(child, names);
  }
}

/**
 * Dialog body for an `ir.actions.act_window` with `target: "new"`.
 * Loads the form view and record metadata, then saves through the Odoo ORM.
 */
export const ActionDialog = defineComponent({
  name: 'ActionDialog',
  props: {
    action: { type: Object, required: true },
    client: { type: Object, default: null },
    context: { type: Object, default: () => ({}) },
    dialogId: { type: String, default: '' },
    onSaved: { type: Function, default: null },
  },
  setup(props) {
    const loading = ref(true);
    const saving = ref(false);
    const error = ref<string | null>(null);
    const record = ref<RecordProxy | null>(null);
    const arch = ref<any>(null);
    const fields = ref<Record<string, any>>({});

    const injectedActionManager = inject(ACTION_MANAGER_KEY, null) as any;

    const dialogActionManager = {
      async doActionButton(params: any) {
        if (!injectedActionManager) return null;
        const result = await injectedActionManager.doActionButton({
          ...params,
          context: { ...(props.context || {}), ...(params?.context || {}) },
        });
        if (!result || result.type === 'ir.actions.act_window_close') {
          if (props.dialogId) dialogService.close(props.dialogId);
        }
        return result;
      },
      async doAction(action: any) {
        if (!injectedActionManager) return null;
        if (!action || action.type === 'ir.actions.act_window_close') {
          if (props.dialogId) dialogService.close(props.dialogId);
          return action;
        }
        return injectedActionManager.doAction(action);
      },
      getReportDownloadUrl(action: any, ids: any) {
        return injectedActionManager?.getReportDownloadUrl?.(action, ids) || '';
      },
    };

    const load = async () => {
      loading.value = true;
      error.value = null;
      try {
        const client = props.client as RPCClient | null;
        const action = props.action as any;
        if (!client) throw new Error('No RPC client available for dialog action.');
        const model = action?.res_model;
        if (!model) throw new Error('Dialog action has no target model.');

        const actionViews: any[] = Array.isArray(action.views) ? action.views : [];
        const formPair = actionViews.find((pair: any) => Array.isArray(pair) && pair[1] === 'form');
        const viewId = formPair && formPair[0] ? formPair[0] : false;
        const viewsResponse = await client.loadViews(model, [[viewId, 'form']]);
        const formView = viewsResponse?.fields_views?.form || viewsResponse?.fields_views?.list;
        const xmlArch = formView?.arch || '';
        const compiled = xmlArch ? ArchCompiler.compile(xmlArch) : { tag: 'form', children: [] };
        arch.value = compiled;

        const metadata = viewsResponse?.models?.[model]?.fields || {};
        fields.value = metadata;

        const names = new Set<string>(['id']);
        collectFieldNames(compiled, names);
        const knownFields = Object.keys(metadata);
        const fieldNames = knownFields.length > 0
          ? Array.from(names).filter((name) => metadata[name])
          : Array.from(names);
        if (metadata.display_name && !fieldNames.includes('display_name')) fieldNames.push('display_name');

        const evalContext = Context.merge([action.context, props.context || {}], {});
        let data: any;
        if (action.res_id) {
          const rows = await client.call(model, 'read', [[action.res_id]], {
            fields: fieldNames,
            context: evalContext,
          });
          data = Array.isArray(rows) ? rows[0] : rows;
        } else {
          const defaults = await client.call(model, 'default_get', [fieldNames], {
            context: evalContext,
          });
          const defaultValue = defaults && typeof defaults === 'object' ? defaults : {};
          data = { id: null, ...defaultValue };
          // Like the native form controller, run onchange right after default_get
          // so computed/related fields (e.g. document layout preview) are populated.
          try {
            const spec: Record<string, any> = {};
            for (const fieldName of fieldNames) {
              if (fieldName !== 'id') spec[fieldName] = {};
            }
            const onchangeResult = await client.call(model, 'onchange', [[], { ...defaultValue }, [], spec], {
              context: evalContext,
            });
            const changedValues = onchangeResult && typeof onchangeResult === 'object'
              ? (onchangeResult as any).value
              : null;
            if (changedValues && typeof changedValues === 'object') {
              for (const [key, value] of Object.entries(changedValues)) {
                if (key === 'id' || !metadata[key]) continue;
                const meta: any = metadata[key];
                // x2many onchange payloads are command lists; keep the default_get representation.
                if (Array.isArray(value) && (meta?.type === 'one2many' || meta?.type === 'many2many')) {
                  continue;
                }
                data[key] = value;
              }
            }
          } catch (_onchangeError) {
            // Keep default_get values when onchange is unavailable or fails.
          }
        }
        record.value = new RecordProxy(model, data || { id: null }, client);
      } catch (err: any) {
        error.value = err?.message || String(err);
      } finally {
        loading.value = false;
      }
    };

    onMounted(() => {
      load();
    });

    const handleSave = async () => {
      if (!record.value || saving.value) return;
      saving.value = true;
      try {
        const evalContext = Context.merge([(props.action as any)?.context, props.context || {}], {});
        await record.value.save(evalContext);
        if (typeof props.onSaved === 'function') {
          await props.onSaved(record.value);
        }
        if (props.dialogId) dialogService.close(props.dialogId);
      } catch (err: any) {
        saving.value = false;
        showWarningDialog({ title: '⚠️ Save Error', message: err?.message || String(err) });
      }
    };

    const handleDiscard = () => {
      if (record.value) record.value.discard();
      if (props.dialogId) dialogService.close(props.dialogId);
    };

    return () => {
      if (loading.value) {
        return h('div', { class: 'o_action_dialog_loading', style: 'padding: 24px; text-align: center; color: #64748b;' }, 'Loading...');
      }
      if (error.value) {
        return h('div', { class: 'o_action_dialog_error', style: 'padding: 24px; color: #b91c1c;' }, error.value);
      }
      if (!record.value || !arch.value) return null;
      return h('div', { class: 'o_action_dialog', style: 'display: flex; flex-direction: column; gap: 12px;' }, [
        h(FormRenderer, {
          arch: arch.value,
          record: record.value,
          fields: fields.value,
          readonly: false,
          actionManager: dialogActionManager,
        }),
        h('div', {
          class: 'o_action_dialog_footer',
          style: 'display: flex; justify-content: flex-end; gap: 8px; padding-top: 8px; border-top: 1px solid #e2e8f0;',
        }, [
          h('button', {
            type: 'button',
            class: 'btn btn-secondary',
            disabled: saving.value,
            style: 'padding: 6px 14px; border: 1px solid #cbd5e1; border-radius: 6px; background: white; color: #475569; cursor: pointer;',
            onClick: handleDiscard,
          }, 'Discard'),
          h('button', {
            type: 'button',
            class: 'btn btn-primary',
            disabled: saving.value,
            style: 'padding: 6px 14px; border: none; border-radius: 6px; background: #714B67; color: white; cursor: pointer;',
            onClick: handleSave,
          }, saving.value ? 'Saving...' : 'Save'),
        ]),
      ]);
    };
  },
});
