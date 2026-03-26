import type { FC } from 'react';

interface ActivityEntry {
  id: string;
  date: string;
  time: string;
  description: string;
}

interface ProjectActivityLogProps {
  isEmpty?: boolean;
}

const ProjectActivityLog: FC<ProjectActivityLogProps> = ({ isEmpty = false }) => {
  if (isEmpty) {
    return (
      <div className="flex items-center justify-center py-8 text-sm text-text-secondary">
        No activity yet.
      </div>
    );
  }
  const getCurrentDateTimeFormatted = (offsetMinutes = 0): { date: string; time: string } => {
    const now = new Date();
    now.setMinutes(now.getMinutes() + offsetMinutes);
    const day = now.getDate();
    const month = now.toLocaleString('en-US', { month: 'short' });
    const year = now.getFullYear();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    const displayMinutes = minutes.toString().padStart(2, '0');

    return {
      date: `${day} ${month} ${year}`,
      time: `${displayHours}:${displayMinutes} ${ampm}`,
    };
  };

  const now = getCurrentDateTimeFormatted();
  const nowPlus1 = getCurrentDateTimeFormatted(1);
  const nowPlus2 = getCurrentDateTimeFormatted(2);

  const activities: ActivityEntry[] = [
    {
      id: '1',
      date: now.date,
      time: now.time,
      description: 'Project "AI Maturity Assessment - Phase 1" created.',
    },
    {
      id: '2',
      date: nowPlus1.date,
      time: nowPlus1.time,
      description: 'Project ID PRJ-2026-0142 generated.',
    },
    {
      id: '3',
      date: nowPlus2.date,
      time: nowPlus2.time,
      description: 'Description added.',
    },
  ];

  return (
    <div className="flex flex-col w-full">
      {activities.map((activity, index) => (
        <div key={activity.id}>
          <div className="py-3">
            <div className="text-xs text-text-secondary font-normal font-sans leading-6">
              <span>
                {activity.date}, {activity.time} {activity.description}
              </span>
            </div>
          </div>
          {index < activities.length - 1 && <div className="border-b border-border-default" />}
        </div>
      ))}
    </div>
  );
};

export default ProjectActivityLog;
