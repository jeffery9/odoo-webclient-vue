import { defineComponent, h, ref, watch, PropType, onMounted, computed, getCurrentInstance } from 'vue';
import { 
  ElSelect, 
  ElOption, 
  ElInput, 
  ElCheckbox, 
  ElPopover, 
  ElTabs, 
  ElTabPane,
  ElTag
} from 'element-plus';
import { Domain, Expression } from '@odoo/sdk';

export type GroupOperator = '&' | '|' | '!';

export interface DomainGroupNode {
  id: string;
  type: 'group';
  operator: GroupOperator;
  children: (DomainGroupNode | DomainLeafNode)[];
}

export interface DomainLeafNode {
  id: string;
  type: 'leaf';
  field: string;
  operator: string;
  valueExpression: string;
  isValid?: boolean;
}

export type DomainEditorNode = DomainGroupNode | DomainLeafNode;

export const OdooDomainEditor = defineComponent({
  name: 'OdooDomainEditor',
  props: {
    modelValue: {
      type: [String, Array] as PropType<string | any[]>,
      required: true,
      default: '[]'
    },
    modelName: {
      type: String,
      required: true
    },
    parentModelName: {
      type: String,
      required: false
    },
    activeClient: {
      type: Object as PropType<any>,
      required: true
    },
    activeContext: {
      type: Object as PropType<Record<string, any>>,
      required: false,
      default: () => ({})
    }
  },
  emits: ['update:modelValue', 'validationChange'],
  setup(props, { emit }) {
    const rootNode = ref<DomainGroupNode>({
      id: 'root',
      type: 'group',
      operator: '&',
      children: []
    });

    const modelFields = ref<any[]>([]);
    const parentFields = ref<any[]>([]);

    const uuid = () => Math.random().toString(36).substring(2, 11);

    // LHS fields metadata load
    const loadMetadata = async () => {
      if (props.activeClient && typeof props.activeClient.call === 'function') {
        try {
          const fieldsObj = await props.activeClient.call(props.modelName, 'fields_get', [], {});
          modelFields.value = Object.entries(fieldsObj || {}).map(([name, meta]: [string, any]) => ({
            name,
            string: meta.string || name,
            type: meta.type || 'char'
          }));

          if (props.parentModelName) {
            const parentFieldsObj = await props.activeClient.call(props.parentModelName, 'fields_get', [], {});
            parentFields.value = Object.entries(parentFieldsObj || {}).map(([name, meta]: [string, any]) => ({
              name,
              string: meta.string || name,
              type: meta.type || 'char'
            }));
          }
        } catch (e) {
          console.error('Failed to load fields metadata inside OdooDomainEditor:', e);
        }
      }
    };

    // Parse Odoo Prefix Domain ──► Client AST Tree
    const importDomainNode = (node: any): DomainEditorNode => {
      if (Array.isArray(node)) {
        const val = node[2];
        let valueExpression = '';
        if (typeof val === 'string') {
          valueExpression = `'${val}'`;
        } else if (val === null) {
          valueExpression = 'None';
        } else if (val === true) {
          valueExpression = 'True';
        } else if (val === false) {
          valueExpression = 'False';
        } else {
          valueExpression = JSON.stringify(val);
        }

        return {
          id: uuid(),
          type: 'leaf',
          field: node[0],
          operator: node[1],
          valueExpression,
          isValid: true
        };
      }

      return {
        id: uuid(),
        type: 'group',
        operator: node.operator || '&',
        children: (node.operands || []).map((op: any) => importDomainNode(op))
      };
    };

    // Client AST Tree ──► Odoo Prefix Domain
    const exportDomainNode = (node: DomainEditorNode): any => {
      if (node.type === 'leaf') {
        let val: any = node.valueExpression;
        const trimmed = val.trim();
        if ((trimmed.startsWith("'") && trimmed.endsWith("'")) || (trimmed.startsWith('"') && trimmed.endsWith('"'))) {
          val = trimmed.slice(1, -1);
        } else if (trimmed === 'True') {
          val = true;
        } else if (trimmed === 'False') {
          val = false;
        } else if (trimmed === 'None') {
          val = null;
        } else if (!isNaN(Number(trimmed)) && trimmed !== '') {
          val = Number(trimmed);
        } else {
          val = trimmed;
        }
        return [node.field, node.operator, val];
      }

      return {
        operator: node.operator,
        operands: node.children.map((child) => exportDomainNode(child))
      };
    };

    const loadValue = () => {
      try {
        let rawArr: any[] = [];
        if (typeof props.modelValue === 'string') {
          // Normalize pythonic single quotes to double quotes safely
          const conformed = props.modelValue
            .replace(/'/g, '"')
            .replace(/\(/g, '[')
            .replace(/\)/g, ']');
          rawArr = JSON.parse(conformed || '[]');
        } else if (Array.isArray(props.modelValue)) {
          rawArr = props.modelValue;
        }

        const sdkNode = Domain.parse(rawArr);
        const imported = importDomainNode(sdkNode);
        if (imported.type === 'group') {
          rootNode.value = imported;
        } else {
          rootNode.value = {
            id: 'root',
            type: 'group',
            operator: '&',
            children: [imported]
          };
        }
      } catch (err) {
        console.error('Failed to parse incoming domain string inside OdooDomainEditor:', err);
      }
    };

    loadMetadata();
    loadValue();

    if (getCurrentInstance()) {
      onMounted(async () => {
        await loadMetadata();
        loadValue();
      });
    }

    watch(() => props.modelValue, () => {
      loadValue();
    });

    const triggerUpdate = () => {
      let overallValid = true;

      const validateNode = (node: DomainEditorNode) => {
        if (node.type === 'leaf') {
          try {
            if (node.valueExpression) {
              Expression.parse(node.valueExpression);
            }
            node.isValid = true;
          } catch (e) {
            node.isValid = false;
            overallValid = false;
          }
        } else {
          node.children.forEach(validateNode);
        }
      };

      validateNode(rootNode.value);
      emit('validationChange', overallValid);

      if (overallValid) {
        const exportedAST = exportDomainNode(rootNode.value);
        const prefixArray = Domain.toRPC(exportedAST);
        emit('update:modelValue', JSON.stringify(prefixArray));
      }
    };

    // Node Interactive Operations
    const addLeaf = (group: DomainGroupNode) => {
      const firstField = modelFields.value[0]?.name || 'name';
      group.children.push({
        id: uuid(),
        type: 'leaf',
        field: firstField,
        operator: '=',
        valueExpression: "''",
        isValid: true
      });
      triggerUpdate();
    };

    const addSubGroup = (group: DomainGroupNode) => {
      const firstField = modelFields.value[0]?.name || 'name';
      group.children.push({
        id: uuid(),
        type: 'group',
        operator: '&',
        children: [{
          id: uuid(),
          type: 'leaf',
          field: firstField,
          operator: '=',
          valueExpression: "''",
          isValid: true
        }]
      });
      triggerUpdate();
    };

    const removeNode = (parentId: string, nodeId: string) => {
      const findAndRemove = (parent: DomainGroupNode): boolean => {
        const idx = parent.children.findIndex(c => c.id === nodeId);
        if (idx !== -1) {
          parent.children.splice(idx, 1);
          return true;
        }
        for (const child of parent.children) {
          if (child.type === 'group') {
            if (findAndRemove(child)) return true;
          }
        }
        return false;
      };

      if (nodeId === 'root') return;
      findAndRemove(rootNode.value);
      triggerUpdate();
    };

    // Popover RHS Formula Builder Renderers
    const renderRHSBuilderPopover = (leaf: DomainLeafNode) => {
      return h(ElPopover, {
        trigger: 'click',
        placement: 'bottom-start',
        width: 320,
        popperStyle: 'box-shadow: 0 4px 12px rgba(0,0,0,0.1); border-radius: 8px; padding: 12px;'
      }, {
        reference: () => h('button', {
          class: 'h-8 px-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 hover:border-slate-400 text-slate-600 rounded-md cursor-pointer transition-colors flex items-center justify-center'
        }, [
          h('i', { class: 'fa fa-calculator', style: 'font-size: 11px;' })
        ]),
        default: () => h(ElTabs, {
          style: '--el-color-primary: #714B67; font-size: 12px;'
        }, {
          default: () => [
            // Tab 1: Constants
            h(ElTabPane, { label: '💾 常数' }, {
              default: () => h('div', { class: 'p-2 flex flex-wrap gap-2' }, [
                h('button', {
                  class: 'text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200 px-2 py-1 rounded cursor-pointer',
                  onClick: () => { leaf.valueExpression = "'draft'"; triggerUpdate(); }
                }, '草稿 (\'draft\')'),
                h('button', {
                  class: 'text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200 px-2 py-1 rounded cursor-pointer',
                  onClick: () => { leaf.valueExpression = 'True'; triggerUpdate(); }
                }, '真 (True)'),
                h('button', {
                  class: 'text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200 px-2 py-1 rounded cursor-pointer',
                  onClick: () => { leaf.valueExpression = 'False'; triggerUpdate(); }
                }, '假 (False)'),
                h('button', {
                  class: 'text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200 px-2 py-1 rounded cursor-pointer',
                  onClick: () => { leaf.valueExpression = 'None'; triggerUpdate(); }
                }, '空 (None)'),
                h('button', {
                  class: 'text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200 px-2 py-1 rounded cursor-pointer',
                  onClick: () => { leaf.valueExpression = '[]'; triggerUpdate(); }
                }, '空列表 ([])')
              ])
            }),
            // Tab 2: Session Props
            h(ElTabPane, { label: '👤 会话' }, {
              default: () => h('div', { class: 'p-2 flex flex-col gap-1.5' }, [
                h('button', {
                  class: 'text-xs text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 p-1.5 rounded cursor-pointer flex justify-between items-center',
                  onClick: () => { leaf.valueExpression = 'uid'; triggerUpdate(); }
                }, [
                  h('span', { class: 'font-semibold' }, '当前用户 ID'),
                  h('code', { class: 'text-[10px] text-slate-400 bg-slate-100 px-1 rounded' }, 'uid')
                ]),
                h('button', {
                  class: 'text-xs text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 p-1.5 rounded cursor-pointer flex justify-between items-center',
                  onClick: () => { leaf.valueExpression = 'current_company_id'; triggerUpdate(); }
                }, [
                  h('span', { class: 'font-semibold' }, '当前公司 ID'),
                  h('code', { class: 'text-[10px] text-slate-400 bg-slate-100 px-1 rounded' }, 'current_company_id')
                ]),
                h('button', {
                  class: 'text-xs text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 p-1.5 rounded cursor-pointer flex justify-between items-center',
                  onClick: () => { leaf.valueExpression = 'allowed_company_ids'; triggerUpdate(); }
                }, [
                  h('span', { class: 'font-semibold' }, '当前可访问公司'),
                  h('code', { class: 'text-[10px] text-slate-400 bg-slate-100 px-1 rounded' }, 'allowed_company_ids')
                ])
              ])
            }),
            // Tab 3: Parent references
            h(ElTabPane, { label: '📁 父表' }, {
              default: () => {
                if (parentFields.value.length === 0) {
                  return h('div', { class: 'p-4 text-center text-xs text-slate-400' }, '无父级卡片字段提示。');
                }
                return h('div', { class: 'p-2 flex flex-col gap-1 max-h-[160px] overflow-y-auto' }, 
                  parentFields.value.map(pf => h('button', {
                    key: pf.name,
                    class: 'text-xs text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 p-1.5 rounded cursor-pointer flex justify-between items-center',
                    onClick: () => { leaf.valueExpression = `parent.${pf.name}`; triggerUpdate(); }
                  }, [
                    h('span', { class: 'font-semibold' }, pf.string),
                    h('code', { class: 'text-[10px] text-slate-400 bg-slate-100 px-1 rounded' }, `parent.${pf.name}`)
                  ]))
                );
              }
            }),
            // Tab 4: Date offset formulas
            h(ElTabPane, { label: '📅 日期' }, {
              default: () => h('div', { class: 'p-2 flex flex-col gap-1.5' }, [
                h('button', {
                  class: 'text-xs text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 p-1.5 rounded cursor-pointer flex justify-between items-center',
                  onClick: () => { leaf.valueExpression = 'datetime.date.today()'; triggerUpdate(); }
                }, [
                  h('span', { class: 'font-semibold' }, '今天'),
                  h('code', { class: 'text-[10px] text-slate-400 bg-slate-100 px-1 rounded' }, 'today()')
                ]),
                h('button', {
                  class: 'text-xs text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 p-1.5 rounded cursor-pointer flex justify-between items-center',
                  onClick: () => { leaf.valueExpression = 'datetime.date.today() - timedelta(days=30)'; triggerUpdate(); }
                }, [
                  h('span', { class: 'font-semibold' }, '30天前'),
                  h('code', { class: 'text-[10px] text-slate-400 bg-slate-100 px-1 rounded' }, 'today() - 30d')
                ]),
                h('button', {
                  class: 'text-xs text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 p-1.5 rounded cursor-pointer flex justify-between items-center',
                  onClick: () => { leaf.valueExpression = 'datetime.date.today() + timedelta(days=7)'; triggerUpdate(); }
                }, [
                  h('span', { class: 'font-semibold' }, '7天后'),
                  h('code', { class: 'text-[10px] text-slate-400 bg-slate-100 px-1 rounded' }, 'today() + 7d')
                ])
              ])
            })
          ]
        })
      });
    };

    // Recursive Nodes Renderers
    const renderLeafRow = (parent: DomainGroupNode, leaf: DomainLeafNode) => {
      const borderClass = leaf.isValid === false ? 'border-red-400 bg-red-50/10' : 'border-slate-200 hover:border-slate-300 bg-white';
      return h('div', {
        key: leaf.id,
        class: `o_domain_leaf_row flex items-center justify-between gap-4 p-2.5 rounded-lg border transition-all ${borderClass}`
      }, [
        h('div', { class: 'flex items-center gap-3 flex-1 min-w-0' }, [
          // Left: Field Selector
          h(ElSelect, {
            modelValue: leaf.field,
            'onUpdate:modelValue': (val: string) => { leaf.field = val; triggerUpdate(); },
            size: 'small',
            style: 'width: 130px; shrink: 0;'
          }, {
            default: () => modelFields.value.map(f => h(ElOption, {
              key: f.name,
              value: f.name,
              label: `${f.string} (${f.name})`
            }))
          }),

          // Middle: Operator Selector
          h(ElSelect, {
            modelValue: leaf.operator,
            'onUpdate:modelValue': (val: string) => { leaf.operator = val; triggerUpdate(); },
            size: 'small',
            style: 'width: 100px; shrink: 0;'
          }, {
            default: () => [
              h(ElOption, { value: '=', label: '等于 (=)' }),
              h(ElOption, { value: '!=', label: '不等于 (!=)' }),
              h(ElOption, { value: '>', label: '大于 (>)' }),
              h(ElOption, { value: '<', label: '小于 (<)' }),
              h(ElOption, { value: 'like', label: '包含 (like)' }),
              h(ElOption, { value: 'ilike', label: '忽略大小写 (ilike)' }),
              h(ElOption, { value: 'in', label: '属于 (in)' }),
              h(ElOption, { value: 'not in', label: '不属于 (not in)' })
            ]
          }),

          // Right: Value expression Input
          h('div', { class: 'flex items-center gap-1.5 flex-1 min-w-[140px]' }, [
            h(ElInput, {
              modelValue: leaf.valueExpression,
              'onUpdate:modelValue': (val: string) => { leaf.valueExpression = val; triggerUpdate(); },
              placeholder: '输入常数或Python表达式...',
              size: 'small',
              style: 'flex-1;'
            }),
            renderRHSBuilderPopover(leaf)
          ])
        ]),

        // Actions: Validation & Delete
        h('div', { class: 'flex items-center gap-2' }, [
          leaf.isValid === false ? h(ElTag, {
            type: 'danger',
            size: 'small',
            effect: 'dark',
            class: 'animate-pulse'
          }, { default: () => '⚠️ 表达式错误' }) : null,
          h('button', {
            class: 'text-xs text-slate-400 hover:text-red-500 hover:font-bold p-1 bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 rounded transition-colors cursor-pointer',
            onClick: () => removeNode(parent.id, leaf.id)
          }, [
            h('i', { class: 'fa fa-trash-o' })
          ])
        ])
      ]);
    };

    const renderGroupCard = (group: DomainGroupNode, parentId?: string): any => {
      const isAnd = group.operator === '&';
      const isOr = group.operator === '|';
      const isNot = group.operator === '!';

      const borderClass = isAnd 
        ? 'border-l-4 border-[#714B67]' 
        : isOr 
          ? 'border-l-4 border-[#01A299]' 
          : 'border-l-4 border-red-500';

      const labelText = isAnd 
        ? '并且 (AND - 所有条件需同时满足)' 
        : isOr 
          ? '或者 (OR - 满足任意条件即可)' 
          : '非 (NOT - 排除满足以下条件的记录)';

      const bgLabelClass = isAnd 
        ? 'bg-[#fae8ff] text-[#714B67]' 
        : isOr 
          ? 'bg-teal-50 text-[#01A299]' 
          : 'bg-red-50 text-red-600';

      return h('div', {
        key: group.id,
        class: `o_domain_group_and p-4 bg-slate-50/40 border border-slate-200 rounded-xl flex flex-col gap-3 transition-shadow hover:shadow-sm ${borderClass}`
      }, [
        // Group Header
        h('div', { class: 'flex items-center justify-between pb-2 border-b border-slate-100' }, [
          h('div', { class: 'flex items-center gap-2' }, [
            h('span', { class: 'text-xs font-bold text-slate-700' }, labelText),
            // Connector operator selection dropdown
            h(ElSelect, {
              modelValue: group.operator,
              'onUpdate:modelValue': (val: GroupOperator) => { group.operator = val; triggerUpdate(); },
              size: 'small',
              style: 'width: 70px;'
            }, {
              default: () => [
                h(ElOption, { value: '&', label: 'AND' }),
                h(ElOption, { value: '|', label: 'OR' }),
                h(ElOption, { value: '!', label: 'NOT' })
              ]
            })
          ]),
          // Header Operations
          h('div', { class: 'flex items-center gap-1.5' }, [
            h('button', {
              class: 'text-[11px] text-[#714B67] hover:bg-[#fae8ff]/20 px-2 py-1 rounded cursor-pointer border border-[#714B67]/20 transition-all font-medium',
              onClick: () => addLeaf(group)
            }, '➕ 添加条件'),
            !isNot ? h('button', {
              class: 'text-[11px] text-[#01A299] hover:bg-teal-50/20 px-2 py-1 rounded cursor-pointer border border-teal-200/50 transition-all font-medium',
              onClick: () => addSubGroup(group)
            }, '📁 添加逻辑组') : null,
            parentId ? h('button', {
              class: 'text-[11px] text-slate-400 hover:text-red-500 hover:bg-red-50/50 px-2 py-1 rounded cursor-pointer border border-slate-200 transition-all font-medium',
              onClick: () => removeNode(parentId, group.id)
            }, '移除组') : null
          ])
        ]),

        // Group Children list
        h('div', { class: 'flex flex-col gap-2 pl-2' }, group.children.map(child => {
          return child.type === 'leaf' 
            ? renderLeafRow(group, child) 
            : renderGroupCard(child, group.id);
        })),

        // Empty state placeholder
        group.children.length === 0 ? h('div', {
          class: 'text-center py-6 border border-dashed border-slate-200 rounded-lg text-xs text-slate-400'
        }, '该逻辑组为空，请点击上方“添加条件”按钮。') : null
      ]);
    };

    return () => h('div', { class: 'o_domain_editor flex flex-col gap-4' }, [
      renderGroupCard(rootNode.value)
    ]);
  }
});
