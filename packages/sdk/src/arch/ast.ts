import { CompiledModifiers } from '../modifiers/modifier.js';

export interface ArchNode {
  tag: string;
  attrs: Record<string, string>;
  modifiers?: CompiledModifiers;
  children?: ArchChild[];

  // QWeb specific attributes
  type?: 'if' | 'foreach' | 'text';
  expr?: string;
  as?: string;
}

/** Plain text node produced by ArchCompiler (whitespace-only nodes are dropped). */
export interface ArchTextNode {
  type: 'text';
  text: string;
}

export type ArchChild = ArchNode | ArchTextNode;

export function isTextNode(node: any): node is ArchTextNode {
  return !!node && node.type === 'text' && typeof node.text === 'string';
}
