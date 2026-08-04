import { defineComponent, h, inject, ref, onMounted, getCurrentInstance } from 'vue';
import { Modifier } from '@odoo/sdk';
import { componentRegistry } from '../registry.js';
import { ACTION_MANAGER_KEY } from '../di.js';
import { OdooNotebook } from '../components/OdooNotebook.js';
import { resolveFieldWidget } from './index.js';
import { OdooChatter } from '../components/OdooChatter.js';

export const FormRenderer = defineComponent({
  props: {
    arch: { type: Object, required: true },
    record: { type: Object, required: true },
    fields: { type: Object, default: () => ({}) },
    readonly: { type: Boolean, default: false }
  },
  setup(props) {
    const actionManager = inject(ACTION_MANAGER_KEY) as any;
    const isMobile = ref(false);
    const isChatterOpen = ref(false);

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
      return Modifier.evaluate(compiled, props.record as any, {});
    };

    const renderNode = (node: any, isGrid = false, parentReadonly = false): any => {
      if (!node) return null;

      // 1. Evaluate common page-level/element-level modifiers
      const evaluated = getModifiers(node);
      if (evaluated.invisible) {
        return null;
      }
      const isReadonly = parentReadonly || evaluated.readonly;

      if (node.tag === 'header') {
        const children = node.children || [];
        const buttonChildren = children.filter((c: any) => c.tag === 'button' || (c.tag === 'field' && c.attrs?.widget !== 'statusbar' && c.attrs?.name !== 'state'));
        const statusbarChildren = children.filter((c: any) => c.tag === 'field' && (c.attrs?.widget === 'statusbar' || c.attrs?.name === 'state'));

        const btnNodes = buttonChildren.map((c: any) => renderNode(c, false, isReadonly)).flat().filter(Boolean);
        const statusNodes = statusbarChildren.map((c: any) => {
          const name = c.attrs?.name;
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
        const children = (node.children || []).map((c: any) => renderNode(c, false, isReadonly)).flat().filter(Boolean);
        return h('div', {
          class: 'o_form_footer border-t border-slate-100 pt-4 mt-6 flex justify-end gap-3',
          style: 'width: 100%; box-sizing: border-box;'
        }, children);
      }

      if (node.tag === 'button') {
        const stringVal = node.attrs?.string || node.attrs?.name || 'Button';
        const type = node.attrs?.type || 'object';
        const isPrimary = node.attrs?.class?.includes('oe_highlight') || node.attrs?.class?.includes('btn-primary');
        const buttonDisabled = props.readonly || isReadonly || node.attrs?.disabled === '1' || node.attrs?.disabled === 'true';

        return h('button', {
          class: isPrimary ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm',
          disabled: buttonDisabled ? 'disabled' : undefined,
          style: buttonDisabled
            ? 'background: #cbd5e1; color: #94a3b8; border: none; padding: 6px 12px; border-radius: 4px; font-size: 12px; font-weight: 500; cursor: not-allowed;'
            : (isPrimary 
                ? 'background: #714B67; color: white; border: none; padding: 6px 12px; border-radius: 4px; font-size: 12px; font-weight: 500; cursor: pointer; transition: opacity 0.15s;'
                : 'background: white; color: #475569; border: 1px solid #cbd5e1; padding: 6px 12px; border-radius: 4px; font-size: 12px; font-weight: 500; cursor: pointer; transition: background 0.15s;'),
          onClick: buttonDisabled ? undefined : () => {
            const name = node.attrs?.name;
            if (actionManager) {
              actionManager.doAction({
                name: `Execute Button ${name}`,
                type: 'ir.actions.client',
                tag: 'execute_button',
                params: { button_name: name, button_type: type }
              });
            } else {
              alert(`Executing: ${name} (${type})`);
            }
          }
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
        const children = (node.children || []).map((c: any) => renderNode(c, false, isReadonly)).flat().filter(Boolean);
        return h('div', { class: 'o_form_sheet_bg', style: 'padding: 16px; background-color: #f8fafc; border-radius: 8px; width: 100%; box-sizing: border-box;' }, [
          h('div', { class: 'o_form_sheet', style: 'background: white; border: 1px solid #e2e8f0; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); padding: 24px; min-height: 400px; width: 100%; box-sizing: border-box; display: flex; flex-direction: column; gap: 16px;' }, children)
        ]);
      }

      if (node.tag === 'group') {
        const isOuter = node.children?.some((c: any) => c.tag === 'group');
        const children = (node.children || []).map((c: any) => renderNode(c, !isOuter, isReadonly)).flat().filter(Boolean);
        
        // 1. Group title separator
        const titleNode = node.attrs?.string ? h('div', {
          class: 'o_horizontal_separator',
          style: 'grid-column: span 100; font-size: 14px; font-weight: 600; color: #714B67; border-bottom: 1.5px solid #714B67; padding-bottom: 4px; margin-bottom: 12px; margin-top: 8px; width: 100%; text-align: left;'
        }, node.attrs.string) : null;

        // 2. Col/Span dynamic grid columns calculations
        const colVal = Number(node.attrs?.col || 2);
        const repeatingPairs = Math.max(1, Math.floor(colVal / 2));
        const gridStyle = isMobile.value
          ? (isOuter ? 'display: flex; flex-direction: column; gap: 16px; width: 100%;' : 'display: flex; flex-direction: column; gap: 10px; width: 100%; margin-bottom: 16px;')
          : (isOuter ? 'display: flex; gap: 24px; width: 100%; flex-wrap: wrap;' : `display: grid; grid-template-columns: repeat(${repeatingPairs}, minmax(120px, auto) 1fr); gap: 8px 16px; align-items: center; width: 100%; margin-bottom: 16px;`);

        return h('div', {
          class: isOuter ? 'o_group' : 'o_inner_group',
          style: gridStyle
        }, titleNode ? [titleNode, ...children] : children);
      }

      if (node.tag === 'notebook') {
        return h(OdooNotebook, { node, renderNode, record: props.record });
      }

      if (node.tag === 'page') {
        const children = (node.children || []).map((c: any) => renderNode(c, false, isReadonly)).flat().filter(Boolean);
        return h('div', { class: 'o_notebook_page', style: 'width: 100%;' }, children);
      }

      if (node.tag === 'div' && node.attrs?.class?.includes('oe_button_box')) {
        const children = (node.children || []).map((c: any) => {
          if (c.tag === 'button') {
            const labelStr = c.attrs?.string || c.attrs?.name || 'Smart';
            const icon = c.attrs?.icon || 'fa-star';
            const buttonDisabled = props.readonly || isReadonly || c.attrs?.disabled === '1' || c.attrs?.disabled === 'true';
            
            return h('button', {
              key: c.attrs?.name,
              disabled: buttonDisabled ? 'disabled' : undefined,
              class: 'btn btn-outline-secondary o_stat_button',
              style: buttonDisabled
                ? 'display: flex; flex-direction: column; align-items: center; justify-content: center; width: 110px; height: 44px; padding: 4px; border: 1px solid #e2e8f0; background: #cbd5e1; color: #94a3b8; cursor: not-allowed; border-radius: 4px; gap: 2px;'
                : 'display: flex; flex-direction: column; align-items: center; justify-content: center; width: 110px; height: 44px; padding: 4px; border: 1px solid #cbd5e1; background: white; cursor: pointer; transition: all 0.15s; border-radius: 4px; gap: 2px;',
              onClick: buttonDisabled ? undefined : () => {
                const name = c.attrs?.name;
                if (actionManager) {
                  actionManager.doAction({
                    name: `Execute Stat Button ${name}`,
                    type: 'ir.actions.client',
                    tag: 'execute_button',
                    params: { button_name: name, button_type: c.attrs?.type || 'object' }
                  });
                } else {
                  alert(`Executing Stat: ${name}`);
                }
              }
            }, [
              h('i', { class: `fa ${icon}`, style: `font-size: 14px; color: ${buttonDisabled ? '#94a3b8' : '#714B67'};` }),
              h('span', { style: `font-size: 10px; font-weight: 500; color: ${buttonDisabled ? '#94a3b8' : '#64748b'}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;` }, labelStr)
            ]);
          }
          return renderNode(c, false, isReadonly);
        }).flat().filter(Boolean);

        return h('div', {
          class: 'oe_button_box',
          style: 'display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; width: 100%; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; margin-bottom: 16px;'
        }, children);
      }

      if (node.tag === 'div' && node.attrs?.class === 'oe_title') {
        const children = (node.children || []).map((c: any) => renderNode(c, false, isReadonly)).flat().filter(Boolean);
        return h('div', {
          class: 'oe_title',
          style: 'margin-bottom: 24px; display: flex; flex-direction: column; gap: 4px; width: 100%; text-align: left; align-items: flex-start;'
        }, children);
      }

      const HTML_SEMANTIC_TAGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'span', 'p', 'strong', 'em', 'small', 'b', 'i', 'label'];
      if (HTML_SEMANTIC_TAGS.includes(node.tag)) {
        const children = (node.children || []).map((c: any) => renderNode(c, false, isReadonly)).flat().filter(Boolean);
        const cls = node.attrs?.class || '';
        
        let extraStyle = '';
        if (node.tag === 'h1') {
          extraStyle = 'font-size: 28px; font-weight: 700; color: #1e293b; line-height: 1.2; letter-spacing: -0.02em; margin-top: 4px; margin-bottom: 4px;';
        } else if (node.tag === 'h2') {
          extraStyle = 'font-size: 20px; font-weight: 600; color: #334155; margin-top: 4px; margin-bottom: 4px;';
        } else if (node.tag === 'label') {
          extraStyle = 'font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b;';
        }

        return h(node.tag, { class: cls, style: extraStyle }, children.length > 0 ? children : (node.attrs?.string || ''));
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

        // Compile and evaluate standard Odoo modifiers
        const spec = {
          attrs: node.attrs?.attrs,
          readonly: node.attrs?.readonly,
          invisible: node.attrs?.invisible,
          required: node.attrs?.required,
          states: node.attrs?.states
        };
        const compiled = Modifier.compile(spec);
        const ev = Modifier.evaluate(compiled, props.record as any, {});

        // 1. If invisible, omit rendering completely
        if (ev.invisible) {
          return null;
        }

        // 2. Parse options from python dict syntax to JSON object
        let optionsObj: any = {};
        if (node.attrs?.options) {
          try {
            const cleaned = node.attrs.options
              .replace(/'/g, '"')
              .replace(/\bTrue\b/g, 'true')
              .replace(/\bFalse\b/g, 'false');
            optionsObj = JSON.parse(cleaned);
          } catch (e) {
            // fallback
          }
        }

        // 3. Resolve actual widget from componentRegistry
        const widgetName = resolveFieldWidget(name, props.record, node.attrs, 'form');
        const widgetComp = componentRegistry.has(widgetName) ? componentRegistry.get(widgetName) : componentRegistry.get('char');

        const isFieldReadonly = props.readonly || isReadonly || ev.readonly;
        const fieldVnode = h(widgetComp, {
          record: props.record,
          name,
          readonly: isFieldReadonly,
          required: ev.required,
          options: optionsObj,
          relation: node.attrs?.relation,
          selection: props.fields?.[name]?.selection || [],
          subViews: node.children || [],
          class: ev.required ? 'o_required_modifier' : '',
          'data-fieldname': name
        });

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
        const children = (node.children || []).map((c: any) => renderNode(c, false, isReadonly)).flat().filter(Boolean);
        const cls = node.attrs?.class || '';
        return h('div', { class: cls }, children);
      }

      if (node.children) {
        const children = node.children.map((c: any) => renderNode(c, false, isReadonly)).flat().filter(Boolean);
        return h('div', null, children);
      }

      return null;
    };

    return () => {
      const rootChildren = (props.arch?.children || []).map((c: any) => renderNode(c, false, props.readonly)).flat().filter(Boolean);
      return h('div', { class: 'o_form_view', style: 'display: flex; flex-direction: column; width: 100%; box-sizing: border-box; overflow-y: auto; height: 100%;' }, rootChildren);
    };
  }
});
