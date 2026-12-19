import { describe, test, expect, vi } from 'vitest';
import { RecordProxy, RPCClient, SessionManager, ArchCompiler, Context } from '@odoo/sdk';
import { getSavedConfig } from '../src/config.js';
import { partnerRecords, searchPanelDomain, filteredRecords } from '../src/workspace/state.js';
import { OdooControlPanel } from '../src/workspace/OdooControlPanel.js';

describe('Odoo WebClient Dynamic Boot & TDD Metadrive Pipeline', () => {
  test('should execute full dynamic sequence: login -> load_menus -> load_action -> load_views -> compile -> search_read', async () => {
    // 1. Mock the Odoo network responses (High-Fidelity Contract)
    const mockMenus = {
      root: { id: 'root', children: [1, 2] },
      1: { id: 1, name: 'Contacts App', actionID: 'ir.actions.act_window,101', children: [3] },
      2: { id: 2, name: 'Inventory App', actionID: 'ir.actions.act_window,102', children: [] },
      3: { id: 3, name: 'Sub Contact List', actionID: 'ir.actions.act_window,101' }
    };

    const mockAction = {
      id: 101,
      name: 'Contacts',
      res_model: 'res.partner',
      views: [[false, 'list'], [false, 'form']],
      domain: [['active', '=', true]],
      limit: 80
    };

    const mockViewsResponse = {
      views: {
        list: {
          arch: `<tree><field name="name"/><field name="email"/></tree>`
        },
        form: {
          arch: `<form><sheet><field name="name"/></sheet></form>`
        }
      },
      models: {
        'res.partner': {
          fields: {
            name: { string: 'Name', type: 'char' },
            email: { string: 'Email', type: 'char' }
          }
        }
      }
    };

    const mockSearchReadData = [
      { id: 42, name: 'Mitchell Admin', email: 'admin@odoo.com' },
      { id: 43, name: 'Marc Demo', email: 'demo@odoo.com' }
    ];

    // 2. Setup Spies on RPCClient
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    
    const requestSpy = vi.spyOn(client, 'request').mockImplementation(async (urlPath, params) => {
      if (urlPath === '/web/session/authenticate') {
        return {
          uid: 1,
          name: 'Administrator',
          db: 'demo',
          company_id: 1,
          user_companies: {
            current_company: [1, 'San Francisco HQ'],
            allowed_companies: {
              '1': { id: 1, name: 'San Francisco HQ' },
              '2': { id: 2, name: 'Chicago Branch' }
            }
          }
        };
      }
      if (urlPath === '/web/webclient/load_menus') {
        return mockMenus;
      }
      if (urlPath === '/web/webclient/translations') {
        return { lang: 'en_US', modules: {} };
      }
      if (urlPath === '/web/action/load') {
        expect((params as any).action_id).toBe(101);
        return mockAction;
      }
      throw new Error(`Unexpected request: ${urlPath}`);
    });

    const callSpy = vi.spyOn(client, 'call').mockImplementation(async (model, method, args, kwargs) => {
      if (model === 'res.partner' && method === 'get_views') {
        return mockViewsResponse;
      }
      if (model === 'res.partner' && method === 'search_count') {
        return 2;
      }
      if (model === 'res.partner' && method === 'search_read') {
        return mockSearchReadData;
      }
      if (model === 'res.partner.category' && method === 'search_read') {
        return [
          { id: 1, name: 'VIP Clients' },
          { id: 2, name: 'Standard Partners' }
        ];
      }
      if (model === 'res.users' && method === 'search_read') {
        return [
          { id: 1, name: 'Administrator' },
          { id: 2, name: 'Demo User' }
        ];
      }
      throw new Error(`Unexpected call_kw: ${model}.${method}`);
    });

    // 3. Step 1: Authentication Flow
    const session = new SessionManager(client);
    const loginResult = await session.login('demo', 'admin', 'admin');
    expect(loginResult.uid).toBe(1);
    expect(requestSpy).toHaveBeenCalledWith('/web/session/authenticate', {
      db: 'demo',
      login: 'admin',
      password: 'admin'
    });

    // 4. Step 2: Fetch and parse dynamic menu structure
    const serverMenus = await client.loadMenus();
    expect(requestSpy).toHaveBeenCalledWith('/web/webclient/load_menus', {}, 'GET');
    expect(serverMenus.root.children).toEqual([1, 2]);

    const transResponse = await client.loadTranslations('en_US');
    expect(requestSpy).toHaveBeenCalledWith('/web/webclient/translations', { lang: 'en_US', hash: '' }, 'GET');
    expect(transResponse.lang).toBe('en_US');

    const apps = serverMenus.root.children.map((mid: number) => serverMenus[mid]);
    expect(apps[0].name).toBe('Contacts App');

    // 5. Step 3: Trigger action and load views
    const actionID = 101;
    const action = await client.loadAction(actionID);
    expect(requestSpy).toHaveBeenCalledWith('/web/action/load', { action_id: 101 });
    expect(action.res_model).toBe('res.partner');

    // 6. Step 4: Load views and compile live XML Arch on the fly
    const viewResponse = await client.loadViews(action.res_model, action.views);
    expect(callSpy).toHaveBeenCalledWith('res.partner', 'get_views', [], {
      views: [[false, 'list'], [false, 'form']],
      options: {}
    });

    const listXml = viewResponse.fields_views.list.arch;
    const compiledListArch = ArchCompiler.compile(listXml);
    expect(compiledListArch.tag).toBe('tree');
    expect(compiledListArch.children[0].attrs.name).toBe('name');

    // 7. Step 5: Query dynamic records matching Action specs
    const count = await client.call(action.res_model, 'search_count', [action.domain], {});
    expect(count).toBe(2);

    const records = await client.search_read(action.res_model, action.domain, ['name', 'email'], action.limit);
    expect(records.length).toBe(2);
    expect(records[0].name).toBe('Mitchell Admin');

    // 8. Wrap records into active SDK proxies
    const proxies = records.map(r => new RecordProxy(action.res_model, r, client));
    expect(proxies[0].get('name')).toBe('Mitchell Admin');
  });

  test('should compute isOdooAddonMode and resolve hostUrl settings', () => {
    // Setup simulated global window object for node test runners
    const originalWindow = (global as any).window;
    (global as any).window = {
      location: {
        pathname: '/my_addon/static/src/index.html',
        origin: 'https://odoo-enterprise.com'
      }
    };

    // Check pathname detection triggers
    const addonMode = (global as any).window.location.pathname.includes('/static/');
    expect(addonMode).toBe(true);

    const hostUrl = addonMode ? (global as any).window.location.origin : 'http://localhost:8069';
    expect(hostUrl).toBe('https://odoo-enterprise.com');

    // Restore state
    if (originalWindow) {
      (global as any).window = originalWindow;
    } else {
      delete (global as any).window;
    }
  });

  test('should default hostUrl to current origin in standalone and addon mode', () => {
    const originalWindow = (global as any).window;
    const originalLocalStorage = (global as any).localStorage;
    (global as any).localStorage = { getItem: () => null };
    (global as any).window = {
      location: {
        pathname: '/',
        origin: 'http://localhost:5173'
      }
    };

    const standalone = getSavedConfig();
    expect(standalone.isDevMode).toBe(true);
    expect(standalone.hostUrl).toBe('http://localhost:5173');

    (global as any).window.location.pathname = '/web';
    const addon = getSavedConfig();
    expect(addon.isDevMode).toBe(false);
    expect(addon.hostUrl).toBe('http://localhost:5173');

    if (originalLocalStorage === undefined) {
      delete (global as any).localStorage;
    } else {
      (global as any).localStorage = originalLocalStorage;
    }
    if (originalWindow) {
      (global as any).window = originalWindow;
    } else {
      delete (global as any).window;
    }
  });

  test('should parse action context, pre-populate default fields, and forward context kwargs during write/create', async () => {
    const client = new RPCClient({ endpoint: 'http://localhost:8069' });
    const createSpy = vi.spyOn(client, 'create').mockResolvedValue(99);

    // 1. Mock an Action containing custom Odoo Context
    const mockAction = {
      id: 202,
      name: 'Dynamic Action',
      res_model: 'res.partner',
      context: "{'default_active': False, 'default_customer': True, 'default_type': 'contact'}"
    };

    // 2. Parse and evaluate Odoo context string
    const evaluatedContext = Context.merge([mockAction.context], { uid: 1 });
    expect(evaluatedContext.default_active).toBe(false);
    expect(evaluatedContext.default_customer).toBe(true);
    expect(evaluatedContext.default_type).toBe('contact');

    // 3. Scan default_ keys to pre-populate record proxies
    const defaultValues: Record<string, any> = {};
    for (const [key, value] of Object.entries(evaluatedContext)) {
      if (key.startsWith('default_')) {
        const fieldName = key.substring(8);
        defaultValues[fieldName] = value;
      }
    }

    expect(defaultValues).toEqual({
      active: false,
      customer: true,
      type: 'contact'
    });

    const newRecord = new RecordProxy('res.partner', { id: null, name: 'New Record', ...defaultValues }, client);
    expect(newRecord.get('active')).toBe(false);
    expect(newRecord.get('customer')).toBe(true);
    expect(newRecord.get('type')).toBe('contact');

    // 4. Save and verify context parameter is passed down to RPCClient.create kwargs
    newRecord.set('name', ' Mitchell Admin (Saved)');
    await newRecord.save(evaluatedContext);

    expect(createSpy).toHaveBeenCalledWith('res.partner', {
      name: ' Mitchell Admin (Saved)',
      active: false,
      customer: true,
      type: 'contact'
    }, evaluatedContext);
  });

  test('should compile and render Odoo 19-style Left-Side SearchPanel with reactive multidimensional filtering', async () => {
    // 1. Compile search XML with <searchpanel> tag
    const searchXml = `
      <search>
        <searchpanel>
          <field name="category_id" string="Category" select="one" icon="fa-folder"/>
          <field name="user_id" string="Responsible" select="multi" icon="fa-users"/>
        </searchpanel>
      </search>
    `;

    const compiledSearchArch = ArchCompiler.compile(searchXml);
    expect(compiledSearchArch.tag).toBe('search');
    expect(compiledSearchArch.children[0].tag).toBe('searchpanel');
    expect(compiledSearchArch.children[0].children.length).toBe(2);
    expect(compiledSearchArch.children[0].children[0].attrs.name).toBe('category_id');
    expect(compiledSearchArch.children[0].children[0].attrs.string).toBe('Category');

    // 2. Simulate SearchPanel filter selection
    const activeFilters = {
      category_id: 2,
      user_id: 1
    };

    const domain: any[] = [];
    for (const [key, val] of Object.entries(activeFilters)) {
      domain.push([key, '=', val]);
    }

    expect(domain).toEqual([
      ['category_id', '=', 2],
      ['user_id', '=', 1]
    ]);

    // 3. Verify merging searchPanel domains with Action base domains
    const baseActionDomain = [['active', '=', true]];
    const combinedMergedDomain = [...baseActionDomain, ...domain];

    expect(combinedMergedDomain).toEqual([
      ['active', '=', true],
      ['category_id', '=', 2],
      ['user_id', '=', 1]
    ]);
  });

  test('should expose the server-filtered partnerRecords through filteredRecords without local re-filtering', () => {
    // Clear state
    partnerRecords.splice(0, partnerRecords.length);
    searchPanelDomain.value = [];

    // Push record proxies
    partnerRecords.push(
      new RecordProxy('res.partner', { id: 10, name: 'Marc Demo', active: true }),
      new RecordProxy('res.partner', { id: 11, name: 'Mitchell Admin', active: true })
    );

    // Initial expectation
    expect(filteredRecords.value.length).toBe(2);

    // Domain state changes are applied server-side by refreshRecords/executeAction;
    // filteredRecords must not drop rows whose domain field is not in the selected columns.
    searchPanelDomain.value = [['name', '=', 'Marc Demo']];
    expect(filteredRecords.value.length).toBe(2);
    expect(filteredRecords.value[0].get('name')).toBe('Marc Demo');

    // Restore state
    partnerRecords.splice(0, partnerRecords.length);
    searchPanelDomain.value = [];
  });

  test('should compile and render Chinese ERP-style OdooControlPanel with explicit search fields and dynamic filters', () => {
    // 1. Prepare search view compiled AST containing fields and filters
    const searchArch = {
      tag: 'search',
      children: [
        { tag: 'field', attrs: { name: 'name', string: 'Name' } },
        { tag: 'field', attrs: { name: 'user_id', string: 'Responsible' } },
        { tag: 'filter', attrs: { string: 'Draft', name: 'draft', domain: "[('state', '=', 'draft')]" } },
        { tag: 'filter', attrs: { string: 'Salesperson', name: 'groupby_user', context: "{'group_by': 'user_id'}" } }
      ]
    };

    let emittedSearch: any = null;
    const onSearchChange = (state: any) => {
      emittedSearch = state;
    };

    // 2. Instantiate component and call setup
    const cpInstance = OdooControlPanel as any;
    const renderFn = cpInstance.setup({ arch: searchArch, onSearchChange }, {});
    const vnode = renderFn();

    // Verify root layout classes
    expect(vnode.type).toBe('div');
    expect(vnode.props.class).toContain('o_odoo_control_panel');

    // Verify it composes SearchView internally
    const searchViewVNode = vnode.children[0];
    expect(searchViewVNode.type).toBeDefined();
    expect(searchViewVNode.props.arch).toBe(searchArch);
  });
});

import { resolveDefaultViewType } from '../src/workspace/actions.js';
import { detectOdooAddonMode } from '../src/config.js';
import { extractAddonSessionState, readOdooSessionInfo } from '../src/auth/state.js';
import { installAddonBridge } from '../src/addonBridge.js';
import { componentRegistry, actionRegistry } from '@odoo/vue-runtime';

describe('Odoo Addon Deployment Mode Detection', () => {
  test('detects addon mode through shell markers, asset prefix and Odoo paths', () => {
    expect(detectOdooAddonMode('/web', null)).toBe(true);
    expect(detectOdooAddonMode('/odoo', null)).toBe(true);
    expect(detectOdooAddonMode('/odoo/action-123', null)).toBe(true);
    expect(detectOdooAddonMode('/scoped_app/contacts', null)).toBe(true);
    expect(detectOdooAddonMode('/webclient_vue/static/webclient/index.html', null)).toBe(true);
    expect(detectOdooAddonMode('/my_addon/static/src/index.html', null)).toBe(true);
    expect(detectOdooAddonMode('/', null)).toBe(false);
    expect(detectOdooAddonMode('/', {
      querySelector: (selector: string) => selector === 'meta[name="webclient-vue-addon"]' ? {} : null,
    })).toBe(true);
    expect(detectOdooAddonMode('/', {
      querySelector: (selector: string) => selector === '#app[data-odoo-webclient-vue]' ? {} : null,
    })).toBe(true);
  });

  test('extracts Odoo session_info into SessionState for addon auto-login', () => {
    const state = extractAddonSessionState({
      uid: 2,
      name: 'Mitchell Admin',
      username: 'admin',
      db: 'prod',
      user_context: { lang: 'en_US', tz: 'UTC' },
      currencies: { 1: { symbol: '€' } },
      home_action_id: 99,
      user_companies: {
        current_company: 2,
        allowed_companies: {
          1: { id: 1, name: 'HQ' },
          2: { id: 2, name: 'Branch' },
        },
      },
    }, 'csrf-token');

    expect(state.uid).toBe(2);
    expect(state.name).toBe('Mitchell Admin');
    expect(state.username).toBe('admin');
    expect(state.db).toBe('prod');
    expect(state.companyId).toBe(2);
    expect(state.csrfToken).toBe('csrf-token');
    expect(state.userCompanies).toEqual({
      1: { id: 1, name: 'HQ' },
      2: { id: 2, name: 'Branch' },
    });
    expect(state.userContext).toEqual({ lang: 'en_US', tz: 'UTC' });
    expect(state.homeActionId).toBe(99);

    // Legacy current_company tuple form remains supported.
    const legacy = extractAddonSessionState({
      uid: 1,
      company_id: 3,
      user_companies: { current_company: [3, 'Legacy'], allowed_companies: {} },
    }, null);
    expect(legacy.companyId).toBe(3);
    expect(legacy.csrfToken).toBeNull();
    expect(extractAddonSessionState(null, null)).toEqual({});
  });

  test('installs the addon extension bridge and flushes queued registrations', () => {
    const FieldMock = { name: 'AddonField' };
    const ActionMock = { name: 'AddonAction' };
    const host: any = {
      odoo: {},
      odooWebclientVue: {
        _ready: false,
        _queue: [
          { kind: 'register', args: ['field', 'addon_custom_field', FieldMock, { sequence: 5 }] },
          { kind: 'register', args: ['action', 'addon.custom_action', ActionMock] },
        ],
      },
    };
    const bridge = installAddonBridge(host);
    expect(bridge._ready).toBe(true);
    expect(host.odoo.webclientVue).toBe(bridge);
    expect(componentRegistry.has('addon_custom_field')).toBe(true);
    expect(componentRegistry.get('addon_custom_field')).toBe(FieldMock);
    expect(actionRegistry.has('addon.custom_action')).toBe(true);
    expect(actionRegistry.get('addon.custom_action')).toBe(ActionMock);
    expect(typeof bridge.registerField).toBe('function');
    expect(typeof bridge.action.doAction).toBe('function');

    bridge.registerField('addon_direct_field', FieldMock);
    expect(componentRegistry.has('addon_direct_field')).toBe(true);
    componentRegistry.remove('addon_custom_field');
    componentRegistry.remove('addon_direct_field');
    actionRegistry.remove('addon.custom_action');
  });

  test('exposes native Odoo web runtime modules through the addon bridge', () => {
    const owl = { Component: function Component() {} };
    const registryModule = { registry: { category: () => ({ add: () => {} }) } };
    const envModule = { makeEnv: () => ({}) };
    const sessionModule = { session: { uid: 1, db: 'prod' } };
    const loadedModules = new Map<string, any>([
      ['@odoo/owl', owl],
      ['@web/core/registry', registryModule],
      ['@web/env', envModule],
      ['@web/session', sessionModule],
    ]);
    const host: any = {
      odoo: {
        loader: {
          modules: loadedModules,
          require: (name: string) => loadedModules.get(name),
        },
      },
    };

    const bridge = installAddonBridge(host);
    expect(bridge.runtime.available).toBe(true);
    expect(bridge.runtime.loader).toBe(host.odoo.loader);
    expect(bridge.runtime.has('@odoo/owl')).toBe(true);
    expect(bridge.runtime.has('@web/missing')).toBe(false);
    expect(bridge.runtime.require('@web/env')).toBe(envModule);
    expect(bridge.runtime.owl).toBe(owl);
    expect(bridge.runtime.registry).toBe(registryModule);
    expect(bridge.runtime.env).toBe(envModule);
    expect(bridge.runtime.session).toBe(sessionModule);
    expect(host.odoo.webclientVue.runtime).toBe(bridge.runtime);
  });

  test('native runtime bridge degrades gracefully outside addon mode', () => {
    const host: any = {};
    const bridge = installAddonBridge(host);
    expect(bridge.runtime.available).toBe(false);
    expect(bridge.runtime.loader).toBeNull();
    expect(bridge.runtime.require('@odoo/owl')).toBeNull();
    expect(bridge.runtime.owl).toBeNull();
    expect(bridge.runtime.registry).toBeNull();
    expect(bridge.runtime.env).toBeNull();
    expect(bridge.runtime.has('@odoo/owl')).toBe(false);
  });

  test('reads the session from native @web/session after odoo.__session_info__ is consumed', () => {
    const originalWindow = (global as any).window;
    (global as any).window = {
      odoo: {
        csrf_token: 'csrf-token',
        loader: {
          require: (name: string) => name === '@web/session'
            ? { session: { uid: 7, db: 'prod', user_context: { lang: 'en_US' } } }
            : undefined,
        },
      },
    };
    try {
      const { sessionInfo, csrfToken } = readOdooSessionInfo();
      expect(sessionInfo).toEqual({ uid: 7, db: 'prod', user_context: { lang: 'en_US' } });
      expect(csrfToken).toBe('csrf-token');
    } finally {
      if (originalWindow === undefined) {
        delete (global as any).window;
      } else {
        (global as any).window = originalWindow;
      }
    }
  });

  test('rebuilds the session from native @web/core/user and @web/core/currency exports', () => {
    const originalWindow = (global as any).window;
    const modules = new Map<string, any>([
      ['@web/session', { session: { db: 'prod', is_public: false } }],
      ['@web/core/user', {
        user: {
          userId: 7,
          name: 'Mitchell Admin',
          login: 'admin',
          context: { lang: 'en_US', uid: 7, allowed_company_ids: [2] },
          defaultCompany: { id: 2, name: 'Branch' },
          allowedCompanies: [{ id: 1, name: 'HQ' }, { id: 2, name: 'Branch' }],
          homeActionId: 99,
        },
      }],
      ['@web/core/currency', { currencies: { 1: { symbol: '$' } } }],
    ]);
    (global as any).window = {
      odoo: {
        csrf_token: 'csrf-token',
        loader: { require: (name: string) => modules.get(name) },
      },
    };
    try {
      const state = extractAddonSessionState(readOdooSessionInfo().sessionInfo, readOdooSessionInfo().csrfToken);
      expect(state.uid).toBe(7);
      expect(state.name).toBe('Mitchell Admin');
      expect(state.username).toBe('admin');
      expect(state.db).toBe('prod');
      expect(state.companyId).toBe(2);
      expect(state.userContext).toEqual({ lang: 'en_US', uid: 7, allowed_company_ids: [2] });
      expect(state.userCompanies).toEqual({
        1: { id: 1, name: 'HQ' },
        2: { id: 2, name: 'Branch' },
      });
      expect(state.currencies).toEqual({ 1: { symbol: '$' } });
      expect(state.homeActionId).toBe(99);
    } finally {
      if (originalWindow === undefined) {
        delete (global as any).window;
      } else {
        (global as any).window = originalWindow;
      }
    }
  });
});

describe('Odoo Action Dynamic Default View Resolution', () => {
  test('should resolve default active view type from view_mode string', () => {
    const action1 = { view_mode: 'kanban,tree,form' };
    expect(resolveDefaultViewType(action1)).toBe('kanban');

    const action2 = { view_mode: 'form,list' };
    expect(resolveDefaultViewType(action2)).toBe('form');

    const action3 = { view_mode: 'tree,form' };
    expect(resolveDefaultViewType(action3)).toBe('list');
  });

  test('should fallback to views array list if view_mode is not defined', () => {
    const action = {
      views: [
        [false, 'kanban'],
        [false, 'form']
      ]
    };
    expect(resolveDefaultViewType(action)).toBe('kanban');
  });

  test('should default to list if no valid views are specified', () => {
    expect(resolveDefaultViewType(null)).toBe('list');
    expect(resolveDefaultViewType({})).toBe('list');
  });
});

import { componentRegistry } from '@odoo/vue-runtime';
import { PremiumFieldDate } from '../src/widgets/PremiumFieldDate.js';

describe('Odoo Vue Community Datepicker Adapter Integration', () => {
  test('should successfully register PremiumFieldDate as date override', () => {
    componentRegistry.add('date', PremiumFieldDate);
    expect(componentRegistry.get('date')).toBe(PremiumFieldDate);
  });

  test('should compile PremiumFieldDate adapter props mapping', () => {
    const record = new RecordProxy('res.partner', { birth_date: '1998-05-15' });
    const widget = PremiumFieldDate;
    
    // Evaluate Vue render functional output
    const renderFn = widget.setup({ record, name: 'birth_date', readonly: false }, {});
    const vnode = renderFn();

    // Verify it returns the premium VueDatePicker VNode component
    expect(vnode.type).toBeDefined();
    expect(vnode.props.format).toBe('yyyy-MM-dd');
    expect(vnode.props.enableTimePicker).toBe(false);
  });
});

import { selectedRecord, activeViewType, isDockOpen, activeDockTab } from '../src/workspace/state.js';
import { focusActivityRecord } from '../src/workspace/actions.js';

describe('Odoo Systray Activities Routing Suite', () => {
  test('focusActivityRecord updates active view, selected record, and collaboration dock', async () => {
    const mockActivity = { res_model: 'res.partner', res_id: 42 };
    const mockClient = {} as any;
    
    await focusActivityRecord(mockActivity, mockClient);
    expect(selectedRecord.value?.id).toBe(42);
    expect(selectedRecord.value?.modelName).toBe('res.partner');
    expect(activeViewType.value).toBe('form');
    expect(isDockOpen.value).toBe(true);
    expect(activeDockTab.value).toBe('context');
  });
});

import { ControlPanel } from '../src/layout/ControlPanel.js';
import { OdooCogMenu } from '@odoo/vue-runtime';

describe('Odoo COG Dropdown Settings Context Actions Suite', () => {
  test('should render COG gear button in form readonly mode with active record', () => {
    const mockRecord = new RecordProxy('res.partner', { id: 42, active: true, name: 'Partner 42' });
    const cpInstance = ControlPanel as any;
    const renderFn = cpInstance.setup({
      activeViewType: 'form',
      selectedRecord: mockRecord,
      readonlyMode: true,
      onDuplicateRecord: vi.fn(),
      onArchiveRecord: vi.fn(),
      onDeleteRecord: vi.fn()
    }, {});

    const vnode = renderFn();
    const leftSection = vnode.children[0];
    const buttonsDiv = leftSection.children[1].children[0];
    const buttons = buttonsDiv.children;
    
    expect(buttons[0].children).toBe('Edit');
    expect(buttons[1].children).toBe('Back to List');
    
    const cogDropdown = buttons[2];
    expect(cogDropdown.type.name).toBe('OdooCogMenu');
    expect(cogDropdown.props.record).toBe(mockRecord);
  });
});

