import React, { useState } from 'react';
import {
  RiAlertLine,
  RiArrowDownSLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiBarChartBoxLine,
  RiBarChartGroupedLine,
  RiBookLine,
  RiCpuLine,
  RiDashboardLine,
  RiDatabase2Line,
  RiFlashlightLine,
  RiPushpinLine,
  RiRobotLine,
  RiSettings4Line,
  RiTestTubeLine,
} from 'react-icons/ri';

import { MOCK_DASHBOARDS } from '../../mocks/controlPlane/mockDashboards';
import { useControlPlaneStore } from '../../stores/useControlPlaneStore';

interface ControlPlaneSidebarProps {
  activeSection: string;
  onSelectSection: (id: string) => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  children?: NavItem[];
}

const NAV_SECTIONS: NavItem[] = [
  { id: 'overview',    label: 'Overview',        icon: <RiDashboardLine size={15} /> },
  { id: 'agents-list', label: 'Agents',           icon: <RiRobotLine size={15} /> },
  {
    id: '__observability__',
    label: 'Observability',
    icon: <RiCpuLine size={15} />,
    children: [
      { id: 'obs-traces',  label: 'Traces',         icon: <RiFlashlightLine size={13} /> },
      { id: 'obs-errors',  label: 'Error Explorer', icon: <RiAlertLine size={13} /> },
      { id: 'obs-latency', label: 'Latency',        icon: <RiBarChartBoxLine size={13} /> },
    ],
  },
  {
    id: '__dashboards__',
    label: 'Dashboards',
    icon: <RiBarChartBoxLine size={15} />,
    children: MOCK_DASHBOARDS.map((d) => ({
      id: d.id,
      label: d.title,
      icon: <RiBarChartGroupedLine size={13} />,
    })),
  },
  { id: 'cost',         label: 'Cost Management', icon: <RiBarChartGroupedLine size={15} /> },
  { id: 'alerts',       label: 'Alerts',           icon: <RiAlertLine size={15} /> },
  { id: 'datasets',     label: 'Datasets',         icon: <RiDatabase2Line size={15} /> },
  { id: 'evaluations',  label: 'Evaluations',      icon: <RiTestTubeLine size={15} /> },
  { id: 'integrations', label: 'Integrations',     icon: <RiBookLine size={15} /> },
  { id: 'settings',     label: 'Settings',         icon: <RiSettings4Line size={15} /> },
];

const FAVORITES: { id: string; label: string; subtitle: string }[] = [
  { id: 'agents-support',  label: 'Support Agent',     subtitle: 'agent' },
  { id: 'agents-research', label: 'Research Agent',    subtitle: 'agent' },
  { id: 'obs-prod-errors', label: 'Prod Error Traces', subtitle: 'trace view' },
];

// ─── Nav button ───────────────────────────────────────────────────────────────

function NavButton({
  isActive,
  depth = 0,
  icon,
  label,
  hasChildren,
  isExpanded,
  isCollapsed,
  onClick,
}: {
  isActive: boolean;
  depth?: number;
  icon?: React.ReactNode;
  label: string;
  hasChildren?: boolean;
  isExpanded?: boolean;
  isCollapsed: boolean;
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  if (isCollapsed) {
    return (
      <button
        title={label}
        onClick={onClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          height: 32,
          border: 'none',
          background: isActive
            ? 'var(--color-bg-hover)'
            : hovered
              ? 'var(--color-bg-muted)'
              : 'transparent',
          color: isActive ? 'var(--color-primary)' : 'var(--color-text-secondary)',
          borderRadius: 'var(--radius-md)',
          cursor: 'pointer',
          transition: 'background var(--transition-fast), color var(--transition-fast)',
          flexShrink: 0,
        }}
      >
        {icon}
      </button>
    );
  }

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        width: '100%',
        padding: depth === 0 ? '6px 8px' : '5px 8px 5px 28px',
        border: 'none',
        background: isActive
          ? 'var(--color-bg-hover)'
          : hovered
            ? 'var(--color-bg-muted)'
            : 'transparent',
        color: isActive ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
        fontSize: depth === 0
          ? 'var(--font-size-sidebar-item)'
          : 'calc(var(--font-size-sidebar-item) - 0.0625rem)',
        fontWeight: isActive ? 500 : 400,
        cursor: 'pointer',
        textAlign: 'left',
        borderRadius: 'var(--radius-md)',
        transition: 'background var(--transition-fast), color var(--transition-fast)',
        flexShrink: 0,
      }}
    >
      {icon && (
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          color: isActive ? 'var(--color-primary)' : 'var(--color-text-secondary)' }}>
          {icon}
        </span>
      )}
      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {label}
      </span>
      {hasChildren && (
        <span style={{ flexShrink: 0, color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center' }}>
          {isExpanded ? <RiArrowDownSLine size={12} /> : <RiArrowRightSLine size={12} />}
        </span>
      )}
    </button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function ControlPlaneSidebar({ activeSection, onSelectSection }: ControlPlaneSidebarProps) {
  const { setActiveDashboard } = useControlPlaneStore();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    __dashboards__: true,
    __observability__: false,
  });

  function toggleExpand(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleClick(item: NavItem) {
    if (item.children) {
      if (isCollapsed) {
        setIsCollapsed(false);
        setExpanded((prev) => ({ ...prev, [item.id]: true }));
      } else {
        toggleExpand(item.id);
      }
    } else {
      onSelectSection(item.id);
      const isDashboard = MOCK_DASHBOARDS.some((d) => d.id === item.id);
      if (isDashboard) setActiveDashboard(item.id);
    }
  }

  return (
    <div
      style={{
        width: isCollapsed ? 52 : 'var(--size-sidebar-expanded, 15.5rem)',
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        borderRight: '1px solid var(--color-border-default)',
        background: 'var(--color-bg-panel)',
        overflowY: 'auto',
        overflowX: 'hidden',
        height: '100%',
        transition: 'width 200ms ease',
      }}
    >
      {/* ── Brand header ──────────────────────────────────────────── */}
      <div
        style={{
          padding: '0 8px',
          borderBottom: '1px solid var(--color-border-default)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexShrink: 0,
          height: 48,
        }}
      >
        {/* Logo — click to expand when collapsed */}
        <div
          onClick={isCollapsed ? () => setIsCollapsed(false) : undefined}
          title={isCollapsed ? 'Expand sidebar' : undefined}
          style={{
            width: 30,
            height: 30,
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            cursor: isCollapsed ? 'pointer' : 'default',
          }}
        >
          <RiCpuLine size={16} color="var(--color-text-inverse)" />
        </div>

        {!isCollapsed && (
          <>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 'var(--font-size-sidebar-item)', fontWeight: 600,
                color: 'var(--color-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                AI Control Plane
              </p>
              <p style={{ margin: 0, fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)',
                whiteSpace: 'nowrap', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Operations Hub
              </p>
            </div>

            <button
              onClick={() => setIsCollapsed(true)}
              title="Collapse sidebar"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 20, height: 20,
                border: '1px solid var(--color-border-default)',
                borderRadius: 'var(--radius-sm)',
                background: 'transparent',
                color: 'var(--color-text-muted)',
                cursor: 'pointer', flexShrink: 0, padding: 0,
              }}
            >
              <RiArrowLeftSLine size={13} />
            </button>
          </>
        )}
      </div>

      {/* ── Nav items ─────────────────────────────────────────────── */}
      <nav
        style={{
          flex: 1,
          padding: 'var(--spacing-8)',
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          overflowY: 'auto',
          overflowX: 'hidden',
        }}
      >
        {NAV_SECTIONS.map((item) => {
          const hasChildren = !!item.children?.length;
          const isGroupExpanded = expanded[item.id] ?? false;
          const isActive = !hasChildren && activeSection === item.id;

          return (
            <div key={item.id}>
              <NavButton
                isActive={isActive}
                icon={item.icon}
                label={item.label}
                hasChildren={hasChildren}
                isExpanded={isGroupExpanded}
                isCollapsed={isCollapsed}
                onClick={() => handleClick(item)}
              />

              {!isCollapsed && hasChildren && isGroupExpanded && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1, marginTop: 1 }}>
                  {item.children!.map((child) => (
                    <NavButton
                      key={child.id}
                      isActive={activeSection === child.id}
                      depth={1}
                      icon={child.icon}
                      label={child.label}
                      isCollapsed={false}
                      onClick={() => handleClick(child)}
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Favorites (hidden for now) */}
      {false && !isCollapsed && (
        <div style={{ borderTop: '1px solid var(--color-border-default)', padding: 'var(--spacing-8)', flexShrink: 0 }}>
          <p style={{ margin: '0 0 var(--spacing-4) var(--spacing-8)', fontSize: 'var(--font-size-sidebar-section)',
            fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--color-text-muted)' }}>
            Favorites
          </p>
          {FAVORITES.map((fav) => (
            <button key={fav.id} onClick={() => onSelectSection(fav.id)}
              style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', padding: '5px 8px',
                border: 'none', background: activeSection === fav.id ? 'var(--color-bg-hover)' : 'transparent',
                color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-sidebar-item)',
                cursor: 'pointer', textAlign: 'left', borderRadius: 'var(--radius-md)',
                transition: 'background var(--transition-fast)' }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-muted)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background =
                activeSection === fav.id ? 'var(--color-bg-hover)' : 'transparent'; }}
            >
              <RiPushpinLine size={12} style={{ flexShrink: 0, color: 'var(--color-text-muted)' }} />
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 'var(--font-size-sidebar-item)', overflow: 'hidden',
                  textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--color-text-primary)', lineHeight: 1.3 }}>
                  {fav.label}
                </p>
                <p style={{ margin: 0, fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)',
                  textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {fav.subtitle}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
