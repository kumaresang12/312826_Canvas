import type { FC } from 'react';
import { useState } from 'react';

import calendarIcon from '../../icons/calendar.svg';

interface ProjectGeneralProps {
  projectName?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  onProjectNameChange?: (name: string) => void;
  onDescriptionChange?: (description: string) => void;
  onStartDateChange?: (date: string) => void;
  onEndDateChange?: (date: string) => void;
}

const ProjectGeneral: FC<ProjectGeneralProps> = ({
  projectName: initialProjectName = 'BlueWheel',
  description:
    initialDescription = 'Digitize and automate the collect-to-cash process.Gain control, speed, and accuracy across the revenue cycle.',
  startDate: initialStartDate = '',
  endDate: initialEndDate = '',
  onProjectNameChange,
  onDescriptionChange,
  onStartDateChange,
  onEndDateChange,
}) => {
  const [projectName, setProjectName] = useState(initialProjectName);
  const [description, setDescription] = useState(initialDescription);
  const [startDate, setStartDate] = useState(initialStartDate);
  const [endDate, setEndDate] = useState(initialEndDate);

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
          onChange={(e) => {
            setProjectName(e.target.value);
            onProjectNameChange?.(e.target.value);
          }}
          className="w-full border border-zinc-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-300"
        />
      </div>

      {/* Description */}
      <div className="flex flex-col">
        <label htmlFor="project-description" className="text-xs text-zinc-500 mb-1">
          Description
        </label>
        <textarea
          id="project-description"
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            onDescriptionChange?.(e.target.value);
          }}
          rows={3}
          className="w-full border border-zinc-200 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-300 resize-none"
        />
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
              onChange={(e) => {
                setStartDate(e.target.value);
                onStartDateChange?.(e.target.value);
              }}
              placeholder="DD/MM/YYYY"
              className="w-full border border-zinc-200 rounded-md px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-300"
            />
            <img
              src={calendarIcon}
              alt=""
              aria-hidden
              className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
            />
          </div>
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
              onChange={(e) => {
                setEndDate(e.target.value);
                onEndDateChange?.(e.target.value);
              }}
              placeholder="DD/MM/YYYY"
              className="w-full border border-zinc-200 rounded-md px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-1 focus:ring-zinc-300"
            />
            <img
              src={calendarIcon}
              alt=""
              aria-hidden
              className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProjectGeneral;
