import type { FC } from 'react';
import { Table as UiTable, TableCard } from '@riai/canvas-ui';
import { asArray, asRecord, asString, type StreamFrame } from './streamFrame';

/**
 * Thin adapter — same idea as AppSidebar: use Framework Table/TableCard as designed
 * (Storybook Components/Table → Default).
 * Stream `frame.data`: `{ columns: [{ key, label? }], rows: Record[] }`.
 */
export const Table: FC<{ frame: StreamFrame }> = ({ frame }) => {
  const data = asRecord(frame.data);
  const columns = asArray<{ key: string; label?: string }>(data.columns);
  const rows = asArray<Record<string, unknown>>(data.rows);
  if (columns.length === 0) return null;

  const title = asString(frame.title, 'Table');

  return (
    <TableCard.Root>
      <TableCard.Header title={title} />
      <UiTable aria-label={title}>
        <UiTable.Header>
          {columns.map((col, i) => (
            <UiTable.Head
              key={col.key}
              id={col.key}
              label={col.label ?? col.key}
              isRowHeader={i === 0}
            />
          ))}
        </UiTable.Header>
        <UiTable.Body>
          {rows.map((row, i) => (
            <UiTable.Row
              key={asString(row.id, String(i))}
              id={asString(row.id, String(i))}
              textValue={asString(row[columns[0]!.key], String(i))}
            >
              {columns.map((col) => (
                <UiTable.Cell key={col.key}>{String(row[col.key] ?? '')}</UiTable.Cell>
              ))}
            </UiTable.Row>
          ))}
        </UiTable.Body>
      </UiTable>
    </TableCard.Root>
  );
};
