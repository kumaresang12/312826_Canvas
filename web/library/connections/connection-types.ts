/**
 * Connection Type Definitions (shared)
 */

import type { Connection, ConnectionMetadata, ConnectionStyle, Position } from '../types';

export type ConnectionPathType = 'bezier' | 'straight' | 'step' | 'smoothstep';

export interface ConnectionConfig {
  pathType: ConnectionPathType;
  animated: boolean;
  selectable: boolean;
  deletable: boolean;
}

export const DEFAULT_CONNECTION_CONFIG: ConnectionConfig = {
  pathType: 'bezier',
  animated: false,
  selectable: true,
  deletable: true,
};

export const DEFAULT_CONNECTION_STYLE: ConnectionStyle = {
  strokeColor: '#555555',
  strokeWidth: 2,
  animated: false,
};

export function createConnection(
  sourceNodeId: string,
  sourcePortId: string,
  targetNodeId: string,
  targetPortId: string,
  options: Partial<ConnectionMetadata> = {}
): Connection {
  return {
    id: generateConnectionId(),
    sourceNodeId,
    sourcePortId,
    targetNodeId,
    targetPortId,
    metadata: {
      createdAt: new Date(),
      label: options.label,
      style: options.style ?? { ...DEFAULT_CONNECTION_STYLE },
    },
  };
}

function generateConnectionId(): string {
  return `conn_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

export function calculateBezierPath(
  start: Position,
  end: Position,
  curvature: number = 0.25
): string {
  const deltaX = end.x - start.x;
  const controlX = Math.abs(deltaX) * curvature;
  return `M ${start.x} ${start.y} C ${start.x + controlX} ${start.y}, ${end.x - controlX} ${end.y}, ${end.x} ${end.y}`;
}

export function calculateStraightPath(start: Position, end: Position): string {
  return `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
}

export function calculateStepPath(start: Position, end: Position): string {
  const midX = (start.x + end.x) / 2;
  return `M ${start.x} ${start.y} L ${midX} ${start.y} L ${midX} ${end.y} L ${end.x} ${end.y}`;
}

export function getPathCalculator(
  pathType: ConnectionPathType
): (start: Position, end: Position) => string {
  switch (pathType) {
    case 'straight':
      return calculateStraightPath;
    case 'step':
      return calculateStepPath;
    case 'bezier':
    case 'smoothstep':
    default:
      return calculateBezierPath;
  }
}
