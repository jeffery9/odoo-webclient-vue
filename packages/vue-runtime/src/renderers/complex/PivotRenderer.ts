import { defineComponent, h } from 'vue';

export const PivotRenderer = defineComponent({
  props: {
    arch: { type: Object, required: true },
    records: { type: Array, required: true }
  },
  setup(props: { arch: any, records: any[] }) {
    return () => {
      const fieldNodes = (props.arch?.children || []).filter((c: any) => c.tag === 'field');
      const rowNode = fieldNodes.find((c: any) => c.attrs?.type === 'row') || fieldNodes[0];
      const colNode = fieldNodes.find((c: any) => c.attrs?.type === 'col') || fieldNodes[1];

      const rowFieldName = rowNode?.attrs?.name || 'name';
      const colFieldName = colNode?.attrs?.name;

      const rowLabels = new Set<string>();
      const colLabels = new Set<string>();
      const cellValues: Record<string, number> = {};

      props.records.forEach((rec: any) => {
        let rVal = rec.get ? rec.get(rowFieldName) : rec[rowFieldName];
        if (typeof rVal === 'object' && rVal !== null) {
          rVal = rVal.display_name || rVal.name || JSON.stringify(rVal);
        }
        const rowLabel = String(rVal || 'Undefined');
        rowLabels.add(rowLabel);

        let colLabel = 'Count';
        if (colFieldName) {
          let cVal = rec.get ? rec.get(colFieldName) : rec[colFieldName];
          if (typeof cVal === 'object' && cVal !== null) {
            cVal = cVal.display_name || cVal.name || JSON.stringify(cVal);
          }
          colLabel = String(cVal || 'Undefined');
        }
        colLabels.add(colLabel);

        const key = `${rowLabel}::${colLabel}`;
        cellValues[key] = (cellValues[key] || 0) + 1;
      });

      const rowArray = Array.from(rowLabels);
      const colArray = Array.from(colLabels);

      const colTotals: Record<string, number> = {};
      const rowTotals: Record<string, number> = {};
      let absoluteTotal = 0;

      rowArray.forEach(row => {
        colArray.forEach(col => {
          const val = cellValues[`${row}::${col}`] || 0;
          rowTotals[row] = (rowTotals[row] || 0) + val;
          colTotals[col] = (colTotals[col] || 0) + val;
          absoluteTotal += val;
        });
      });

      return h('div', {
        class: 'o_pivot_view',
        style: {
          padding: '24px',
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.03), 0 1px 2px rgba(0,0,0,0.02)',
          border: '1px solid #f1f5f9',
          overflowX: 'auto'
        }
      }, [
        h('div', {
          class: 'o_pivot_header',
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #f1f5f9',
            paddingBottom: '16px',
            marginBottom: '16px'
          }
        }, [
          h('div', { style: 'display: flex; align-items: center; gap: 8px;' }, [
            h('span', { style: 'font-size: 16px; color: #01A299;' }, '📈'),
            h('h3', { style: 'margin: 0; font-size: 15px; font-weight: 600; color: #1e293b; letter-spacing: -0.01em;' }, props.arch?.attrs?.string || '透视数据分析 (Pivot Analysis)')
          ]),
          h('span', {
            style: 'font-size: 11px; font-weight: 600; background: rgba(1, 162, 153, 0.08); color: #01A299; padding: 4px 10px; borderRadius: 20px;'
          }, `共 ${props.records.length} 条记录`)
        ]),
        h('table', {
          style: {
            width: '100%',
            borderCollapse: 'separate',
            borderSpacing: '0',
            textAlign: 'left',
            fontSize: '13px',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            overflow: 'hidden'
          }
        }, [
          h('thead', null, [
            h('tr', { style: 'background: #f8fafc; border-bottom: 2px solid #e2e8f0;' }, [
              h('th', {
                style: {
                  padding: '14px 16px',
                  fontWeight: '600',
                  color: '#475569',
                  borderBottom: '2px solid #e2e8f0',
                  borderRight: '1px solid #cbd5e1'
                }
              }, rowFieldName.toUpperCase()),
              ...colArray.map(col => h('th', {
                style: {
                  padding: '14px 16px',
                  fontWeight: '600',
                  color: '#475569',
                  borderBottom: '2px solid #e2e8f0',
                  borderRight: '1px solid #e2e8f0',
                  textAlign: 'right'
                }
              }, col)),
              h('th', {
                style: {
                  padding: '14px 16px',
                  fontWeight: '600',
                  color: '#714B67',
                  borderBottom: '2px solid #e2e8f0',
                  backgroundColor: 'rgba(113, 75, 103, 0.04)',
                  textAlign: 'right'
                }
              }, '合计 (Total)')
            ])
          ]),
          h('tbody', null, [
            ...rowArray.map((row, rIdx) => h('tr', {
              class: 'o_pivot_row',
              style: {
                borderBottom: '1px solid #e2e8f0',
                backgroundColor: rIdx % 2 === 0 ? '#ffffff' : '#fdfdfd'
              }
            }, [
              h('td', {
                style: {
                  padding: '12px 16px',
                  fontWeight: '500',
                  color: '#1e293b',
                  borderRight: '1px solid #cbd5e1',
                  borderBottom: '1px solid #f1f5f9',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }
              }, [
                h('span', { style: 'color: #94a3b8; font-size: 11px; cursor: pointer;' }, '⊞'),
                h('span', null, row)
              ]),
              ...colArray.map(col => h('td', {
                style: {
                  padding: '12px 16px',
                  color: '#334155',
                  borderRight: '1px solid #e2e8f0',
                  borderBottom: '1px solid #f1f5f9',
                  textAlign: 'right',
                  fontVariantNumeric: 'tabular-nums'
                }
              }, cellValues[`${row}::${col}`] || '-')),
              h('td', {
                style: {
                  padding: '12px 16px',
                  fontWeight: '600',
                  color: '#714B67',
                  backgroundColor: 'rgba(113, 75, 103, 0.02)',
                  borderBottom: '1px solid #f1f5f9',
                  textAlign: 'right',
                  fontVariantNumeric: 'tabular-nums'
                }
              }, rowTotals[row])
            ])),
            h('tr', {
              style: {
                background: 'rgba(1, 162, 153, 0.04)',
                borderTop: '2px solid #01A299',
                fontWeight: '600'
              }
            }, [
              h('td', {
                style: {
                  padding: '14px 16px',
                  color: '#01A299',
                  borderRight: '1px solid #cbd5e1',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }
              }, [
                h('span', { style: 'font-size: 11px; visibility: hidden;' }, '⊞'),
                h('span', null, '总计 (Total)')
              ]),
              ...colArray.map(col => h('td', {
                style: {
                  padding: '14px 16px',
                  color: '#01A299',
                  borderRight: '1px solid #e2e8f0',
                  textAlign: 'right',
                  fontVariantNumeric: 'tabular-nums'
                }
              }, colTotals[col])),
              h('td', {
                style: {
                  padding: '14px 16px',
                  color: '#714B67',
                  backgroundColor: 'rgba(113, 75, 103, 0.08)',
                  textAlign: 'right',
                  fontVariantNumeric: 'tabular-nums',
                  fontSize: '14px',
                  fontWeight: '700'
                }
              }, absoluteTotal)
            ])
          ])
        ])
      ]);
    };
  }
});
