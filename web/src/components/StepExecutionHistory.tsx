import React, { type FC } from 'react';

type ExecutionStatus = 'Success' | 'Failed' | 'Running';

interface WorkflowExecution {
  id: string;
  status: ExecutionStatus;
  workflow: string;
  started: string;
  mode: string;
  actor: string;
}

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

const TableHeader: FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <div className="font-['Graphik'] font-normal text-text-secondary text-[12px] leading-[23px] tracking-[-0.36px] whitespace-nowrap">
      {children}
    </div>
  );
};

const TableCell: FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <td className="py-3 px-4 align-middle">
      <div className="font-['Graphik'] font-normal text-text-primary text-[14px] leading-[23px] tracking-[-0.42px]">
        {children}
      </div>
    </td>
  );
};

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

const TH_CLASSES = 'text-left py-3 px-4';
const TR_CLASSES = 'border-b border-border-default';
const COLUMN_HEADERS = ['Status', 'Workflow', 'Started', 'Mode', 'Actor'] as const;

const StepExecutionHistory: FC = () => {
  const executions: WorkflowExecution[] = [];

  return (
    <div className="w-full">
      {executions.length === 0 ? (
        <p className="py-6 text-center font-['Graphik'] text-[14px] text-text-secondary">
          No execution history available.
        </p>
      ) : (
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
            {executions.map((execution) => (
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
      )}
    </div>
  );
};

export default StepExecutionHistory;
