/**
 * Node Type Definitions (shared)
 */

import type { CanvasNode, Position, Size } from '../types';

export enum NodeType {
  AI_PROMPT = 'ai-prompt',
  AI_COMPLETION = 'ai-completion',
  AI_EMBEDDING = 'ai-embedding',
  AI_CLASSIFIER = 'ai-classifier',
  DATA_INPUT = 'data-input',
  DATA_OUTPUT = 'data-output',
  DATA_TRANSFORM = 'data-transform',
  DATA_FILTER = 'data-filter',
  LOGIC_CONDITION = 'logic-condition',
  LOGIC_LOOP = 'logic-loop',
  LOGIC_SWITCH = 'logic-switch',
  LOGIC_MERGE = 'logic-merge',
  INTEGRATION_API = 'integration-api',
  INTEGRATION_WEBHOOK = 'integration-webhook',
  INTEGRATION_DATABASE = 'integration-database',
  UTIL_NOTE = 'util-note',
  UTIL_GROUP = 'util-group',
  UTIL_COMMENT = 'util-comment',
}

export type PortDirection = 'input' | 'output';
export type PortDataType = 'any' | 'text' | 'number' | 'boolean' | 'array' | 'object' | 'file';

export interface NodePort {
  id: string;
  name: string;
  direction: PortDirection;
  dataType: PortDataType;
  required: boolean;
  multiple: boolean;
}

export interface NodeDefinition {
  type: NodeType | string;
  name: string;
  description: string;
  category: string;
  icon: string;
  defaultSize: Size;
  ports: NodePort[];
  configSchema?: Record<string, unknown>;
}

export function createNode(
  definition: NodeDefinition,
  position: Position,
  id?: string
): CanvasNode {
  return {
    id: id ?? generateNodeId(),
    type: definition.type,
    position,
    size: { ...definition.defaultSize },
    data: {},
    metadata: {
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: 'system',
      version: 1,
    },
  };
}

function generateNodeId(): string {
  return `node_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

export const AI_PROMPT_NODE: NodeDefinition = {
  type: NodeType.AI_PROMPT,
  name: 'AI Prompt',
  description: 'Send a prompt to an AI model',
  category: 'AI',
  icon: 'brain',
  defaultSize: { width: 280, height: 180 },
  ports: [
    {
      id: 'input',
      name: 'Input',
      direction: 'input',
      dataType: 'text',
      required: true,
      multiple: false,
    },
    {
      id: 'context',
      name: 'Context',
      direction: 'input',
      dataType: 'any',
      required: false,
      multiple: true,
    },
    {
      id: 'output',
      name: 'Output',
      direction: 'output',
      dataType: 'text',
      required: false,
      multiple: false,
    },
  ],
};
