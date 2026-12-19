import { h, onMounted, ref } from 'vue';
import {
  isAuthenticated,
  isConnecting,
  isDevMode,
  hostUrl,
  dbName,
  username,
  password,
  persistSettings,
} from './state.js';

export const LoginPortal = {
  name: 'LoginPortal',
  props: {
    onConnect: { type: Function, required: true },
  },
  setup(props: { onConnect: () => Promise<void> }) {
    const dbList = ref<string[]>([]);
    const loadError = ref<string | null>(null);

    const loadDatabases = async () => {
      try {
        const targetHost = hostUrl.value || window.location.origin;
        const res = await fetch(`${targetHost}/web/database/list`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', method: 'call', params: {} })
        });
        const json = await res.json();
        if (json?.result && Array.isArray(json.result)) {
          dbList.value = json.result;
          if (dbList.value.length > 0 && (!dbName.value || !dbList.value.includes(dbName.value))) {
            dbName.value = dbList.value[0];
            persistSettings();
          }
        }
      } catch (err: any) {
        // Silent fallback to standard text input if server blocks db list API
      }
    };

    onMounted(async () => {
      await loadDatabases();
    });

    return () => !isAuthenticated.value ? h('div', { class: 'o_modal_overlay' }, [
      h('div', { class: 'o_modal_box', style: 'max-width: 420px; border-radius: 12px; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04);' }, [
        h('div', { style: 'display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #f1f5f9; padding-bottom: 12px; margin-bottom: 16px;' }, [
          h('div', { style: 'display: flex; align-items: center; gap: 8px;' }, [
            h('span', { style: 'font-size: 18px;' }, '🌌'),
            h('h3', { class: 'o_modal_title', style: 'margin: 0; font-size: 16px; font-weight: 700; color: #1e293b;' }, 'Odoo Enterprise Connect')
          ]),
          h('button', {
            type: 'button',
            class: ['o_filter_btn', isDevMode.value ? 'active' : ''],
            style: 'font-size: 11px; padding: 4px 10px; border-radius: 6px;',
            onClick: () => { isDevMode.value = !isDevMode.value; persistSettings(); }
          }, '开发者设置 (Dev)')
        ]),

        isDevMode.value ? h('div', { style: 'background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #f1f5f9; margin-bottom: 16px; display: flex; flex-direction: column; gap: 10px;' }, [
          h('div', { class: 'o_modal_field' }, [
            h('label', { class: 'o_modal_label', style: 'font-size: 11px; color: #64748b;' }, '服务器地址 (Server Endpoint)'),
            h('input', {
              class: 'o_modal_input',
              style: 'font-size: 12px;',
              value: hostUrl.value,
              onInput: (e: any) => { hostUrl.value = e.target.value; persistSettings(); loadDatabases(); }
            })
          ]),
          h('div', { class: 'o_modal_field' }, [
            h('label', { class: 'o_modal_label', style: 'font-size: 11px; color: #64748b;' }, '物理数据库 (Database)')
          ])
        ]) : null,

        // Database select or input
        h('div', { class: 'o_modal_field', style: 'margin-bottom: 12px;' }, [
          h('label', { class: 'o_modal_label' }, '选择数据库 (Odoo Database)'),
          dbList.value.length > 0
            ? h('select', {
                class: 'o_modal_input',
                style: 'background-color: #ffffff; cursor: pointer;',
                value: dbName.value,
                onChange: (e: any) => { dbName.value = e.target.value; persistSettings(); }
              }, dbList.value.map(db => h('option', { value: db }, db)))
            : h('input', {
                class: 'o_modal_input',
                placeholder: 'e.g. odoo_sandbox',
                value: dbName.value,
                onInput: (e: any) => { dbName.value = e.target.value; persistSettings(); }
              })
        ]),

        h('div', { class: 'o_modal_field' }, [
          h('label', { class: 'o_modal_label' }, '账户邮件 (Username / Email)'),
          h('input', {
            class: 'o_modal_input',
            placeholder: 'admin / email',
            value: username.value,
            onInput: (e: any) => { username.value = e.target.value; persistSettings(); }
          })
        ]),
        h('div', { class: 'o_modal_field', style: 'margin-top: 12px;' }, [
          h('label', { class: 'o_modal_label' }, '访问密码 (Password)'),
          h('input', {
            type: 'password',
            class: 'o_modal_input',
            placeholder: '••••••••',
            value: password.value,
            onInput: (e: any) => { password.value = e.target.value; persistSettings(); }
          })
        ]),
        h('div', { style: 'display: flex; gap: 12px; justify-content: flex-end; margin-top: 20px; border-top: 1px solid #f1f5f9; padding-top: 12px;' }, [
          h('button', {
            type: 'button',
            class: 'o_btn_primary',
            style: 'padding: 8px 18px; border-radius: 8px; font-weight: 600; font-size: 13px; display: flex; align-items: center; gap: 6px;',
            disabled: isConnecting.value,
            onClick: props.onConnect
          }, [
            isConnecting.value ? h('span', { class: 'spinner', style: 'width: 12px; height: 12px; border: 2px solid #ffffff; border-top-color: transparent; border-radius: 50%; display: inline-block; animation: spin 0.8s linear infinite;' }) : null,
            h('span', null, isConnecting.value ? '验证同步中...' : '登录并同步系统 (Sign In)')
          ])
        ])
      ])
    ]) : null;
  }
};
