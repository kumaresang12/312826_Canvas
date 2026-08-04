import { WebTracerProvider } from '@opentelemetry/sdk-trace-web';
import { BatchSpanProcessor } from '@opentelemetry/sdk-trace-base';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { getWebAutoInstrumentations } from '@opentelemetry/auto-instrumentations-web';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';

export function initTracing() {
  const collectorUrl =
    (import.meta.env.VITE_OTEL_COLLECTOR_URL as string | undefined) ??
    'http://localhost:4321/v1/traces';

  // SDK 2.x: resource and spanProcessors are passed in the constructor; no addSpanProcessor method.
  const provider = new WebTracerProvider({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: 'canvas-frontend',
    }),
    spanProcessors: [
      new BatchSpanProcessor(new OTLPTraceExporter({ url: collectorUrl })),
    ],
  });

  provider.register();

  registerInstrumentations({
    instrumentations: [
      getWebAutoInstrumentations({
        // Propagate W3C trace context on all fetch calls so backend spans can correlate.
        '@opentelemetry/instrumentation-fetch': {
          propagateTraceHeaderCorsUrls: [/.+/],
        },
        // XHR is unused in this app — skip to reduce bundle size.
        '@opentelemetry/instrumentation-xml-http-request': { enabled: false },
      }),
    ],
  });
}
