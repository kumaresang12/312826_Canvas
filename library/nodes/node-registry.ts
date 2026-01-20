/**
 * Node Registry - Central registry for all node types (shared)
 */

import type { NodeDefinition } from './node-types';
import { AI_PROMPT_NODE, NodeType } from './node-types';

export class NodeRegistry {
  private static instance: NodeRegistry;
  private definitions: Map<string, NodeDefinition>;

  private constructor() {
    this.definitions = new Map();
    this.registerBuiltInNodes();
  }

  static getInstance(): NodeRegistry {
    if (!NodeRegistry.instance) {
      NodeRegistry.instance = new NodeRegistry();
    }
    return NodeRegistry.instance;
  }

  private registerBuiltInNodes(): void {
    this.register(AI_PROMPT_NODE);
  }

  register(definition: NodeDefinition): void {
    if (this.definitions.has(definition.type)) {
      // eslint-disable-next-line no-undef
      console.warn(`Node type "${definition.type}" is already registered. Overwriting.`);
    }
    this.definitions.set(definition.type, definition);
  }

  get(type: NodeType | string): NodeDefinition | undefined {
    return this.definitions.get(type);
  }

  has(type: NodeType | string): boolean {
    return this.definitions.has(type);
  }

  getAll(): NodeDefinition[] {
    return Array.from(this.definitions.values());
  }

  getByCategory(category: string): NodeDefinition[] {
    return this.getAll().filter((def) => def.category === category);
  }

  getCategories(): string[] {
    const categories = new Set<string>();
    this.definitions.forEach((def) => categories.add(def.category));
    return Array.from(categories);
  }

  unregister(type: NodeType | string): boolean {
    return this.definitions.delete(type);
  }

  clear(): void {
    this.definitions.clear();
  }
}

export const getNodeRegistry = (): NodeRegistry => NodeRegistry.getInstance();
