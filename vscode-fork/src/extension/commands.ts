/**
 * Extension Commands
 */

import type { CanvasCommand } from '../types';
import { CANVAS_COMMANDS } from '../types';

export type CommandHandler = (...args: unknown[]) => void | Promise<void>;

export class CommandRegistry {
  private handlers: Map<string, CommandHandler> = new Map();
  private disposables: Array<() => void> = [];

  register(commandId: string, handler: CommandHandler): () => void {
    this.handlers.set(commandId, handler);
    const dispose = () => this.handlers.delete(commandId);
    this.disposables.push(dispose);
    return dispose;
  }

  async execute(commandId: string, ...args: unknown[]): Promise<void> {
    const handler = this.handlers.get(commandId);
    if (!handler) {
      throw new Error(`Command "${commandId}" not found`);
    }
    await handler(...args);
  }

  has(commandId: string): boolean {
    return this.handlers.has(commandId);
  }

  getCommands(): CanvasCommand[] {
    return CANVAS_COMMANDS.filter((cmd) => this.handlers.has(cmd.id));
  }

  getAllDefinedCommands(): CanvasCommand[] {
    return [...CANVAS_COMMANDS];
  }

  dispose(): void {
    this.disposables.forEach((dispose) => dispose());
    this.disposables = [];
    this.handlers.clear();
  }
}

export const commandRegistry = new CommandRegistry();

