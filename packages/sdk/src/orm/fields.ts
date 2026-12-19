export class Fields {
  static Char = {
    parse(v: any): string {
      if (v === null || v === undefined) return '';
      return String(v);
    },
    format(v: string | null | undefined): string {
      return v ? String(v) : '';
    }
  };

  static Text = {
    parse(v: any): string {
      if (v === null || v === undefined) return '';
      return String(v);
    },
    format(v: string | null | undefined): string {
      return v ? String(v) : '';
    }
  };

  static Html = {
    parse(v: any): string {
      if (v === null || v === undefined) return '';
      return String(v);
    },
    format(v: string | null | undefined): string {
      return v ? String(v) : '';
    }
  };

  static Integer = {
    parse(v: any): number {
      if (v === null || v === undefined || v === '') return 0;
      const num = Math.round(Number(v));
      return Number.isFinite(num) ? num : 0;
    },
    format(v: number): string {
      return String(v);
    }
  };

  static Float = {
    parse(v: any): number {
      if (v === null || v === undefined || v === '') return 0.0;
      const num = Number(v);
      return Number.isFinite(num) ? num : 0.0;
    },
    format(v: number): string {
      return String(v);
    }
  };

  static Monetary = {
    parse(v: any): number {
      if (v === null || v === undefined || v === '') return 0.0;
      const num = Number(v);
      return Number.isFinite(num) ? num : 0.0;
    },
    format(v: number): string {
      return String(v);
    }
  };

  static Boolean = {
    parse(v: any): boolean {
      if (v === null || v === undefined) return false;
      if (typeof v === 'string') {
        const normalized = v.trim().toLowerCase();
        if (normalized === '' || normalized === '0' || normalized === 'false' || normalized === 'no' || normalized === 'off') {
          return false;
        }
        if (normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on') {
          return true;
        }
        return true;
      }
      return !!v;
    },
    format(v: boolean): string {
      return v ? 'Yes' : 'No';
    }
  };

  static Selection = {
    parse(v: any): string {
      if (v === null || v === undefined) return '';
      return String(v);
    },
    format(v: string | null | undefined): string {
      return v ? String(v) : '';
    }
  };

  static Date = {
    parse(v: any): string {
      if (!v) return '';
      if (v instanceof globalThis.Date) {
        if (Number.isNaN(v.getTime())) return '';
        return formatLocalDate(v);
      }
      return String(v).trim().split(/[ T]/)[0];
    },
    format(v: string | null | undefined): string {
      return v ? String(v) : '';
    }
  };

  static Datetime = {
    parse(v: any): string {
      if (!v) return '';
      if (v instanceof globalThis.Date) {
        if (Number.isNaN(v.getTime())) return '';
        return formatLocalDatetime(v);
      }
      return String(v).trim();
    },
    format(v: string | null | undefined): string {
      return v ? String(v) : '';
    }
  };

  static Many2one = {
    serialize(v: any): number | false {
      return normalizeRecordId(v);
    }
  };

  static One2many = {
    replaceWith(ids: number[]): any[] {
      return [[6, 0, ids]];
    },
    add(values: Record<string, any>): any[] {
      return [[0, 0, values]];
    },
    update(id: number, values: Record<string, any>): any[] {
      return [[1, id, values]];
    },
    remove(id: number): any[] {
      return [[2, id, 0]];
    }
  };

  static Many2many = {
    replaceWith(ids: number[]): any[] {
      return [[6, 0, ids]];
    },
    linkTo(id: number): any[] {
      return [[4, id, 0]];
    },
    unlink(id: number): any[] {
      return [[3, id, 0]];
    },
    add(values: Record<string, any>): any[] {
      return [[0, 0, values]];
    },
    update(id: number, values: Record<string, any>): any[] {
      return [[1, id, values]];
    },
    remove(id: number): any[] {
      return [[2, id, 0]];
    }
  };
}

function padNumber(value: number): string {
  return String(value).padStart(2, '0');
}

function formatLocalDate(value: Date): string {
  return `${value.getFullYear()}-${padNumber(value.getMonth() + 1)}-${padNumber(value.getDate())}`;
}

function formatLocalDatetime(value: Date): string {
  return `${formatLocalDate(value)} ${padNumber(value.getHours())}:${padNumber(value.getMinutes())}:${padNumber(value.getSeconds())}`;
}

function normalizeRecordId(value: any): number | false {
  let raw = value;
  if (Array.isArray(raw)) {
    if (raw.length === 0) return false;
    raw = raw[0];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) return false;
    raw = Number(trimmed);
  }
  if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0) {
    return raw;
  }
  return false;
}
