import { DomainNode, DomainLogicalOperator } from './ast.js';

export class DomainParseError extends Error {
  constructor(message: string, public readonly position?: number) {
    super(message);
    this.name = 'DomainParseError';
  }
}

interface DomainToken {
  type: 'string' | 'number' | 'identifier' | 'punct' | 'eof';
  value: any;
  position: number;
}

const LOGICAL_OPERATORS = new Set<DomainLogicalOperator>(['&', '|', '!']);
const ESCAPE_MAP: Record<string, string> = {
  n: '\n',
  t: '\t',
  r: '\r',
  b: '\b',
  f: '\f',
  v: '\v',
  '\\': '\\',
  "'": "'",
  '"': '"',
};

function tokenizeDomain(input: string): DomainToken[] {
  const tokens: DomainToken[] = [];
  let i = 0;

  const fail = (message: string, position = i): never => {
    throw new DomainParseError(`${message} at position ${position}`, position);
  };

  while (i < input.length) {
    const char = input[i];
    if (/\s/.test(char)) {
      i++;
      continue;
    }
    if (char === '#' ) {
      while (i < input.length && input[i] !== '\n') i++;
      continue;
    }
    if (char === "'" || char === '"') {
      const quote = char;
      const start = i;
      i++;
      let value = '';
      let closed = false;
      while (i < input.length) {
        const current = input[i];
        if (current === quote) {
          i++;
          closed = true;
          break;
        }
        if (current === '\\') {
          i++;
          if (i >= input.length) break;
          const next = input[i];
          if (next === '\n') {
            i++;
            continue;
          }
          if (next === 'x' || next === 'u' || next === 'U') {
            const width = next === 'x' ? 2 : next === 'u' ? 4 : 8;
            const hex = input.slice(i + 1, i + 1 + width);
            if (!new RegExp(`^[0-9a-fA-F]{${width}}$`).test(hex)) {
              fail(`Invalid \\${next} escape in string`, i - 1);
            }
            const codePoint = parseInt(hex, 16);
            try {
              value += String.fromCodePoint(codePoint);
            } catch (_error) {
              fail(`Invalid Unicode code point in string`, i - 1);
            }
            i += 1 + width;
            continue;
          }
          value += ESCAPE_MAP[next] ?? next;
          i++;
          continue;
        }
        value += current;
        i++;
      }
      if (!closed) fail('Unterminated string literal', start);
      tokens.push({ type: 'string', value, position: start });
      continue;
    }
    if (/[0-9]/.test(char) || (char === '.' && /[0-9]/.test(input[i + 1] || ''))) {
      const start = i;
      let raw = '';
      if (input[i] === '0' && /[xX]/.test(input[i + 1] || '')) {
        raw += input.slice(i, i + 2);
        i += 2;
        while (i < input.length && /[0-9a-fA-F]/.test(input[i])) raw += input[i++];
        const number = parseInt(raw.slice(2), 16);
        if (!Number.isFinite(number)) fail('Invalid hexadecimal literal', start);
        tokens.push({ type: 'number', value: number, position: start });
        continue;
      }
      while (i < input.length && /[0-9]/.test(input[i])) raw += input[i++];
      if (input[i] === '.') {
        raw += input[i++];
        while (i < input.length && /[0-9]/.test(input[i])) raw += input[i++];
      }
      if (input[i] === 'e' || input[i] === 'E') {
        let exponentRaw = input[i];
        let lookahead = i + 1;
        if (input[lookahead] === '+' || input[lookahead] === '-') {
          exponentRaw += input[lookahead];
          lookahead++;
        }
        if (/[0-9]/.test(input[lookahead] || '')) {
          exponentRaw += input[lookahead];
          lookahead++;
          while (lookahead < input.length && /[0-9]/.test(input[lookahead])) {
            exponentRaw += input[lookahead++];
          }
          raw += exponentRaw;
          i = lookahead;
        }
      }
      const number = Number(raw);
      if (!Number.isFinite(number)) fail(`Invalid numeric literal '${raw}'`, start);
      tokens.push({ type: 'number', value: number, position: start });
      continue;
    }
    if (/[A-Za-z_]/.test(char)) {
      const start = i;
      let word = '';
      while (i < input.length && /[A-Za-z0-9_]/.test(input[i])) word += input[i++];
      tokens.push({ type: 'identifier', value: word, position: start });
      continue;
    }
    if ('[](){},:'.includes(char)) {
      tokens.push({ type: 'punct', value: char, position: i });
      i++;
      continue;
    }
    if (char === '+' || char === '-') {
      tokens.push({ type: 'punct', value: char, position: i });
      i++;
      continue;
    }
    fail(`Unexpected character '${char}' in domain`);
  }

  tokens.push({ type: 'eof', value: null, position: input.length });
  return tokens;
}

class DomainLiteralParser {
  private current = 0;

  constructor(
    private readonly tokens: DomainToken[],
    private readonly env: Record<string, any> | null
  ) {}

  private peek(offset = 0): DomainToken {
    return this.tokens[this.current + offset] || this.tokens[this.tokens.length - 1];
  }

  private consume(): DomainToken {
    return this.tokens[this.current++];
  }

  private match(type: DomainToken['type'], value?: any): boolean {
    const token = this.peek();
    if (token.type === type && (value === undefined || token.value === value)) {
      this.current++;
      return true;
    }
    return false;
  }

  private expect(type: DomainToken['type'], value?: any): DomainToken {
    const token = this.peek();
    if (token.type !== type || (value !== undefined && token.value !== value)) {
      const expected = value === undefined ? type : `'${value}'`;
      const actual = token.type === 'eof' ? 'end of input' : `'${token.value}'`;
      throw new DomainParseError(
        `Expected ${expected} in domain, got ${actual} at position ${token.position}`,
        token.position
      );
    }
    return this.consume();
  }

  parseDocument(): any[] {
    const value = this.parseValue();
    const trailing = this.peek();
    if (trailing.type !== 'eof') {
      throw new DomainParseError(
        `Unexpected token '${trailing.value}' after domain at position ${trailing.position}`,
        trailing.position
      );
    }
    if (!Array.isArray(value)) {
      throw new DomainParseError('Domain string must describe a list or tuple of conditions');
    }
    return value;
  }

  private parseValue(): any {
    const token = this.peek();
    if (token.type === 'string' || token.type === 'number') {
      this.current++;
      return token.value;
    }
    if (token.type === 'identifier') {
      this.current++;
      const name = String(token.value);
      if (name === 'True' || name === 'true') return true;
      if (name === 'False' || name === 'false') return false;
      if (name === 'None' || name === 'null') return null;
      if (this.env && Object.prototype.hasOwnProperty.call(this.env, name)) {
        return this.env[name];
      }
      throw new DomainParseError(
        `Unknown domain variable '${name}' at position ${token.position}`,
        token.position
      );
    }
    if (token.type === 'punct') {
      if (token.value === '[') return this.parseSequence('[', ']');
      if (token.value === '(') return this.parseSequence('(', ')');
      if (token.value === '{') return this.parseDictionary();
      if (token.value === '+' || token.value === '-') {
        this.current++;
        const next = this.peek();
        if (next.type !== 'number') {
          throw new DomainParseError(
            `Unary '${token.value}' must precede a number at position ${token.position}`,
            token.position
          );
        }
        this.current++;
        return token.value === '-' ? -next.value : next.value;
      }
      throw new DomainParseError(
        `Unexpected token '${token.value}' at position ${token.position}`,
        token.position
      );
    }
    throw new DomainParseError(
      `Unexpected ${token.type === 'eof' ? 'end of input' : `token '${token.value}'`} at position ${token.position}`,
      token.position
    );
  }

  private parseSequence(open: string, close: string): any[] {
    this.expect('punct', open);
    const values: any[] = [];
    if (this.match('punct', close)) return values;
    while (true) {
      values.push(this.parseValue());
      if (this.match('punct', close)) break;
      this.expect('punct', ',');
      if (this.match('punct', close)) break;
    }
    return values;
  }

  private parseDictionary(): Record<string, any> {
    this.expect('punct', '{');
    const result: Record<string, any> = {};
    if (this.match('punct', '}')) return result;
    while (true) {
      const keyToken = this.peek();
      let key: string;
      if (keyToken.type === 'string' || keyToken.type === 'identifier' || keyToken.type === 'number') {
        this.current++;
        key = String(keyToken.value);
      } else {
        throw new DomainParseError(
          `Expected dictionary key at position ${keyToken.position}`,
          keyToken.position
        );
      }
      this.expect('punct', ':');
      const value = this.parseValue();
      Object.defineProperty(result, key, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
      if (this.match('punct', '}')) break;
      this.expect('punct', ',');
      if (this.match('punct', '}')) break;
    }
    return result;
  }
}

function isValidDomainLeaf(node: any): boolean {
  return (
    Array.isArray(node) &&
    node.length >= 3 &&
    typeof node[0] === 'string' &&
    typeof node[1] === 'string'
  );
}

export class Domain {
  static parse(domain: any[]): DomainNode {
    if (!Array.isArray(domain) || domain.length === 0) {
      return { operator: '&', operands: [] };
    }

    const stack: DomainNode[] = [];

    for (let i = domain.length - 1; i >= 0; i--) {
      const term = domain[i];

      if (term === '&' || term === '|' || term === '!') {
        const op = term as DomainLogicalOperator;
        if (op === '!') {
          const operand = stack.pop();
          if (!operand) {
            throw new DomainParseError(`Invalid domain: '!' operator lacks operand`);
          }
          stack.push({ operator: '!', operands: [operand] });
        } else {
          const left = stack.pop();
          const right = stack.pop();
          if (!left || !right) {
            throw new DomainParseError(`Invalid domain: '${op}' operator lacks operands`);
          }
          stack.push({ operator: op, operands: [left, right] });
        }
      } else if (Array.isArray(term)) {
        stack.push(term as any);
      } else {
        throw new DomainParseError(`Invalid term in domain: ${String(term)}`);
      }
    }

    if (stack.length === 0) {
      return { operator: '&', operands: [] };
    }

    if (stack.length === 1) {
      return stack[0];
    }

    return {
      operator: '&',
      operands: stack.reverse(),
    };
  }

  static normalize(node: DomainNode): DomainNode {
    if (Array.isArray(node)) {
      if (!isValidDomainLeaf(node)) {
        throw new DomainParseError('Invalid domain leaf: expected [field, operator, value]');
      }
      return node;
    }
    if (!node || typeof node !== 'object') {
      throw new DomainParseError('Invalid domain node');
    }
    const operator = (node as any).operator;
    if (!LOGICAL_OPERATORS.has(operator)) {
      throw new DomainParseError(`Invalid logical operator: ${String(operator)}`);
    }
    if (!Array.isArray(node.operands)) {
      throw new DomainParseError(`Invalid operands for logical operator '${operator}'`);
    }
    const normalizedOperands = node.operands.map((op) => this.normalize(op));

    if (operator === '!') {
      if (normalizedOperands.length !== 1) {
        throw new DomainParseError(`Invalid domain: '!' operator requires exactly one operand`);
      }
      return { operator, operands: normalizedOperands };
    }

    if (normalizedOperands.length === 1) {
      return normalizedOperands[0];
    }

    return {
      operator,
      operands: normalizedOperands,
    };
  }

  static toRPC(node: DomainNode): any[] {
    if (Array.isArray(node)) {
      if (!isValidDomainLeaf(node)) {
        throw new DomainParseError('Invalid domain leaf for toRPC: expected [field, operator, value]');
      }
      return [node];
    }
    if (!node || typeof node !== 'object' || !Array.isArray((node as any).operands)) {
      throw new DomainParseError('Invalid domain node for toRPC');
    }

    const operator = (node as any).operator;
    if (!LOGICAL_OPERATORS.has(operator)) {
      throw new DomainParseError(`Invalid logical operator for toRPC: ${String(operator)}`);
    }

    if (operator === '!') {
      if (node.operands.length !== 1) {
        throw new DomainParseError(`Invalid domain: '!' operator requires exactly one operand`);
      }
      return ['!', ...this.toRPC(node.operands[0])];
    }

    const operands = node.operands;
    if (operands.length === 0) {
      return [];
    }
    if (operands.length === 1) {
      return this.toRPC(operands[0]);
    }

    const prefix = new Array(operands.length - 1).fill(operator);
    const serialized: any[] = [...prefix];
    for (const operand of operands) {
      serialized.push(...this.toRPC(operand));
    }
    return serialized;
  }

  private static unwrapComparisonValue(value: any): any {
    if (Array.isArray(value) && value.length === 2 && typeof value[1] === 'string') {
      return value[0];
    }
    return value;
  }

  private static equals(recordValue: any, expected: any): boolean {
    const left = this.unwrapComparisonValue(recordValue);
    const right = this.unwrapComparisonValue(expected);
    if (left === right) return true;
    if (left === null || left === undefined) return right === null || right === undefined;
    if (right === null || right === undefined) return false;
    if (typeof left === 'boolean' || typeof right === 'boolean') {
      if (typeof left === 'boolean' && typeof right === 'boolean') return left === right;
      if (typeof left === 'boolean' && typeof right === 'number') return (left ? 1 : 0) === right;
      if (typeof right === 'boolean' && typeof left === 'number') return left === (right ? 1 : 0);
      return false;
    }
    if (
      (typeof left === 'number' && typeof right === 'string') ||
      (typeof left === 'string' && typeof right === 'number')
    ) {
      if (
        String(left).trim() !== '' &&
        String(right).trim() !== '' &&
        Number.isFinite(Number(left)) &&
        Number.isFinite(Number(right))
      ) {
        return Number(left) === Number(right);
      }
      return false;
    }
    if (Array.isArray(left) && Array.isArray(right)) {
      return left.length === right.length && left.every((item, index) => this.equals(item, right[index]));
    }
    return false;
  }

  private static includesValue(listValue: any, recordValue: any): boolean {
    if (!Array.isArray(listValue)) return false;
    if (Array.isArray(recordValue)) {
      return (
        recordValue.some((item) => listValue.some((entry) => this.equals(item, entry))) ||
        listValue.some((entry) => this.equals(recordValue, entry))
      );
    }
    return listValue.some((entry) => this.equals(recordValue, entry));
  }

  private static matchLike(recordValue: any, patternValue: any, caseInsensitive: boolean, exact: boolean): boolean {
    if (typeof recordValue !== 'string' || typeof patternValue !== 'string') return false;
    const source = caseInsensitive ? recordValue.toLowerCase() : recordValue;
    let pattern = caseInsensitive ? patternValue.toLowerCase() : patternValue;
    const hasWildcard = /[%_]/.test(pattern);
    if (!exact && !hasWildcard) {
      return source.includes(pattern);
    }
    let regex = exact ? '^' : '^.*';
    for (let i = 0; i < pattern.length; i++) {
      const char = pattern[i];
      if (char === '\\' && i + 1 < pattern.length) {
        regex += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      } else if (char === '%') {
        regex += '.*';
      } else if (char === '_') {
        regex += '.';
      } else {
        regex += char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }
    }
    regex += exact ? '$' : '.*$';
    try {
      return new RegExp(regex, 's').test(source);
    } catch (_error) {
      return false;
    }
  }

  static evaluate(node: DomainNode, record: Record<string, any>): boolean {
    if (Array.isArray(node)) {
      if (!isValidDomainLeaf(node)) {
        throw new DomainParseError('Invalid domain leaf: expected [field, operator, value]');
      }
      const [field, op, rawVal] = node;
      const readValue = (name: string) =>
        record && typeof (record as any).get === 'function' ? (record as any).get(name) : (record as any)?.[name];
      const recordVal = readValue(field);

      let val = rawVal;
      if (typeof rawVal === 'string' && rawVal.startsWith('$field:')) {
        val = readValue(rawVal.substring(7));
      }

      switch (op) {
        case '=':
          return this.equals(recordVal, val);
        case '!=':
          return !this.equals(recordVal, val);
        case '>':
          return recordVal > val;
        case '>=':
          return recordVal >= val;
        case '<':
          return recordVal < val;
        case '<=':
          return recordVal <= val;
        case 'in':
          return this.includesValue(val, recordVal);
        case 'not in':
          return !this.includesValue(val, recordVal);
        case 'like':
          return this.matchLike(recordVal, val, false, false);
        case 'ilike':
          return this.matchLike(recordVal, val, true, false);
        case '=like':
          return this.matchLike(recordVal, val, false, true);
        case '=ilike':
          return this.matchLike(recordVal, val, true, true);
        case 'child_of':
        case 'parent_of':
          throw new DomainParseError(`Domain operator '${op}' requires server-side hierarchical evaluation`);
        default:
          throw new DomainParseError(`Unsupported domain operator: ${String(op)}`);
      }
    }

    if (!node || typeof node !== 'object' || !Array.isArray((node as any).operands)) {
      throw new DomainParseError('Invalid domain node');
    }
    const operator = (node as any).operator;
    if (operator === '&') {
      return node.operands.every((op) => this.evaluate(op, record));
    }
    if (operator === '|') {
      return node.operands.some((op) => this.evaluate(op, record));
    }
    if (operator === '!') {
      if (node.operands.length !== 1) {
        throw new DomainParseError(`Invalid domain: '!' operator requires exactly one operand`);
      }
      return !this.evaluate(node.operands[0], record);
    }
    throw new DomainParseError(`Unsupported logical operator: ${String(operator)}`);
  }

  /**
   * Parses a Python-like Odoo domain string into a standard Javascript array.
   * String-aware: identifiers inside string literals are never rewritten.
   * Non-literal context variables (uid, active_id, ...) must be supplied in `env`.
   */
  static parseString(domainStr: string, env: Record<string, any> | null = null): any[] {
    if (domainStr === null || domainStr === undefined) return [];
    if (typeof domainStr !== 'string') {
      throw new DomainParseError('Domain string must be a string');
    }
    const trimmed = domainStr.trim();
    if (trimmed === '') return [];
    if (trimmed === '[]' || trimmed === '()') return [];
    const tokens = tokenizeDomain(trimmed);
    const parser = new DomainLiteralParser(tokens, env);
    return parser.parseDocument();
  }
}
