import { defineComponent, h, ref, onMounted, getCurrentInstance } from 'vue';
import { OdooChatterFollowers } from './OdooChatterFollowers.js';
import { OdooChatterActivities } from './OdooChatterActivities.js';
import { OdooChatterComposer } from './OdooChatterComposer.js';
import { OdooChatterMessageList } from './OdooChatterMessageList.js';

export const OdooChatter = defineComponent({
  name: 'OdooChatter',
  props: {
    record: { type: Object, required: true },
    isMobile: { type: Boolean, default: false },
    isOpen: { type: Boolean, default: false },
    initialMessages: { type: Array, default: () => [] },
    initialActivities: { type: Array, default: () => [] }
  },
  emits: ['close'],
  setup(props, { emit }) {
    // 1. Follow State ( mail.followers Parity )
    const isFollowed = ref(false);

    // 2. Scheduled Activities State ( mail.activity Parity )
    const activities = ref<any[]>(props.initialActivities || []);

    // 3. Message Logs Thread State ( mail.message Parity )
    const chatterMessages = ref<any[]>(props.initialMessages || []);

    // 4. Premium Search & Segmentation State (Local & RPC Merged)
    const chatterSearchQuery = ref('');
    const activeMessageGroup = ref<'all' | 'discussions' | 'tracking'>('all');

    // Fetch and load real backend data if available, with offline fallbacks
    const loadData = async () => {
      if (!props.record?.env?.rpc || !props.record.id) return;
      const rpc = props.record.env.rpc;
      const model = props.record.modelName;
      const resId = props.record.id;

      try {
        // Read followers relation to determine subscribe state
        const resRecord = await rpc.silent_call(model, 'read', [[resId], ['message_partner_ids']]);
        if (resRecord && resRecord[0]) {
          const partnerIds = resRecord[0].message_partner_ids || [];
          const myPartnerId = props.record.env.session?.partner_id;
          if (myPartnerId) {
            isFollowed.value = partnerIds.includes(myPartnerId);
          }
        }
      } catch (e) {
        // Safe catch, keep mock follow state
      }

      try {
        // Read real messages via mail.message
        const msgRes = await rpc.silent_call('mail.message', 'search_read', [
          [['res_model', '=', model], ['res_id', '=', resId]],
          ['id', 'author_id', 'body', 'date', 'subtype_id', 'tracking_value_ids']
        ]);
        if (Array.isArray(msgRes)) {
          const loadedMsgs = msgRes.map((m: any) => {
            const author = m.author_id ? m.author_id[1] : 'System';
            const rawBody = m.body || '';
            const isTracking = rawBody.includes('o_tracking_value') || rawBody.includes('→') || rawBody.includes('►') || (m.tracking_value_ids && m.tracking_value_ids.length > 0);
            return {
              id: m.id,
              author,
              avatar: author ? author[0].toUpperCase() : 'S',
              time: m.date || '刚刚',
              body: rawBody.replace(/<[^>]*>/g, ''), // strip backend HTML markup
              isNote: m.subtype_id ? m.subtype_id[1].toLowerCase().includes('note') : false,
              isTracking
            };
          });
          if (loadedMsgs.length > 0) {
            chatterMessages.value = loadedMsgs;
          }
        }
      } catch (e) {
        // Safe catch, keep mock messages
      }

      try {
        // Read real pending activities via mail.activity
        const actRes = await rpc.silent_call('mail.activity', 'search_read', [
          [['res_model', '=', model], ['res_id', '=', resId]],
          ['id', 'activity_type_id', 'summary', 'date_deadline']
        ]);
        if (Array.isArray(actRes)) {
          activities.value = actRes.map((a: any) => ({
            id: a.id,
            type: a.activity_type_id ? a.activity_type_id[1].toLowerCase() : 'todo',
            summary: a.summary || '无摘要说明',
            date: a.date_deadline || '今天'
          }));
        }
      } catch (e) {
        // Safe catch, keep mock activities
      }
    };

    if (getCurrentInstance()) {
      onMounted(() => {
        loadData();
      });
    }

    // Toggle Follow status
    const toggleFollow = async () => {
      const originalValue = isFollowed.value;
      isFollowed.value = !isFollowed.value; // Optimistic update

      if (props.record?.env?.rpc && props.record.id) {
        const rpc = props.record.env.rpc;
        const model = props.record.modelName;
        const resId = props.record.id;
        try {
          const myPartnerId = props.record.env.session?.partner_id;
          if (myPartnerId) {
            if (!originalValue) {
              await rpc.silent_call(model, 'message_subscribe', [[resId], [myPartnerId]]);
            } else {
              await rpc.silent_call(model, 'message_unsubscribe', [[resId], [myPartnerId]]);
            }
          }
        } catch (e) {
          // Ignore error, preserve client state
        }
      }
    };

    // Schedule a new activity
    const addActivity = async (type: string, summary: string) => {
      activities.value.push({
        id: Date.now(),
        type,
        summary,
        date: '今天'
      });

      if (props.record?.env?.rpc && props.record.id) {
        const rpc = props.record.env.rpc;
        const model = props.record.modelName;
        const resId = props.record.id;
        try {
          await rpc.silent_call('mail.activity', 'create', [[{
            res_model: model,
            res_id: resId,
            summary,
            note: summary,
            activity_type_id: type === 'call' ? 2 : (type === 'email' ? 1 : 4) // Odoo standard activity types
          }]]);
          loadData(); // Pull exact backend IDs and formatted deadlines
        } catch (e) {
          // Safe catch, rely on optimistic arrays
        }
      }
    };

    // Close an activity
    const markActivityDone = async (id: number) => {
      activities.value = activities.value.filter(act => act.id !== id);

      if (props.record?.env?.rpc && props.record.id) {
        const rpc = props.record.env.rpc;
        try {
          await rpc.silent_call('mail.activity', 'unlink', [[id]]);
          loadData();
        } catch (e) {
          // Safe catch
        }
      }
    };

    // Post a message/note
    const submitMessage = async (text: string, isNote: boolean) => {
      const userName = props.record?.env?.session?.name || 'Administrator';

      chatterMessages.value.unshift({
        id: Date.now(),
        author: userName,
        avatar: userName[0].toUpperCase(),
        time: '刚刚',
        body: text,
        isNote,
        isTracking: false
      });

      if (props.record?.env?.rpc && props.record.id) {
        const rpc = props.record.env.rpc;
        const model = props.record.modelName;
        const resId = props.record.id;
        try {
          const subtypeXmlid = isNote ? 'mail.mt_note' : 'mail.mt_comment';
          await rpc.silent_call(model, 'message_post', [], {
            res_id: resId,
            body: text,
            message_type: 'comment',
            subtype_xmlid: subtypeXmlid
          });
          loadData(); // Reload exact dates and authors mapping
        } catch (e) {
          // Safe catch
        }
      }
    };

    return () => {
      const drawerStyle = props.isMobile
        ? `position: fixed; bottom: 0; left: 0; width: 100%; height: 85%; background: rgba(255, 255, 255, 0.96); backdrop-filter: blur(16px); border-radius: 16px 16px 0 0; z-index: 1000; box-shadow: 0 -8px 24px rgba(0,0,0,0.1); display: flex; flex-direction: column; box-sizing: border-box; transform: ${props.isOpen ? 'translateY(0)' : 'translateY(100%)'}; transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);`
        : `position: fixed; top: 0; right: 0; width: 380px; height: 100%; background: rgba(255, 255, 255, 0.88); backdrop-filter: blur(12px); border-left: 1px solid #e2e8f0; z-index: 600; box-shadow: -4px 0 20px rgba(0,0,0,0.05); display: flex; flex-direction: column; box-sizing: border-box; transform: ${props.isOpen ? 'translateX(0)' : 'translateX(100%)'}; transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);`;

      return h('div', {
        class: 'oe_chatter',
        style: drawerStyle
      }, [
        // 1. HEADER SECTION
        h('div', { class: 'p-4 border-b border-slate-100 flex items-center justify-between', style: 'display: flex; justify-content: space-between; align-items: center; background: #f8fafc; padding: 14px 16px; border-bottom: 1px solid #f1f5f9; flex-shrink: 0;' }, [
          h('span', { style: 'font-weight: 600; font-size: 14px; color: #1e293b; display: flex; align-items: center; gap: 6px;' }, [
            h('i', { class: 'fa fa-comments', style: 'color: #714B67;' }),
            h('span', null, '✉️ 沟通历史 & 活动')
          ]),
          h('button', {
            style: 'border: none; background: transparent; cursor: pointer; color: #94a3b8; font-size: 16px; font-weight: 500; padding: 4px;',
            onClick: () => emit('close')
          }, '✕')
        ]),

        // 2. FOLLOW / FOLLOWER AREA (mail.followers Parity)
        h(OdooChatterFollowers, {
          isFollowed: isFollowed.value,
          onToggle: toggleFollow
        }),

        // 3. ACTIVITIES MANAGER (mail.activity Parity)
        h(OdooChatterActivities, {
          activities: activities.value,
          onAdd: (act: { type: string, summary: string }) => addActivity(act.type, act.summary),
          onComplete: markActivityDone
        }),

        // 4. DISCUSSION THREAD & SEARCH TIMELINE
        h(OdooChatterMessageList, {
          messages: chatterMessages.value,
          searchQuery: chatterSearchQuery.value,
          activeGroup: activeMessageGroup.value,
          onSearch: (q: string) => { chatterSearchQuery.value = q; },
          onGroupChange: (g: 'all' | 'discussions' | 'tracking') => { activeMessageGroup.value = g; }
        }),

        // 5. MESSAGING COMPOSER INPUT
        h(OdooChatterComposer, {
          onSubmit: (cmt: { text: string, isNote: boolean }) => submitMessage(cmt.text, cmt.isNote)
        })
      ]);
    };
  }
});
