import React from 'react';
import './ServiceIntelligencePage.css';
import type { Ticket } from '../mock/data';
import ManagerOverview from './overview/ManagerOverview';
import IncidentsTable from './incidents/IncidentsTable';
import IncidentDetail from './incidents/IncidentDetail';

const ALL_TABS = [
  'Overview',
  'Incidents',
  'Proactive AI Alerts',
  'Problem Records',
  'War Room',
  'Runbooks',
  'Knowledge',
  'Approvals',
  'System Health',
  'Report',
  'AI Insights',
  'Shift Reports',
  'Team Ops',
  'Admin',
] as const;

type Tab = (typeof ALL_TABS)[number];
type Persona = 'Service engineer' | 'Manager' | 'Admin';

const tabsForPersona = (persona: Persona): Tab[] => {
  if (persona === 'Service engineer') {
    return [
      'Overview',
      'Incidents',
    //   'Problem Records',
    //   'War Room',
    //   'Runbooks',
    //   'Knowledge',
    //   'System Health',
    ];
  }
  if (persona === 'Manager') {
    return [
      'Overview',
      'Incidents',
    //   'Proactive AI Alerts',
    //   'Problem Records',
    //   'War Room',
    //   'Runbooks',
    //   'Knowledge',
    //   'System Health',
    //   'Approvals',
    //   'AI Insights',
    //   'Team Ops',
    //   'Shift Reports',
    //   'Report',
    ];
  }
  return [
    'Overview',
    'Incidents',
    // 'Proactive AI Alerts',
    // 'Problem Records',
    // 'War Room',
    // 'Runbooks',
    // 'Knowledge',
    // 'System Health',
    // 'Report',
    // 'Admin',
  ];
};

const personaForTab = (tab: Tab): Persona => {
  if (tab === 'Admin') return 'Admin';
  if (tab === 'Approvals' || tab === 'AI Insights' || tab === 'Team Ops' || tab === 'Shift Reports') {
    return 'Manager';
  }
  return 'Service engineer';
};

export function ServiceIntelligencePage(): React.JSX.Element {
  const [persona, setPersona] = React.useState<Persona>('Service engineer');
  const [tab, setTab] = React.useState<Tab>('Overview');
  const [askAiOpen, setAskAiOpen] = React.useState(false);
  const [selectedTicket, setSelectedTicket] = React.useState<Ticket | null>(null);

  const visibleTabs = tabsForPersona(persona);

  const handlePersonaChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextPersona = event.target.value as Persona;
    const allowedTabs = tabsForPersona(nextPersona);
    setPersona(nextPersona);
    setAskAiOpen(false);
    setSelectedTicket(null);
    if (!allowedTabs.includes(tab)) {
      setTab('Overview');
    }
  };

  const handleTabClick = (nextTab: Tab) => {
    setAskAiOpen(false);
    setSelectedTicket(null);
    setTab(nextTab);
  };

  const activePersona = askAiOpen ? persona : personaForTab(tab);

  const handleOverviewOpen = (ticket?: Ticket) => {
    setAskAiOpen(false);
    setTab('Incidents');
    setSelectedTicket(ticket ?? null);
  };

  const handleJumpSystemHealth = () => {
    setAskAiOpen(false);
    setSelectedTicket(null);
    setTab('System Health');
  };

  const handleJumpProactive = () => {
    setAskAiOpen(false);
    setSelectedTicket(null);
    setTab('Proactive AI Alerts');
  };

  const handlePriorityClick = () => {
    setAskAiOpen(false);
    setSelectedTicket(null);
    setTab('Incidents');
  };

  const handleTicketOpen = (ticket: Ticket) => {
    setAskAiOpen(false);
    setTab('Incidents');
    setSelectedTicket(ticket);
  };

  const handleTicketBack = () => {
    setSelectedTicket(null);
    setTab('Incidents');
  };

  return (
    <section className="service-intelligence-page" aria-labelledby="service-intelligence-title">
      {/* <header className="service-intelligence-header">
        <div>
          <h1 id="service-intelligence-title">Service Intelligence</h1>
          <p className="service-intelligence-subtitle">Persona-aware tabbed workspace rendered in the plugin shell.</p>
        </div>
        <label className="service-intelligence-persona-control" htmlFor="service-intelligence-persona">
          Persona
          <select
            id="service-intelligence-persona"
            value={persona}
            onChange={handlePersonaChange}
            aria-label="Service Intelligence persona"
          >
            <option value="Service engineer">Service engineer</option>
            <option value="Manager">Manager</option>
            <option value="Admin">Admin</option>
          </select>
        </label>
      </header> */}

      <div className="service-tabs-shell">
        <div className="service-tab-bar" role="tablist" aria-label="Service Intelligence tabs">
          <div className="service-tab-track">
            {visibleTabs.map((tabName) => {
              const isActive = !askAiOpen && tab === tabName;
              return (
                <button
                  key={tabName}
                  role="tab"
                  aria-selected={isActive}
                  data-active={isActive}
                  onClick={() => handleTabClick(tabName)}
                  className={`service-tab-button${isActive ? ' is-active' : ''}`}
                >
                  {tabName}
                </button>
              );
            })}
            {/* <button
              role="tab"
              aria-selected={askAiOpen}
              data-active={askAiOpen}
              onClick={() => setAskAiOpen(true)}
              className={`service-tab-button service-tab-button--ask-ai${askAiOpen ? ' is-active' : ''}`}
            >
              <span aria-hidden>✦</span>
              Ask AI
            </button> */}
          </div>
        </div>
        <div className="service-tab-content" aria-live="polite">
          {askAiOpen ? (
            <>
              <div className="service-tab-content-header">
                <span className="service-tab-kicker">{activePersona}</span>
                <h2>Ask AI</h2>
              </div>
              <p>Ask AI mode is active. Keep your existing workflow components here.</p>
            </>
          ) : (
            tab === 'Overview' ? (
              <ManagerOverview
                onOpen={handleTicketOpen}
                onJumpIncidents={() => handleOverviewOpen()}
                onJumpSystemHealth={handleJumpSystemHealth}
                onJumpProactive={handleJumpProactive}
                onPriorityClick={handlePriorityClick}
              />
            ) : tab === 'Incidents' ? (
              selectedTicket ? (
                <IncidentDetail ticket={selectedTicket} onBack={handleTicketBack} persona={persona} />
              ) : (
                <IncidentsTable persona={persona} title="Incidents" onOpen={handleTicketOpen} />
              )
            ) : (
              <>
                <div className="service-tab-content-header">
                  <span className="service-tab-kicker">{activePersona}</span>
                  <h2>{tab}</h2>
                </div>
                <p>{tab} content area is now rendered inside the Service Intelligence plugin route.</p>
              </>
            )
          )}
        </div>
      </div>
    </section>
  );
}