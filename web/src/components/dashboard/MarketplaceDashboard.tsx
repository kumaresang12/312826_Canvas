import React from 'react';
import {
  IoArrowDown,
  IoArrowUp,
  IoCalendarOutline,
  IoCheckmarkCircle,
  IoChevronForward,
  IoEyeOutline,
  IoSettingsOutline,
  IoTimeOutline,
} from 'react-icons/io5';

export const MarketplaceDashboard: React.FC = () => {
  return (
    <div className="p-4 md:p-6 bg-bg-default font-sans text-text-primary h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex justify-between items-center mb-3 shrink-0">
        <div>
          <p className="text-body-sm text-text-secondary">Hello Matthew</p>
          <h1 className="text-h2 font-semibold">Dashboard Overview</h1>
        </div>
        <button className="flex items-center gap-2 border border-border-default px-4 py-2 rounded-md hover:bg-bg-hover transition-colors">
          <IoSettingsOutline />
          <span className="text-body-sm font-medium">Manage Widgets</span>
        </button>
      </div>

      {/* Main Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 md:gap-4 flex-1 min-h-0">
        {/* Left Column */}
        <div className="lg:col-span-2 flex flex-col gap-3">
          {/* Action Pending Banner */}
          <div className="bg-gradient-to-r from-[#E6FDFA] to-[#F3FAFDF5] rounded-xl p-4 border border-[#BEE3DB] flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-[#0D9488] font-semibold text-body-sm mb-2">
                <span className="text-[#F43F5E] text-lg">✦</span> Action Pending
              </div>
              <h2 className="text-h3 font-medium text-[#1F2937] mb-3 max-w-lg leading-relaxed">
                You have an <strong>unfinished solution / process task awaiting</strong> your input.
                <br />
                Let's review what's pending and decide the next move.
              </h2>
            </div>
            <div>
              <button className="bg-[#14B8A6] hover:bg-[#0D9488] text-white px-5 py-2.5 rounded-lg flex items-center gap-2 font-medium transition-colors text-body-sm">
                Continue with Agent
                <IoChevronForward className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Middle Section - Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-bg-elevated border border-border-default rounded-xl p-4">
              <p className="text-body-sm text-text-secondary mb-1">Revenue Target</p>
              <p className="text-h3 font-semibold mb-2">
                $24M <span className="text-body-md text-text-secondary font-normal">/ $40M</span>
              </p>
              <div className="flex items-center text-success text-body-sm font-medium">
                <IoArrowUp className="w-3 h-3 mr-1" /> +12%
              </div>
            </div>
            <div className="bg-bg-elevated border border-border-default rounded-xl p-4">
              <p className="text-body-sm text-text-secondary mb-1">Active Deals</p>
              <p className="text-h3 font-semibold mb-2">
                18 <span className="text-body-md text-text-secondary font-normal">/ 25</span>
              </p>
              <div className="flex items-center text-success text-body-sm font-medium">
                <IoArrowUp className="w-3 h-3 mr-1" /> +8%
              </div>
            </div>
            <div className="bg-bg-elevated border border-border-default rounded-xl p-4">
              <p className="text-body-sm text-text-secondary mb-1">Win Rate</p>
              <p className="text-h3 font-semibold mb-2">
                68% <span className="text-body-md text-text-secondary font-normal">/ 75%</span>
              </p>
              <div className="flex items-center text-error text-body-sm font-medium">
                <IoArrowDown className="w-3 h-3 mr-1" /> -3%
              </div>
            </div>
            <div className="bg-bg-elevated border border-border-default rounded-xl p-4">
              <p className="text-body-sm text-text-secondary mb-1">Avg Deal Size</p>
              <p className="text-h3 font-semibold mb-2">
                $8M <span className="text-body-md text-text-secondary font-normal">/ $10M</span>
              </p>
              <div className="flex items-center text-success text-body-sm font-medium">
                <IoArrowUp className="w-3 h-3 mr-1" /> +15%
              </div>
            </div>
          </div>

          {/* Active Opportunities and Key Tasks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Active Opportunities */}
            <div className="bg-bg-elevated border border-border-default rounded-xl p-4">
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <span className="text-accent-teal font-bold">▦</span> Active Opportunities
              </h3>
              <div className="space-y-3">
                {[
                  {
                    id: 'N',
                    name: 'Nike',
                    type: 'Retail',
                    val: '$1.2M',
                    status: 'Proposal',
                    pct: '65%',
                  },
                  {
                    id: 'U',
                    name: 'Unilever',
                    type: 'CPG',
                    val: '$1.2M',
                    status: 'Negotiation',
                    pct: '55%',
                  },
                  {
                    id: 'G',
                    name: 'Google',
                    type: 'Technology',
                    val: '$1.2M',
                    status: 'Discovery',
                    pct: '44%',
                  },
                  {
                    id: 'D',
                    name: 'Disney',
                    type: 'Media',
                    val: '$1.2M',
                    status: 'Qualification',
                    pct: '23%',
                  },
                ].map((opp) => (
                  <div key={opp.name} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded bg-bg-muted flex items-center justify-center font-semibold text-text-secondary">
                        {opp.id}
                      </div>
                      <div>
                        <p className="font-medium text-body-sm">
                          {opp.name}{' '}
                          <span className="text-text-secondary font-normal">• {opp.type}</span>
                        </p>
                        <p className="text-helper text-text-secondary">{opp.val}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-helper border border-border-default rounded-full px-2 py-0.5 text-text-secondary">
                        {opp.status}
                      </span>
                      <div className="w-10 h-10 rounded-full border-2 border-accent-teal flex items-center justify-center text-helper font-medium">
                        {opp.pct}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Key Tasks */}
            <div className="bg-bg-elevated border border-border-default rounded-xl p-4">
              <h3 className="font-semibold mb-3 flex items-center gap-2">
                <span className="text-accent-teal font-bold">✓</span> Key Tasks
              </h3>
              <div className="space-y-2">
                <div className="border border-border-default rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="font-medium text-body-sm text-text-primary">
                      Complete competitive analysis
                    </p>
                    <span className="text-helper text-accent-gold flex items-center">
                      ✦ In-Progress
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-helper text-text-secondary">
                    <span className="flex items-center gap-1">💼 Nike Strategy</span>
                    <span className="flex items-center gap-1">
                      <IoCalendarOutline /> Today
                    </span>
                  </div>
                </div>

                <div className="border border-border-default rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="font-medium text-body-sm text-text-primary">
                      Update pricing model
                    </p>
                    <span className="text-helper text-text-secondary flex items-center">
                      ✦ Yet to Start
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-helper text-text-secondary">
                    <span className="flex items-center gap-1">💼 Unilever RFP</span>
                    <span className="flex items-center gap-1">
                      <IoCalendarOutline /> Tomorrow
                    </span>
                  </div>
                </div>

                <div className="border border-border-default rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="font-medium text-body-sm text-text-primary">
                      Schedule stakeholder meeting
                    </p>
                    <span className="text-helper text-text-secondary flex items-center">
                      ✦ Yet to Start
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-helper text-text-secondary">
                    <span className="flex items-center gap-1">💼 Google Cloud</span>
                    <span className="flex items-center gap-1">
                      <IoCalendarOutline /> Jan 20, 2026
                    </span>
                  </div>
                </div>

                <div className="border border-border-default rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <p className="font-medium text-body-sm text-text-primary line-through text-text-secondary">
                      Finalize SOW document
                    </p>
                    <span className="text-helper text-success flex items-center">
                      <IoCheckmarkCircle className="mr-1" /> Completed
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-helper text-text-secondary">
                    <span className="flex items-center gap-1">💼 Nike Strategy</span>
                    <span className="flex items-center gap-1">
                      <IoCalendarOutline /> Jan 26, 2026
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="flex flex-col gap-3">
          {/* Calendar Widget */}
          <div className="bg-bg-elevated border border-border-default rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3 text-text-secondary font-medium">
              <IoCalendarOutline className="text-lg" />
              <span>January 2026</span>
            </div>

            <div className="flex justify-between items-center mb-4">
              <button className="p-1 border border-border-default rounded hover:bg-bg-hover">
                &lt;
              </button>
              <div className="flex gap-4 text-center">
                <div>
                  <p className="text-helper text-text-secondary">Sun</p>
                  <p className="font-medium">04</p>
                </div>
                <div>
                  <p className="text-helper text-text-secondary">Mon</p>
                  <p className="font-medium">05</p>
                </div>
                <div>
                  <p className="text-helper text-text-secondary">Tue</p>
                  <p className="font-medium">06</p>
                </div>
                <div>
                  <p className="text-helper text-text-secondary">Wed</p>
                  <p className="font-medium">07</p>
                </div>
                <div className="border-b-2 border-accent-teal">
                  <p className="text-helper text-text-primary font-semibold">Thu</p>
                  <p className="font-bold text-accent-teal">08</p>
                </div>
                <div>
                  <p className="text-helper text-text-secondary">Fri</p>
                  <p className="font-medium">23</p>
                </div>
                <div>
                  <p className="text-helper text-text-secondary">Sat</p>
                  <p className="font-medium">23</p>
                </div>
              </div>
              <button className="p-1 border border-border-default rounded hover:bg-bg-hover">
                &gt;
              </button>
            </div>

            <div className="border border-border-default rounded-lg p-3 flex justify-between items-center">
              <div>
                <p className="text-helper text-text-secondary">Today's Schedule</p>
                <p className="font-medium">4 meetings, 2 calls</p>
              </div>
              <div className="text-text-secondary cursor-pointer hover:text-text-primary">
                <IoEyeOutline size={18} />
              </div>
            </div>
          </div>

          {/* Today's Priorities */}
          <div className="bg-bg-elevated border border-border-default rounded-xl p-4 flex flex-col">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-semibold flex items-center gap-2">
                <span className="text-accent-teal font-bold">◎</span> Today's Priorities{' '}
                <span className="bg-bg-muted text-helper px-2 py-0.5 rounded-full ml-1 text-text-secondary">
                  14
                </span>
              </h3>
              <a
                href="#"
                className="text-body-sm text-text-secondary hover:text-text-primary flex items-center"
              >
                View all <IoChevronForward />
              </a>
            </div>

            <div className="space-y-2">
              {[
                {
                  task: 'Prepare Nike proposal deck',
                  priority: 'High',
                  color: 'text-error',
                  client: 'Nike',
                  time: '2:00 PM',
                },
                {
                  task: 'Follow up on Unilever RFP',
                  priority: 'Medium',
                  color: 'text-accent-gold',
                  client: 'Unilever',
                  time: '3:00 PM',
                },
                {
                  task: 'Review Disney contract terms',
                  priority: 'High',
                  color: 'text-error',
                  client: 'Disney Corporation',
                  time: '6:00 PM',
                },
                {
                  task: 'Review Disney contract terms',
                  priority: 'High',
                  color: 'text-error',
                  client: 'Disney Corporation',
                  time: '6:00 PM',
                },
              ].map((item, idx) => (
                <div key={idx} className="border border-border-default rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-2">
                    <p className="font-medium text-body-sm">{item.task}</p>
                    <span className={`text-helper flex items-center gap-1 ${item.color}`}>
                      ✦ {item.priority}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-helper text-text-secondary">
                    <span className="flex items-center gap-1">💼 {item.client}</span>
                    <span className="flex items-center gap-1">
                      <IoTimeOutline /> {item.time}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Marketplace Mini Widget */}
          <div className="bg-bg-elevated border border-border-default rounded-xl p-4">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-semibold flex items-center gap-2">
                <span className="text-accent-teal font-bold">⊞</span> Marketplace
              </h3>
              <a
                href="#"
                className="text-body-sm text-text-secondary hover:text-text-primary flex items-center"
              >
                View all <IoChevronForward />
              </a>
            </div>
            <div className="flex gap-4">
              <div className="border border-border-default rounded-lg p-4 flex-1 text-center">
                <p className="font-semibold text-h4 mb-1">250+</p>
                <p className="text-helper text-text-secondary">AI Agents</p>
              </div>
              <div className="border border-border-default rounded-lg p-4 flex-1 text-center">
                <p className="font-semibold text-h4 mb-1">20+</p>
                <p className="text-helper text-text-secondary">Industries</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MarketplaceDashboard;
