import { useState } from 'react';
import { Table, TableCard } from '@riai/canvas-ui';
import { PaginationCardDefault } from '@riai/canvas-ui';
import { Button } from '@riai/canvas-ui';

interface ColumnDefinition {
  id: string;
  label: string;
  key: string;
  render?: (value: any, row: any) => React.ReactNode;
}

interface DynamicTableResponse {
  success: boolean;
  data: any[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    pageTotal: number;
  };
}

interface DynamicTableRendererProps {
  data: DynamicTableResponse;
  columns: ColumnDefinition[];
  onPageChange?: (page: number) => void;
  title?: string;
  rowIdKey?: string;
  showToolbar?: boolean;
}

export function renderDynamicTable({
  data,
  columns,
  onPageChange,
  title = 'Data Table',
  rowIdKey = 'id',
  showToolbar = true,
}: DynamicTableRendererProps) {
  const [page, setPage] = useState(data.pagination.page);

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    onPageChange?.(newPage);
  };

  return (
    <TableCard.Root>
      <TableCard.Header
        title={title}
        badge={`${data.pagination.total} items`}
        contentTrailing={
          <Button variant="tertiary" size="sm">
            •••
          </Button>
        }
      />

      {showToolbar && (
        <div className="border-secondary flex items-center justify-between gap-3 border-b px-4 py-3 md:px-6">
          <input
            placeholder="Search"
            className="px-3 py-2 border rounded text-sm"
          />
          <div className="flex gap-3">
            <Button variant="secondary" size="sm">
              Filters
            </Button>
          </div>
        </div>
      )}

      <Table aria-label={title}>
        <Table.Header>
          {columns.map((col) => (
            <Table.Head
              key={col.id}
              label={col.label}
              id={col.id}
              isRowHeader={col.id === columns[0].id}
            />
          ))}
        </Table.Header>
        <Table.Body>
          {data.data.map((row) => (
            <Table.Row
              key={row[rowIdKey]}
              id={String(row[rowIdKey])}
              textValue={String(row[columns[0].key])}
            >
              {columns.map((col) => (
                <Table.Cell key={col.id}>
                  {col.render
                    ? col.render(row[col.key], row)
                    : row[col.key]}
                </Table.Cell>
              ))}
            </Table.Row>
          ))}
        </Table.Body>
      </Table>

      <PaginationCardDefault
        page={page}
        total={data.pagination.pageTotal}
        onPageChange={handlePageChange}
      />
    </TableCard.Root>
  );
}