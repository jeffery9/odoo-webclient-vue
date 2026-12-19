import { defineComponent, h, inject, ref, onMounted, getCurrentInstance } from 'vue';
import { Modifier, Context } from '@odoo/sdk';
import { componentRegistry, viewWidgetRegistry } from '../registry.js';
import { ACTION_MANAGER_KEY } from '../di.js';
import { OdooNotebook } from '../components/OdooNotebook.js';
import { resolveFieldWidget } from './index.js';
import { OdooChatter } from '../components/OdooChatter.js';
import { showWarningDialog } from '../components/OdooDialog.js';
import {
  buildHtmlAttributes,
  collectFieldNames,
  createFormattedRecord,
  createRecordEnv,
  evalModifierFlag,
  evalQWebExpr,
  evalQWebTruthy,
  parseFieldOptions
} from '../qweb/engine.js';

const HTML_SEMANTIC_TAGS = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'p', 'strong', 'em', 'small', 'b', 'i', 'label',
  'code', 'ul', 'ol', 'li', 'a', 'img', 'br', 'hr', 'pre', 'blockquote', 'section', 'article', 'aside', 'header', 'footer'
];

const VOID_HTML_TAGS = new Set(['img', 'br', 'hr', 'input']);
const FORM_META_ATTRS = ['string', 'nolabel', 'widget', 'options', 'relation', 'forModel', 'icon', 'confirm', 'special', 'action', 'help', 'mode'];

function loopEntries(iterable: any): Array<[any, any]> {
  const entries: Array<[any, any]> = [];
  if (Array.isArray(iterable)) {
    iterable.forEach((item) => entries.push([item, item]));
  } else if (iterable && typeof iterable === 'object') {
    Object.entries(iterable).forEach(([key, value]) => entries.push([key, value]));
  } else if (typeof iterable === 'string') {
    Array.from(iterable).forEach((char, index) => entries.push([char, index]));
  } else if (typeof iterable === 'number' && iterable >= 0 && iterable <= 10000) {
    for (let i = 0; i < iterable; i++) entries.push([i, i]);
  }
  return entries;
}

export const FormRenderer = defineComponent({
  props: {
    arch: { type: Object, required: true },
    record: { type: Object, required: true },
    fields: { type: Object, default: () => ({}) },
    readonly: { type: Boolean, default: false },
    actionManager: { type: Object, default: null }
  },
  setup(props) {
    const injectedActionManager = inject(ACTION_MANAGER_KEY, null) as any;
    const getActionManager = () => (props as any).actionManager || injectedActionManager;
    const isMobile = ref(false);
    const isChatterOpen = ref(false);

    const buildBaseEnv = () => {
      const fieldsMeta = (props as any).fields || {};
      const data = props.record as any;
      const fieldNames = collectFieldNames(props.arch);
      const formatted = createFormattedRecord(data, fieldNames, fieldsMeta);
      return createRecordEnv(data, formatted, fieldsMeta, { context: {} });
    };

    const executeButton = (attrs: any, record: any) => {
      const manager = getActionManager();
      const name = attrs?.name;
      if (!name) return;
      if (!manager || typeof manager.doActionButton !== 'function') {
        return;
      }
      const type = attrs?.type || 'object';
      const special = attrs?.special === '1' || attrs?.special === 'true' || type === 'special';
      let context: Record<string, any> = {};
      if (attrs?.context) {
        context = Context.merge([attrs.context], {});
      }
      Promise.resolve(manager.doActionButton({
        resModel: record?.modelName,
        resId: record?.id,
        name,
        type: special ? 'object' : type,
        args: attrs?.args,
        context,
        special,
      })).catch((err: any) => {
        showWarningDialog({ title: '⚠️ Action Error', message: err?.message || String(err) });
      });
    };

    if (typeof window !== 'undefined') {
      const media = window.matchMedia('(max-width: 768px)');
      isMobile.value = media.matches;
    }

    if (getCurrentInstance()) {
      onMounted(() => {
        if (typeof window !== 'undefined') {
          const media = window.matchMedia('(max-width: 768px)');
          isMobile.value = media.matches;
          media.addEventListener('change', (e) => {
            isMobile.value = e.matches;
          });
        }
      });
    }

    const getModifiers = (node: any) => {
      if (!node || !node.attrs) {
        return { invisible: false, readonly: false, required: false };
      }
      const spec = {
        attrs: node.attrs.attrs,
        readonly: node.attrs.readonly,
        invisible: node.attrs.invisible,
        required: node.attrs.required,
        states: node.attrs.states
      };
      const compiled = Modifier.compile(spec);
      const evaluated = Modifier.evaluate(compiled, props.record as any, {});
      if (node.attrs.column_invisible !== undefined && node.attrs.invisible === undefined) {
        const colSpec = { invisible: node.attrs.column_invisible };
        const colCompiled = Modifier.compile(colSpec);
        const colEval = Modifier.evaluate(colCompiled, props.record as any, {});
        if (colEval.invisible) evaluated.invisible = true;
      }
      return evaluated;
    };

    const renderChildren = (
      nodes: any[] | undefined,
      isGrid: boolean,
      parentReadonly: boolean,
      scope: any
    ): any[] => {
      if (!Array.isArray(nodes) || nodes.length === 0) return [];
      const localScope = Object.create(scope);
      const output: any[] = [];
      let chain: { taken: boolean } | null = null;

      const pushValue = (value: any) => {
        if (value === null || value === undefined || value === false) return;
        if (Array.isArray(value)) {
          value.forEach(pushValue);
          return;
        }
        if (typeof value === 'string' && value.trim() === '') return;
        output.push(value);
      };

      for (const node of nodes) {
        if (!node) continue;

        if (node.type === 'text' && typeof node.text === 'string') {
          chain = null;
          if (node.text.trim() !== '') pushValue(node.text);
          continue;
        }
        if (typeof node !== 'object' || !node.tag) continue;
        const attrs = node.attrs || {};

        if (attrs['t-set'] !== undefined) {
          chain = null;
          const setName = String(attrs['t-set']);
          if (attrs['t-value'] !== undefined) {
            localScope[setName] = evalQWebExpr(String(attrs['t-value']), localScope, undefined);
          } else {
            localScope[setName] = renderChildren(node.children || [], false, parentReadonly, localScope)
              .map((child) => (typeof child === 'string' ? child : ''))
              .join('')
              .trim();
          }
          continue;
        }

        if (attrs['t-if'] !== undefined) {
          const condition = evalQWebTruthy(String(attrs['t-if']), localScope);
          chain = { taken: condition };
          if (!condition) continue;
        } else if (attrs['t-elif'] !== undefined) {
          if (!chain || chain.taken) continue;
          const condition = evalQWebTruthy(String(attrs['t-elif']), localScope);
          if (!condition) continue;
          chain.taken = true;
        } else if (attrs['t-else'] !== undefined) {
          if (!chain || chain.taken) continue;
          chain.taken = true;
        } else {
          chain = null;
        }

        if (attrs['t-foreach'] !== undefined) {
          const asName = String(attrs['t-as'] || 'item');
          const iterable = evalQWebExpr(String(attrs['t-foreach']), localScope, undefined);
          const entries = loopEntries(iterable);
          const total = entries.length;
          entries.forEach(([item, value], index) => {
            const loopScope = Object.create(localScope);
            loopScope[asName] = item;
            loopScope[`${asName}_index`] = index;
            loopScope[`${asName}_first`] = index === 0;
            loopScope[`${asName}_last`] = index === total - 1;
            loopScope[`${asName}_size`] = total;
            loopScope[`${asName}_value`] = value;
            pushValue(renderNode(node, isGrid, parentReadonly, loopScope, true));
          });
          continue;
        }

        pushValue(renderNode(node, isGrid, parentReadonly, localScope, true));
      }

      return output;
    };

    const renderNode = (
      node: any,
      isGrid = false,
      parentReadonly = false,
      scope?: any,
      directivesHandled = false
    ): any => {
      if (!node) return null;
      if (node.type === 'text') {
        return node.text && node.text.trim() !== '' ? node.text : null;
      }

      const scopeObj = scope || buildBaseEnv();

      if (!directivesHandled) {
        const rawAttrs = node.attrs || {};
        if (rawAttrs['t-set'] !== undefined) return null;
        if (rawAttrs['t-if'] !== undefined && !evalQWebTruthy(String(rawAttrs['t-if']), scopeObj)) {
          return null;
        }
        if (rawAttrs['t-foreach'] !== undefined) {
          return renderChildren([node], isGrid, parentReadonly, scopeObj);
        }
      }

      // 1. Evaluate common page-level/element-level modifiers
      const evaluated = getModifiers(node);
      if (evaluated.invisible) {
        return null;
      }
      const isReadonly = parentReadonly || evaluated.readonly;

      if (node.tag === 't') {
        const tAttrs = node.attrs || {};
        if (tAttrs['t-out'] !== undefined || tAttrs['t-esc'] !== undefined || tAttrs['t-raw'] !== undefined) {
          const expr = tAttrs['t-out'] ?? tAttrs['t-esc'] ?? tAttrs['t-raw'];
          const value = evalQWebExpr(String(expr), scopeObj, '');
          if (value === null || value === undefined || value === false) return null;
          if (value && typeof value === 'object' && 'value' in (value as any)) return String((value as any).value ?? '');
          return String(value);
        }
        return renderChildren(node.children || [], isGrid, isReadonly, scopeObj);
      }

      if (node.tag === 'header') {
        const children = node.children || [];
        const buttonChildren = children.filter((c: any) => c && (c.tag === 'button' || (c.tag === 'field' && c.attrs?.widget !== 'statusbar' && c.attrs?.name !== 'state')));
        const statusbarChildren = children.filter((c: any) => c && c.tag === 'field' && (c.attrs?.widget === 'statusbar' || c.attrs?.name === 'state'));

        const btnNodes = renderChildren(buttonChildren, false, isReadonly, scopeObj);
        const statusNodes = statusbarChildren.map((c: any) => {
          const name = c.attrs?.name;
          const tIfAttr = c.attrs?.['t-if'];
          if (tIfAttr !== undefined && !evalQWebTruthy(String(tIfAttr), scopeObj)) return null;
          const spec = {
            attrs: c.attrs?.attrs,
            readonly: c.attrs?.readonly,
            invisible: c.attrs?.invisible,
            required: c.attrs?.required,
            states: c.attrs?.states
          };
          const compiled = Modifier.compile(spec);
          const ev = Modifier.evaluate(compiled, props.record as any, {});
          if (ev.invisible) return null;

          const widgetComp = componentRegistry.get('statusbar');
          return h(widgetComp, {
            record: props.record,
            name,
            readonly: props.readonly || isReadonly || ev.readonly,
            statusbar_visible: c.attrs?.statusbar_visible || '',
            selection: props.fields?.[name]?.selection || []
          });
        }).flat().filter(Boolean);

        return h('div', {
          class: 'o_form_statusbar',
          style: 'display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #dee2e6; background-color: #f8f9fa; padding: 6px 16px; min-height: 40px; width: 100%; box-sizing: border-box; flex-wrap: wrap; gap: 12px; border-radius: 8px 8px 0 0;'
        }, [
          h('div', { class: 'o_statusbar_buttons', style: 'display: flex; gap: 8px;' }, btnNodes),
          h('div', { class: 'o_statusbar_status', style: 'display: flex; align-items: center; gap: 4px;' }, statusNodes)
        ]);
      }

      if (node.tag === 'footer') {
        const children = renderChildren(node.children || [], false, isReadonly, scopeObj);
        return h('div', {
          class: 'o_form_footer border-t border-slate-100 pt-4 mt-6 flex justify-end gap-3',
          style: 'width: 100%; box-sizing: border-box;'
        }, children);
      }

      if (node.tag === 'button') {
        const stringVal = node.attrs?.string || node.attrs?.name || 'Button';
        const type = node.attrs?.type || 'object';
        const isPrimary = node.attrs?.class?.includes('oe_highlight') || node.attrs?.class?.includes('btn-primary');
        const buttonDisabled = props.readonly || isReadonly || evalModifierFlag(String(node.attrs?.disabled ?? ''), scopeObj);

        return h('button', {
          class: isPrimary ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm',
          disabled: buttonDisabled ? 'disabled' : undefined,
          style: buttonDisabled
            ? 'background: #cbd5e1; color: #94a3b8; border: none; padding: 6px 12px; border-radius: 4px; font-size: 12px; font-weight: 500; cursor: not-allowed;'
            : (isPrimary
                ? 'background: #714B67; color: white; border: none; padding: 6px 12px; border-radius: 4px; font-size: 12px; font-weight: 500; cursor: pointer; transition: opacity 0.15s;'
                : 'background: white; color: #475569; border: 1px solid #cbd5e1; padding: 6px 12px; border-radius: 4px; font-size: 12px; font-weight: 500; cursor: pointer; transition: background 0.15s;'),
          onClick: buttonDisabled ? undefined : () => executeButton(node.attrs, props.record)
        }, stringVal);
      }

      if (node.tag === 'separator') {
        const stringVal = node.attrs?.string || '';
        return h('div', {
          class: 'o_horizontal_separator',
          style: 'width: 100%; border-bottom: 1.5px solid #714B67; color: #714B67; font-size: 14px; font-weight: 600; padding-bottom: 4px; margin-top: 20px; margin-bottom: 12px; text-align: left;'
        }, stringVal);
      }

      if (node.tag === 'sheet') {
        const children = renderChildren(node.children || [], false, isReadonly, scopeObj);
        return h('div', { class: 'o_form_sheet_bg', style: 'padding: 16px; background-color: #f8fafc; border-radius: 8px; width: 100%; box-sizing: border-box;' }, [
          h('div', { class: 'o_form_sheet', style: 'background: white; border: 1px solid #e2e8f0; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); padding: 24px; min-height: 400px; width: 100%; box-sizing: border-box; display: flex; flex-direction: column; gap: 16px;' }, children)
        ]);
      }

      if (node.tag === 'group') {
        const classAttr = node.attrs?.class || '';
        const isColumnFlex = /\bflex-column\b/.test(classAttr);
        const isOuter = !isColumnFlex && node.children?.some((c: any) => c && c.tag === 'group');
        const children = renderChildren(node.children || [], isOuter ? false : true, isReadonly, scopeObj);

        // 1. Group title separator
        const titleNode = node.attrs?.string ? h('div', {
          class: 'o_horizontal_separator',
          style: 'grid-column: span 100; font-size: 14px; font-weight: 600; color: #714B67; border-bottom: 1.5px solid #714B67; padding-bottom: 4px; margin-bottom: 12px; margin-top: 8px; width: 100%; text-align: left;'
        }, node.attrs.string) : null;

        // 2. Col/Span dynamic grid columns calculations
        const colVal = Number(node.attrs?.col || 2);
        const repeatingPairs = Math.max(1, Math.floor(colVal / 2));
        let gridStyle: string;
        if (isColumnFlex) {
          gridStyle = 'display: flex; flex-direction: column; gap: 12px; width: 100%;';
        } else if (isMobile.value) {
          gridStyle = (isOuter ? 'display: flex; flex-direction: column; gap: 16px; width: 100%;' : 'display: flex; flex-direction: column; gap: 10px; width: 100%; margin-bottom: 16px;');
        } else {
          gridStyle = (isOuter ? 'display: flex; gap: 24px; width: 100%; flex-wrap: wrap;' : `display: grid; grid-template-columns: repeat(${repeatingPairs}, minmax(120px, auto) 1fr); gap: 8px 16px; align-items: center; width: 100%; margin-bottom: 16px;`);
        }

        const baseClass = isOuter ? 'o_group' : 'o_inner_group';
        const groupClass = classAttr ? `${baseClass} ${classAttr}` : baseClass;

        return h('div', {
          class: groupClass,
          style: gridStyle
        }, titleNode ? [titleNode, ...children] : children);
      }

      if (node.tag === 'notebook') {
        const notebookComp = componentRegistry.has('notebook') ? componentRegistry.get('notebook') : OdooNotebook;
        return h(notebookComp, { node, renderNode: (child: any) => renderNode(child, false, isReadonly, scopeObj), record: props.record });
      }

      if (node.tag === 'page') {
        const children = renderChildren(node.children || [], false, isReadonly, scopeObj);
        return h('div', { class: 'o_notebook_page', style: 'width: 100%;' }, children);
      }

      if (node.tag === 'div' && node.attrs?.class?.includes('oe_button_box')) {
        const children = (node.children || []).map((c: any) => {
          if (!c || c.tag !== 'button') return renderNode(c, false, isReadonly, scopeObj);
          if (c.attrs?.['t-if'] !== undefined && !evalQWebTruthy(String(c.attrs['t-if']), scopeObj)) return null;
          const cEval = getModifiers(c);
          if (cEval.invisible) return null;
          const statField = (c.children || []).find((ch: any) => ch && ch.tag === 'field');
          const icon = c.attrs?.icon || 'fa-star';
          const buttonDisabled = props.readonly || isReadonly || evalModifierFlag(String(c.attrs?.disabled ?? ''), scopeObj);

          let bodyNodes: any[];
          if (statField) {
            const statName = statField.attrs?.name || '';
            const rawStat = props.record?.get ? props.record.get(statName) : undefined;
            let statValue: any = rawStat;
            if (rawStat === false || rawStat === null || rawStat === undefined) {
              statValue = 0;
            } else if (Array.isArray(rawStat)) {
              statValue = rawStat.length;
            }
            const statLabel = statField.attrs?.string || c.attrs?.string || props.fields?.[statName]?.string || statName;
            bodyNodes = [
              h('i', { class: `fa ${icon}`, style: `font-size: 14px; color: ${buttonDisabled ? '#94a3b8' : '#714B67'};` }),
              h('span', {
                class: 'o_stat_value',
                'data-fieldname': statName,
                style: `font-size: 13px; font-weight: 600; color: ${buttonDisabled ? '#94a3b8' : '#475569'};`
              }, String(statValue)),
              h('span', {
                class: 'o_stat_text',
                style: `font-size: 10px; font-weight: 500; color: ${buttonDisabled ? '#94a3b8' : '#64748b'}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;`
              }, String(statLabel))
            ];
          } else {
            const labelStr = c.attrs?.string || c.attrs?.name || 'Smart';
            bodyNodes = [
              h('i', { class: `fa ${icon}`, style: `font-size: 14px; color: ${buttonDisabled ? '#94a3b8' : '#714B67'};` }),
              h('span', { style: `font-size: 10px; font-weight: 500; color: ${buttonDisabled ? '#94a3b8' : '#64748b'}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;` }, labelStr)
            ];
          }

          return h('button', {
            key: c.attrs?.name,
            disabled: buttonDisabled ? 'disabled' : undefined,
            class: 'btn btn-outline-secondary o_stat_button',
            'data-name': c.attrs?.name,
            style: buttonDisabled
              ? 'display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 110px; height: 48px; padding: 4px 8px; border: 1px solid #e2e8f0; background: #cbd5e1; color: #94a3b8; cursor: not-allowed; border-radius: 4px; gap: 2px;'
              : 'display: flex; flex-direction: column; align-items: center; justify-content: center; min-width: 110px; height: 48px; padding: 4px 8px; border: 1px solid #cbd5e1; background: white; cursor: pointer; transition: all 0.15s; border-radius: 4px; gap: 2px;',
            onClick: buttonDisabled ? undefined : () => executeButton(c.attrs, props.record)
          }, bodyNodes);
        }).flat().filter(Boolean);

        return h('div', {
          class: 'oe_button_box',
          style: 'display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; width: 100%; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 16px;'
        }, children);
      }

      if (node.tag === 'app') {
        const attrs = node.attrs || {};
        const children = renderChildren(node.children || [], false, isReadonly, scopeObj);
        const header = h('div', { class: 'o_settings_app_header', style: 'display: flex; align-items: center; gap: 12px; margin-bottom: 16px;' }, [
          attrs.logo ? h('img', { src: String(attrs.logo), alt: String(attrs.string || ''), style: 'width: 40px; height: 40px; object-fit: contain;' }) : null,
          h('h1', { class: 'o_settings_app_title', style: 'font-size: 24px; font-weight: 600; color: #1e293b; margin: 0;' }, String(attrs.string || attrs['data-string'] || 'Settings'))
        ]);
        return h('div', { class: 'o_settings_app o_settings_page', style: 'width: 100%; display: flex; flex-direction: column; gap: 12px;' }, [header, ...children]);
      }

      if (node.tag === 'block') {
        const attrs = node.attrs || {};
        const children = renderChildren(node.children || [], false, isReadonly, scopeObj);
        return h('div', {
          class: ['o_settings_block', attrs.class].filter(Boolean).join(' '),
          'data-name': attrs.name || undefined,
          style: 'display: flex; flex-direction: column; width: 100%;'
        }, [
          attrs.title ? h('h2', { class: 'o_settings_block_title', style: 'font-size: 16px; font-weight: 600; color: #334155; margin: 12px 0 4px;' }, String(attrs.title)) : null,
          ...children
        ]);
      }

      if (node.tag === 'setting') {
        const attrs = node.attrs || {};
        const singleField = (node.children || []).length === 1 && node.children[0]?.tag === 'field' ? node.children[0] : null;
        const singleFieldName = singleField?.attrs?.name || '';
        const title = attrs.string || (singleFieldName ? (props.fields?.[singleFieldName]?.string || singleFieldName) : '');
        const help = attrs.help || '';
        const docPath = attrs.documentation || '';
        const children = renderChildren(node.children || [], false, isReadonly, scopeObj);
        const infoChildren: any[] = [
          title ? h('div', { class: 'o_setting_title', style: 'font-size: 14px; font-weight: 600; color: #1e293b;' }, String(title)) : null,
          help ? h('div', { class: 'o_setting_help text-muted', style: 'font-size: 12px; color: #64748b; margin-top: 2px; line-height: 1.4;' }, String(help)) : null,
          docPath ? h('a', {
            class: 'o_setting_doc_link',
            href: `https://www.odoo.com/documentation/20.0${docPath}`,
            target: '_blank',
            rel: 'noopener noreferrer',
            style: 'font-size: 12px; color: #714B67;'
          }, 'Documentation') : null
        ].filter(Boolean);
        return h('div', {
          class: 'o_setting',
          'data-id': attrs.id || undefined,
          style: 'display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; padding: 10px 16px; border-radius: 6px; border-bottom: 1px solid #f1f5f9;'
        }, [
          infoChildren.length > 0 ? h('div', { class: 'o_setting_info', style: 'flex: 1 1 55%; min-width: 0;' }, infoChildren) : null,
          h('div', { class: 'o_setting_content', style: 'flex: 1 1 45%; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px;' }, children)
        ]);
      }

      if (node.tag === 'widget') {
        const attrs = node.attrs || {};
        const widgetName = attrs.name || '';
        if (widgetName === 'documentation_link') {
          const path = attrs.path || '';
          return h('a', {
            class: 'o_doc_link o_setting_doc_link',
            href: `https://www.odoo.com/documentation/20.0${path}`,
            target: '_blank',
            rel: 'noopener noreferrer',
            title: 'Documentation',
            style: 'color: #714B67;'
          }, [h('i', { class: 'fa fa-info-circle' })]);
        }
        if (widgetName === 'res_config_invite_users') {
          return h('button', {
            class: 'btn btn-link o_link',
            onClick: () => { const mgr = getActionManager(); if (mgr && typeof mgr.doAction === 'function') mgr.doAction(67); }
          }, 'Invite Users');
        }
        if (widgetName === 'web_ribbon') {
          const title = attrs.title || '';
          if (!title) return null;
          const bg = attrs.bg_color === 'text-bg-warning' ? '#d97706' : (attrs.bg_color === 'text-bg-info' ? '#0284c7' : '#dc2626');
          return h('div', {
            class: ['o_web_ribbon', attrs.bg_color || 'text-bg-danger'],
            style: `position: absolute; top: 12px; right: 12px; z-index: 5; background: ${bg}; color: white; padding: 4px 12px; border-radius: 4px; font-size: 12px; font-weight: 600;`
          }, title);
        }
        if (widgetName === 'res_config_dev_tool') {
          return h('div', {
            class: 'o_setting o_dev_tool',
            style: 'display: flex; align-items: flex-start; justify-content: space-between; gap: 24px; padding: 10px 16px; border-bottom: 1px solid #f1f5f9;'
          }, [
            h('div', { class: 'o_setting_info', style: 'flex: 1 1 55%;' }, [
              h('div', { class: 'o_setting_title', style: 'font-weight: 600; color: #334155;' }, 'Developer Tools'),
              h('a', {
                class: 'o_dev_tool_link',
                href: '/web?debug=1',
                style: 'color: #714B67; font-size: 12px;'
              }, 'Activate the developer mode')
            ])
          ]);
        }
        if (widgetName === 'res_config_edition') {
          return h('div', {
            class: 'o_setting o_config_edition',
            style: 'padding: 10px 16px; font-size: 12px; color: #64748b;'
          }, 'Odoo Community Edition');
        }
        if (widgetName === 'notification_alert') {
          const notificationApi = typeof window !== 'undefined' ? (window as any).Notification : null;
          const isBlocked = Boolean(notificationApi && notificationApi.permission === 'denied');
          if (!isBlocked) return null;
          return h('div', {
            class: 'alert alert-info text-center o_notification_alert',
            style: 'padding: 10px 14px; border-radius: 8px; background: #eff6ff; border: 1px solid #bfdbfe; color: #1e40af; font-size: 13px; margin-bottom: 12px;'
          }, [
            'Push notifications are blocked. Enable them in your browser settings to stay updated when you\'re away. ',
            h('button', {
              type: 'button',
              class: 'btn btn-link p-0 align-baseline o_notification_alert_help',
              style: 'border: none; background: none; color: #714B67; cursor: pointer; text-decoration: underline;',
              onClick: () => showWarningDialog({
                title: 'Push notifications',
                message: 'Push notifications are blocked by your browser. Allow notifications for this site in your browser settings to receive updates when you are away.'
              })
            }, '(?)')
          ]);
        }
        const viewWidget = viewWidgetRegistry.has(widgetName)
          ? viewWidgetRegistry.get(widgetName)
          : componentRegistry.has(widgetName) ? componentRegistry.get(widgetName) : null;
        if (!viewWidget) return null;

        const candidateProps = {
          ...buildHtmlAttributes(node, scopeObj, FORM_META_ATTRS),
          name: widgetName,
          widgetName,
          string: attrs.string,
          record: props.record,
          readonly: Boolean(props.readonly || isReadonly),
          options: parseFieldOptions(attrs.options, scopeObj),
          class: attrs.class,
          style: attrs.style
        };
        const declaredProps = (viewWidget as any)?.props
          ? new Set(Object.keys((viewWidget as any).props))
          : null;
        const viewWidgetProps = declaredProps
          ? Object.fromEntries(Object.entries(candidateProps).filter(([key]) => declaredProps.has(key)))
          : candidateProps;
        const childNodes = renderChildren(node.children || [], false, isReadonly, scopeObj);
        return h(
          viewWidget,
          viewWidgetProps,
          childNodes.length > 0 ? { default: () => childNodes } : undefined
        );
      }

      if (node.tag === 'div' && node.attrs?.class === 'oe_title') {
        const children = renderChildren(node.children || [], false, isReadonly, scopeObj);
        return h('div', {
          class: 'oe_title',
          style: 'margin-bottom: 24px; display: flex; flex-direction: column; gap: 4px; width: 100%; text-align: left; align-items: flex-start;'
        }, children);
      }

      if (HTML_SEMANTIC_TAGS.includes(node.tag)) {
        const htmlProps = buildHtmlAttributes(node, scopeObj, FORM_META_ATTRS);
        if (VOID_HTML_TAGS.has(node.tag)) {
          return h(node.tag, htmlProps);
        }
        const tOutExpr = node.attrs?.['t-out'] ?? node.attrs?.['t-esc'] ?? node.attrs?.['t-raw'];
        let children: any[];
        if (tOutExpr !== undefined) {
          const outValue = evalQWebExpr(String(tOutExpr), scopeObj, '');
          let outText = '';
          if (outValue !== null && outValue !== undefined && outValue !== false) {
            if (typeof outValue === 'object' && 'value' in (outValue as any)) outText = String((outValue as any).value ?? '');
            else if (Array.isArray(outValue)) outText = outValue.map((item) => String(item)).join(', ');
            else outText = String(outValue);
          }
          children = outText === '' ? [] : [outText];
        } else {
          children = renderChildren(node.children || [], false, isReadonly, scopeObj);
        }
        const cls = node.attrs?.class || '';
        const extraStyle = node.tag === 'h1'
          ? 'font-size: 28px; font-weight: 700; color: #1e293b; line-height: 1.2; letter-spacing: -0.02em; margin-top: 4px; margin-bottom: 4px;'
          : node.tag === 'h2'
            ? 'font-size: 20px; font-weight: 600; color: #334155; margin-top: 4px; margin-bottom: 4px;'
            : node.tag === 'label'
              ? 'font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b;'
              : '';
        const combinedStyle = [htmlProps.style, extraStyle].filter(Boolean).join('; ');

        let content: any = children;
        if (children.length === 0) {
          if (node.tag === 'label') {
            content = node.attrs?.string || (node.attrs?.for ? (props.fields?.[node.attrs.for]?.string || node.attrs.for) : '');
          } else {
            content = node.attrs?.string || '';
          }
        }

        const propsOut: Record<string, any> = { ...htmlProps };
        if (cls) propsOut.class = htmlProps.class || cls;
        if (combinedStyle) propsOut.style = combinedStyle;
        if (node.tag === 'label' && !propsOut.class) propsOut.class = undefined;
        return h(node.tag, propsOut, content);
      }

      if (node.tag === 'div' && node.attrs?.class?.includes('oe_chatter')) {
        const triggerButton = h('button', {
          class: 'o_stat_button o_hover_lift',
          style: 'position: fixed; bottom: 24px; right: 24px; z-index: 200; background: #714B67; color: white; border: none; border-radius: 9999px; padding: 12px 20px; font-weight: 600; cursor: pointer; box-shadow: 0 4px 14px rgba(113,75,103,0.3); font-size: 13px; display: flex; align-items: center; gap: 8px;',
          onClick: () => { isChatterOpen.value = !isChatterOpen.value; }
        }, [
          h('i', { class: 'fa fa-comments' }),
          h('span', null, `沟通日志`)
        ]);

        const drawerPanel = h(OdooChatter, {
          record: props.record,
          isMobile: isMobile.value,
          isOpen: isChatterOpen.value,
          onClose: () => { isChatterOpen.value = false; }
        });

        return [triggerButton, drawerPanel];
      }

      if (node.tag === 'field') {
        const name = node.attrs?.name;
        const ev = evaluated;

        // Parse options from python dict syntax to JSON object
        const optionsObj = parseFieldOptions(node.attrs?.options, scopeObj);

        // Resolve actual widget from componentRegistry
        const fieldMeta = props.fields?.[name] || {};
        const metaType = fieldMeta.type || '';
        let widgetName: string;
        if (node.attrs?.widget) {
          widgetName = resolveFieldWidget(name, props.record, node.attrs, 'form', '', metaType || undefined);
          if (!componentRegistry.has(widgetName) && metaType && componentRegistry.has(metaType)) {
            widgetName = metaType;
          }
        } else if (metaType && componentRegistry.has(metaType)) {
          widgetName = metaType;
        } else {
          widgetName = resolveFieldWidget(name, props.record, node.attrs, 'form');
        }
        const widgetComp = componentRegistry.has(widgetName) ? componentRegistry.get(widgetName) : componentRegistry.get('char');

        const isFieldReadonly = props.readonly || isReadonly || ev.readonly;
        const dynamicFieldProps = buildHtmlAttributes(node, scopeObj, [
          'name', 'widget', 'options', 'relation', 'string', 'nolabel', 'placeholder', 'readonly', 'required', 'field_id'
        ]);
        let placeholder = node.attrs?.placeholder || (dynamicFieldProps.placeholder ? String(dynamicFieldProps.placeholder) : '');
        if (!placeholder && optionsObj?.placeholder_field) {
          const placeholderVal = props.record?.get ? props.record.get(optionsObj.placeholder_field) : undefined;
          if (placeholderVal) placeholder = String(placeholderVal);
        }
        const fieldClass = [node.attrs?.class || '', dynamicFieldProps.class || ''].filter(Boolean).join(' ');

        const candidateProps: Record<string, any> = {
          record: props.record,
          name,
          readonly: isFieldReadonly,
          required: ev.required || evalModifierFlag(String(node.attrs?.required ?? ''), scopeObj),
          options: optionsObj,
          relation: node.attrs?.relation || fieldMeta.relation || '',
          selection: fieldMeta.selection || props.fields?.[name]?.selection || [],
          subViews: node.children || [],
          placeholder,
          string: node.attrs?.string || fieldMeta.string || '',
          class: ev.required ? 'o_required_modifier' : fieldClass,
          'data-fieldname': name
        };
        const declaredProps = new Set(Object.keys((widgetComp as any)?.props || {}));
        const fieldVnodeProps: Record<string, any> = {};
        for (const [key, value] of Object.entries(candidateProps)) {
          if (key === 'data-fieldname' || key === 'class' || declaredProps.has(key)) {
            fieldVnodeProps[key] = value;
          }
        }
        const fieldVnode = h(widgetComp, fieldVnodeProps);

        const isAvatar = node.attrs?.class?.includes('oe_avatar');
        const finalFieldVnode = isAvatar
          ? h('div', {
              class: 'oe_avatar',
              style: 'float: right; width: 90px; height: 90px; margin-left: auto; margin-bottom: 16px; border-radius: 6px; border: 1px dashed #cbd5e1; display: flex; align-items: center; justify-content: center; background: #f8fafc; overflow: hidden;'
            }, [fieldVnode])
          : fieldVnode;

        const colspanVal = Number(node.attrs?.colspan || 2);
        const hasNoLabel = node.attrs?.nolabel === '1' || node.attrs?.nolabel === 'true';

        if (isGrid) {
          if (hasNoLabel) {
            if (colspanVal > 2) {
              return h('div', { style: `grid-column: span ${colspanVal}; width: 100%;` }, [finalFieldVnode]);
            } else {
              return finalFieldVnode;
            }
          } else {
            const labelString = node.attrs?.string || props.fields?.[name]?.string || name;
            const labelVnode = h('label', { class: 'o_form_label', style: 'font-weight: 600; color: #475569; font-size: 13px; text-align: left;' }, labelString);

            if (colspanVal > 2) {
              const inputWrapper = h('div', { style: `grid-column: span ${colspanVal - 1}; width: 100%;` }, [finalFieldVnode]);
              return [labelVnode, inputWrapper];
            } else {
              return [labelVnode, finalFieldVnode];
            }
          }
        }

        return finalFieldVnode;
      }

      if (node.tag === 'div') {
        const children = renderChildren(node.children || [], false, isReadonly, scopeObj);
        const htmlProps = buildHtmlAttributes(node, scopeObj, FORM_META_ATTRS);
        const cls = htmlProps.class || node.attrs?.class || '';
        return h('div', { ...htmlProps, class: cls || undefined }, children);
      }

      // Generic HTML element fallback: preserve the real tag and attributes.
      const genericProps = buildHtmlAttributes(node, scopeObj, FORM_META_ATTRS);
      if (VOID_HTML_TAGS.has(node.tag)) {
        return h(node.tag, genericProps);
      }
      const genericOut = node.attrs?.['t-out'] ?? node.attrs?.['t-esc'] ?? node.attrs?.['t-raw'];
      if (genericOut !== undefined) {
        const outValue = evalQWebExpr(String(genericOut), scopeObj, '');
        return h(node.tag, genericProps, outValue === null || outValue === undefined || outValue === false ? '' : String(outValue));
      }
      const children = renderChildren(node.children || [], false, isReadonly, scopeObj);
      return h(node.tag, genericProps, children.length > 0 ? children : (node.attrs?.string || undefined));
    };

    return () => {
      const baseEnv = buildBaseEnv();
      const rootChildren = renderChildren(props.arch?.children || [], false, props.readonly, baseEnv);
      return h('div', { class: 'o_form_view', style: 'display: flex; flex-direction: column; width: 100%; box-sizing: border-box; overflow-y: auto; height: 100%;' }, rootChildren);
    };
  }
});
