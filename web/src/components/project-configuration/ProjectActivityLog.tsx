import type { FC } from 'react';

interface ActivityEntry {
  id: string;
  date: string;
  time: string;
  description: string;
}

const ProjectActivityLog: FC = () => {
  // Mock data matching the image
  const activities: ActivityEntry[] = [
    {
      id: '1',
      date: '17 Feb 2026',
      time: '10:32 AM',
      description: 'Project "AI Maturity Assessment - Phase 1" created.',
    },
    {
      id: '2',
      date: '17 Feb 2026',
      time: '10:33 AM',
      description: 'Project ID PRJ-2026-0142 generated.',
    },
    {
      id: '3',
      date: '17 Feb 2026',
      time: '10:34 AM',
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
