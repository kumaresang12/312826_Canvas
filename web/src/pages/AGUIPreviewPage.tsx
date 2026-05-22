/**
 * AGUIPreviewPage — RIAI-4161 Layer 1 spike page.
 *
 * Two-column Marcelo-style layout: Chat Panel on the left, Brief Panel on
 * the right. Wires `useBriefStream` to UMP's /v1/briefs:stream endpoint via
 * raw @ag-ui/client (no CopilotKit — see investigations/agui-feasibility.md).
 *
 * Feature-gated by `VITE_AGUI_PREVIEW=true`. Off by default — this is
 * spike scaffolding, not a shipped surface.
 */

import { Navigate } from 'react-router-dom';

import { AudienceBlock } from '../features/agui-preview/AudienceBlock';
import { ChatStreamPanel } from '../features/agui-preview/ChatStreamPanel';
import { useBriefStream } from '../features/agui-preview/useBriefStream';

const STREAM_URL = '/v1/briefs:stream';
// Seeded by Sheel's seed_being_demo_data Alembic migration (RIAI-4030).
const DEMO_TENANT = 'being-global';

export default function AGUIPreviewPage() {
  // Vite envs are baked at build time — undefined when the flag is off.
  if (import.meta.env.VITE_AGUI_PREVIEW !== 'true') {
    return <Navigate to="/home" replace />;
  }

  const { brief, events, isRunning, error, run } = useBriefStream({
    url: STREAM_URL,
    projectId: 'agui-preview',
    tenantId: DEMO_TENANT,
  });

  const showLoadingBlock = isRunning && brief.audienceOptions.length === 0;

  return (
    <div className="grid grid-cols-[360px_1fr] h-[calc(100vh-64px)] bg-white">
      <ChatStreamPanel events={events} isRunning={isRunning} onSubmit={run} />

      <main className="overflow-y-auto p-6 lg:p-8 bg-bg-muted/30">
        <header className="mb-6">
          <div className="text-[10px] uppercase tracking-wider text-text-caption font-semibold">
            Brief Panel
          </div>
          <h1 className="text-xl font-semibold text-text-primary mt-0.5">
            {brief.id ? `Draft brief · ${brief.id}` : 'Untitled brief'}
          </h1>
          {brief.prompt && (
            <p className="text-[13px] text-text-secondary mt-1 line-clamp-2 max-w-2xl">{brief.prompt}</p>
          )}
        </header>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700">
            {error}
          </div>
        )}

        <div className="max-w-2xl">
          <AudienceBlock segments={brief.audienceOptions} loading={showLoadingBlock} />
        </div>
      </main>
    </div>
  );
}
