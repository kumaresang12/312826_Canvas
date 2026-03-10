import { useState } from 'react';
import { LuCalendar, LuCircle, LuSearch, LuSlidersHorizontal, LuUser } from 'react-icons/lu';

import { useAuth } from '../auth/hooks/useAuth';

interface Task {
  id: string;
  title: string;
  code: string;
  phase: string;
  journey: string;
  journeyPhase: string;
  assignee: string;
  assigneeRole: string;
  dueDate: string;
  priority: 'High' | 'Medium' | 'Low';
  status: 'In Progress' | 'To Do' | 'Overdue' | 'In Review';
  completed?: boolean;
}

const buildTasks = (currentUserName: string): Task[] => {
  const assignedByLabel = `by ${currentUserName}`;

  return [
    {
      id: '1',
      title: 'Complete client landscape analysis',
      code: 'WI_001',
      phase: 'Research & Insight',
      journey: 'Technology Reinvention',
      journeyPhase: 'Strategy & Planning',
      assignee: currentUserName,
      assigneeRole: 'by Pratap Kumar P',
      dueDate: 'Mar 11',
      priority: 'High',
      status: 'In Progress',
    },
    {
      id: '2',
      title: 'Draft executive pitch deck',
      code: 'WI_002',
      phase: 'Strategy Definition',
      journey: 'Technology Reinvention',
      journeyPhase: 'Strategy & Planning',
      assignee: 'Sarah L.',
      assigneeRole: assignedByLabel,
      dueDate: 'Mar 14',
      priority: 'High',
      status: 'To Do',
    },
    {
      id: '3',
      title: 'Assess cloud migration readiness',
      code: 'WI_003',
      phase: 'Infrastructure Audit',
      journey: 'Cloud Transformation',
      journeyPhase: 'Discovery & Assessment',
      assignee: 'Pratap Kumar P',
      assigneeRole: assignedByLabel,
      dueDate: 'Mar 10',
      priority: 'High',
      status: 'Overdue',
    },
    {
      id: '4',
      title: 'Prepare stakeholder briefing document',
      code: 'WI_004',
      phase: 'Briefing & Socialization',
      journey: 'Technology Reinvention',
      journeyPhase: 'Strategy & Planning',
      assignee: currentUserName,
      assigneeRole: 'by Pratap Kumar P',
      dueDate: 'Mar 15',
      priority: 'Medium',
      status: 'To Do',
    },
    {
      id: '5',
      title: 'Map data governance policies',
      code: 'WI_005',
      phase: 'Policy Framework',
      journey: 'Data & AI Modernization',
      journeyPhase: 'Data Strategy',
      assignee: 'James T',
      assigneeRole: 'by Pratap Kumar P',
      dueDate: 'Mar 16',
      priority: 'Medium',
      status: 'In Progress',
    },
    {
      id: '6',
      title: 'Define target operating model',
      code: 'WI_006',
      phase: 'Operating Model',
      journey: 'Operating Model Redesign',
      journeyPhase: 'Future State Design',
      assignee: currentUserName,
      assigneeRole: 'by Sarah L',
      dueDate: 'Mar 18',
      priority: 'Low',
      status: 'To Do',
    },
    {
      id: '7',
      title: 'Validate cost benefit analysis model',
      code: 'WI_007',
      phase: 'Financial Modeling',
      journey: 'Cloud Transformation',
      journeyPhase: 'Business Case',
      assignee: 'Pratap Kumar P.',
      assigneeRole: assignedByLabel,
      dueDate: 'Mar 12',
      priority: 'Medium',
      status: 'In Review',
    },
    {
      id: '8',
      title: 'Review application portfolio',
      code: 'WI_008',
      phase: 'Portfolio Analysis',
      journey: 'Technology Reinvention',
      journeyPhase: 'Research & Insight',
      assignee: 'Sarah L.',
      assigneeRole: 'by Pratap Kumar P',
      dueDate: 'Mar 13',
      priority: 'High',
      status: 'In Progress',
    },
    {
      id: '9',
      title: 'Finalize AI governance checklist',
      code: 'WI_009',
      phase: 'Governance',
      journey: 'Data & AI Modernization',
      journeyPhase: 'Data Strategy',
      assignee: 'James T',
      assigneeRole: 'by Sarah L',
      dueDate: 'Mar 19',
      priority: 'Low',
      status: 'To Do',
    },
    {
      id: '10',
      title: 'Review vendor shortlist',
      code: 'WI_010',
      phase: 'Vendor Selection',
      journey: 'Technology Reinvention',
      journeyPhase: 'Strategy & Planning',
      assignee: 'Sarah L.',
      assigneeRole: 'by Pratap Kumar P',
      dueDate: 'Mar 20',
      priority: 'Medium',
      status: 'In Review',
      completed: true,
    },
  ];
};

export default function Worklist() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'all' | 'assignedToMe' | 'assignedByMe'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const currentUserName = user?.name?.trim() || 'Matthew R';
  const assignedByLabel = `by ${currentUserName}`;
  const allTasks = buildTasks(currentUserName);
  const assignedToMeTasks = allTasks.filter((task) => task.assignee === currentUserName);
  const assignedByMeTasks = allTasks.filter((task) => task.assigneeRole === assignedByLabel);

  // Get current tasks based on active tab
  const getCurrentTasks = () => {
    switch (activeTab) {
      case 'assignedToMe':
        return assignedToMeTasks;
      case 'assignedByMe':
        return assignedByMeTasks;
      default:
        return allTasks;
    }
  };

  const currentTasks = getCurrentTasks();
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const filteredTasks =
    normalizedSearchQuery.length === 0
      ? currentTasks
      : currentTasks.filter((task) => {
          const searchableValues = [
            task.title,
            task.code,
            task.phase,
            task.journey,
            task.journeyPhase,
            task.assignee,
            task.assigneeRole,
            task.dueDate,
            task.priority,
            task.status,
          ];

          return searchableValues.some((value) =>
            value.toLowerCase().includes(normalizedSearchQuery)
          );
        });
  const totalTasks = allTasks.length;
  const overdueTasks = allTasks.filter((task) => task.status === 'Overdue').length;
  const inProgressTasks = allTasks.filter((task) => task.status === 'In Progress').length;
  const completedTasks = allTasks.filter((task) => task.completed).length;

  const stats = [
    {
      label: 'Total Tasks',
      value: totalTasks,
      subtext: 'across 38 journeys',
      color: 'text-[#46AFB8]',
      bgColor: 'bg-[#46AFB8]/5',
    },
    {
      label: 'Overdue',
      value: overdueTasks,
      subtext: 'need attention',
      color: 'text-[#EF4444]',
      bgColor: 'bg-[#EF4444]/5',
    },
    {
      label: 'In Progress',
      value: inProgressTasks,
      subtext: 'currently active',
      color: 'text-[#F59E0B]',
      bgColor: 'bg-[#F59E0B]/5',
    },
    {
      label: 'Completed',
      value: completedTasks,
      subtext: 'this period',
      color: 'text-[#10B981]',
      bgColor: 'bg-[#10B981]/5',
    },
  ];

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'High':
        return 'text-[#EF4444]';
      case 'Medium':
        return 'text-[#F59E0B]';
      case 'Low':
        return 'text-[#10B981]';
      default:
        return 'text-[#74777A]';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'In Progress':
        return 'bg-[#46AFB8]/10 text-[#46AFB8] border-[#46AFB8]/20';
      case 'To Do':
        return 'bg-[#74777A]/10 text-[#74777A] border-[#74777A]/20';
      case 'Overdue':
        return 'bg-[#EF4444]/10 text-[#EF4444] border-[#EF4444]/20';
      case 'In Review':
        return 'bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/20';
      default:
        return 'bg-gray-100 text-gray-600 border-gray-200';
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-bg-default">
      {/* Header */}
      <div className="flex items-center justify-between px-8 py-5">
        <div>
          <p className="text-sm text-[#74777A] tracking-[-0.14px] mb-1.5">Manage & track</p>
          <h1 className="text-[28px] font-medium text-[#1D163D] tracking-[-0.56px] leading-tight">
            Worklist <span className="font-normal text-[#74777A]">Overview</span>
          </h1>
        </div>
        <button className="flex items-center gap-2.5 rounded-lg border border-[#DFE7E8] bg-bg-default px-5 py-2.5 text-[15px] font-medium text-[#1D163D] hover:bg-gray-50 transition-colors">
          <LuUser size={18} className="text-[#74777A]" />
          Assign Task
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-4 gap-5 px-8 py-6">
        {stats.map((stat, index) => (
          <div key={index} className={`rounded-xl border border-[#DFE7E8] p-5 ${stat.bgColor}`}>
            <div className="flex items-start justify-between mb-3">
              <p className="text-[13px] font-medium text-[#74777A] tracking-[-0.13px]">
                {stat.label}
              </p>
              <div className={`rounded-full p-1.5 ${stat.bgColor}`}>
                {index === 0 && <LuCircle size={16} className={stat.color} fill="currentColor" />}
                {index === 1 && <LuCircle size={16} className={stat.color} fill="currentColor" />}
                {index === 2 && <LuCircle size={16} className={stat.color} fill="currentColor" />}
                {index === 3 && <LuCircle size={16} className={stat.color} fill="currentColor" />}
              </div>
            </div>
            <div className={`text-[36px] font-semibold ${stat.color} mb-1.5 leading-none`}>
              {stat.value}
            </div>
            <p className="text-[13px] text-[#74777A] tracking-[-0.13px]">{stat.subtext}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-8 px-8">
        <button
          onClick={() => setActiveTab('all')}
          className={`relative pb-4 text-[15px] font-medium transition-colors ${
            activeTab === 'all' ? 'text-[#1D163D]' : 'text-[#74777A] hover:text-[#1D163D]'
          }`}
        >
          All Tasks <span className="ml-1.5 text-[#74777A]">{totalTasks}</span>
          {activeTab === 'all' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#46AFB8]" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('assignedToMe')}
          className={`relative pb-4 text-[15px] font-medium transition-colors ${
            activeTab === 'assignedToMe' ? 'text-[#1D163D]' : 'text-[#74777A] hover:text-[#1D163D]'
          }`}
        >
          Assigned to Me <span className="ml-1.5 text-[#74777A]">{assignedToMeTasks.length}</span>
          {activeTab === 'assignedToMe' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#46AFB8]" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('assignedByMe')}
          className={`relative pb-4 text-[15px] font-medium transition-colors ${
            activeTab === 'assignedByMe' ? 'text-[#1D163D]' : 'text-[#74777A] hover:text-[#1D163D]'
          }`}
        >
          Assigned by Me <span className="ml-1.5 text-[#74777A]">{assignedByMeTasks.length}</span>
          {activeTab === 'assignedByMe' && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#46AFB8]" />
          )}
        </button>
      </div>

      {/* Search and Filter */}
      <div className="flex items-center justify-between px-8 py-5">
        <div className="flex items-center gap-3 flex-1 max-w-lg">
          <div className="relative flex-1">
            <LuSearch
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#74777A]"
            />
            <input
              type="text"
              placeholder="Search tasks..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-[#DFE7E8] bg-bg-default py-2.5 pl-11 pr-4 text-[15px] text-[#1D163D] placeholder-[#74777A] focus:border-[#46AFB8] focus:outline-none focus:ring-2 focus:ring-[#46AFB8]/20"
            />
          </div>
        </div>
        <button className="flex items-center gap-2.5 rounded-lg border border-[#DFE7E8] bg-bg-default px-5 py-2.5 text-[15px] font-medium text-[#1D163D] hover:bg-gray-50 transition-colors">
          <LuSlidersHorizontal size={18} className="text-[#74777A]" />
          Filter
        </button>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-auto px-8">
        <table className="w-full">
          <thead className="sticky top-0 bg-bg-default z-10 border-b border-[#DFE7E8]">
            <tr>
              <th className="w-12 py-4 text-left">
                <input
                  type="checkbox"
                  className="size-4 rounded border-[#DFE7E8] text-[#46AFB8] focus:ring-[#46AFB8]"
                />
              </th>
              <th className="py-4 text-left text-[13px] font-semibold text-[#74777A] tracking-[-0.13px] uppercase">
                Task
              </th>
              <th className="py-4 text-left text-[13px] font-semibold text-[#74777A] tracking-[-0.13px] uppercase">
                Journey / Phase
              </th>
              <th className="py-4 text-left text-[13px] font-semibold text-[#74777A] tracking-[-0.13px] uppercase">
                Assignee
              </th>
              <th className="py-4 text-left text-[13px] font-semibold text-[#74777A] tracking-[-0.13px] uppercase">
                Due Date
              </th>
              <th className="py-4 text-left text-[13px] font-semibold text-[#74777A] tracking-[-0.13px] uppercase">
                Priority
              </th>
              <th className="py-4 text-left text-[13px] font-semibold text-[#74777A] tracking-[-0.13px] uppercase">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {filteredTasks.map((task) => (
              <tr
                key={task.id}
                className="border-b border-[#DFE7E8] hover:bg-gray-50/50 transition-colors"
              >
                <td className="py-4">
                  <input
                    type="checkbox"
                    className="size-4 rounded border-[#DFE7E8] text-[#46AFB8] focus:ring-[#46AFB8]"
                  />
                </td>
                <td className="py-4">
                  <div className="flex flex-col gap-1">
                    <p className="text-[15px] font-medium text-[#1D163D] tracking-[-0.15px]">
                      {task.title}
                    </p>
                    <p className="text-[13px] text-[#74777A] tracking-[-0.13px]">
                      {task.code} · {task.phase}
                    </p>
                  </div>
                </td>
                <td className="py-4">
                  <div className="flex flex-col gap-1">
                    <p className="text-[15px] text-[#1D163D] tracking-[-0.15px]">{task.journey}</p>
                    <p className="text-[13px] text-[#74777A] tracking-[-0.13px]">
                      {task.journeyPhase}
                    </p>
                  </div>
                </td>
                <td className="py-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-7 items-center justify-center rounded-full bg-[#46AFB8]/10 text-[13px] font-semibold text-[#46AFB8]">
                      {task.assignee.charAt(0)}
                    </div>
                    <div className="flex flex-col">
                      <p className="text-[15px] text-[#1D163D] tracking-[-0.15px]">
                        {task.assignee}
                      </p>
                      {task.assigneeRole && (
                        <p className="text-[13px] text-[#74777A] tracking-[-0.13px]">
                          {task.assigneeRole}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="py-4">
                  <div className="flex items-center gap-2 text-[15px] text-[#1D163D] tracking-[-0.15px]">
                    <LuCalendar size={16} className="text-[#74777A]" />
                    {task.dueDate}
                  </div>
                </td>
                <td className="py-4">
                  <span
                    className={`text-[15px] font-semibold tracking-[-0.15px] ${getPriorityColor(task.priority)}`}
                  >
                    {task.priority}
                  </span>
                </td>
                <td className="py-4">
                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-[13px] font-medium tracking-[-0.13px] ${getStatusColor(
                      task.status
                    )}`}
                  >
                    {task.status}
                  </span>
                </td>
              </tr>
            ))}
            {filteredTasks.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-[14px] text-[#74777A]">
                  No tasks match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="flex items-center justify-between border-t border-[#DFE7E8] px-8 py-5">
        <p className="text-[15px] text-[#74777A] tracking-[-0.15px]">
          Showing {filteredTasks.length} of {currentTasks.length} tasks
        </p>
        <div className="flex items-center gap-2">
          <button className="rounded-lg border border-[#DFE7E8] bg-bg-default px-4 py-2 text-[15px] font-medium text-[#74777A] hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
            Previous
          </button>
          <button className="flex size-9 items-center justify-center rounded-lg bg-[#46AFB8] text-[15px] font-medium text-white">
            1
          </button>
          <button className="rounded-lg border border-[#DFE7E8] bg-bg-default px-4 py-2 text-[15px] font-medium text-[#74777A] hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
