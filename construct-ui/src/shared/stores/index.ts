/**
 * Shared stores — cross-cutting state accessed by multiple features.
 *
 * See docs/STORES-MIGRATION.md for conventions:
 *   - Phase 1: stores used by 2+ plugins or cross-cutting infrastructure
 *   - Initialized once, imported directly from `@/shared/stores/...`
 */

export { useChatSyncStore } from './chatSyncStore';
export type { ChatSyncStore, ChatSyncState, ChatSyncActions } from './chatSyncStore';

export { useLanguageStore } from './languageStore';
