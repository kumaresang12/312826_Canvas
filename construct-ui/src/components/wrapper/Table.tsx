import type { FC } from 'react';
import { Table as UiTable, TableCard } from '@riai/canvas-ui';
import { asArray, asRecord, asString, type StreamFrame } from './streamFrame';

/** Maps a streamed `table` frame onto Framework Table / TableCard. */
export const Table: FC<{ frame: StreamFrame }> = ({ frame }) => {
  const data = asRecord(frame.data);
  type Column = { key?: string; label?: string };
  const columns = asArray<Column>(data.columns)
    .map((c) => ({
      key: asString(c?.key),
      label: asString(c?.label, asString(c?.key)),
    }))
    .filter((c) => c.key);
  const rows = asArray<Record<string, unknown>>(data.rows);
  if (columns.length === 0) return null;

  const title = asString(frame.title, 'Table');
  const firstKey = columns[0]?.key ?? 'row';

  return (
    <section className="ask-ai-surface ask-ai-surface--flush">
      <TableCard.Root>
        <TableCard.Header title={title} badge={`${rows.length} rows`} />
        <UiTable aria-label={title}>
          <UiTable.Header>
            {columns.map((col, index) => (
              <UiTable.Head
                key={col.key}
                id={col.key}
                label={col.label}
                isRowHeader={index === 0}
              />
            ))}
          </UiTable.Header>
          <UiTable.Body>
            {rows.map((row, idx) => (
              <UiTable.Row
                key={idx}
                id={`row-${idx}`}
                textValue={asString(row[firstKey], `Row ${idx + 1}`)}
              >
                {columns.map((col) => (
                  <UiTable.Cell key={col.key}>{String(row[col.key] ?? '—')}</UiTable.Cell>
                ))}
              </UiTable.Row>
            ))}
          </UiTable.Body>
        </UiTable>
      </TableCard.Root>
    </section>
  );
};
