import { ComparisonOperator, ExprNode } from './ast.js';

const MAX_EVAL_DEPTH = 128;
const BLOCKED_PROPERTIES = new Set(['__proto__', 'prototype', 'constructor']);
const BLOCKED_MEMBER_PROPERTIES = new Set([
  ...BLOCKED_PROPERTIES,
  'toString', 'valueOf', 'toLocaleString', '__defineGetter__', '__defineSetter__',
  '__lookupGetter__', '__lookupSetter__', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable',
]);

/** Python-like truthiness used by Odoo expressions and QWeb templates. */
export function pyTruthy(value: any): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return value.length > 0;
  if (typeof value === 'function') return true;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') {
    // Formatted record field references ({ value, raw_value }) are truthy
    // according to their raw value, like the underlying Python value.
    if (typeof (value as any).raw_value !== 'undefined' && typeof (value as any).value !== 'undefined') {
      return pyTruthy((value as any).raw_value);
    }
    // Objects (like Odoo formatted field references) may implement __bool__.
    if (typeof (value as any).__bool__ === 'function') {
      try {
        return !!(value as any).__bool__();
      } catch (_error) {
        return true;
      }
    }
    return Object.keys(value).length > 0;
  }
  return Boolean(value);
}

/** Python-like equality for the value shapes Odoo views work with. */
function isFormattedFieldRef(value: any): boolean {
  return !!value && typeof value === 'object' && !Array.isArray(value)
    && typeof (value as any).raw_value !== 'undefined'
    && typeof (value as any).value !== 'undefined';
}

export function pyEquals(left: any, right: any): boolean {
  if (left === null || left === undefined) return right === null || right === undefined;
  if (right === null || right === undefined) return false;
  if (left === right) return true;
  if (isFormattedFieldRef(left)) {
    // Formatted record field reference compared against a raw Python value.
    return pyEquals((left as any).raw_value, right);
  }
  if (isFormattedFieldRef(right)) {
    return pyEquals(left, (right as any).raw_value);
  }
  if (typeof left === 'boolean' || typeof right === 'boolean') {
    if (typeof left === 'boolean' && typeof right === 'boolean') return left === right;
    if (typeof left === 'boolean' && typeof right === 'number') return (left ? 1 : 0) === right;
    if (typeof right === 'boolean' && typeof left === 'number') return left === (right ? 1 : 0);
    return false;
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((item, index) => pyEquals(item, right[index]));
  }
  if (typeof left === 'object' && typeof right === 'object' && !Array.isArray(left) && !Array.isArray(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every(
      (key) => Object.prototype.hasOwnProperty.call(right, key) && pyEquals(left[key], right[key])
    );
  }
  return false;
}

function pyContains(container: any, item: any): boolean {
  if (container === null || container === undefined) return false;
  if (typeof container === 'string') return container.includes(String(item));
  if (Array.isArray(container)) return container.some((entry) => pyEquals(entry, item));
  if (typeof container === 'object') {
    if (typeof container.raw_value !== 'undefined' && typeof container.value !== 'undefined') {
      return pyContains(container.raw_value, item);
    }
    return Object.prototype.hasOwnProperty.call(container, String(item));
  }
  return false;
}

function unwrapNumericOperand(value: any): any {
  return isFormattedFieldRef(value) ? value.raw_value : value;
}

function pyArithmetic(operator: string, left: any, right: any): any {
  const leftValue = unwrapNumericOperand(left);
  const rightValue = unwrapNumericOperand(right);
  switch (operator) {
    case '+':
      if (typeof leftValue === 'string' || typeof rightValue === 'string') {
        return String(leftValue ?? '') + String(rightValue ?? '');
      }
      if (Array.isArray(leftValue) && Array.isArray(rightValue)) return [...leftValue, ...rightValue];
      return (leftValue ?? 0) + (rightValue ?? 0);
    case '-':
      return (leftValue ?? 0) - (rightValue ?? 0);
    case '*':
      return (leftValue ?? 0) * (rightValue ?? 0);
    case '/':
      return (leftValue ?? 0) / (rightValue ?? 0);
    case '//':
      return Math.floor((leftValue ?? 0) / (rightValue ?? 0));
    case '%': {
      const divisor = Number(rightValue ?? 0);
      if (divisor === 0) throw new Error('Integer modulo by zero');
      return (((Number(leftValue ?? 0) % divisor) + divisor) % divisor);
    }
    case '**':
      return (leftValue ?? 0) ** (rightValue ?? 0);
    default:
      return undefined;
  }
}

function pythonRound(value: any, digits: any = 0): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return number;
  const factor = 10 ** Number(digits || 0);
  const scaled = number * factor;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  let rounded: number;
  if (Math.abs(diff - 0.5) < 1e-12) {
    rounded = floor % 2 === 0 ? floor : floor + 1;
  } else {
    rounded = Math.round(scaled);
  }
  return rounded / factor;
}

function pythonMinMax(args: any[], pick: (a: any, b: any) => any): any {
  const source = args.length === 1 && (Array.isArray(args[0]) || typeof args[0] === 'string')
    ? Array.from(args[0] as any)
    : args;
  if (source.length === 0) throw new Error('min()/max() argument is an empty sequence');
  return source.reduce((best, current) => pick(best, current));
}

const BUILTINS: Record<string, (...args: any[]) => any> = {
  len: (value: any) => {
    if (value === null || value === undefined) return 0;
    if (typeof value === 'string' || Array.isArray(value)) return value.length;
    if (typeof value === 'object') return Object.keys(value).length;
    return 0;
  },
  str: (value: any) => {
    if (value === null || value === undefined) return 'None';
    if (value === true) return 'True';
    if (value === false) return 'False';
    if (Array.isArray(value)) return '[' + value.map((item) => BUILTINS.str(item)).join(', ') + ']';
    if (typeof value === 'object' && typeof (value as any).value !== 'undefined') {
      return String((value as any).value ?? '');
    }
    return String(value);
  },
  int: (value: any) => {
    const parsed = parseInt(String(value), 10);
    if (Number.isNaN(parsed)) throw new Error(`Invalid integer literal: ${String(value)}`);
    return parsed;
  },
  float: (value: any) => {
    const parsed = parseFloat(String(value));
    if (Number.isNaN(parsed)) throw new Error(`Invalid float literal: ${String(value)}`);
    return parsed;
  },
  bool: (value: any) => pyTruthy(value),
  abs: (value: any) => Math.abs(Number(value) || 0),
  min: (...args: any[]) => pythonMinMax(args, (a, b) => (a <= b ? a : b)),
  max: (...args: any[]) => pythonMinMax(args, (a, b) => (a >= b ? a : b)),
  sum: (values: any[]) => (Array.isArray(values) ? values.reduce((acc, item) => acc + Number(item || 0), 0) : 0),
  sorted: (values: any[]) => {
    if (!Array.isArray(values)) return [];
    return [...values].sort((a, b) => {
      if (typeof a === 'number' && typeof b === 'number') return a - b;
      if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
      return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
    });
  },
  range: (start: any, stop?: any, step?: any) => {
    const from = stop === undefined ? 0 : Number(start);
    const to = stop === undefined ? Number(start) : Number(stop);
    if (step !== undefined && Number(step) === 0) throw new Error('range() arg 3 must not be zero');
    const increment = step === undefined ? 1 : Number(step);
    const result: number[] = [];
    if (increment > 0) {
      for (let value = from; value < to && result.length < 10000; value += increment) result.push(value);
    } else {
      for (let value = from; value > to && result.length < 10000; value += increment) result.push(value);
    }
    return result;
  },
  round: (value: any, digits = 0) => pythonRound(value, digits),
};

export class Expression {
  static parse(expr: string): ExprNode {
    const tokens = this.tokenize(String(expr ?? ''));
    const parser = new ExprParser(tokens);
    return parser.parse();
  }

  static evaluate(node: ExprNode, env: Record<string, any>): any {
    return evaluateNode(node, env || {}, 0);
  }

  static isTruthy(value: any): boolean {
    return pyTruthy(value);
  }

  static tokenize(input: string): string[] {
    const tokens: string[] = [];
    let i = 0;

    while (i < input.length) {
      const char = input[i];

      if (/\s/.test(char)) {
        i++;
        continue;
      }

      if (char === "'" || char === '"') {
        const quote = char;
        const start = i;
        let str = '';
        i++;
        while (i < input.length && input[i] !== quote) {
          if (input[i] === '\\' && i + 1 < input.length) {
            const next = input[i + 1];
            if (next === 'x' || next === 'u' || next === 'U') {
              const width = next === 'x' ? 2 : next === 'u' ? 4 : 8;
              const hex = input.slice(i + 2, i + 2 + width);
              if (!new RegExp(`^[0-9a-fA-F]{${width}}$`).test(hex)) {
                throw new Error(`Invalid \\${next} escape in string literal`);
              }
              try {
                str += String.fromCodePoint(parseInt(hex, 16));
              } catch (_error) {
                throw new Error('Invalid Unicode code point in string literal');
              }
              i += 2 + width;
              continue;
            }
            const escapes: Record<string, string> = {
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
            str += escapes[next] ?? next;
            i += 2;
          } else {
            str += input[i];
            i++;
          }
        }
        if (i >= input.length) {
          throw new Error(`Unterminated string literal in expression: ${input}`);
        }
        i++; // closing quote
        tokens.push(JSON.stringify(str));
        continue;
      }

      if (/[0-9]/.test(char) || (char === '.' && /[0-9]/.test(input[i + 1] || ''))) {
        let number = '';
        if (char === '.') {
          number = '0.';
          i++;
          while (i < input.length && /[0-9]/.test(input[i])) number += input[i++];
        } else {
          while (i < input.length && /[0-9]/.test(input[i])) number += input[i++];
          if (input[i] === '.' && /[0-9]/.test(input[i + 1] || '')) {
            number += '.';
            i++;
            while (i < input.length && /[0-9]/.test(input[i])) number += input[i++];
          }
        }
        if (input[i] === 'e' || input[i] === 'E') {
          let exponent = input[i++];
          if (input[i] === '+' || input[i] === '-') exponent += input[i++];
          if (!/[0-9]/.test(input[i] || '')) {
            throw new Error(`Invalid exponent in numeric literal: ${number}${exponent}`);
          }
          while (i < input.length && /[0-9]/.test(input[i])) exponent += input[i++];
          number += exponent;
        }
        tokens.push(number);
        continue;
      }

      if (/[A-Za-z_]/.test(char)) {
        let word = '';
        while (i < input.length && /[A-Za-z0-9_]/.test(input[i])) {
          word += input[i];
          i++;
        }
        tokens.push(word);
        continue;
      }

      const two = input.slice(i, i + 2);
      if (['==', '!=', '<=', '>=', '//', '**'].includes(two)) {
        tokens.push(two);
        i += 2;
        continue;
      }

      if (['(', ')', '[', ']', '{', '}', ',', ':', '.', '+', '-', '*', '/', '%', '<', '>', '=', '!'].includes(char)) {
        tokens.push(char);
        i++;
        continue;
      }

      throw new Error(`Unexpected character in expression: ${char}`);
    }

    return tokens;
  }
}

function getMember(object: any, property: string): any {
  if (object === null || object === undefined) return undefined;
  if (BLOCKED_MEMBER_PROPERTIES.has(property) || property.startsWith('__')) return undefined;
  if (property === 'get' && typeof object === 'object' && object !== null && typeof (object as any).get !== 'function') {
    return (key: string, fallback?: any) => {
      const value = object[key];
      return value === undefined ? fallback : value;
    };
  }
  try {
    return object[property];
  } catch (_error) {
    return undefined;
  }
}

function evaluateNode(node: ExprNode | undefined | null, env: Record<string, any>, depth: number): any {
  if (!node || typeof node !== 'object') return undefined;
  if (depth > MAX_EVAL_DEPTH) {
    throw new Error('Expression evaluation depth limit exceeded');
  }
  switch (node.type) {
    case 'literal':
      return node.value;

    case 'identifier': {
      if (!BLOCKED_PROPERTIES.has(node.name) && !node.name.startsWith('__')) {
        const hasOwn = Object.prototype.hasOwnProperty.call(env, node.name);
        const value = env[node.name];
        if (hasOwn) return value;
        // Support prototype-chained QWeb scopes and Proxy virtual fields,
        // while never returning inherited Object.prototype members.
        if (value !== undefined && !(node.name in Object.prototype)) return value;
      }
      if (node.name === 'true') return true;
      if (node.name === 'false') return false;
      if (node.name === 'null') return null;
      if (Object.prototype.hasOwnProperty.call(BUILTINS, node.name)) {
        return BUILTINS[node.name];
      }
      return undefined;
    }

    case 'member': {
      const object = evaluateNode(node.object, env, depth + 1);
      return getMember(object, node.property);
    }

    case 'index': {
      const object = evaluateNode(node.object, env, depth + 1);
      const index = evaluateNode(node.index, env, depth + 1);
      if (object === null || object === undefined) return undefined;
      if (typeof object === 'string' || Array.isArray(object)) {
        const position = Number(index);
        if (!Number.isFinite(position)) return undefined;
        return object[position < 0 ? object.length + position : position];
      }
      if (typeof object === 'object') {
        return getMember(object, String(index));
      }
      return undefined;
    }

    case 'call': {
      const args = node.args.map((arg) => evaluateNode(arg, env, depth + 1));
      const kwargs: Record<string, any> = {};
      for (const [key, valueNode] of Object.entries(node.kwargs || {})) {
        kwargs[key] = evaluateNode(valueNode, env, depth + 1);
      }
      if (node.callee.type === 'member') {
        const target = evaluateNode(node.callee.object, env, depth + 1);
        const fn = getMember(target, node.callee.property);
        if (typeof fn === 'function') {
          try {
            return fn.apply(target, args);
          } catch (error) {
            throw new Error(`Call failed for ${node.callee.property}: ${(error as Error)?.message || error}`);
          }
        }
        if (node.callee.property === 'get' && target && typeof target === 'object') {
          return Object.prototype.hasOwnProperty.call(target, String(args[0]))
            ? target[args[0]]
            : (args.length > 1 ? args[1] : undefined);
        }
        return undefined;
      }
      const callee = evaluateNode(node.callee, env, depth + 1);
      if (typeof callee === 'function') {
        return callee(...args, ...(Object.keys(kwargs).length > 0 ? [kwargs] : []));
      }
      return undefined;
    }

    case 'unary': {
      const operand = evaluateNode(node.operand, env, depth + 1);
      if (node.operator === 'not') return !pyTruthy(operand);
      if (node.operator === '-') return -(Number(operand) || 0);
      if (node.operator === '+') return Number(operand) || 0;
      return undefined;
    }

    case 'logical': {
      const left = evaluateNode(node.left, env, depth + 1);
      if (node.operator === 'and') {
        return pyTruthy(left) ? evaluateNode(node.right, env, depth + 1) : left;
      }
      return pyTruthy(left) ? left : evaluateNode(node.right, env, depth + 1);
    }

    case 'binary': {
      const left = evaluateNode(node.left, env, depth + 1);
      const right = evaluateNode(node.right, env, depth + 1);
      switch (node.operator) {
        case '==':
          return pyEquals(left, right);
        case '!=':
          return !pyEquals(left, right);
        case '<':
          return left < right;
        case '<=':
          return left <= right;
        case '>':
          return left > right;
        case '>=':
          return left >= right;
        default:
          return pyArithmetic(node.operator, left, right);
      }
    }

    case 'compare': {
      let left = evaluateNode(node.left, env, depth + 1);
      for (let index = 0; index < node.operators.length; index++) {
        const operator = node.operators[index];
        const right = evaluateNode(node.comparators[index], env, depth + 1);
        if (!compareValues(operator, left, right)) return false;
        left = right;
      }
      return true;
    }

    case 'conditional': {
      return pyTruthy(evaluateNode(node.condition, env, depth + 1))
        ? evaluateNode(node.ifTrue, env, depth + 1)
        : evaluateNode(node.ifFalse, env, depth + 1);
    }

    case 'dictionary': {
      const result: Record<string, any> = {};
      for (const [key, valueNode] of Object.entries(node.properties)) {
        Object.defineProperty(result, key, {
          value: evaluateNode(valueNode, env, depth + 1),
          enumerable: true,
          configurable: true,
          writable: true
        });
      }
      return result;
    }

    case 'array':
      return node.elements.map((element) => evaluateNode(element, env, depth + 1));
  }
  return undefined;
}

function compareValues(operator: ComparisonOperator, left: any, right: any): boolean {
  switch (operator) {
    case '==':
      return pyEquals(left, right);
    case '!=':
      return !pyEquals(left, right);
    case '<':
      return left < right;
    case '<=':
      return left <= right;
    case '>':
      return left > right;
    case '>=':
      return left >= right;
    case 'in':
      return pyContains(right, left);
    case 'not in':
      return !pyContains(right, left);
    case 'is':
      return left === right || (left == null && right == null);
    case 'is not':
      return !(left === right || (left == null && right == null));
    default:
      return false;
  }
}

class ExprParser {
  private tokens: string[];
  private current = 0;

  constructor(tokens: string[]) {
    this.tokens = tokens;
  }

  private peek(offset = 0): string | undefined {
    return this.tokens[this.current + offset];
  }

  private consume(): string {
    return this.tokens[this.current++];
  }

  private match(token: string): boolean {
    if (this.peek() === token) {
      this.current++;
      return true;
    }
    return false;
  }

  private expect(token: string): void {
    const actual = this.consume();
    if (actual !== token) {
      throw new Error(`Expected '${token}' in expression, got '${actual ?? 'end of input'}'`);
    }
  }

  parse(): ExprNode {
    if (this.tokens.length === 0) {
      throw new Error('Empty expression');
    }
    const node = this.parseTernary();
    if (this.current < this.tokens.length) {
      throw new Error(`Unexpected token in expression: ${this.peek()}`);
    }
    return node;
  }

  private parseTernary(): ExprNode {
    const ifTrue = this.parseOr();
    if (this.peek() === 'if') {
      this.consume();
      const condition = this.parseOr();
      this.expect('else');
      const ifFalse = this.parseTernary();
      return { type: 'conditional', condition, ifTrue, ifFalse };
    }
    return ifTrue;
  }

  private parseOr(): ExprNode {
    let left = this.parseAnd();
    while (this.peek() === 'or') {
      this.consume();
      const right = this.parseAnd();
      left = { type: 'logical', operator: 'or', left, right };
    }
    return left;
  }

  private parseAnd(): ExprNode {
    let left = this.parseNot();
    while (this.peek() === 'and') {
      this.consume();
      const right = this.parseNot();
      left = { type: 'logical', operator: 'and', left, right };
    }
    return left;
  }

  private parseNot(): ExprNode {
    if (this.peek() === 'not' || this.peek() === '!') {
      this.consume();
      return { type: 'unary', operator: 'not', operand: this.parseNot() };
    }
    return this.parseComparison();
  }

  private parseComparison(): ExprNode {
    const left = this.parseAdditive();
    const operators: ComparisonOperator[] = [];
    const comparators: ExprNode[] = [];

    for (;;) {
      const token = this.peek();
      let operator: ComparisonOperator | null = null;
      if (token && ['==', '!=', '<', '<=', '>', '>='].includes(token)) {
        operator = this.consume() as ComparisonOperator;
      } else if (token === 'in') {
        this.consume();
        operator = 'in';
      } else if (token === 'not' && this.peek(1) === 'in') {
        this.consume();
        this.consume();
        operator = 'not in';
      } else if (token === 'is') {
        this.consume();
        operator = this.match('not') ? 'is not' : 'is';
      }
      if (!operator) break;
      operators.push(operator);
      comparators.push(this.parseAdditive());
    }

    if (operators.length === 0) return left;
    if (operators.length === 1 && ['==', '!=', '<', '<=', '>', '>='].includes(operators[0])) {
      return {
        type: 'binary',
        operator: operators[0] as '==' | '!=' | '<' | '<=' | '>' | '>=',
        left,
        right: comparators[0],
      };
    }
    return { type: 'compare', left, operators, comparators };
  }

  private parseAdditive(): ExprNode {
    let left = this.parseMultiplicative();
    while (this.peek() === '+' || this.peek() === '-') {
      const operator = this.consume() as '+' | '-';
      const right = this.parseMultiplicative();
      left = { type: 'binary', operator, left, right };
    }
    return left;
  }

  private parseMultiplicative(): ExprNode {
    let left = this.parseUnary();
    while (this.peek() === '*' || this.peek() === '/' || this.peek() === '//' || this.peek() === '%') {
      const operator = this.consume() as '*' | '/' | '//' | '%';
      const right = this.parseUnary();
      left = { type: 'binary', operator, left, right };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    if (this.peek() === '-') {
      this.consume();
      return { type: 'unary', operator: '-', operand: this.parseUnary() };
    }
    if (this.peek() === '+') {
      this.consume();
      return { type: 'unary', operator: '+', operand: this.parseUnary() };
    }
    return this.parsePower();
  }

  private parsePower(): ExprNode {
    const base = this.parsePostfix();
    if (this.peek() === '**') {
      this.consume();
      const exponent = this.parseUnary();
      return { type: 'binary', operator: '**', left: base, right: exponent };
    }
    return base;
  }

  private parsePostfix(): ExprNode {
    let node = this.parsePrimary();
    for (;;) {
      if (this.peek() === '.') {
        this.consume();
        const property = this.consume();
        if (!property || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(property)) {
          throw new Error(`Expected property name after '.' in expression, got '${property ?? 'end of input'}'`);
        }
        node = { type: 'member', object: node, property };
      } else if (this.peek() === '(') {
        node = this.parseCall(node);
      } else if (this.peek() === '[') {
        this.consume();
        const index = this.parseTernary();
        this.expect(']');
        node = { type: 'index', object: node, index };
      } else {
        break;
      }
    }
    return node;
  }

  private parseCall(callee: ExprNode): ExprNode {
    this.expect('(');
    const args: ExprNode[] = [];
    const kwargs: Record<string, ExprNode> = {};
    while (this.peek() && this.peek() !== ')') {
      if (this.peek() === '*') {
        throw new Error('Star arguments are not supported in expressions');
      }
      const isKeyword =
        this.peek() &&
        /^[A-Za-z_][A-Za-z0-9_]*$/.test(this.peek() as string) &&
        this.peek(1) === '=' &&
        this.peek() !== 'True' &&
        this.peek() !== 'False' &&
        this.peek() !== 'None';
      if (isKeyword) {
        const name = this.consume();
        this.consume(); // '='
        kwargs[name] = this.parseTernary();
      } else {
        args.push(this.parseTernary());
      }
      if (!this.match(',')) break;
    }
    this.expect(')');
    return { type: 'call', callee, args, kwargs };
  }

  private parsePrimary(): ExprNode {
    const token = this.peek();
    if (!token) {
      throw new Error('Unexpected end of expression');
    }

    if (token === '{') return this.parseDictionary();
    if (token === '[') return this.parseArray();
    if (token === '(') return this.parseTupleOrParentheses();

    this.consume();

    if ((token.startsWith("'") && token.endsWith("'")) || (token.startsWith('"') && token.endsWith('"'))) {
      try {
        return { type: 'literal', value: JSON.parse(token) };
      } catch (_error) {
        return { type: 'literal', value: token.slice(1, -1) };
      }
    }

    if (token === 'True') return { type: 'literal', value: true };
    if (token === 'False') return { type: 'literal', value: false };
    if (token === 'None') return { type: 'literal', value: null };

    if (/^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(token)) {
      const value = parseFloat(token);
      return { type: 'literal', value: /[.eE]/.test(token) ? value : parseInt(token, 10) };
    }

    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(token)) {
      return { type: 'identifier', name: token };
    }

    throw new Error(`Unexpected token in expression: ${token}`);
  }

  private parseDictionary(): ExprNode {
    this.expect('{');
    const properties: Record<string, ExprNode> = Object.create(null);

    while (this.peek() && this.peek() !== '}') {
      if (this.peek() === '**') {
        throw new Error('Dictionary unpacking is not supported in expressions');
      }
      const keyToken = this.consume();
      let key = keyToken;
      if ((keyToken.startsWith("'") && keyToken.endsWith("'")) || (keyToken.startsWith('"') && keyToken.endsWith('"'))) {
        try {
          key = JSON.parse(keyToken);
        } catch (_error) {
          key = keyToken.slice(1, -1);
        }
      }

      this.expect(':');
      const valNode = this.parseTernary();
      Object.defineProperty(properties, String(key), {
        value: valNode,
        enumerable: true,
        configurable: true,
        writable: true
      });

      if (!this.match(',')) break;
    }

    this.expect('}');
    return { type: 'dictionary', properties };
  }

  private parseArray(): ExprNode {
    this.expect('[');
    const elements: ExprNode[] = [];
    while (this.peek() && this.peek() !== ']') {
      elements.push(this.parseTernary());
      if (!this.match(',')) break;
    }
    this.expect(']');
    return { type: 'array', elements };
  }

  private parseTupleOrParentheses(): ExprNode {
    this.expect('(');
    if (this.match(')')) {
      return { type: 'array', elements: [] };
    }
    const first = this.parseTernary();
    if (this.match(')')) {
      return first;
    }
    const elements: ExprNode[] = [first];
    this.match(',');
    while (this.peek() && this.peek() !== ')') {
      elements.push(this.parseTernary());
      if (!this.match(',')) break;
    }
    this.expect(')');
    return { type: 'array', elements };
  }
}
