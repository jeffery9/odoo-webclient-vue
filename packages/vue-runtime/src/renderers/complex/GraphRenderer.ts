import { defineComponent, h, ref, computed, onMounted, onBeforeUnmount, watch, getCurrentInstance } from 'vue';
import * as echarts from 'echarts';

export const GraphRenderer = defineComponent({
  props: {
    arch: { type: Object, required: true },
    records: { type: Array, required: true }
  },
  setup(props: { arch: any, records: any[] }) {
    const activeType = ref<'bar' | 'line' | 'pie'>(props.arch?.attrs?.type || 'bar');
    const canvasRef = ref<HTMLDivElement | null>(null);
    let myChart: echarts.ECharts | null = null;

    const chartOption = computed(() => {
      // Extract group-by and row fields
      const fieldNodes = (props.arch?.children || []).filter((c: any) => c.tag === 'field');
      const rowNode = fieldNodes.find((c: any) => c.attrs?.type === 'row') || fieldNodes[0];
      const rowFieldName = rowNode?.attrs?.name || 'name';

      // Perform dynamic data compilation
      const groups: Record<string, number> = {};
      props.records.forEach((rec: any) => {
        let val = rec.get ? rec.get(rowFieldName) : rec[rowFieldName];
        if (typeof val === 'object' && val !== null) {
          val = val.display_name || val.name || JSON.stringify(val);
        }
        const label = String(val || 'Undefined');
        groups[label] = (groups[label] || 0) + 1;
      });

      const dataEntries = Object.entries(groups);
      const labels = dataEntries.map(e => e[0]);
      const values = dataEntries.map(e => e[1]);

      const colors = ['#714B67', '#01A299', '#EC9A29', '#E85F5C', '#1F7A8C'];

      if (activeType.value === 'pie') {
        return {
          tooltip: {
            trigger: 'item',
            formatter: '{b}: {c} ({d}%)',
            backgroundColor: 'rgba(255, 255, 255, 0.95)',
            borderColor: '#e2e8f0',
            borderWidth: 1,
            textStyle: { color: '#1e293b', fontSize: 12 }
          },
          legend: {
            orient: 'vertical',
            left: '5%',
            top: 'middle',
            icon: 'circle',
            textStyle: { color: '#475569', fontSize: 12 }
          },
          color: colors,
          series: [
            {
              type: 'pie',
              radius: ['45%', '72%'],
              center: ['60%', '50%'],
              avoidLabelOverlap: true,
              itemStyle: {
                borderRadius: 6,
                borderColor: '#ffffff',
                borderWidth: 2
              },
              label: {
                show: true,
                position: 'outside',
                formatter: '{b}: {c}',
                color: '#475569',
                fontSize: 11
              },
              data: dataEntries.map(e => ({ name: e[0], value: e[1] })),
              emphasis: {
                label: {
                  show: true,
                  fontSize: 13,
                  fontWeight: 'bold'
                },
                itemStyle: {
                  shadowBlur: 10,
                  shadowOffsetX: 0,
                  shadowColor: 'rgba(113, 75, 103, 0.2)'
                }
              }
            }
          ]
        };
      }

      if (activeType.value === 'line') {
        return {
          tooltip: {
            trigger: 'axis',
            backgroundColor: 'rgba(255, 255, 255, 0.95)',
            borderColor: '#e2e8f0',
            borderWidth: 1,
            textStyle: { color: '#1e293b' }
          },
          grid: { top: '15%', bottom: '15%', left: '8%', right: '8%', containLabel: true },
          color: ['#714B67'],
          xAxis: {
            type: 'category',
            data: labels,
            boundaryGap: false,
            axisLabel: { color: '#64748b', fontSize: 11 },
            axisLine: { lineStyle: { color: '#cbd5e1' } }
          },
          yAxis: {
            type: 'value',
            axisLabel: { color: '#64748b', fontSize: 11 },
            splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }
          },
          series: [
            {
              data: values,
              type: 'line',
              smooth: true,
              lineStyle: {
                width: 4,
                color: '#714B67'
              },
              symbol: 'circle',
              symbolSize: 8,
              itemStyle: {
                color: '#714B67',
                borderColor: '#ffffff',
                borderWidth: 2
              },
              areaStyle: {
                color: {
                  type: 'linear',
                  x: 0, y: 0, x2: 0, y2: 1,
                  colorStops: [
                    { offset: 0, color: 'rgba(113, 75, 103, 0.35)' },
                    { offset: 1, color: 'rgba(113, 75, 103, 0.02)' }
                  ]
                }
              }
            }
          ]
        };
      }

      // Default: Premium Bar Chart
      return {
        tooltip: {
          trigger: 'axis',
          backgroundColor: 'rgba(255, 255, 255, 0.95)',
          borderColor: '#e2e8f0',
          borderWidth: 1,
          textStyle: { color: '#1e293b' }
        },
        grid: { top: '15%', bottom: '15%', left: '8%', right: '8%', containLabel: true },
        xAxis: {
          type: 'category',
          data: labels,
          axisLabel: { color: '#64748b', fontSize: 11 },
          axisLine: { lineStyle: { color: '#cbd5e1' } }
        },
        yAxis: {
          type: 'value',
          axisLabel: { color: '#64748b', fontSize: 11 },
          splitLine: { lineStyle: { color: '#f1f5f9', type: 'dashed' } }
        },
        series: [
          {
            data: values,
            type: 'bar',
            barWidth: '35%',
            itemStyle: {
              borderRadius: [6, 6, 0, 0],
              color: {
                type: 'linear',
                x: 0, y: 0, x2: 0, y2: 1,
                colorStops: [
                  { offset: 0, color: '#714B67' },
                  { offset: 1, color: 'rgba(113, 75, 103, 0.75)' }
                ]
              }
            }
          }
        ]
      };
    });

    if (getCurrentInstance()) {
      onMounted(() => {
        if (canvasRef.value) {
          myChart = echarts.init(canvasRef.value);
          myChart.setOption(chartOption.value);

          // Reactively update options on change
          watch(chartOption, (newOption) => {
            myChart?.setOption(newOption, true);
          });

          // Register observer for responsive resizing
          const observer = new ResizeObserver(() => {
            myChart?.resize();
          });
          observer.observe(canvasRef.value);
        }
      });

      onBeforeUnmount(() => {
        myChart?.dispose();
      });
    }

    return () => {
      const renderToggleBtn = (type: 'bar' | 'line' | 'pie', label: string) => {
        const isActive = activeType.value === type;
        return h('button', {
          type: 'button',
          onClick: () => { activeType.value = type; },
          style: {
            padding: '6px 16px',
            borderRadius: '6px',
            border: 'none',
            backgroundColor: isActive ? '#714B67' : 'transparent',
            color: isActive ? '#ffffff' : '#64748b',
            cursor: 'pointer',
            fontWeight: '600',
            fontSize: '12px',
            transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
          }
        }, label);
      };

      return h('div', {
        class: 'o_graph_view',
        style: {
          padding: '24px',
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.03), 0 1px 2px rgba(0,0,0,0.02)',
          border: '1px solid #f1f5f9',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px'
        }
      }, [
        h('div', {
          class: 'o_graph_header',
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #f1f5f9',
            paddingBottom: '16px'
          }
        }, [
          h('div', { style: 'display: flex; align-items: center; gap: 8px;' }, [
            h('span', { style: 'font-size: 16px; color: #714B67;' }, '📊'),
            h('h3', { style: 'margin: 0; font-size: 15px; font-weight: 600; color: #1e293b; letter-spacing: -0.01em;' }, props.arch?.attrs?.string || '数据图表分析 (Graph Analysis)')
          ]),
          h('div', {
            class: 'o_graph_buttons',
            style: {
              display: 'flex',
              gap: '2px',
              backgroundColor: '#f1f5f9',
              padding: '2px',
              borderRadius: '8px'
            }
          }, [
            renderToggleBtn('bar', '柱状图'),
            renderToggleBtn('line', '折线图'),
            renderToggleBtn('pie', '饼状图')
          ])
        ]),

        h('div', {
          ref: canvasRef,
          class: 'o_graph_canvas',
          style: {
            width: '100%',
            height: '340px',
            minHeight: '300px'
          }
        })
      ]);
    };
  }
});
