/**
 * Odoo Expression AST node definitions.
 * Represents parsed Python-like expression segments used by views, kanban
 * templates, modifiers and context expressions.
 */

export type ComparisonOperator =
  | '=='
  | '!='
  | '<'
  | '<='
  | '>'
  | '>='
  | 'in'
  | 'not in'
  | 'is'
  | 'is not';

export type ArithmeticOperator = '+' | '-' | '*' | '/' | '//' | '%' | '**';

export type ExprNode =
  | { type: 'literal'; value: any }
  | { type: 'identifier'; name: string }
  | { type: 'member'; object: ExprNode; property: string }
  | { type: 'index'; object: ExprNode; index: ExprNode }
  | {
      type: 'call';
      callee: ExprNode;
      args: ExprNode[];
      kwargs: Record<string, ExprNode>;
    }
  | {
      type: 'binary';
      operator: ArithmeticOperator | '==' | '!=' | '<' | '<=' | '>' | '>=';
      left: ExprNode;
      right: ExprNode;
    }
  | {
      type: 'compare';
      left: ExprNode;
      operators: ComparisonOperator[];
      comparators: ExprNode[];
    }
  | { type: 'dictionary'; properties: Record<string, ExprNode> }
  | { type: 'logical'; operator: 'and' | 'or'; left: ExprNode; right: ExprNode }
  | { type: 'unary'; operator: 'not' | '-' | '+'; operand: ExprNode }
  | { type: 'conditional'; condition: ExprNode; ifTrue: ExprNode; ifFalse: ExprNode }
  | { type: 'array'; elements: ExprNode[] };
