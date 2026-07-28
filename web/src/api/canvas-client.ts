/**
 * Canvas API Client - HTTP client for Canvas backend
 */

import type { CanvasDocument, CreateCanvasRequest, UpdateCanvasRequest, CanvasListResponse } from '@reinvention-ai/canvas-core';
import { parseAndThrowApiError } from '../errors';
import { applyLocaleHeaders } from '../i18n/requestLocale';

export interface CanvasClientConfig {
  baseUrl: string;
  getAuthToken?: () => string | null;
}

export class CanvasClient {
  private baseUrl: string;
  private getAuthToken?: () => string | null;

  constructor(config: CanvasClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, '');
    this.getAuthToken = config.getAuthToken;
  }

  private async fetch<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers = new Headers({
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    });
    applyLocaleHeaders(headers);

    const token = this.getAuthToken?.();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      ...options,
      credentials: "include",
      headers,
    });

    if (!response.ok) {
      await parseAndThrowApiError(response);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return response.json();
  }

  // Canvas operations
  async listCanvas(page = 1, pageSize = 20): Promise<CanvasListResponse> {
    return this.fetch(`/api/canvas?page=${page}&page_size=${pageSize}`);
  }

  async createCanvas(data: CreateCanvasRequest): Promise<CanvasDocument> {
    return this.fetch('/api/canvas', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async getCanvas(id: string): Promise<CanvasDocument> {
    return this.fetch(`/api/canvas/${id}`);
  }

  async updateCanvas(id: string, data: UpdateCanvasRequest): Promise<CanvasDocument> {
    return this.fetch(`/api/canvas/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  async deleteCanvas(id: string): Promise<void> {
    return this.fetch(`/api/canvas/${id}`, {
      method: 'DELETE',
    });
  }

  async duplicateCanvas(id: string): Promise<CanvasDocument> {
    return this.fetch(`/api/canvas/${id}/duplicate`, {
      method: 'POST',
    });
  }

  // Node operations
  async createNode(canvasId: string, node: { type: string; position: { x: number; y: number } }): Promise<unknown> {
    return this.fetch(`/api/nodes/${canvasId}`, {
      method: 'POST',
      body: JSON.stringify(node),
    });
  }

  async updateNode(canvasId: string, nodeId: string, updates: Record<string, unknown>): Promise<unknown> {
    return this.fetch(`/api/nodes/${canvasId}/${nodeId}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  }

  async deleteNode(canvasId: string, nodeId: string): Promise<void> {
    return this.fetch(`/api/nodes/${canvasId}/${nodeId}`, {
      method: 'DELETE',
    });
  }

  // Connection operations
  async createConnection(canvasId: string, connection: {
    source_node_id: string;
    source_port_id: string;
    target_node_id: string;
    target_port_id: string;
  }): Promise<unknown> {
    return this.fetch(`/api/connections/${canvasId}`, {
      method: 'POST',
      body: JSON.stringify(connection),
    });
  }

  async deleteConnection(canvasId: string, connectionId: string): Promise<void> {
    return this.fetch(`/api/connections/${canvasId}/${connectionId}`, {
      method: 'DELETE',
    });
  }
}

// Factory function
export function createCanvasClient(config: CanvasClientConfig): CanvasClient {
  return new CanvasClient(config);
}

