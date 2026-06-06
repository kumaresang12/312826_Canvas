/**
 * Generate public/journey-flow.json from src/data/journey-flow.json.
 * Applies the same normalization as normalizeStrategyFlowDocument in journeyFlowTypes.ts:
 * - phases: [] (no phases)
 * - edges: derived from steps' mapStepId when missing
 * - workflow / $schema / version: defaults if missing
 *
 * Run: node scripts/generate-journey-flow.mjs (from packages/canvas/web)
 */

import { readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, '..');
const sourcePath = path.join(packageRoot, 'src/data/journey-flow.json');
const outPath = path.join(packageRoot, 'public/journey-flow.json');

function normalizeStrategyFlowDocument(raw) {
  if (raw == null || typeof raw !== 'object') {
    return {
      $schema: 'workflow-definition',
      version: '1',
      workflow: { id: 'workflow-empty', title: 'Strategy' },
      phases: [],
      steps: [],
      edges: [],
    };
  }
  const d = raw;
  const steps = Array.isArray(d.steps) ? d.steps : [];
  const stepIds = new Set(steps.map((s) => s?.id).filter(Boolean));
  let edges = Array.isArray(d.edges) ? d.edges : [];
  if (edges.length === 0 && steps.length > 0) {
    edges = steps
      .filter((s) => s?.mapStepId && stepIds.has(s.mapStepId))
      .map((s) => ({
        id: `e-${s.mapStepId}-${s.id}`,
        source: s.mapStepId,
        target: s.id,
      }));
  }
  return {
    $schema: d.$schema ?? 'workflow-definition',
    version: d.version ?? '1',
    workflow: d.workflow ?? { id: 'workflow-1', title: 'Strategy' },
    phases: [],
    steps,
    edges,
    ...(d.execution != null && { execution: d.execution }),
  };
}

const raw = JSON.parse(readFileSync(sourcePath, 'utf-8'));
const doc = normalizeStrategyFlowDocument(raw);
writeFileSync(outPath, JSON.stringify(doc, null, 2), 'utf-8');

console.log('Generated public/journey-flow.json from src/data/journey-flow.json');
