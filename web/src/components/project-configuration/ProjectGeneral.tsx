import type { FC } from 'react';

import calendarIcon from '../../icons/calendar.svg';

export interface ProjectGeneralErrors {
  projectName?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
}

interface ProjectGeneralProps {
  projectName?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  errors?: ProjectGeneralErrors;
  onProjectNameChange?: (name: string) => void;
  onDescriptionChange?: (description: string) => void;
  onStartDateChange?: (date: string) => void;
  onEndDateChange?: (date: string) => void;
}

const ProjectGeneral: FC<ProjectGeneralProps> = ({
  projectName = '',
  description = '',
  startDate = '',
  endDate = '',
  errors = {},
  onProjectNameChange,
  onDescriptionChange,
  onStartDateChange,
  onEndDateChange,
}) => {
  return (
    <div className="flex flex-col gap-4">
      {/* Project Name */}
      <div className="flex flex-col">
        <label htmlFor="project-name" className="text-xs text-zinc-500 mb-1">
          Project Name
        </label>
        <input
          id="project-name"
          type="text"
          value={projectName}
          onChange={(e) => onProjectNameChange?.(e.target.value)}
          placeholder="Enter project name"
          className={`w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 ${
            errors.projectName
              ? 'border-red-400 focus:ring-red-300'
              : 'border-zinc-200 focus:ring-zinc-300'
          }`}
        />
        {errors.projectName && (
          <span className="text-xs text-red-500 mt-0.5">{errors.projectName}</span>
        )}
      </div>

      {/* Description */}
      <div className="flex flex-col">
        <label htmlFor="project-description" className="text-xs text-zinc-500 mb-1">
          Description
        </label>
        <textarea
          id="project-description"
          value={description}
          onChange={(e) => onDescriptionChange?.(e.target.value)}
          placeholder="Enter project description"
          rows={3}
          className={`w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 resize-none ${
            errors.description
              ? 'border-red-400 focus:ring-red-300'
              : 'border-zinc-200 focus:ring-zinc-300'
          }`}
        />
        {errors.description && (
          <span className="text-xs text-red-500 mt-0.5">{errors.description}</span>
        )}
      </div>

      {/* Date Section */}
      <div className="flex gap-4">
        {/* Start Date */}
        <div className="flex flex-col flex-1">
          <label htmlFor="start-date" className="text-xs text-zinc-500 mb-1">
            Start date
          </label>
          <div className="relative">
            <input
              id="start-date"
              type="text"
              value={startDate}
              onChange={(e) => onStartDateChange?.(e.target.value)}
              placeholder="DD/MM/YYYY"
              className={`w-full border rounded-md px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-1 ${
                errors.startDate
                  ? 'border-red-400 focus:ring-red-300'
                  : 'border-zinc-200 focus:ring-zinc-300'
              }`}
            />
            <img
              src={calendarIcon}
              alt=""
              aria-hidden
              className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
            />
          </div>
          {errors.startDate && (
            <span className="text-xs text-red-500 mt-0.5">{errors.startDate}</span>
          )}
        </div>

        {/* End Date */}
        <div className="flex flex-col flex-1">
          <label htmlFor="end-date" className="text-xs text-zinc-500 mb-1">
            End date
          </label>
          <div className="relative">
            <input
              id="end-date"
              type="text"
              value={endDate}
              onChange={(e) => onEndDateChange?.(e.target.value)}
              placeholder="DD/MM/YYYY"
              className={`w-full border rounded-md px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-1 ${
                errors.endDate
                  ? 'border-red-400 focus:ring-red-300'
                  : 'border-zinc-200 focus:ring-zinc-300'
              }`}
            />
            <img
              src={calendarIcon}
              alt=""
              aria-hidden
              className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
            />
          </div>
          {errors.endDate && <span className="text-xs text-red-500 mt-0.5">{errors.endDate}</span>}
        </div>
      </div>
    </div>
  );
};

export default ProjectGeneral;
