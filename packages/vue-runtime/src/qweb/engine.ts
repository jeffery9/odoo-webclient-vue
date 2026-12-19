import { h } from 'vue';
import { Expression, Context } from '@odoo/sdk';
import { componentRegistry } from '../registry.js';

export type QWebTemplates = Record<string, any>;

export interface QWebRenderContext {
  templates?: QWebTemplates;
  fields?: Record<string, any>;
  record?: any;
  model?: string;
  actionManager?: any;
  readonly?: boolean;
  viewType?: string;
  onAction?: (params: any) => any;
}

const expressionCache = new Map<string, any>();

function compileExpression(expr: string): any | null {
  if (expressionCache.has(expr)) return expressionCache.get(expr);
  try {
    const parsed = Expression.parse(expr);
    expressionCache.set(expr, parsed);
    return parsed;
  } catch (_error) {
    expressionCache.set(expr, null);
    return null;
  }
}

export function evalQWebExpr(expr: string | undefined | null, env: Record<string, any>, fallback: any = undefined): any {
  if (expr === undefined || expr === null) return fallback;
  const source = String(expr).trim();
  if (!source) return fallback;
  const parsed = compileExpression(source);
  if (!parsed) return fallback;
  try {
    return Expression.evaluate(parsed, env || {});
  } catch (_error) {
    return fallback;
  }
}

export function evalQWebTruthy(expr: string | undefined | null, env: Record<string, any>): boolean {
  return Expression.isTruthy(evalQWebExpr(expr, env, false));
}

/** Evaluate an Odoo modifier attribute (`invisible`, `readonly`, ...). */
export function evalModifierFlag(expr: string | undefined | null, env: Record<string, any>): boolean {
  if (expr === undefined || expr === null) return false;
  const source = String(expr).trim();
  if (!source) return false;
  if (source === '1' || source === 'true' || source === 'True') return true;
  if (source === '0' || source === 'false' || source === 'False') return false;
  return Expression.isTruthy(evalQWebExpr(source, env, false));
}

export function parseFieldOptions(options: string | undefined | null, env: Record<string, any> = {}): Record<string, any> {
  if (!options) return {};
  const source = String(options).trim();
  if (!source) return {};
  const evaluated = evalQWebExpr(source, env, undefined);
  if (evaluated && typeof evaluated === 'object' && !Array.isArray(evaluated)) {
    return evaluated;
  }
  return {};
}

export function collectTemplates(arch: any): QWebTemplates {
  const templates: QWebTemplates = {};
  const visit = (node: any) => {
    if (!node || typeof node !== 'object' || node.type === 'text') return;
    const name = node.attrs?.['t-name'];
    if (name) {
      templates[name] = node;
      return;
    }
    if (Array.isArray(node.children)) {
      node.children.forEach(visit);
    }
  };
  visit(arch);
  return templates;
}

export function getRecordData(record: any): Record<string, any> {
  if (!record) return {};
  if (typeof record.toRawJSON === 'function') {
    try {
      return record.toRawJSON() || {};
    } catch (_error) {
      // fall through
    }
  }
  if (record._data && typeof record._data === 'object') {
    return { ...record._data, ...(record._changes || {}) };
  }
  if (record.data && typeof record.data === 'object') {
    return record.data;
  }
  return { ...record };
}

export function rawValueForField(raw: any, meta: any): any {
  const type = meta?.type;
  if (type === 'many2one') {
    if (Array.isArray(raw)) return raw[0] ? raw[0] : false;
    if (raw && typeof raw === 'object') return raw.id ? raw.id : false;
    return raw === undefined || raw === null || raw === '' ? false : raw;
  }
  if (type === 'one2many' || type === 'many2many') {
    if (!Array.isArray(raw)) return [];
    return raw.map((entry: any) => {
      if (Array.isArray(entry)) return entry[0];
      if (entry && typeof entry === 'object') return entry.id;
      return entry;
    });
  }
  if (type === 'boolean') return !!raw;
  if (raw === undefined || raw === null) return false;
  return raw;
}

export function formatFieldValue(raw: any, meta: any): string {
  const type = meta?.type;
  if (raw === undefined || raw === null || raw === false) {
    if (type === 'one2many' || type === 'many2many') return 'No records';
    return '';
  }
  if (type === 'boolean') return raw ? 'Yes' : '';
  if (type === 'many2one') {
    if (Array.isArray(raw)) return String(raw[1] ?? '');
    if (typeof raw === 'object') return String(raw.display_name ?? raw.name ?? '');
    return String(raw);
  }
  if (type === 'one2many' || type === 'many2many') {
    const count = Array.isArray(raw) ? raw.length : 0;
    if (count === 0) return 'No records';
    if (count === 1) return '1 record';
    return `${count} records`;
  }
  if (type === 'selection') {
    const selection = Array.isArray(meta?.selection) ? meta.selection : [];
    const option = selection.find((entry: any) => entry && entry[0] === raw);
    return String(option ? option[1] : raw);
  }
  if (type === 'binary') return '';
  if (type === 'json') {
    if (raw && typeof raw === 'object') {
      if (Array.isArray(raw) && raw.length === 0) return '';
      try { return JSON.stringify(raw); } catch (_error) { return ''; }
    }
    return String(raw);
  }
  if (type === 'properties') return raw && typeof raw === 'object' ? JSON.stringify(raw) : String(raw);
  if (Array.isArray(raw)) return raw.map((item) => String(item)).join(', ');
  return String(raw);
}

export interface FormattedField {
  value: any;
  raw_value: any;
}

export function createFormattedRecord(
  record: any,
  fieldNames: string[] = [],
  fieldsMeta: Record<string, any> = {}
): Record<string, FormattedField> {
  const data = getRecordData(record);
  const names = new Set<string>([...fieldNames, ...Object.keys(data)]);
  names.delete('id');
  const formatted: Record<string, FormattedField> = {
    id: {
      value: record?.id ?? data.id ?? null,
      raw_value: record?.id ?? data.id ?? false
    }
  };
  for (const name of names) {
    const meta = fieldsMeta?.[name] || {};
    let raw = data[name];
    if (raw === undefined && typeof record?.get === 'function') {
      try {
        raw = record.get(name);
      } catch (_error) {
        raw = undefined;
      }
    }
    formatted[name] = {
      value: formatFieldValue(raw, meta),
      raw_value: rawValueForField(raw, meta)
    };
  }
  return formatted;
}

export function createRecordEnv(
  record: any,
  formatted: Record<string, FormattedField>,
  fieldsMeta: Record<string, any> = {},
  extras: Record<string, any> = {}
): Record<string, any> {
  const data = getRecordData(record);
  const env: Record<string, any> = Object.create(null);
  for (const name of Object.keys(formatted || {})) {
    if (name === 'id') continue;
    const meta = fieldsMeta?.[name] || {};
    const raw = name in data ? data[name] : formatted[name]?.raw_value;
    env[name] = rawValueForField(raw, meta);
  }
  if (formatted && formatted.id) {
    env.id = formatted.id.raw_value;
  } else if (record?.id !== undefined) {
    env.id = record.id ?? false;
  }
  env.record = formatted;
  env.widget = { editable: false, deletable: false };
  env.context = {};
  for (const [key, value] of Object.entries(extras)) {
    env[key] = value;
  }
  return env;
}

function stringifyQWebValue(value: any): string {
  if (value === null || value === undefined || value === false) return '';
  if (typeof value === 'object') {
    if (typeof (value as any).value !== 'undefined' && typeof (value as any).raw_value !== 'undefined') {
      return String((value as any).value ?? '');
    }
    if (Array.isArray(value)) return value.map((item) => stringifyQWebValue(item)).join(', ');
    return String(value);
  }
  return String(value);
}

const VOID_TAGS = new Set(['img', 'input', 'br', 'hr', 'meta', 'link', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr']);

const ACTION_TYPES = ['object', 'action', 'open', 'delete', 'url', 'set_cover', 'archive', 'unarchive'];

const STRIP_ATTRS = new Set([
  't-if', 't-elif', 't-else', 't-foreach', 't-as', 't-key', 't-set', 't-value', 't-esc', 't-out', 't-raw',
  't-name', 't-call', 't-call-context', 't-translation', 't-options', 't-options-widget',
  'invisible', 'column_invisible', 'attrs', 'states', 'modifiers'
]);

function interpolateAttr(template: string, env: Record<string, any>): string {
  return String(template).replace(/\{\{([\s\S]*?)\}\}|#\{([\s\S]*?)\}/g, (_match, mustacheExpr, sharpExpr) => {
    const expr = mustacheExpr !== undefined ? mustacheExpr : sharpExpr;
    return stringifyQWebValue(evalQWebExpr(expr, env, ''));
  });
}

function normalizeClassValue(value: any): string {
  if (value === null || value === undefined || value === false) return '';
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(normalizeClassValue).filter(Boolean).join(' ');
  if (typeof value === 'object') {
    return Object.entries(value)
      .filter(([, enabled]) => Expression.isTruthy(enabled))
      .map(([key]) => key)
      .join(' ');
  }
  return '';
}

function computeDynamicAttributes(node: any, env: Record<string, any>): Record<string, any> {
  const attrs = node.attrs || {};
  const result: Record<string, any> = {};

  for (const [key, rawValue] of Object.entries(attrs)) {
    if (key === 't-att') {
      const mapping = evalQWebExpr(String(rawValue), env, undefined);
      if (mapping && typeof mapping === 'object') {
        for (const [attrName, attrValue] of Object.entries(mapping)) {
          if (attrName === 'class') {
            result.class = normalizeClassValue(attrValue);
          } else if (attrValue !== undefined && attrValue !== null && attrValue !== false) {
            result[attrName] = attrValue;
          }
        }
      }
      continue;
    }
    if (key.startsWith('t-attf-')) {
      const attrName = key.slice('t-attf-'.length);
      const value = interpolateAttr(String(rawValue), env);
      if (attrName === 'class') {
        const existing = result.class ? `${result.class} ` : '';
        result.class = existing + value;
      } else {
        result[attrName] = value;
      }
      continue;
    }
    if (key.startsWith('t-att-')) {
      const attrName = key.slice('t-att-'.length);
      const evaluated = evalQWebExpr(String(rawValue), env, undefined);
      if (attrName === 'class') {
        const normalized = normalizeClassValue(evaluated);
        const existing = result.class ? `${result.class} ` : '';
        result.class = existing + normalized;
      } else if (attrName === 'style' && evaluated && typeof evaluated === 'object') {
        result.style = Object.entries(evaluated)
          .filter(([, val]) => val !== null && val !== undefined && val !== false)
          .map(([prop, val]) => `${prop}: ${val}`)
          .join('; ');
      } else if (evaluated !== undefined && evaluated !== null && evaluated !== false) {
        result[attrName] = evaluated === true ? '' : evaluated;
      }
    }
  }
  return result;
}

function baseHtmlAttributes(node: any, env: Record<string, any>, extraStrip: string[] = []): Record<string, any> {
  const attrs = node.attrs || {};
  const props: Record<string, any> = {};
  const dynamic = computeDynamicAttributes(node, env);

  for (const [key, rawValue] of Object.entries(attrs)) {
    if (key.startsWith('t-') || STRIP_ATTRS.has(key) || isModifierActionAttr(key, extraStrip)) continue;
    if (key === 'class') {
      props.class = String(rawValue);
    } else if (key === 'style') {
      props.style = String(rawValue);
    } else if (key === 'disabled') {
      props.disabled = String(rawValue) === '1' || String(rawValue) === 'true' || String(rawValue) === 'True' || String(rawValue) === 'disabled';
    } else if (key === 'checked' || key === 'selected' || key === 'multiple' || key === 'readonly') {
      props[key] = String(rawValue) === '1' || String(rawValue) === 'true' || String(rawValue) === 'True' || rawValue === '';
    } else if (key === 'required') {
      props.required = String(rawValue) === '1' || String(rawValue) === 'true' || String(rawValue) === 'True';
    } else if (key === 'for') {
      props.for = String(rawValue);
    } else if (key === 'tabindex') {
      props.tabindex = String(rawValue);
    } else if (key === 'colspan' || key === 'rowspan') {
      props[key] = String(rawValue);
    } else {
      props[key] = rawValue;
    }
  }

  for (const [key, value] of Object.entries(dynamic)) {
    if (key === 'class' && props.class) {
      props.class = `${props.class} ${value}`.trim();
    } else if (key === 'style' && props.style && value) {
      props.style = `${props.style}; ${value}`;
    } else {
      props[key] = value;
    }
  }

  return props;
}

function isModifierActionAttr(key: string, extraStrip: string[]): boolean {
  return extraStrip.includes(key);
}

/** Build Vue VNode props from an arch node, resolving `t-att-*` / `t-attf-*`. */
export function buildHtmlAttributes(node: any, env: Record<string, any>, extraStrip: string[] = []): Record<string, any> {
  return baseHtmlAttributes(node, env, extraStrip);
}

function evaluateActionContext(node: any, env: Record<string, any>, record: any): Record<string, any> {
  const rawContext = node.attrs?.context;
  if (!rawContext) return {};
  try {
    const evaluated = evalQWebExpr(String(rawContext), env, undefined);
    if (evaluated && typeof evaluated === 'object' && !Array.isArray(evaluated)) {
      return evaluated;
    }
  } catch (_error) {
    // ignore
  }
  try {
    return Context.merge([String(rawContext)], { ...env, record });
  } catch (_error) {
    return {};
  }
}

function runAction(node: any, env: Record<string, any>, ctx: QWebRenderContext): any {
  const attrs = node.attrs || {};
  const actionType = attrs.type || 'object';
  const name = attrs.name;
  if (!name) return null;
  const context = evaluateActionContext(node, env, ctx.record);
  const record = ctx.record;
  const params: Record<string, any> = {
    resModel: record?.modelName || ctx.model,
    resId: record?.id ?? undefined,
    name,
    type: actionType === 'special' ? 'object' : actionType,
    context,
    args: attrs.args,
    special: attrs.special === '1' || attrs.special === 'true' || actionType === 'special'
  };
  if (typeof ctx.onAction === 'function') {
    return ctx.onAction(params);
  }
  const manager = ctx.actionManager;
  if (manager) {
    if ((actionType === 'action' || actionType === 'object') && typeof manager.doActionButton === 'function') {
      return Promise.resolve(manager.doActionButton(params)).catch((error: any) => {
        if (typeof manager.onError === 'function') manager.onError(error);
        console.warn('QWeb action failed:', error?.message || error);
      });
    }
    if (actionType === 'action' && typeof manager.loadAction === 'function' && typeof manager.doAction === 'function') {
      return Promise.resolve(manager.loadAction(name, context))
        .then((action: any) => (action ? manager.doAction(action) : null))
        .catch((error: any) => console.warn('QWeb action failed:', error?.message || error));
    }
  }
  return null;
}

interface RenderScopeOptions {
  rootTemplateClass?: string;
}

function renderChildren(nodes: any[] | undefined, env: Record<string, any>, ctx: QWebRenderContext, options: RenderScopeOptions = {}): any[] {
  if (!Array.isArray(nodes) || nodes.length === 0) return [];
  const scope = Object.create(env);
  const rendered: any[] = [];
  let chain: { taken: boolean } | null = null;

  const pushValue = (value: any) => {
    if (value === null || value === undefined || value === false) return;
    if (Array.isArray(value)) {
      value.forEach(pushValue);
      return;
    }
    if (typeof value === 'string' && value.trim() === '') return;
    rendered.push(value);
  };

  for (const node of nodes) {
    if (!node) continue;

    if (node.type === 'text' && typeof node.text === 'string') {
      chain = null;
      const text = node.text;
      if (text.trim() !== '') pushValue(text);
      continue;
    }

    if (typeof node !== 'object' || !node.tag) continue;
    const attrs = node.attrs || {};

    if (attrs['t-set'] !== undefined) {
      chain = null;
      const setName = String(attrs['t-set']);
      if (attrs['t-value'] !== undefined) {
        scope[setName] = evalQWebExpr(String(attrs['t-value']), scope, undefined);
      } else {
        const collected: string[] = [];
        const collectText = (child: any) => {
          if (!child) return;
          if (typeof child === 'string') {
            collected.push(child);
          } else if (child.type === 'text') {
            collected.push(child.text || '');
          } else if (Array.isArray(child.children)) {
            child.children.forEach(collectText);
          }
        };
        collectText(node);
        scope[setName] = collected.join('').trim();
      }
      continue;
    }

    if (attrs['t-if'] !== undefined) {
      const condition = evalQWebTruthy(String(attrs['t-if']), scope);
      chain = { taken: condition };
      if (!condition) continue;
    } else if (attrs['t-elif'] !== undefined) {
      if (!chain || chain.taken) continue;
      const condition = evalQWebTruthy(String(attrs['t-elif']), scope);
      if (!condition) continue;
      chain.taken = true;
    } else if (attrs['t-else'] !== undefined) {
      if (!chain || chain.taken) continue;
      chain.taken = true;
    } else {
      chain = null;
    }

    if (attrs['t-foreach'] !== undefined) {
      const iterableExpr = String(attrs['t-foreach']);
      const asName = String(attrs['t-as'] || 'item');
      const iterable = evalQWebExpr(iterableExpr, scope, undefined);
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
      const total = entries.length;
      entries.forEach(([item, value], index) => {
        const loopScope = Object.create(scope);
        loopScope[asName] = item;
        loopScope[`${asName}_index`] = index;
        loopScope[`${asName}_first`] = index === 0;
        loopScope[`${asName}_last`] = index === total - 1;
        loopScope[`${asName}_size`] = total;
        loopScope[`${asName}_value`] = value;
        loopScope[`${asName}_parity`] = index % 2 === 0 ? 'even' : 'odd';
        pushValue(renderNode(node, loopScope, ctx, options, true));
      });
      continue;
    }

    pushValue(renderNode(node, scope, ctx, options, true));
  }

  return rendered;
}

function renderNode(
  node: any,
  env: Record<string, any>,
  ctx: QWebRenderContext,
  options: RenderScopeOptions = {},
  directivesHandled = false
): any {
  if (!node) return null;

  if (node.type === 'text' && typeof node.text === 'string') {
    return node.text.trim() === '' ? null : node.text;
  }

  const attrs = node.attrs || {};

  if (!directivesHandled) {
    if (attrs['t-set'] !== undefined) {
      return null;
    }
    if (attrs['t-if'] !== undefined && !evalQWebTruthy(String(attrs['t-if']), env)) {
      return null;
    }
    if (attrs['t-foreach'] !== undefined) {
      return renderChildren([node], env, ctx, options);
    }
    if (attrs['invisible'] !== undefined && evalModifierFlag(String(attrs['invisible']), env)) {
      return null;
    }
    if (attrs['t-else'] !== undefined || attrs['t-elif'] !== undefined) {
      return null;
    }
  }

  if (attrs['invisible'] !== undefined && evalModifierFlag(String(attrs['invisible']), env)) {
    return null;
  }

  if (attrs['t-call'] !== undefined) {
    const templateName = String(attrs['t-call']).trim();
    const template = ctx.templates?.[templateName];
    if (template) {
      const callScope = Object.create(env);
      if (attrs['t-call-context'] !== undefined) {
        const extraContext = evalQWebExpr(String(attrs['t-call-context']), env, null);
        if (extraContext && typeof extraContext === 'object') {
          for (const [key, value] of Object.entries(extraContext)) {
            callScope[key] = value;
          }
          if ((extraContext as any).record) callScope.record = (extraContext as any).record;
        }
      }
      return renderChildren(template.children || [], callScope, ctx, options);
    }
  }

  const tag = String(node.tag || '').toLowerCase();

  if (tag === 't') {
    if (attrs['t-out'] !== undefined || attrs['t-esc'] !== undefined || attrs['t-raw'] !== undefined) {
      const expr = attrs['t-out'] ?? attrs['t-esc'] ?? attrs['t-raw'];
      const value = evalQWebExpr(String(expr), env, '');
      return stringifyQWebValue(value);
    }
    if (attrs['t-foreach'] !== undefined) {
      return renderChildren(node.children || [], env, ctx, options);
    }
    return renderChildren(node.children || [], env, ctx, options);
  }

  if (tag === 'field') {
    return renderField(node, env, ctx);
  }

  if (tag === 'button' || tag === 'a') {
    return renderButtonOrLink(node, env, ctx, tag);
  }

  let outputTag = tag;
  if (tag === 'main') outputTag = 'div';

  const props = baseHtmlAttributes(node, env);
  if (tag === 'main') {
    props.class = `${props.class || ''} o_record_main`.trim();
  }

  const hasValueDirective = attrs['t-out'] !== undefined || attrs['t-esc'] !== undefined || attrs['t-raw'] !== undefined;
  if (VOID_TAGS.has(outputTag)) {
    return h(outputTag, props);
  }
  if (hasValueDirective) {
    const expr = attrs['t-out'] ?? attrs['t-esc'] ?? attrs['t-raw'];
    return h(outputTag, props, stringifyQWebValue(evalQWebExpr(String(expr), env, '')));
  }
  const children = renderChildren(node.children || [], env, ctx, options);
  return h(outputTag, props, children.length > 0 ? children : undefined);
}

function renderButtonOrLink(node: any, env: Record<string, any>, ctx: QWebRenderContext, tag: 'button' | 'a'): any {
  const attrs = node.attrs || {};
  const actionType = attrs.type || '';
  const isAction = ACTION_TYPES.includes(actionType) && (!!attrs.name || actionType === 'url');
  const extraStrip = isAction ? ['name', 'type', 'context', 'args', 'confirm', 'special', 'debounce'] : [];
  const props = baseHtmlAttributes(node, env, extraStrip);

  if (tag === 'button') {
    props.type = props.type || 'button';
    if (props.disabled === false) delete props.disabled;
  }

  if (tag === 'a' && isAction) {
    if (!props.href) props.href = '#';
  }

  const disabled = props.disabled === true || props.disabled === '' || props.disabled === 'disabled';

  if (isAction || tag === 'button') {
    props.onClick = (event: any) => {
      if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
      if (disabled) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        return;
      }
      if (isAction) {
        if (tag === 'a' && event && typeof event.preventDefault === 'function') event.preventDefault();
        runAction(node, env, ctx);
      }
    };
  } else if (tag === 'a') {
    props.onClick = (event: any) => {
      if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
    };
  }

  const children = renderChildren(node.children || [], env, ctx);
  return h(tag, props, children.length > 0 ? children : undefined);
}

function renderField(node: any, env: Record<string, any>, ctx: QWebRenderContext): any {
  const attrs = node.attrs || {};
  const name = attrs.name;
  if (!name) return null;
  const meta = ctx.fields?.[name] || {};
  const formattedRef = env.record?.[name];
  const rawText = formattedRef?.value ?? formatFieldValue(env[name], meta);

  const explicitWidget = attrs.widget ? String(attrs.widget) : '';
  const defaultWidget = meta.type === 'many2many' && ctx.viewType === 'card' ? 'many2many_tags' : (meta.type || 'char');
  const requestedWidget = explicitWidget || defaultWidget;
  const useWidget = explicitWidget
    ? componentRegistry.has(requestedWidget) || (!ctx.viewType || ctx.viewType !== 'card' ? componentRegistry.has(defaultWidget) : false)
    : (ctx.viewType !== 'card' && componentRegistry.has(defaultWidget));

  const props = baseHtmlAttributes(node, env, ['name', 'widget', 'options', 'relation', 'string', 'nolabel', 'placeholder', 'field_id', 'readonly', 'required']);
  if (!props.class && attrs.class) props.class = attrs.class;
  if (attrs.placeholder) props.placeholder = attrs.placeholder;

  if (useWidget) {
    const widgetName = explicitWidget && componentRegistry.has(explicitWidget)
      ? explicitWidget
      : (componentRegistry.has(defaultWidget) ? defaultWidget : (componentRegistry.has(requestedWidget) ? requestedWidget : ''));
    if (widgetName) {
      const options = parseFieldOptions(attrs.options, env);
      const widgetComp = componentRegistry.get(widgetName);
      const widgetProps: Record<string, any> = {
        record: ctx.record,
        name,
        readonly: true,
        options,
        relation: attrs.relation || meta.relation || '',
        selection: meta.selection || [],
        placeholder: attrs.placeholder || '',
        string: attrs.string || meta.string || '',
        alt: attrs.alt || '',
        class: props.class || '',
        style: props.style || undefined
      };
      if (attrs.id) widgetProps.id = attrs.id;
      return h(widgetComp, widgetProps);
    }
  }

  if (props.class) props.class = props.class;
  return h('span', props, rawText);
}

/** Render a template node (usually `<t t-name="card">`) with the supplied env. */
export function renderQWebTemplate(node: any, env: Record<string, any>, ctx: QWebRenderContext = {}): any[] {
  if (!node) return [];
  if (node.tag === 't' && !node.attrs?.['t-if'] && !node.attrs?.['t-foreach']) {
    return renderChildren(node.children || [], env, ctx);
  }
  return renderChildren([node], env, ctx);
}

/** Render an arbitrary list of compiled arch/QWeb nodes. */
export function renderQWebNodes(nodes: any[], env: Record<string, any>, ctx: QWebRenderContext = {}): any[] {
  return renderChildren(nodes, env, ctx);
}

/** Render a single compiled arch/QWeb node. */
export function renderQWebNode(node: any, env: Record<string, any>, ctx: QWebRenderContext = {}): any {
  if (!node) return null;
  if (node.type === 'text') return node.text;
  if (node.tag === 't') {
    const rendered = renderChildren([node], env, ctx);
    return rendered;
  }
  return renderNode(node, env, ctx, {}, false);
}

export function collectFieldNames(arch: any): string[] {
  const names = new Set<string>();
  const visit = (node: any) => {
    if (!node || typeof node !== 'object' || node.type === 'text') return;
    if (node.tag === 'field' && node.attrs?.name) names.add(String(node.attrs.name));
    if (Array.isArray(node.children)) node.children.forEach(visit);
  };
  visit(arch);
  return Array.from(names);
}
