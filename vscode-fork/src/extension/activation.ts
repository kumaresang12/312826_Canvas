/**
 * Extension Activation
 */

import type { ExtensionConfig } from '../types';
import { DEFAULT_EXTENSION_CONFIG } from '../types';

export interface ActivationContext {
  extensionPath: string;
  globalStoragePath: string;
  workspaceStoragePath: string | undefined;
  config: ExtensionConfig;
}

export class ExtensionActivator {
  private context: ActivationContext | null = null;
  private isActivated = false;

  async activate(extensionPath: string, storagePaths: { global: string; workspace?: string }): Promise<ActivationContext> {
    if (this.isActivated) {
      throw new Error('Extension is already activated');
    }

    this.context = {
      extensionPath,
      globalStoragePath: storagePaths.global,
      workspaceStoragePath: storagePaths.workspace,
      config: { ...DEFAULT_EXTENSION_CONFIG },
    };

    this.isActivated = true;
    return this.context;
  }

  async deactivate(): Promise<void> {
    if (!this.isActivated) return;
    this.context = null;
    this.isActivated = false;
  }

  getContext(): ActivationContext | null {
    return this.context;
  }

  isActive(): boolean {
    return this.isActivated;
  }

  updateConfig(config: Partial<ExtensionConfig>): void {
    if (this.context) {
      this.context.config = { ...this.context.config, ...config };
    }
  }
}

export const extensionActivator = new ExtensionActivator();

