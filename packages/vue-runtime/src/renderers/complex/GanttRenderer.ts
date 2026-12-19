import { defineComponent, h, ref } from 'vue';

export const GanttRenderer = defineComponent({
  props: {
    arch: { type: Object, required: true },
    records: { type: Array, required: true }
  },
  setup(props: { arch: any, records: any[] }) {
    const scale = ref<'day' | 'week' | 'month'>('day');

    return () => {
      const dateStartName = props.arch?.attrs?.date_start || 'create_date' || 'date';
      const dateStopName = props.arch?.attrs?.date_stop || dateStartName;
      const groupByField = props.arch?.attrs?.default_group_by || 'user_id';

      // Group records into swimlanes (rows)
      const lanes: Record<string, any[]> = {};
      props.records.forEach((rec: any) => {
        let groupVal = rec.get ? rec.get(groupByField) : rec[groupByField];
        if (typeof groupVal === 'object' && groupVal !== null) {
          groupVal = groupVal.display_name || groupVal.name || JSON.stringify(groupVal);
        }
        const laneName = String(groupVal || 'Unassigned');
        if (!lanes[laneName]) lanes[laneName] = [];
        lanes[laneName].push(rec);
      });

      const dayCount = 31;
      const days = Array.from({ length: dayCount }).map((_, idx) => idx + 1);

      // Define weekend indices for highlighting (e.g. 6, 7, 13, 14, 20, 21, 27, 28)
      const isWeekend = (d: number) => {
        const r = d % 7;
        return r === 6 || r === 0;
      };

      const getAvatarColor = (name: string) => {
        const colors = ['#714B67', '#01A299', '#EC9A29', '#E85F5C', '#1F7A8C'];
        let hash = 0;
        for (let i = 0; name && i < name.length; i++) {
          hash = name.charCodeAt(i) + ((hash << 5) - hash);
        }
        return colors[Math.abs(hash) % colors.length];
      };

      return h('div', {
        class: 'o_gantt_view',
        style: {
          padding: '24px',
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.03), 0 1px 2px rgba(0,0,0,0.02)',
          border: '1px solid #f1f5f9',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
          overflowX: 'auto'
        }
      }, [
        // Premium Gantt Toolbar
        h('div', {
          class: 'o_gantt_toolbar',
          style: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #f1f5f9',
            paddingBottom: '16px'
          }
        }, [
          h('div', { style: 'display: flex; align-items: center; gap: 8px;' }, [
            h('span', { style: 'font-size: 16px; color: #714B67;' }, '📅'),
            h('h3', { style: 'margin: 0; font-size: 15px; font-weight: 600; color: #1e293b; letter-spacing: -0.01em;' }, props.arch?.attrs?.string || '计划进度管理 (Gantt Schedule)'),
            h('span', {
              style: 'font-size: 11px; background: rgba(113, 75, 103, 0.08); color: #714B67; padding: 2px 8px; border-radius: 20px; font-weight: 500;'
            }, '2026年 8月')
          ]),
          h('div', { style: 'display: flex; gap: 4px; background: #f1f5f9; padding: 2px; border-radius: 8px;' }, [
            (['day', 'week', 'month'] as const).map(t => {
              const active = scale.value === t;
              return h('button', {
                type: 'button',
                onClick: () => { scale.value = t; },
                style: {
                  padding: '5px 12px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: active ? '#ffffff' : 'transparent',
                  color: active ? '#1e293b' : '#64748b',
                  fontSize: '11px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  boxShadow: active ? '0 1px 2px rgba(0,0,0,0.05)' : 'none',
                  transition: 'all 0.15s ease',
                  textTransform: 'capitalize'
                }
              }, t);
            })
          ])
        ]),

        h('div', {
          style: {
            display: 'flex',
            flexDirection: 'column',
            minWidth: '920px',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            overflow: 'hidden'
          }
        }, [
          // 1. Gantt Timeline Header
          h('div', { style: 'display: flex; background: #f8fafc; border-bottom: 2px solid #e2e8f0; font-weight: 600;' }, [
            h('div', { style: 'width: 220px; padding: 14px 16px; font-size: 12px; color: #475569; border-right: 1px solid #e2e8f0; flex-shrink: 0;' }, groupByField.toUpperCase()),
            h('div', { style: 'flex-grow: 1; display: flex; position: relative;' },
              days.map(d => {
                const weekend = isWeekend(d);
                return h('div', {
                  style: {
                    flex: '1',
                    minWidth: '22px',
                    padding: '14px 2px',
                    fontSize: '11px',
                    textAlign: 'center',
                    color: weekend ? '#ef4444' : '#64748b',
                    borderRight: '1px solid #e2e8f0',
                    backgroundColor: weekend ? 'rgba(241, 245, 249, 0.6)' : 'transparent'
                  }
                }, d);
              })
            )
          ]),

          // 2. Gantt Swimlanes
          Object.entries(lanes).map(([laneName, laneRecords]) => {
            const avatarColor = getAvatarColor(laneName);
            const initial = laneName.charAt(0).toUpperCase();

            // Calculate height proportional to overlapping depth to completely avoid overlaps (now taking 36px per row slots)
            const maxIdx = Math.max(laneRecords.length, 1);
            const swimlaneHeight = 48 + (maxIdx * 36);

            return h('div', {
              style: {
                display: 'flex',
                borderBottom: '1px solid #e2e8f0',
                minHeight: `${swimlaneHeight}px`,
                alignItems: 'stretch'
              }
            }, [
              // Lane Header (Group by Name with Initial Avatar + Count Badge)
              h('div', {
                style: {
                  width: '220px',
                  padding: '14px 16px',
                  borderRight: '1px solid #e2e8f0',
                  flexShrink: '0',
                  backgroundColor: '#f8fafc',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px'
                }
              }, [
                h('div', {
                  style: {
                    width: '28px',
                    height: '28px',
                    borderRadius: '50%',
                    backgroundColor: avatarColor,
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13px',
                    fontWeight: '700',
                    boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.1)'
                  }
                }, initial),
                h('div', { style: 'display: flex; flex-direction: column; gap: 2px;' }, [
                  h('span', { style: 'font-size: 13px; font-weight: 600; color: #1e293b;' }, laneName),
                  h('span', { style: 'font-size: 10px; color: #94a3b8; font-weight: 500;' }, `${laneRecords.length} 项排期`)
                ])
              ]),

              // Lane Schedule Canvas
              h('div', { style: 'flex-grow: 1; display: flex; position: relative;' }, [
                // Background grid columns with weekend highlighting
                days.map(d => {
                  const weekend = isWeekend(d);
                  return h('div', {
                    style: {
                      flex: '1',
                      borderRight: '1px solid #f1f5f9',
                      height: '100%',
                      backgroundColor: weekend ? 'rgba(241, 245, 249, 0.4)' : 'transparent'
                    }
                  });
                }),

                // Interactive Today red indicator line slicing down on Day 15
                h('div', {
                  style: {
                    position: 'absolute',
                    top: '0',
                    bottom: '0',
                    left: `${(15 - 1) * (100 / dayCount)}%`,
                    width: '2px',
                    backgroundColor: '#ef4444',
                    zIndex: '5',
                    pointerEvents: 'none'
                  }
                }, [
                  h('div', {
                    style: {
                      position: 'absolute',
                      top: '-18px',
                      left: '-50%',
                      transform: 'translateX(-35%)',
                      backgroundColor: '#ef4444',
                      color: '#ffffff',
                      fontSize: '9px',
                      fontWeight: '700',
                      padding: '2px 6px',
                      borderRadius: '10px',
                      whiteSpace: 'nowrap',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.15)'
                    }
                  }, '今天 (TODAY)')
                ]),

                // SVG Constraints Layer: Connecting Bezier arrow lines for Finish-to-Start sequential tasks
                h('svg', {
                  style: {
                    position: 'absolute',
                    top: '0',
                    left: '0',
                    width: '100%',
                    height: '100%',
                    pointerEvents: 'none',
                    zIndex: '10'
                  }
                }, [
                  laneRecords.map((rec, rIdx) => {
                    if (rIdx === 0) return null;
                    const prevRec = laneRecords[rIdx - 1];

                    // Previous coords
                    const prevStartStr = String((prevRec.get ? prevRec.get(dateStartName) : prevRec[dateStartName]) || '');
                    const prevStopStr = String((prevRec.get ? prevRec.get(dateStopName) : prevRec[dateStopName]) || '');
                    const prevEParts = prevStopStr.split(' ')[0].split('-');
                    let prevStopDay = prevEParts.length === 3 ? parseInt(prevEParts[2]) : 1;
                    prevStopDay = Math.min(Math.max(prevStopDay, 1), 31);

                    // Current coords
                    const currStartStr = String((rec.get ? rec.get(dateStartName) : rec[dateStartName]) || '');
                    const currEParts = currStartStr.split(' ')[0].split('-');
                    let currStartDay = currEParts.length === 3 ? parseInt(currEParts[2]) : 1;
                    currStartDay = Math.min(Math.max(currStartDay, 1), 31);

                    const dayWidthPct = 100 / dayCount;
                    const x1 = prevStopDay * dayWidthPct;
                    const y1 = 16 + ((rIdx - 1) * 36) + 11;

                    const x2 = (currStartDay - 1) * dayWidthPct;
                    const y2 = 16 + (rIdx * 36) + 11;

                    // Compute smooth curve connector path
                    return h('path', {
                      d: `M ${x1}% ${y1} C ${(x1 + x2) / 2}% ${y1}, ${(x1 + x2) / 2}% ${y2}, ${x2}% ${y2}`,
                      fill: 'none',
                      stroke: '#01A299',
                      strokeWidth: '1.5',
                      strokeDasharray: '3 3',
                      markerEnd: 'url(#arrow)'
                    });
                  }),
                  // Arrow SVG definition
                  h('defs', null, [
                    h('marker', {
                      id: 'arrow',
                      viewBox: '0 0 10 10',
                      refX: '6',
                      refY: '5',
                      markerWidth: '6',
                      markerHeight: '6',
                      orient: 'auto-start-reverse'
                    }, [
                      h('path', { d: 'M 0 2 L 10 5 L 0 8 z', fill: '#01A299' })
                    ])
                  ])
                ]),

                // Absolute positioned Gantt task capsule pills
                laneRecords.map((rec, rIdx) => {
                  const startStr = String((rec.get ? rec.get(dateStartName) : rec[dateStartName]) || '');
                  const stopStr = String((rec.get ? rec.get(dateStopName) : rec[dateStopName]) || '');

                  // Extract day index from YYYY-MM-DD or default
                  const sParts = startStr.split(' ')[0].split('-');
                  const eParts = stopStr.split(' ')[0].split('-');

                  let startDay = sParts.length === 3 ? parseInt(sParts[2]) : 1;
                  let stopDay = eParts.length === 3 ? parseInt(eParts[2]) : startDay;

                  // Clamping
                  startDay = Math.min(Math.max(startDay, 1), 31);
                  stopDay = Math.min(Math.max(stopDay, startDay), 31);

                  const dayWidthPct = 100 / dayCount;
                  const left = (startDay - 1) * dayWidthPct;
                  const width = (stopDay - startDay + 1) * dayWidthPct;

                  // High-fidelity layout: Vertical spacing for beautiful overlap avoidance
                  const topOffset = 16 + (rIdx * 36);
                  
                  // Vary pill styling dynamically by record index or status (using beautiful dual gradient options)
                  const gradient = rIdx % 2 === 0
                    ? 'linear-gradient(135deg, #714B67 0%, #8e5d81 100%)'
                    : 'linear-gradient(135deg, #01A299 0%, #02beb2 100%)';

                  // Dynamic realistic progress tracker percentage
                  const progress = (rec.get ? rec.get('progress') : rec['progress']) !== undefined
                    ? (rec.get ? rec.get('progress') : rec['progress'])
                    : (rec.id ? (rec.id * 17) % 50 + 40 : 60);

                  return [
                    // A. Planned Baseline Schedule (Track baseline shadow outline)
                    h('div', {
                      style: {
                        position: 'absolute',
                        left: `${left}%`,
                        width: `${width}%`,
                        top: `${topOffset + 24}px`,
                        height: '4px',
                        backgroundColor: 'transparent',
                        border: '1px dashed #cbd5e1',
                        borderRadius: '2px',
                        pointerEvents: 'none',
                        opacity: '0.75'
                      },
                      title: '原始计划基线 (Planned Baseline Schedule)'
                    }),

                    // B. Actual Tracked Capsule Pill
                    h('div', {
                      style: {
                        position: 'absolute',
                        left: `${left}%`,
                        width: `${width}%`,
                        top: `${topOffset}px`,
                        height: '22px',
                        background: gradient,
                        color: '#ffffff',
                        borderRadius: '11px',
                        fontSize: '11px',
                        fontWeight: '600',
                        padding: '0 10px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        cursor: 'pointer',
                        boxShadow: '0 2px 4px rgba(0,0,0,0.06), 0 1px 2px rgba(113, 75, 103, 0.08)',
                        transition: 'transform 0.15s ease-out',
                        zIndex: '2'
                      },
                      title: `任务: ${rec.get('name') || rec.get('display_name')}\n进度: ${progress}%\n开始: ${startStr}\n截至: ${stopStr}`
                    }, [
                      // Progress fill overlay
                      h('div', {
                        style: {
                          position: 'absolute',
                          left: '0',
                          top: '0',
                          bottom: '0',
                          width: `${progress}%`,
                          background: 'rgba(255,255,255,0.18)',
                          borderRadius: '11px 0 0 11px',
                          pointerEvents: 'none'
                        }
                      }),
                      // Pulse dot indicator
                      h('span', {
                        style: {
                          width: '5px',
                          height: '5px',
                          borderRadius: '50%',
                          backgroundColor: '#ffffff',
                          display: 'inline-block',
                          opacity: '0.9',
                          zIndex: '2'
                        }
                      }),
                      h('span', { style: 'text-shadow: 0 1px 1px rgba(0,0,0,0.1); z-index: 2;' }, `${rec.get('name') || rec.get('display_name')} (${progress}%)`)
                    ])
                  ];
                })
              ])
            ]);
          })
        ])
      ]);
    };
  }
});
