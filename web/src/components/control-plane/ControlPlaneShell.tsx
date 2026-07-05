import React, { useEffect, useState } from 'react';

import { useAuth } from '../../auth/hooks/useAuth';
import { MOCK_ALERTS } from '../../mocks/controlPlane/mockAlerts';
import { MOCK_SLOS } from '../../mocks/controlPlane/mockSlos';
import { useAllDashboards, useControlPlaneStore } from '../../stores/useControlPlaneStore';
import { setTenantScope } from '../../stores/tenantScope';
import { useOverviewStore } from '../../stores/useOverviewStore';
import ControlPlaneSidebar from './ControlPlaneSidebar';
import ControlPlaneTopBar from './ControlPlaneTopBar';
import AgentDetailView from './agents/AgentDetailView';
import AgentListView from './agents/AgentListView';
import AddWidgetDrawer from './dashboard/AddWidgetDrawer';
import DashboardRenderer from './dashboard/DashboardRenderer';
import CreateMonitorModal from './monitors/CreateMonitorModal';
import ObservabilityTracesView from './observability/ObservabilityTracesView';
import ObservabilityErrorsView from './observability/ObservabilityErrorsView';
import ObservabilityLatencyView from './observability/ObservabilityLatencyView';
import OverviewPage from './overview/OverviewPage';
import TowerRegistry from './admin/TowerRegistry';
import FeatureRegistry from './admin/FeatureRegistry';
import RoleManagement from './admin/RoleManagement';
import PermissionMapping from './admin/PermissionMapping';
import GroupManagement from './admin/GroupManagement';
import UserAssignment from './admin/UserAssignment';
import ApprovalWorkflow from './admin/ApprovalWorkflow';
import CpProjectsPage from './projects/CpProjectsPage';
import CpProjectDetailPage from './projects/CpProjectDetailPage';

function SectionPlaceholder({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div
      style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        padding: 24,
        overflowY: 'auto',
      }}
    >
      <h2 style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 700, color: 'var(--color-text-primary, #1e293b)' }}>
        {title}
      </h2>
      {children}
    </div>
  );
}

function AlertsView() {
  return (
    <SectionPlaceholder title="Alerts">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {MOCK_ALERTS.map((a) => (
          <div
            key={a.id}
            style={{
              padding: '12px 16px',
              border: '1px solid var(--color-border-default, #e2e8f0)',
              borderRadius: 8,
              background: 'var(--color-bg-panel, #ffffff)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
            }}
          >
            <div>
              <p style={{ margin: 0, fontWeight: 600, fontSize: 14, color: 'var(--color-text-primary, #1e293b)' }}>
                {a.name}
              </p>
              <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--color-text-secondary, #64748b)' }}>
                {a.message}
              </p>
            </div>
            <span
              style={{
                padding: '2px 8px',
                borderRadius: 4,
                fontSize: 11,
                fontWeight: 700,
                background: a.severity === 'critical' ? '#fef2f2' : a.severity === 'high' ? '#fff7ed' : '#fffbeb',
                color: a.severity === 'critical' ? '#dc2626' : a.severity === 'high' ? '#ea580c' : '#d97706',
              }}
            >
              {a.severity.toUpperCase()}
            </span>
          </div>
        ))}
      </div>
    </SectionPlaceholder>
  );
}

function SlosView() {
  return (
    <SectionPlaceholder title="Service Level Objectives">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {MOCK_SLOS.map((slo) => {
          const color = slo.status === 'breached' ? '#ef4444' : slo.status === 'healthy' ? '#22c55e' : '#f59e0b';
          return (
            <div
              key={slo.id}
              style={{
                padding: '16px',
                border: '1px solid var(--color-border-default, #e2e8f0)',
                borderRadius: 8,
                background: 'var(--color-bg-panel, #ffffff)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <div>
                  <p style={{ margin: 0, fontWeight: 600, fontSize: 14, color: 'var(--color-text-primary, #1e293b)' }}>
                    {slo.name}
                  </p>
                  <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--color-text-secondary, #64748b)' }}>
                    {slo.description}
                  </p>
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color }}>
                  {slo.actualPercentage}% / {slo.targetPercentage}%
                </span>
              </div>
              <div style={{ height: 8, background: '#e2e8f0', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${slo.errorBudgetRemaining}%`, background: color, borderRadius: 4 }} />
              </div>
              <p style={{ margin: '4px 0 0', fontSize: 11, color: '#94a3b8' }}>
                Error budget: {slo.errorBudgetRemaining}% remaining
              </p>
            </div>
          );
        })}
      </div>
    </SectionPlaceholder>
  );
}


function CostView() {
  return (
    <SectionPlaceholder title="Cost Explorer">
      <p style={{ fontSize: 14, color: 'var(--color-text-secondary, #64748b)' }}>
        Detailed cost analysis is available in the Cost &amp; Usage dashboard.
      </p>
    </SectionPlaceholder>
  );
}

function SettingsView() {
  return (
    <SectionPlaceholder title="Settings">
      <p style={{ fontSize: 14, color: 'var(--color-text-secondary, #64748b)' }}>
        Control Plane configuration settings.
      </p>
    </SectionPlaceholder>
  );
}

// Default dashboard IDs — custom ones are checked dynamically via allDashboards()
const DEFAULT_DASHBOARD_IDS = ['ai-ops-overview', 'cost-and-usage', 'agent-monitoring'];

export default function ControlPlaneShell() {
  const { activeDashboardId, addWidget, dashboardWidgets } = useControlPlaneStore();
  const allDashboards = useAllDashboards();
  const { userInfo } = useAuth();
  const [activeSection, setActiveSection] = useState<string>('overview');
  const [showDrawer, setShowDrawer] = useState(false);
  const [showCreateMonitor, setShowCreateMonitor] = useState(false);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [selectedCpProjectId, setSelectedCpProjectId] = useState<string | null>(null);

  // Scope persisted store data to the authenticated tenant.
  // Runs once when auth resolves; triggers rehydration so the correct
  // tenant's localStorage data is loaded into both stores.
  useEffect(() => {
    const tenantId = userInfo?.tenant;
    if (!tenantId) return;
    setTenantScope(tenantId);
    useControlPlaneStore.persist.rehydrate();
    useOverviewStore.persist.rehydrate();
  }, [userInfo?.tenant]);

  function handleSelectSection(id: string) {
    setActiveSection(id);
    setSelectedAgentId(null);
    // Reset project drill-down when navigating away from project management
    if (id !== 'admin-project-management') setSelectedCpProjectId(null);
  }

  // Listen for external navigation events (e.g. from the main app sidebar sub-items)
  useEffect(() => {
    const handler = (e: Event) => {
      const section = (e as CustomEvent<{ section: string }>).detail?.section;
      if (section) {
        setActiveSection(section);
        setSelectedAgentId(null);
        if (section !== 'admin-project-management') setSelectedCpProjectId(null);
      }
    };
    window.addEventListener('navigate-control-plane-section', handler);
    return () => window.removeEventListener('navigate-control-plane-section', handler);
  }, []);

  function handleAddWidgetFromDrawer(config: {
    title: string;
    type: import('../../types/controlPlane').WidgetType;
    metricName: string;
    defaultW: number;
    defaultH: number;
    dataSource?: import('../../types/controlPlane').WidgetDataSource;
  }) {
    const widgets = dashboardWidgets[activeDashboardId] ?? [];
    const maxY = widgets.reduce((max, w) => Math.max(max, w.layout.y + w.layout.h), 0);
    addWidget(activeDashboardId, {
      id: `w_${Date.now()}`,
      title: config.title,
      type: config.type,
      queryConfig: { metricName: config.metricName },
      layout: { x: 0, y: maxY, w: config.defaultW, h: config.defaultH },
      ...(config.dataSource ? { dataSource: config.dataSource } : {}),
    });
    setShowDrawer(false);
  }

  function renderContent() {
    // Agent detail drill-down takes priority
    if (selectedAgentId) {
      return (
        <AgentDetailView
          agentId={selectedAgentId}
          onBack={() => setSelectedAgentId(null)}
        />
      );
    }

    if (DEFAULT_DASHBOARD_IDS.includes(activeSection) || allDashboards.some((d) => d.id === activeSection)) {
      return <DashboardRenderer onAddWidget={() => setShowDrawer(true)} />;
    }
    switch (activeSection) {
      case 'overview':
        return <OverviewPage />;
      case 'agents-list':
        return <AgentListView onSelectAgent={(id) => setSelectedAgentId(id)} />;
      case 'alerts':
        return <AlertsView />;
      case 'slos':
        return <SlosView />;
      case 'obs-traces':
        return <ObservabilityTracesView />;
      case 'obs-errors':
        return <ObservabilityErrorsView />;
      case 'obs-latency':
        return <ObservabilityLatencyView />;
      case 'cost':
        return <CostView />;
      case 'settings':
        return <SettingsView />;
      case 'admin-tower-registry':
        return <TowerRegistry />;
      case 'admin-feature-registry':
        return <FeatureRegistry />;
      case 'admin-role-management':
        return <RoleManagement />;
      case 'admin-permission-mapping':
        return <PermissionMapping />;
      case 'admin-group-management':
        return <GroupManagement />;
      case 'admin-user-assignment':
        return <UserAssignment />;
      case 'admin-approval-workflow':
        return <ApprovalWorkflow />;
      case 'admin-project-management':
        if (selectedCpProjectId) {
          return (
            <CpProjectDetailPage
              projectId={selectedCpProjectId}
              onBack={() => setSelectedCpProjectId(null)}
            />
          );
        }
        return (
          <CpProjectsPage
            onSelectProject={(id) => setSelectedCpProjectId(id)}
          />
        );
      default:
        return <OverviewPage />;
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
        overflow: 'hidden',
        background: 'var(--color-bg-canvas)',
      }}
    >
      {/* Row 1 — Global top bar (hidden for now — controls moved into section headers) */}
      {/* <ControlPlaneTopBar
        onAddWidget={() => setShowDrawer(true)}
        activeSection={activeSection}
        showAnalyst={false}
        onToggleAnalyst={() => {}}
      /> */}

      {/* Row 2 — Two-column workspace (chat is provided by the Canvas right panel) */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {/* Column 1 — Left navigation */}
        <ControlPlaneSidebar
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
          onCreateMonitor={() => setShowCreateMonitor(true)}
        />

        {/* Column 2 — Main workspace */}
        <main
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            minWidth: 0,
          }}
        >
          {renderContent()}
        </main>
      </div>

      {/* Add Widget Drawer (fixed overlay) */}
      {showDrawer && (
        <AddWidgetDrawer
          onAdd={handleAddWidgetFromDrawer}
          onClose={() => setShowDrawer(false)}
        />
      )}

      {showCreateMonitor && (
        <CreateMonitorModal
          onClose={() => setShowCreateMonitor(false)}
          onCreated={(id) => {
            handleSelectSection(id);
          }}
        />
      )}
    </div>
  );
}
