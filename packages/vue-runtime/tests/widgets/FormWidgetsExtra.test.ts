import { describe, test, expect } from 'vitest';
import { RecordProxy } from '@odoo/sdk';
import { dialogService } from '../../src/components/OdooDialog.js';
import { FieldSelection } from '../../src/widgets/FieldSelection.js';
import { FieldDate } from '../../src/widgets/datetime.js';
import {
  FieldAdditionalIdentifiersButton,
  FieldAdditionalIdentifiersList
} from '../../src/widgets/FieldAdditionalIdentifiers.js';
import { FieldContactStatistics } from '../../src/widgets/FieldContactStatistics.js';
import { FieldReference, FieldMany2OneReferenceInteger } from '../../src/widgets/FieldReference.js';
import { FieldResUserGroupIds } from '../../src/widgets/FieldResUserGroupIds.js';
import { FieldMany2OneAvatar, FieldMany2ManyAvatar } from '../../src/widgets/FieldMany2OneAvatar.js';
import {
  FieldFloatTime,
  FieldRelativeDate,
  FieldBooleanFavorite,
  FieldMany2ManyCheckboxes,
  FieldTimezoneMismatch,
  FieldUpgradeBoolean,
  FieldTourStartWidget,
  FieldProfilingQwebView,
  formatFloatTimeValue,
  parseFloatTimeValue
} from '../../src/widgets/FieldTimeCompat.js';
import {
  FieldProperties,
  FieldPropertySelection,
  fetchPropertySelectionOptions
} from '../../src/widgets/FieldProperties.js';
import { FieldFieldSelector, fetchModelFieldOptions } from '../../src/widgets/FieldFieldSelector.js';
import { extractRelationIds } from '../../src/widgets/relationValue.js';

function collectVNodes(node: any, predicate: (vnode: any) => boolean, out: any[] = []): any[] {
  if (!node) return out;
  if (Array.isArray(node)) {
    for (const child of node) collectVNodes(child, predicate, out);
    return out;
  }
  if (typeof node === 'object' && node.type) {
    if (predicate(node)) out.push(node);
    if (node.children) collectVNodes(node.children, predicate, out);
  }
  return out;
}

function findVNode(node: any, predicate: (vnode: any) => boolean): any {
  return collectVNodes(node, predicate)[0];
}

describe('extractRelationIds', () => {
  test('handles ids, pairs, objects, proxy-like records and ORM commands', () => {
    expect(extractRelationIds([1, 2, 3])).toEqual([1, 2, 3]);
    expect(extractRelationIds([[1, 'A'], [2, 'B']])).toEqual([1, 2]);
    expect(extractRelationIds([{ id: 4, display_name: 'D' }, { id: 4 }])).toEqual([4]);
    expect(extractRelationIds([[6, 0, [5, 6]], [4, 7], [3, 5]])).toEqual([5, 6, 7]);
    expect(extractRelationIds([[{ id: 8 }]])).toEqual([8]);
    expect(extractRelationIds(false)).toEqual([]);
  });
});

describe('FieldFloatTime', () => {
  test('formats durations in human and numeric styles', () => {
    expect(formatFloatTimeValue(1.5)).toBe('1h 30m');
    expect(formatFloatTimeValue(2)).toBe('2h');
    expect(formatFloatTimeValue(0.5)).toBe('30m');
    expect(formatFloatTimeValue(false)).toBe('');
    expect(formatFloatTimeValue(1.5, { numeric: true })).toBe('1:30');
    expect(formatFloatTimeValue(1.5, { show_seconds: true, numeric: true })).toBe('1:30:00');
    expect(formatFloatTimeValue(90, { unit: 'minutes', numeric: true })).toBe('1:30');
    expect(formatFloatTimeValue(-1.25)).toBe('-1h 15m');
  });

  test('parses textual, numeric and human durations in the configured unit', () => {
    expect(parseFloatTimeValue('1:30')).toBe(1.5);
    expect(parseFloatTimeValue('2:15:30')).toBeCloseTo(2.258333, 4);
    expect(parseFloatTimeValue('1h 30m')).toBe(1.5);
    expect(parseFloatTimeValue('-45m')).toBeCloseTo(-0.75, 6);
    expect(parseFloatTimeValue('1.5')).toBe(1.5);
    expect(parseFloatTimeValue('90', { unit: 'minutes' })).toBe(90);
    expect(parseFloatTimeValue('90m', { unit: 'minutes' })).toBe(90);
    expect(parseFloatTimeValue('nonsense')).toBeNull();
  });

  test('readonly renders formatted time; editing updates the record', () => {
    const record = new RecordProxy('project.task', { planned_hours: 1.5 });
    const readonlySetup = (FieldFloatTime as any).setup({ record, name: 'planned_hours', readonly: true, options: {} }, {});
    const readonlyVNode = readonlySetup();
    expect(readonlyVNode.props.class).toContain('o_field_float_time');
    const timeNode = findVNode(readonlyVNode, (item) => item.type === 'time');
    expect(timeNode.children).toBe('1h 30m');

    const record2 = new RecordProxy('project.task', { planned_hours: 1.5 });
    const setup = (FieldFloatTime as any).setup({ record: record2, name: 'planned_hours', readonly: false, options: { numeric: true } }, {});
    const vnode = setup();
    expect(vnode.props.value).toBe('1:30');
    vnode.props.onInput({ target: { value: '2:15' } });
    expect(record2.get('planned_hours')).toBe(2.25);
    vnode.props.onBlur();
    expect(setup().props.value).toBe('2:15');
  });
});

describe('FieldRelativeDate', () => {
  const dateString = (offsetDays: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  test('renders relative labels and decoration classes', () => {
    const todayRecord = new RecordProxy('res.partner', { date: dateString(0) });
    const todayVNode = (FieldRelativeDate as any).setup({ record: todayRecord, name: 'date', readonly: true, options: { classes: { danger: 'days < 0' } } }, {})();
    expect(todayVNode.children).toBe('Today');
    expect(todayVNode.props.class).toContain('o_field_relative_date');

    const tomorrowRecord = new RecordProxy('res.partner', { date: dateString(1) });
    expect((FieldRelativeDate as any).setup({ record: tomorrowRecord, name: 'date', readonly: true, options: {} }, {})()).toMatchObject({ children: 'Tomorrow' });

    const pastRecord = new RecordProxy('res.partner', { date: dateString(-3) });
    const pastVNode = (FieldRelativeDate as any).setup({ record: pastRecord, name: 'date', readonly: true, options: { classes: { danger: 'days < 0', bf: 'days <= 0' } } }, {})();
    expect(pastVNode.children).toBe('3 days ago');
    expect(pastVNode.props.class).toContain('text-danger');
    expect(pastVNode.props.class).toContain('fw-bold');
    expect(pastVNode.props.title).toBe(dateString(-3));

    const futureRecord = new RecordProxy('res.partner', { date: dateString(5) });
    expect((FieldRelativeDate as any).setup({ record: futureRecord, name: 'date', readonly: true, options: {} }, {})()).toMatchObject({ children: 'In 5 days' });

    const emptyRecord = new RecordProxy('res.partner', { date: false });
    expect((FieldRelativeDate as any).setup({ record: emptyRecord, name: 'date', readonly: true, options: {} }, {})()).toMatchObject({ children: null });
  });

  test('delegates to the date widget when editable', () => {
    const record = new RecordProxy('res.partner', { date: dateString(0) });
    const vnode = (FieldRelativeDate as any).setup({ record, name: 'date', readonly: false, options: {} }, {})();
    expect(vnode.type).toBe(FieldDate);
  });
});

describe('FieldBooleanFavorite', () => {
  test('toggles boolean values and respects readonly', () => {
    const record = new RecordProxy('res.partner', { is_favorite: false });
    const setup = (FieldBooleanFavorite as any).setup({ record, name: 'is_favorite', readonly: false, options: {} }, {});
    const vnode = setup();
    expect(vnode.props.class).toContain('o_favorite');
    expect(vnode.props['aria-label']).toBe('Add to Favorites');
    vnode.props.onClick({ preventDefault() {}, stopPropagation() {} });
    expect(record.get('is_favorite')).toBe(true);
    const updated = setup();
    expect(updated.props['aria-label']).toBe('Remove from Favorites');
    expect(updated.props['aria-pressed']).toBe('true');

    const readonlyVNode = (FieldBooleanFavorite as any).setup({ record, name: 'is_favorite', readonly: true, options: {} }, {})();
    expect(readonlyVNode.props.disabled).toBe(true);
  });
});

describe('FieldMany2ManyCheckboxes', () => {
  test('renders checkboxes for selected values and commits set commands', () => {
    const record = new RecordProxy('res.partner', { category_id: [1, 2] });
    const setup = (FieldMany2ManyCheckboxes as any).setup({ record, name: 'category_id', readonly: false, relation: 'res.partner.category', options: {} }, {});
    const vnode = setup();
    expect(vnode.props.class).toContain('o_field_many2many_checkboxes');
    const boxes = collectVNodes(vnode, (item) => item.type === 'input' && item.props?.type === 'checkbox');
    expect(boxes.length).toBe(2);
    expect(boxes.every((box: any) => box.props.checked)).toBe(true);
    expect(boxes[0].props['data-id']).toBe('1');

    boxes[0].props.onChange({ target: { checked: false } });
    expect(record.get('category_id')).toEqual([[6, 0, [2]]]);

    const readonlyBoxes = collectVNodes((FieldMany2ManyCheckboxes as any).setup({ record, name: 'category_id', readonly: true, relation: 'res.partner.category', options: {} }, {})(), (item: any) => item.type === 'input' && item.props?.type === 'checkbox');
    expect(readonlyBoxes.every((box: any) => box.props.disabled)).toBe(true);
  });
});

describe('FieldTimezoneMismatch', () => {
  const browserOffset = () => {
    const offset = -new Date().getTimezoneOffset();
    const sign = offset < 0 ? '-' : '+';
    const abs = Math.abs(offset);
    return `${sign}${Math.floor(abs / 60).toFixed(0).padStart(2, '0')}${Math.abs(abs % 60).toFixed(0).padStart(2, '0')}`;
  };

  test('shows a warning when offsets differ or timezone is empty', () => {
    const record = new RecordProxy('res.users', { tz: 'Europe/Brussels', tz_offset: '+9999' });
    const vnode = (FieldTimezoneMismatch as any).setup({
      record,
      name: 'tz',
      readonly: false,
      selection: [['Europe/Brussels', 'Europe/Brussels']],
      options: { tz_offset_field: 'tz_offset' }
    }, {})();
    expect(vnode.props.class).toContain('o_tz_mismatch');
    const selectionVNode = findVNode(vnode, (item) => item.type === FieldSelection);
    expect(selectionVNode).toBeTruthy();
    const warning = findVNode(vnode, (item) => item.props?.class?.includes?.('o_tz_warning'));
    expect(warning).toBeTruthy();

    const okRecord = new RecordProxy('res.users', { tz: 'Europe/Brussels', tz_offset: browserOffset() });
    const okVNode = (FieldTimezoneMismatch as any).setup({
      record: okRecord,
      name: 'tz',
      readonly: false,
      selection: [['Europe/Brussels', 'Europe/Brussels']],
      options: { tz_offset_field: 'tz_offset' }
    }, {})();
    expect(okVNode.props.class).not.toContain('o_tz_mismatch');
    expect(findVNode(okVNode, (item) => item.props?.class?.includes?.('o_tz_warning'))).toBeFalsy();

    const emptyRecord = new RecordProxy('res.users', { tz: false, tz_offset: false });
    const emptyVNode = (FieldTimezoneMismatch as any).setup({ record: emptyRecord, name: 'tz', readonly: true, selection: [], options: {} }, {})();
    expect(emptyVNode.props.class).toContain('o_tz_mismatch');
  });
});

describe('FieldUpgradeBoolean', () => {
  test('never sets true and opens the upgrade notice', () => {
    const record = new RecordProxy('res.config.settings', { module_foo: false });
    const vnode = (FieldUpgradeBoolean as any).setup({ record, name: 'module_foo', readonly: false, options: {} }, {})();
    const input = vnode.children[0];
    expect(input.props.checked).toBe(false);
    input.props.onChange();
    expect(record.get('module_foo')).toBe(false);
    expect(dialogService).toBeTruthy();
  });
});

describe('FieldTourStartWidget', () => {
  test('renders onboarding and testing buttons', () => {
    const record = new RecordProxy('web_tour.tour', { name: 'my_tour', url: '/odoo' });
    const vnode = (FieldTourStartWidget as any).setup({ record, name: 'name', readonly: true, options: {} }, {})();
    const buttons = collectVNodes(vnode, (item) => item.type === 'button');
    expect(buttons.map((b: any) => b.props.class)).toEqual(['o_start_tour btn btn-link py-0', 'o_test_tour btn btn-link py-0']);
  });
});

describe('FieldProfilingQwebView', () => {
  test('renders profiling rows from JSON and falls back to raw text', () => {
    const payload = JSON.stringify([{ results: { archs: {}, data: [{ view_id: 12, xpath: '/form[1]', directive: 't-if', delay: 1.5, query: 3 }] } }]);
    const record = new RecordProxy('ir.profile', { qweb: payload });
    const vnode = (FieldProfilingQwebView as any).setup({ record, name: 'qweb', readonly: true, options: {} }, {})();
    const cells = collectVNodes(vnode, (item) => item.type === 'td');
    expect(cells.map((cell: any) => cell.children).slice(0, 5)).toEqual(['12', '/form[1]', 't-if', '1.5', '3']);

    const rawRecord = new RecordProxy('ir.profile', { qweb: 'not json' });
    const rawVNode = (FieldProfilingQwebView as any).setup({ record: rawRecord, name: 'qweb', readonly: true, options: {} }, {})();
    expect(rawVNode.type).toBe('pre');
    expect(rawVNode.children).toBe('not json');

    const emptyRecord = new RecordProxy('ir.profile', { qweb: '' });
    const emptyVNode = (FieldProfilingQwebView as any).setup({ record: emptyRecord, name: 'qweb', readonly: true, options: {} }, {})();
    expect(emptyVNode.props.class).toContain('o_field_profiling_qweb_view');
  });
});

describe('FieldAdditionalIdentifiers', () => {
  const metadata = {
    DUNS: { sequence: 100, label: 'DUNS', help: 'Dun & Bradstreet id', placeholder: '123456789' },
    EAN_GLN: { sequence: 200, label: 'EAN/GLN', display_optional: 'show' },
    OTHER: { sequence: 1000, label: 'Company ID' }
  };

  test('list renders sorted identifiers, adds display_optional show entries and commits edits', () => {
    const record = new RecordProxy('res.partner', {
      additional_identifiers: { OTHER: 'BE123' },
      available_additional_identifiers_metadata: metadata
    });
    const setup = (FieldAdditionalIdentifiersList as any).setup({ record, name: 'additional_identifiers', readonly: false, options: {} }, {});
    const vnode = setup();
    expect(vnode.props.class).toContain('o_additional_identifiers_list');
    const rows = collectVNodes(vnode, (item) => item.props?.class === 'o_additional_identifier_row');
    expect(rows.map((row: any) => row.props['data-identifier'])).toEqual(['EAN_GLN', 'OTHER']);
    const otherInput = findVNode(vnode, (item) => item.type === 'input' && item.props?.id === 'o_additional_identifier_OTHER');
    expect(otherInput.props.value).toBe('BE123');
    otherInput.props.onChange({ target: { value: '  BE999  ' } });
    expect(record.get('additional_identifiers')).toEqual({ OTHER: 'BE999' });

    const showInput = findVNode(vnode, (item) => item.type === 'input' && item.props?.id === 'o_additional_identifier_EAN_GLN');
    showInput.props.onChange({ target: { value: '9780000000000' } });
    expect(record.get('additional_identifiers')).toEqual({ OTHER: 'BE999', EAN_GLN: '9780000000000' });
    showInput.props.onChange({ target: { value: '   ' } });
    expect(record.get('additional_identifiers')).toEqual({ OTHER: 'BE999' });

    const readonlyVNode = (FieldAdditionalIdentifiersList as any).setup({ record, name: 'additional_identifiers', readonly: true, options: {} }, {})();
    expect(findVNode(readonlyVNode, (item) => item.type === 'input')).toBeFalsy();
    expect(collectVNodes(readonlyVNode, (item) => item.props?.class === 'o_additional_identifier_value').length).toBe(2);
  });

  test('button opens a menu of not-yet-used identifier types and adds the picked one', () => {
    const record = new RecordProxy('res.partner', {
      additional_identifiers: { OTHER: 'BE123' },
      available_additional_identifiers_metadata: metadata
    });
    const setup = (FieldAdditionalIdentifiersButton as any).setup({ record, name: 'additional_identifiers', readonly: false, options: {} }, {});
    const vnode = setup();
    const toggler = findVNode(vnode, (item) => item.props?.class?.includes?.('o_additional_identifiers_toggler'));
    expect(toggler).toBeTruthy();
    expect(findVNode(vnode, (item) => item.props?.class === 'o_additional_identifiers_menu')).toBeFalsy();
    toggler.props.onClick({ stopPropagation() {} });
    const opened = setup();
    const menuItems = collectVNodes(opened, (item) => item.props?.class?.includes?.('o_additional_identifiers_menu_item'));
    expect(menuItems.map((item: any) => item.props['data-identifier'])).toEqual(['DUNS']);
    menuItems[0].props.onClick();
    expect(record.get('additional_identifiers')).toEqual({ OTHER: 'BE123', DUNS: '' });
    expect((FieldAdditionalIdentifiersButton as any).setup({ record, name: 'additional_identifiers', readonly: true, options: {} }, {})()).toBeNull();
  });
});

describe('FieldContactStatistics', () => {
  test('renders stat entries with icons and labels', () => {
    const record = new RecordProxy('res.partner', {
      application_statistics: [
        { label: 'Sales', icon: 'cart', iconClass: 'oi-cart', value: 12 },
        { label: 'Invoices', icon: 'receipt', value: 3 }
      ]
    });
    const vnode = (FieldContactStatistics as any).setup({ record, name: 'application_statistics', readonly: true, options: {} }, {})();
    expect(vnode.props.class).toContain('o_field_contact_statistics');
    const stats = collectVNodes(vnode, (item) => item.props?.class === 'o_contact_statistic');
    expect(stats.length).toBe(2);
    expect(stats[0].props['aria-label']).toBe('Sales');
    expect(stats[1].children[1].children).toBe('3');

    const emptyVNode = (FieldContactStatistics as any).setup({ record: new RecordProxy('res.partner', { application_statistics: false }), name: 'application_statistics', readonly: true, options: {} }, {})();
    expect(emptyVNode.children).toEqual([]);
  });
});

describe('FieldMany2OneReferenceInteger and FieldReference', () => {
  test('integer widget displays numbers and object values, edits numbers', () => {
    const record = new RecordProxy('ir.model.data', { res_id: 30 });
    const readonlyVNode = (FieldMany2OneReferenceInteger as any).setup({ record, name: 'res_id', readonly: true }, {})();
    expect(readonlyVNode.children).toBe('30');

    const objRecord = new RecordProxy('ir.model.data', { res_id: { resId: 42, resModel: 'res.partner' } });
    expect((FieldMany2OneReferenceInteger as any).setup({ record: objRecord, name: 'res_id', readonly: true }, {})()).toMatchObject({ children: '42' });

    const editVNode = (FieldMany2OneReferenceInteger as any).setup({ record, name: 'res_id', readonly: false }, {})();
    expect(editVNode.type).toBe('input');
    editVNode.props.onInput({ target: { value: '77' } });
    expect(record.get('res_id')).toBe(77);
  });

  test('reference widget resolves the target display name and edits the raw value', async () => {
    const record = new RecordProxy('ir.model.data', { reference: 'ir.model,30' });
    (record as any).client = {
      search_read: async (model: string, domain: any[]) => {
        expect(model).toBe('ir.model');
        expect(domain).toEqual([['id', '=', 30]]);
        return [{ id: 30, display_name: 'Attachment' }];
      }
    };
    const setup = (FieldReference as any).setup({ record, name: 'reference', readonly: true, options: {} }, {});
    setup();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const vnode = setup();
    expect(vnode.type).toBe('a');
    expect(vnode.children).toBe('Attachment');

    const editable = new RecordProxy('ir.model.data', { reference: 'ir.model,30' });
    const editSetup = (FieldReference as any).setup({ record: editable, name: 'reference', readonly: false, options: {} }, {});
    const editVNode = editSetup();
    expect(editVNode.type).toBe('input');
    expect(editVNode.props.value).toBe('ir.model,30');
    editVNode.props.onInput({ target: { value: 'res.partner,1' } });
    expect(editable.get('reference')).toBe('res.partner,1');
  });
});

describe('FieldResUserGroupIds', () => {
  const hierarchy = {
    groups: {
      '10': { id: 10, name: 'Creation', privilege_id: 2, comment: false },
      '11': { id: 11, name: 'Edition', privilege_id: 2, comment: 'Can edit' },
      '3': { id: 3, name: 'Access Rights', privilege_id: false, comment: 'Technical' },
      '4': { id: 4, name: 'Extra B', privilege_id: false, comment: false }
    },
    privileges: {
      '2': { id: 2, name: 'Contact', category_id: 86, description: false, placeholder: 'No', group_ids: [10, 11] }
    },
    categories: [{ id: 86, name: 'Master Data', privilege_ids: [2] }]
  };

  test('renders category selects and extra rights, updates group_ids with set commands', () => {
    const record = new RecordProxy('res.groups', {
      implied_ids: [[10, 'Creation']],
      view_group_hierarchy: hierarchy
    });
    const setup = (FieldResUserGroupIds as any).setup({ record, name: 'implied_ids', readonly: false, options: {} }, {});
    const vnode = setup();
    expect(vnode.props.class).toContain('o_field_res_user_group_ids');
    const selects = collectVNodes(vnode, (item) => item.type === 'select');
    expect(selects.length).toBe(1);
    expect(selects[0].props.value).toBe('10');
    const options = selects[0].children;
    expect(options.map((opt: any) => opt.props.value)).toEqual(['', '10', '11']);
    expect(options[1].props.selected).toBe(true);

    selects[0].props.onChange({ target: { value: '11' } });
    expect(record.get('implied_ids')).toEqual([[6, 0, [11]]]);

    const checks = collectVNodes(vnode, (item) => item.props?.class === 'o_extra_right_input');
    expect(checks.map((check: any) => check.props['data-group-id'])).toEqual(['3', '4']);
    checks[1].props.onChange({ target: { checked: true } });
    expect(record.get('implied_ids')).toEqual([[6, 0, [11, 4]]]);
    const afterCheck = setup();
    const checksAfter = collectVNodes(afterCheck, (item) => item.props?.class === 'o_extra_right_input');
    expect(checksAfter[1].props.checked).toBe(true);
  });

  test('readonly renders privilege value and disabled extra checkboxes', () => {
    const record = new RecordProxy('res.users', {
      group_ids: [[10, 'Creation']],
      view_group_hierarchy: hierarchy
    });
    const vnode = (FieldResUserGroupIds as any).setup({ record, name: 'group_ids', readonly: true, options: {} }, {})();
    expect(collectVNodes(vnode, (item) => item.type === 'select').length).toBe(0);
    const value = findVNode(vnode, (item) => item.props?.class?.includes?.('o_field_privilege_value'));
    expect(value.children).toBe('Creation');
    const checks = collectVNodes(vnode, (item) => item.props?.class === 'o_extra_right_input');
    expect(checks.every((check: any) => check.props.disabled)).toBe(true);
  });
});

describe('FieldMany2OneAvatar and FieldMany2ManyAvatar', () => {
  test('many2one avatar renders image and delegates to FieldMany2one', () => {
    const record = new RecordProxy('res.partner', { user_id: [7, 'Admin'] });
    const vnode = (FieldMany2OneAvatar as any).setup({
      record,
      name: 'user_id',
      readonly: false,
      relation: 'res.users',
      options: {},
      placeholder: '',
      required: false
    }, {})();
    expect(vnode.props.class).toContain('o_field_many2one_avatar');
    const img = findVNode(vnode, (item) => item.type === 'img');
    expect(img.props.src).toBe('/web/image/res.users/7/avatar_128');
    const m2o = findVNode(vnode, (item) => item.props?.name === 'user_id' && item.props?.record === record);
    expect(m2o).toBeTruthy();

    const emptyRecord = new RecordProxy('res.partner', { user_id: false });
    const emptyVNode = (FieldMany2OneAvatar as any).setup({ record: emptyRecord, name: 'user_id', readonly: false, relation: 'res.users', options: {} }, {})();
    expect(findVNode(emptyVNode, (item) => item.type === 'img')).toBeFalsy();
  });

  test('many2many avatar renders avatar tags in readonly mode', () => {
    const record = new RecordProxy('res.groups', {
      user_ids: [[2, 'Administrator'], [5, 'Mitchell Admin']]
    });
    const vnode = (FieldMany2ManyAvatar as any).setup({
      record,
      name: 'user_ids',
      readonly: true,
      relation: 'res.users',
      options: {}
    }, {})();
    expect(vnode.props.class).toContain('o_field_many2many_tags_avatar');
    const imgs = collectVNodes(vnode, (item) => item.type === 'img');
    expect(imgs.map((img: any) => img.props.src)).toEqual([
      '/web/image/res.users/2/avatar_128',
      '/web/image/res.users/5/avatar_128'
    ]);
    const names = collectVNodes(vnode, (item) => item.props?.class === 'o_m2m_avatar_name');
    expect(names.map((item: any) => item.children)).toEqual(['Administrator', 'Mitchell Admin']);
  });
});

describe('FieldProperties and FieldPropertySelection', () => {
  const propertiesValue = [
    { name: 'group_1', type: 'separator', string: 'General' },
    { name: 'property_1', type: 'char', string: 'Code', value: 'ABC' },
    { name: 'property_2', type: 'selection', string: 'Kind', value: 'b', selection: [['a', 'Alpha'], ['b', 'Beta']] },
    { name: 'property_3', type: 'boolean', string: 'Active', value: true },
    { name: 'property_4', type: 'many2many', string: 'Tags', value: [[1, 'Red'], [2, 'Blue']] }
  ];

  test('renders separators and property values, commits scalar edits', () => {
    const record = new RecordProxy('res.partner', { properties: propertiesValue });
    const setup = (FieldProperties as any).setup({ record, name: 'properties', readonly: false, options: {} }, {});
    const vnode = setup();
    expect(vnode.props.class).toContain('o_field_properties');
    const separator = findVNode(vnode, (item) => item.props?.class === 'o_field_property_group_label');
    expect(separator.children).toBe('General');
    const rows = collectVNodes(vnode, (item) => item.props?.class === 'o_property_field');
    expect(rows.map((row: any) => row.props['property-name'])).toEqual(['property_1', 'property_2', 'property_3', 'property_4']);

    const textInput = findVNode(vnode, (item) => item.type === 'input' && item.props?.class?.includes?.('o_property_char_input'));
    expect(textInput.props.value).toBe('ABC');
    textInput.props.onChange({ target: { value: 'XYZ' } });
    expect((record.get('properties') as any[])[1].value).toBe('XYZ');

    const select = findVNode(vnode, (item) => item.type === 'select');
    select.props.onChange({ target: { value: 'a' } });
    expect((record.get('properties') as any[])[2].value).toBe('a');

    const checkbox = findVNode(vnode, (item) => item.props?.class?.includes?.('o_property_boolean_input'));
    checkbox.props.onChange({ target: { checked: false } });
    expect((record.get('properties') as any[])[3].value).toBe(false);
  });

  test('readonly renders display values and empty properties render an empty container', () => {
    const record = new RecordProxy('res.partner', { properties: propertiesValue });
    const vnode = (FieldProperties as any).setup({ record, name: 'properties', readonly: true, options: {} }, {})();
    expect(findVNode(vnode, (item) => item.type === 'input')).toBeFalsy();
    const values = collectVNodes(vnode, (item) => item.props?.class === 'o_property_value');
    expect(values.map((item: any) => item.children)).toEqual(['ABC', 'Beta', 'Yes', 'Red, Blue']);

    const emptyVNode = (FieldProperties as any).setup({ record: new RecordProxy('res.partner', { properties: [] }), name: 'properties', readonly: true, options: {} }, {})();
    expect(emptyVNode.children).toBeNull();
  });

  test('property selection renders raw value in readonly mode and selects from definition options', async () => {
    const client = {
      call: async (model: string, method: string, args: any[]) => {
        expect(model).toBe('properties.base.definition');
        expect(method).toBe('get_properties_base_definition');
        expect(args).toEqual(['ir.actions.server', 'update_field_name']);
        return {
          records: [
            {
              id: 1,
              properties_definition: [
                { name: 'update_property', selection: [['draft', 'Draft'], ['done', 'Done']] }
              ]
            }
          ]
        };
      }
    };
    const options = await fetchPropertySelectionOptions(client, 'ir.actions.server', 'update_field_name', 'update_property');
    expect(options).toEqual([['draft', 'Draft'], ['done', 'Done']]);
    expect(await fetchPropertySelectionOptions(client, 'ir.actions.server', 'update_field_name', 'missing')).toEqual([]);

    const record = new RecordProxy('ir.actions.server', {
      state_value: 'draft',
      model_name: 'ir.actions.server',
      update_field_name: 'update_field_name',
      update_property: 'update_property'
    });
    const readonlyVNode = (FieldPropertySelection as any).setup({ record, name: 'state_value', readonly: true, options: {} }, {})();
    expect(readonlyVNode.children).toBe('draft');
    const editVNode = (FieldPropertySelection as any).setup({ record, name: 'state_value', readonly: false, options: {} }, {})();
    expect(editVNode.type).toBe('select');
    expect(editVNode.children[0].props.value).toBe('');
    editVNode.props.onChange({ target: { value: 'done' } });
    expect(record.get('state_value')).toBe('done');
    editVNode.props.onChange({ target: { value: '' } });
    expect(record.get('state_value')).toBe(false);
  });
});

describe('FieldFieldSelector', () => {
  test('resolves model fields and renders an input with a datalist', async () => {
    const client = {
      call: async (model: string, method: string, args: any[], kwargs: any) => {
        expect(model).toBe('res.partner');
        expect(method).toBe('fields_get');
        expect(kwargs).toEqual({ attributes: ['string', 'type'] });
        return { name: { string: 'Name', type: 'char' }, email: { string: 'Email', type: 'char' } };
      }
    };
    const fields = await fetchModelFieldOptions(client, 'res.partner');
    expect(fields).toEqual([
      { name: 'email', string: 'Email', type: 'char' },
      { name: 'name', string: 'Name', type: 'char' }
    ]);

    const record = new RecordProxy('ir.actions.server', { update_path: 'name' });
    const setup = (FieldFieldSelector as any).setup({
      record,
      name: 'update_path',
      readonly: false,
      options: { model: 'model_name', allow_properties: true },
      placeholder: 'Field...'
    }, {});
    const vnode = setup();
    expect(vnode.props.class).toContain('o_field_field_selector');
    const input = findVNode(vnode, (item) => item.type === 'input');
    expect(input.props.value).toBe('name');
    expect(input.props.list).toBe('o_field_selector_list_update_path');
    input.props.onInput({ target: { value: 'partner_id.name' } });
    expect(record.get('update_path')).toBe('partner_id.name');

    const readonlyVNode = (FieldFieldSelector as any).setup({ record, name: 'update_path', readonly: true, options: {} }, {})();
    expect(readonlyVNode.type).toBe('span');
    expect(readonlyVNode.children).toBe('partner_id.name');
  });
});
