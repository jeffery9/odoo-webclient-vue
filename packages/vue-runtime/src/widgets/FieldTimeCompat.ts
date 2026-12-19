import { defineComponent, h, ref, onMounted, watch, getCurrentInstance, inject } from 'vue';
import { FieldSelection } from './FieldSelection.js';
import { FieldDate } from './datetime.js';
import { showWarningDialog } from '../components/OdooDialog.js';
import { relationSearchRead } from '../composables/relationRpc.js';
import { extractRelationIds } from './relationValue.js';
import { ACTION_MANAGER_KEY } from '../di.js';

interface DurationParts {
  negative: boolean;
  hours: number;
  minutes: number;
  seconds: number;
}

function parseDurationInput(input: string, unit: string): number | null {
  const raw = String(input ?? '').trim();
  if (raw === '') return null;
  const rest = raw.startsWith('-') || raw.startsWith('+') ? raw.slice(1) : raw;
  const sign = raw.startsWith('-') ? -1 : 1;

  // hh:mm[:ss]
  if (/^\d+(:\d{1,2}){1,2}$/.test(rest)) {
    const parts = rest.split(':').map((piece) => Number(piece));
    const hours = parts[0] || 0;
    const minutes = parts[1] || 0;
    const seconds = parts[2] || 0;
    if (minutes >= 60 || seconds >= 60) return null;
    const totalHours = hours + minutes / 60 + seconds / 3600;
    if (unit === 'minutes') return sign * totalHours * 60;
    if (unit === 'seconds') return sign * totalHours * 3600;
    return sign * totalHours;
  }

  // human duration: 1h 30m 15s
  const humanRegex = /(\d+(?:\.\d+)?)\s*([hms])/gi;
  const matches = Array.from(rest.matchAll(humanRegex));
  if (matches.length > 0 && matches.map((m) => m[0]).join('').replace(/\s+/g, '') === rest.replace(/\s+/g, '')) {
    let hours = 0;
    let minutes = 0;
    let seconds = 0;
    for (const match of matches) {
      const amount = Number(match[1]);
      const suffix = match[2].toLowerCase();
      if (suffix === 'h') hours += amount;
      else if (suffix === 'm') minutes += amount;
      else seconds += amount;
    }
    const totalHours = hours + minutes / 60 + seconds / 3600;
    if (unit === 'minutes') return sign * totalHours * 60;
    if (unit === 'seconds') return sign * totalHours * 3600;
    return sign * totalHours;
  }

  // plain number in the configured unit
  if (/^-?\d+(\.\d+)?$/.test(raw)) {
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  }
  return null;
}

function splitDuration(value: number, unit: string, showSeconds: boolean): DurationParts {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return { negative: false, hours: 0, minutes: 0, seconds: 0 };
  }
  let totalSeconds = unit === 'minutes' ? numeric * 60 : unit === 'seconds' ? numeric : numeric * 3600;
  let negative = false;
  if (totalSeconds < 0) {
    negative = true;
    totalSeconds = Math.abs(totalSeconds);
  }
  let hours = Math.floor(totalSeconds / 3600);
  let minutes = showSeconds ? Math.floor((totalSeconds % 3600) / 60) : Math.round((totalSeconds % 3600) / 60);
  let seconds = showSeconds ? Math.round(totalSeconds % 60) : 0;
  if (seconds === 60) {
    minutes += 1;
    seconds = 0;
  }
  if (minutes === 60) {
    hours += 1;
    minutes = 0;
  }
  return { negative, hours, minutes, seconds };
}

export function formatFloatTimeValue(value: any, options: Record<string, any> = {}): string {
  if (value === false || value === null || value === undefined || value === '') return '';
  const unit = options.unit || 'hours';
  const showSeconds = Boolean(options.show_seconds || options.showSeconds) || unit === 'seconds';
  const parts = splitDuration(Number(value), unit, showSeconds);
  const sign = parts.negative ? '-' : '';
  const numeric = Boolean(options.numeric);
  if (numeric || options.type === 'text') {
    const mm = String(parts.minutes).padStart(2, '0');
    if (showSeconds) {
      const ss = String(parts.seconds).padStart(2, '0');
      return `${sign}${parts.hours}:${mm}:${ss}`;
    }
    return `${sign}${parts.hours}:${mm}`;
  }
  const chunks: string[] = [];
  if (parts.hours > 0 || (parts.minutes === 0 && parts.seconds === 0)) chunks.push(`${parts.hours}h`);
  if (parts.minutes > 0) chunks.push(`${parts.minutes}m`);
  if (showSeconds && parts.seconds > 0) chunks.push(`${parts.seconds}s`);
  return `${sign}${chunks.join(' ')}`;
}

export function parseFloatTimeValue(input: string, options: Record<string, any> = {}): number | null {
  return parseDurationInput(input, options.unit || 'hours');
}

/** Odoo `float_time` widget: displays/edits a float as a duration. */
export const FieldFloatTime = defineComponent({
  name: 'FieldFloatTime',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) },
    placeholder: { type: String, default: '' }
  },
  setup(props) {
    const rawText = ref<string | null>(null);

    const currentFormatted = () => formatFloatTimeValue(props.record?.get(props.name), props.options || {});

    if (getCurrentInstance()) {
      watch(() => props.record?.get(props.name), () => {
        rawText.value = null;
      });
    }

    return () => {
      const formatted = currentFormatted();
      if (props.readonly) {
        return h('span', {
          class: 'o_field_float_time o_readonly',
          style: 'font-size: 13px; color: #1e293b;'
        }, h('time', null, formatted));
      }
      const shown = rawText.value !== null ? rawText.value : formatted;
      return h('input', {
        type: 'text',
        class: 'o_input o_field_float_time o_field_float_time_input',
        value: shown,
        placeholder: props.placeholder || '',
        autocomplete: 'off',
        title: formatted || undefined,
        style: 'padding: 4px 8px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 13px; width: 100%;',
        onInput: (e: any) => {
          const nextText = String(e.target.value ?? '');
          rawText.value = nextText;
          const parsed = parseFloatTimeValue(nextText, props.options || {});
          if (parsed !== null) {
            props.record?.set(props.name, parsed);
          }
        },
        onBlur: () => {
          rawText.value = null;
        }
      });
    };
  }
});

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function monthDiff(from: Date, to: Date): number {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(date.getDate(), lastDay));
  return result;
}

function formatRelativeDays(diffDays: number): string {
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays === -1) return 'Yesterday';
  const future = diffDays > 0;
  const absDays = Math.abs(diffDays);
  const today = startOfDay(new Date());
  const target = new Date(today);
  target.setDate(target.getDate() + diffDays);

  let unit: 'days' | 'weeks' | 'months' | 'years' = 'days';
  const weeksDiff = Math.floor(absDays / 7);
  if (weeksDiff > 1) {
    const monthsDiff = Math.abs(monthDiff(today, target));
    if (monthsDiff <= 1 && isWithinOneCalendarMonth(today, target)) {
      unit = 'weeks';
    } else if (Math.abs(target.getFullYear() - today.getFullYear()) <= 1) {
      const months = Math.abs(monthDiff(today, target));
      unit = months <= 1 && isWithinOneCalendarMonth(today, target) ? 'weeks' : (Math.abs(monthDiff(today, target)) <= 12 ? 'months' : 'years');
    } else {
      unit = 'years';
    }
  }
  let amount: number;
  if (unit === 'days') amount = absDays;
  else if (unit === 'weeks') amount = Math.max(1, Math.floor(absDays / 7));
  else if (unit === 'months') amount = Math.max(1, Math.abs(monthDiff(today, target)));
  else amount = Math.max(1, Math.abs(target.getFullYear() - today.getFullYear()));

  const unitLabel = amount === 1 ? unit.slice(0, -1) : unit;
  return future ? `In ${amount} ${unitLabel}` : `${amount} ${unitLabel} ago`;
}

function isWithinOneCalendarMonth(today: Date, target: Date): boolean {
  const start = addMonths(today, -1);
  const endBase = addMonths(today, 1);
  const end = new Date(endBase.getFullYear(), endBase.getMonth() + 1, 0);
  return target >= new Date(start.getFullYear(), start.getMonth(), start.getDate()) &&
    target <= new Date(end.getFullYear(), end.getMonth(), end.getDate());
}

function evaluateDaysExpr(expr: string, days: number): boolean {
  const trimmed = String(expr ?? '').trim();
  if (!trimmed) return false;
  try {
    const tokens = trimmed.split(/\|\||&&/);
    if (trimmed.includes('||')) {
      return trimmed.split('||').some((part) => evaluateDaysExpr(part, days));
    }
    if (trimmed.includes('&&')) {
      return trimmed.split('&&').every((part) => evaluateDaysExpr(part, days));
    }
    void tokens;
    const negated = trimmed.startsWith('!');
    const body = negated ? trimmed.slice(1).trim() : trimmed;
    let result = false;
    const match = body.match(/^days\s*(<=|>=|==|!=|<|>)\s*(-?\d+(?:\.\d+)?)$/);
    if (match) {
      const op = match[1];
      const operand = Number(match[2]);
      if (op === '<=') result = days <= operand;
      else if (op === '>=') result = days >= operand;
      else if (op === '==') result = days === operand;
      else if (op === '!=') result = days !== operand;
      else if (op === '<') result = days < operand;
      else if (op === '>') result = days > operand;
      return negated ? !result : result;
    }
    const bare = body.match(/^-?\d+$/);
    if (bare) {
      result = Number(body) !== 0;
      return negated ? !result : result;
    }
  } catch (_error) {
    return false;
  }
  return false;
}

const DECORATION_CLASSES: Record<string, string> = {
  bf: 'fw-bold',
  it: 'fst-italic',
  danger: 'text-danger',
  warning: 'text-warning',
  success: 'text-success',
  info: 'text-info',
  muted: 'text-muted',
  primary: 'text-primary',
  secondary: 'text-secondary'
};

/** Odoo `relative_date` widget: shows "In 4 days" / "3 days ago" in read-only mode. */
export const FieldRelativeDate = defineComponent({
  name: 'FieldRelativeDate',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) },
    placeholder: { type: String, default: '' },
    required: { type: Boolean, default: false }
  },
  setup(props) {
    return () => {
      if (!props.readonly) {
        return h(FieldDate, {
          record: props.record,
          name: props.name,
          readonly: false,
          options: props.options
        });
      }
      const raw = props.record?.get(props.name);
      if (!raw) {
        return h('div', { class: 'o_field_relative_date o_readonly' });
      }
      const parsedDate = new Date(String(raw).replace(' ', 'T'));
      if (Number.isNaN(parsedDate.getTime())) {
        return h('div', { class: 'o_field_relative_date o_readonly' }, String(raw));
      }
      const today = startOfDay(new Date());
      const target = startOfDay(parsedDate);
      const diffDays = Math.floor((target.getTime() - today.getTime()) / 86400000);
      const relative = formatRelativeDays(diffDays);
      const classes = (props.options && (props.options as any).classes) || {
        bf: 'days <= 0',
        danger: 'days < 0',
        warning: 'days == 0'
      };
      const classNames: string[] = ['o_field_relative_date', 'o_readonly'];
      for (const [decoration, expression] of Object.entries(classes)) {
        if (evaluateDaysExpr(String(expression), diffDays)) {
          classNames.push(DECORATION_CLASSES[decoration] || decoration);
        }
      }
      const numericDate = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
      return h('div', {
        class: classNames.join(' '),
        title: numericDate,
        style: 'font-size: 13px; color: #334155;'
      }, relative);
    };
  }
});

/** Odoo `boolean_favorite` widget: a star toggle. */
export const FieldBooleanFavorite = defineComponent({
  name: 'FieldBooleanFavorite',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    return () => {
      const checked = Boolean(props.record?.get(props.name));
      const label = checked ? 'Remove from Favorites' : 'Add to Favorites';
      const disabled = Boolean(props.readonly);
      return h('button', {
        type: 'button',
        class: ['o_favorite', 'btn', 'btn-link', 'btn-link-inline', 'o_field_boolean_favorite', checked ? 'o_favorite_on' : 'o_favorite_off', disabled ? 'pe-none o_disabled o_readonly' : ''].filter(Boolean).join(' '),
        title: label,
        'aria-label': label,
        'aria-pressed': checked ? 'true' : 'false',
        disabled,
        style: `border: none; background: none; cursor: ${disabled ? 'default' : 'pointer'}; padding: 0 2px; color: ${checked ? '#f59e0b' : '#94a3b8'}; font-size: 15px; line-height: 1;`,
        onClick: (e: MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          if (disabled) return;
          props.record?.set(props.name, !props.record?.get(props.name));
        }
      }, [h('i', { class: checked ? 'oi-filled' : 'oi', 'data-icon': 'star', role: 'img' }, checked ? '★' : '☆')]);
    };
  }
});

/** Odoo `many2many_checkboxes` widget: a checkbox list of relation records. */
export const FieldMany2ManyCheckboxes = defineComponent({
  name: 'FieldMany2ManyCheckboxes',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    relation: { type: String, default: '' },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    const items = ref<Array<{ id: number; display_name: string }>>([]);
    const loading = ref(false);

    const loadItems = async () => {
      if (!props.relation) return;
      loading.value = true;
      try {
        let domain: any[] = [];
        try {
          if (props.record?.evalDomainOf) {
            const evaluated = props.record.evalDomainOf(props.name);
            if (Array.isArray(evaluated)) domain = evaluated;
          }
        } catch (_error) {
          domain = [];
        }
        const rows = await relationSearchRead(props.record, props.relation, domain, ['display_name'], 1000);
        items.value = (rows || []).map((row: any) => ({
          id: row.id,
          display_name: String(row.display_name ?? row.name ?? row.id)
        }));
      } catch (_error) {
        items.value = [];
      } finally {
        loading.value = false;
      }
    };

    if (getCurrentInstance()) {
      onMounted(() => { void loadItems(); });
    }

    return () => {
      const selected = new Set(extractRelationIds(props.record?.get(props.name)));
      const merged = [...items.value];
      for (const id of selected) {
        if (!merged.some((item) => item.id === id)) {
          merged.push({ id, display_name: `Record ${id}` });
        }
      }
      return h('div', {
        class: 'o_field_many2many_checkboxes o_field_widget',
        'aria-atomic': 'true',
        'data-loading': loading.value ? '1' : '0'
      }, merged.map((item) => h('div', { key: item.id, class: 'form-check' }, [
        h('input', {
          type: 'checkbox',
          class: 'form-check-input o_m2m_checkbox',
          'data-id': String(item.id),
          checked: selected.has(item.id),
          disabled: Boolean(props.readonly),
          onChange: (e: any) => {
            if (props.readonly) return;
            const next = new Set<number>(extractRelationIds(props.record?.get(props.name)));
            if (e.target.checked) next.add(item.id);
            else next.delete(item.id);
            props.record?.set(props.name, [[6, 0, Array.from(next)]]);
          }
        }),
        h('label', {
          class: 'form-check-label o_form_label',
          style: 'font-weight: 400; font-size: 13px; color: #334155; margin-left: 6px;',
          onClick: () => {
            if (props.readonly) return;
            const next = new Set<number>(extractRelationIds(props.record?.get(props.name)));
            if (next.has(item.id)) next.delete(item.id);
            else next.add(item.id);
            props.record?.set(props.name, [[6, 0, Array.from(next)]]);
          }
        }, item.display_name)
      ])));
    };
  }
});

function browserOffsetString(): string {
  const offset = -new Date().getTimezoneOffset();
  const sign = offset < 0 ? '-' : '+';
  const abs = Math.abs(offset);
  const hours = Math.floor(abs / 60).toFixed(0).padStart(2, '0');
  const minutes = Math.abs(abs % 60).toFixed(0).padStart(2, '0');
  return `${sign}${hours}${minutes}`;
}

/** Odoo `timezone_mismatch` widget: selection with a warning icon when the
 *  user's timezone differs from the browser's timezone. */
export const FieldTimezoneMismatch = defineComponent({
  name: 'FieldTimezoneMismatch',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    required: { type: Boolean, default: false },
    selection: { type: Array, default: () => [] },
    placeholder: { type: String, default: '' },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    return () => {
      const options = (props.options || {}) as any;
      const tzOffsetField = options.tz_offset_field || 'tz_offset';
      const tz = props.record?.get(props.name);
      const userOffset = props.record?.get(tzOffsetField);
      let mismatch: boolean;
      if (userOffset && tz) {
        mismatch = browserOffsetString() !== String(userOffset);
      } else {
        mismatch = !tz;
      }
      const mismatchTitle = !tz
        ? 'Set a timezone on your user'
        : (options.mismatch_title || 'Timezone Mismatch : This timezone is different from that of your browser.\nPlease, set the same timezone as your browser\'s to avoid time discrepancies in your system.');
      return h('div', {
        class: ['o_field_timezone_mismatch', 'o_field_widget', mismatch ? 'o_tz_mismatch' : ''].filter(Boolean).join(' '),
        style: 'display: inline-flex; align-items: center; gap: 6px; width: 100%;'
      }, [
        h(FieldSelection, {
          record: props.record,
          name: props.name,
          readonly: props.readonly,
          required: props.required,
          selection: props.selection,
          placeholder: props.placeholder
        }),
        mismatch
          ? h('span', {
              class: 'o_tz_warning oi position-static align-self-center',
              'data-icon': 'warning',
              title: mismatchTitle,
              'aria-label': mismatchTitle,
              style: 'color: #d97706; font-size: 14px; cursor: help; flex-shrink: 0;'
            }, '⚠')
          : null
      ]);
    };
  }
});

/** Community `upgrade_boolean` widget: checking it opens an upgrade notice and
 *  leaves the value untouched. */
export const FieldUpgradeBoolean = defineComponent({
  name: 'FieldUpgradeBoolean',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    return () => {
      const checked = Boolean(props.record?.get(props.name));
      return h('div', {
        class: ['o_field_boolean', 'o_field_widget', 'o_upgrade_boolean', props.readonly ? 'o_readonly' : 'o_boolean_interactive'].join(' '),
        style: 'display: inline-flex; align-items: center;'
      }, [
        h('input', {
          type: 'checkbox',
          class: 'o_upgrade_boolean_input',
          checked,
          disabled: Boolean(props.readonly),
          onChange: () => {
            if (props.readonly) return;
            showWarningDialog({
              title: 'Upgrade required',
              message: 'This feature is not available in Odoo Community Edition. Upgrade to Enterprise to enable it.'
            });
            props.record?.set(props.name, false);
          }
        })
      ]);
    };
  }
});

/** Odoo `tour_start_widget`: Onboarding/Testing buttons of a web tour record. */
export const FieldTourStartWidget = defineComponent({
  name: 'FieldTourStartWidget',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    const instance = getCurrentInstance();
    const actionManager = (instance ? inject(ACTION_MANAGER_KEY, null) : null) as any;
    const startTour = (mode: 'manual' | 'auto') => {
      const tourName = String(props.record?.get(props.name) ?? '');
      const url = props.record?.get('url') || '';
      const message = mode === 'manual'
        ? `Guided tours are not supported yet by this client (tour "${tourName}").`
        : `Automated tour playback is not supported yet by this client (tour "${tourName}").`;
      showWarningDialog({ title: 'Tours', message });
      if (url && typeof window !== 'undefined' && actionManager && typeof actionManager.doAction === 'function') {
        void actionManager.doAction({ type: 'ir.actions.act_url', url, target: 'self' });
      }
    };
    return () => h('div', { class: 'o_tour_start_widget d-inline-flex gap-1' }, [
      h('button', {
        type: 'button',
        class: 'o_start_tour btn btn-link py-0',
        title: 'Start Tour',
        onClick: (e: MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          startTour('manual');
        }
      }, 'Onboarding'),
      h('button', {
        type: 'button',
        class: 'o_test_tour btn btn-link py-0',
        title: 'Test Tour',
        onClick: (e: MouseEvent) => {
          e.preventDefault();
          e.stopPropagation();
          startTour('auto');
        }
      }, 'Testing')
    ]);
  }
});

/** Odoo `profiling_qweb_view`: read-only rendering of a QWeb profiling payload. */
export const FieldProfilingQwebView = defineComponent({
  name: 'FieldProfilingQwebView',
  props: {
    record: { type: Object, required: true },
    name: { type: String, required: true },
    readonly: { type: Boolean, default: false },
    options: { type: Object, default: () => ({}) }
  },
  setup(props) {
    return () => {
      const raw = props.record?.get(props.name);
      if (!raw) {
        return h('div', { class: 'o_field_profiling_qweb_view o_readonly', style: 'color: #94a3b8; font-size: 13px;' }, 'No profiling data.');
      }
      let parsed: any = null;
      if (typeof raw === 'string') {
        try {
          parsed = JSON.parse(raw);
        } catch (_error) {
          parsed = null;
        }
      } else {
        parsed = raw;
      }
      const results = Array.isArray(parsed) && parsed[0] && parsed[0].results ? parsed[0].results : null;
      if (!results) {
        return h('pre', {
          class: 'o_field_profiling_qweb_view o_readonly',
          style: 'font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px; overflow-x: auto; white-space: pre-wrap;'
        }, String(raw));
      }
      const lines: any[] = Array.isArray(results.data) ? results.data : [];
      return h('div', {
        class: 'o_field_profiling_qweb_view o_readonly',
        style: 'max-height: 420px; overflow: auto; border: 1px solid #e2e8f0; border-radius: 6px; background: #f8fafc;'
      }, [
        h('table', {
          class: 'table o_profiling_table',
          style: 'width: 100%; border-collapse: collapse; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11px;'
        }, [
          h('thead', null, [h('tr', null, ['View', 'XPath', 'Directive', 'Delay (ms)', 'Queries'].map((title) => h('th', {
            key: title,
            style: 'text-align: left; padding: 6px 8px; border-bottom: 1px solid #e2e8f0; color: #475569; font-weight: 700; white-space: nowrap;'
          }, title)))]),
          h('tbody', null, lines.map((line: any, index: number) => h('tr', { key: index }, [
            h('td', { style: 'padding: 4px 8px; border-bottom: 1px solid #eef2f6; white-space: nowrap;' }, String(line.view_id ?? '')),
            h('td', { style: 'padding: 4px 8px; border-bottom: 1px solid #eef2f6;' }, String(line.xpath ?? '')),
            h('td', { style: 'padding: 4px 8px; border-bottom: 1px solid #eef2f6;' }, String(line.directive ?? '')),
            h('td', { style: 'padding: 4px 8px; border-bottom: 1px solid #eef2f6; text-align: right;' }, String(line.delay ?? '')),
            h('td', { style: 'padding: 4px 8px; border-bottom: 1px solid #eef2f6; text-align: right;' }, String(line.query ?? ''))
          ])))
        ])
      ]);
    };
  }
});
