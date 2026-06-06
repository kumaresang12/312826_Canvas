import React, { type FC } from 'react';

// Status type for workflow executions
type ExecutionStatus = 'Success' | 'Failed' | 'Running';

// Mock data structure for workflow executions
interface WorkflowExecution {
  id: string;
  status: ExecutionStatus;
  workflow: string;
  started: string;
  mode: string;
  actor: string;
}

// Helper function to format current date
const getCurrentDateTimeFormatted = (): string => {
  const now = new Date();
  const day = now.getDate();
  const month = now.toLocaleString('en-US', { month: 'short' });
  const hours = now.getHours();
  const minutes = now.getMinutes();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  const displayMinutes = minutes.toString().padStart(2, '0');

  return `${day} ${month}, ${displayHours}:${displayMinutes} ${ampm}`;
};

// Mock data - replace with actual API data later
const mockExecutions: WorkflowExecution[] = [
  {
    id: '1',
    status: 'Success',
    workflow: `Session Closed
— 7R1C (Terminate & Cleanup)`,
    started: getCurrentDateTimeFormatted(),
    mode: 'mcp.7r1c.session.close',
    actor: 'OrchestratorSvc',
  },
  {
    id: '2',
    status: 'Success',
    workflow: `Discover Client Landscape
— Step Completed`,
    started: getCurrentDateTimeFormatted(),
    mode: 'mcp.workflow.publishArtifacts',
    actor: 'CanvasSvc',
  },
  {
    id: '3',
    status: 'Success',
    workflow: `Insights Report
— Generated`,
    started: getCurrentDateTimeFormatted(),
    mode: 'mcp.7r1c.session.close',
    actor: '7R1C-Agent',
  },
  {
    id: '4',
    status: 'Success',
    workflow: `Generate Insights — Portfolio
Signals & Recommendations`,
    started: getCurrentDateTimeFormatted(),
    mode: 'mcp.7r1c.session.close',
    actor: '7R1C-Agent',
  },
  {
    id: '5',
    status: 'Success',
    workflow: `Read Inventory
— Completed (200/200 parsed)`,
    started: getCurrentDateTimeFormatted(),
    mode: 'mcp.7r1c.session.close',
    actor: '7R1C-Agent',
  },
];

// Status indicator component
const StatusIndicator: FC<{ status: ExecutionStatus }> = ({ status }) => {
  const getStatusIcon = () => {
    switch (status) {
      case 'Success':
        return '🟢';
      case 'Failed':
        return '🔴';
      case 'Running':
        return '🟡';
      default:
        return '⚪';
    }
  };

  return (
    <div className="flex items-center justify-start gap-1 whitespace-nowrap">
      <span className="text-[11px] leading-[23px]">{getStatusIcon()}</span>
      <span className="font-['Graphik'] font-normal text-text-primary text-[14px] leading-[23px] tracking-[-0.42px]">
        {status}
      </span>
    </div>
  );
};

// Table header component
const TableHeader: FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="font-['Graphik'] font-normal text-text-secondary text-[12px] leading-[23px] tracking-[-0.36px] whitespace-nowrap">
      {children}
    </div>
  );
};

// Reusable table cell component for text content
const TableCell: FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <td className="py-3 px-4 align-middle">
      <div className="font-['Graphik'] font-normal text-text-primary text-[14px] leading-[23px] tracking-[-0.42px]">
        {children}
      </div>
    </td>
  );
};

// Fixed size table cell component for Started column
const FixedTableCell: FC<{ children: React.ReactNode; width: number }> = ({ children, width }) => {
  return (
    <td className="py-3 px-0 align-middle" style={{ width: `${width}px` }}>
      <div
        className="flex items-center justify-start px-4 font-['Graphik'] font-normal text-text-primary text-[14px] leading-[23px] tracking-[-0.42px] whitespace-nowrap overflow-hidden"
        style={{ width: `${width}px` }}
      >
        {children}
      </div>
    </td>
  );
};

// Common table cell classes
const TH_CLASSES = 'text-left py-3 px-4';
const TR_CLASSES = 'border-b border-border-default';

// Table column headers
const COLUMN_HEADERS = ['Status', 'Workflow', 'Started', 'Mode', 'Actor'] as const;

const StepExecutionHistory: FC = () => {
  return (
    <div className="w-full">
      <table className="w-full border-collapse table-fixed">
        <thead>
          <tr className={TR_CLASSES}>
            {COLUMN_HEADERS.map((header) => (
              <th
                key={header}
                className={`${TH_CLASSES} ${
                  header === 'Status'
                    ? 'w-[107px]'
                    : header === 'Workflow'
                      ? 'w-[240px]'
                      : header === 'Started'
                        ? 'w-[146px]'
                        : header === 'Mode'
                          ? 'w-[225px]'
                          : header === 'Actor'
                            ? 'w-[105px]'
                            : ''
                }`}
              >
                <TableHeader>{header}</TableHeader>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {mockExecutions.map((execution) => (
            <tr key={execution.id} className={TR_CLASSES}>
              <td className="py-3 px-4 align-middle">
                <StatusIndicator status={execution.status} />
              </td>
              <td className="py-3 px-4 align-middle w-[240px]">
                <div className="font-['Graphik'] font-normal text-text-primary text-[14px] leading-[23px] tracking-[-0.42px] whitespace-pre-line">
                  {execution.workflow}
                </div>
              </td>
              <FixedTableCell width={146}>{execution.started}</FixedTableCell>
              <td className="py-3 px-4 align-middle">
                <div className="font-['Graphik'] font-normal text-text-primary text-[14px] leading-[23px] tracking-[-0.42px] whitespace-nowrap">
                  {execution.mode}
                </div>
              </td>
              <TableCell>{execution.actor}</TableCell>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default StepExecutionHistory;
