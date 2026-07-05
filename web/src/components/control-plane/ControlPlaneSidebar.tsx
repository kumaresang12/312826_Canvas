import React, { useState } from 'react';
import ReactDOM from 'react-dom';
import {
  RiAppsLine,
  RiArrowLeftSLine,
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiBuilding2Line,
  RiCpuLine,
  RiFlowChart,
  RiFolderLine,
  RiGroupLine,
  RiKeyLine,
  RiPushpinLine,
  RiShieldLine,
  RiUserAddLine,
  RiUserSettingsLine,
} from 'react-icons/ri';

import { useAllDashboards, useControlPlaneStore } from '../../stores/useControlPlaneStore';

interface ControlPlaneSidebarProps {
  activeSection: string;
  onSelectSection: (id: string) => void;
  onCreateMonitor: () => void;
}

interface AdminNavItem {
  id: string;
  label: string;
  IconComponent: React.ComponentType<{ size?: number; color?: string }>;
}

interface NavItem {
  id: string;
  label: string;
  icon: string;
  children?: NavItem[];
  isCustom?: boolean;
}

const CP_ICON = (name: string) => `/images/control-plane/${name}.svg`;

// ── Admin (IMA) modules ───────────────────────────────────────────────────────
const ADMIN_ITEMS: AdminNavItem[] = [
  { id: 'admin-tower-registry',    label: 'Tower Registry',    IconComponent: RiBuilding2Line },
  { id: 'admin-feature-registry',  label: 'Feature Registry',  IconComponent: RiAppsLine },
  { id: 'admin-role-management',   label: 'Role Management',   IconComponent: RiUserSettingsLine },
  { id: 'admin-permission-mapping',label: 'Permission Mapping', IconComponent: RiKeyLine },
  { id: 'admin-group-management',  label: 'Group Management',  IconComponent: RiGroupLine },
  { id: 'admin-user-assignment',   label: 'User Assignment',   IconComponent: RiUserAddLine },
  { id: 'admin-approval-workflow', label: 'Approval Workflow', IconComponent: RiFlowChart },
];

// ── Platform modules (Project Management, etc.) ────────────────────────────────
const PLATFORM_ITEMS: AdminNavItem[] = [
  { id: 'admin-project-management', label: 'Projects', IconComponent: RiFolderLine },
];

// ── Observability modules ─────────────────────────────────────────────────────
const OBS_ITEMS: NavItem[] = [
  { id: 'overview',    label: 'Overview',       icon: CP_ICON('overview') },
  { id: 'agents-list', label: 'Agents',          icon: CP_ICON('agents') },
  { id: 'obs-traces',  label: 'Traces',          icon: CP_ICON('traces') },
  { id: 'obs-errors',  label: 'Error Explorer',  icon: CP_ICON('errors') },
  { id: 'obs-latency', label: 'Latency',         icon: CP_ICON('latency') },
  { id: 'cost',        label: 'Cost Management', icon: CP_ICON('cost') },
  { id: 'alerts',      label: 'Alerts',          icon: CP_ICON('alerts') },
  { id: 'integrations',label: 'Integrations',    icon: CP_ICON('integrations') },
  { id: 'settings',    label: 'Settings',        icon: CP_ICON('settings') },
];

const ADMIN_IDS = new Set([...ADMIN_ITEMS, ...PLATFORM_ITEMS].map((i) => i.id));

// ─── Fixed tooltip ────────────────────────────────────────────────────────────
function FixedTooltip({ label, anchorRect }: { label: string; anchorRect: DOMRect | null }) {
  if (!anchorRect) return null;
  return ReactDOM.createPortal(
    <span style={{
      position: 'fixed',
      top: anchorRect.top + anchorRect.height / 2,
      left: anchorRect.right + 10,
      transform: 'translateY(-50%)',
      pointerEvents: 'none',
      whiteSpace: 'nowrap',
      zIndex: 999999,
      padding: '6px 10px',
      border: '1px solid var(--color-border-default)',
      borderRadius: 'var(--radius-md)',
      background: 'var(--color-bg-white)',
      color: 'var(--color-text-primary)',
      fontSize: 'var(--font-size-helper, 0.75rem)',
      fontWeight: 500,
      boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
    }}>
      {label}
    </span>,
    document.body
  );
}

// ─── SVG icon ─────────────────────────────────────────────────────────────────
function SvgIcon({ src, size = 16 }: { src: string; size?: number }) {
  return (
    <span style={{
      display: 'inline-flex', width: size, height: size, flexShrink: 0,
      backgroundColor: 'currentColor',
      maskImage: `url(${src})`, maskSize: 'contain', maskRepeat: 'no-repeat', maskPosition: 'center',
      WebkitMaskImage: `url(${src})`, WebkitMaskSize: 'contain', WebkitMaskRepeat: 'no-repeat', WebkitMaskPosition: 'center',
    } as React.CSSProperties} />
  );
}

// ─── Admin nav item ───────────────────────────────────────────────────────────
function AdminNavButton({ item, isActive, onSelect, isCollapsed }: {
  item: AdminNavItem; isActive: boolean; onSelect: (id: string) => void; isCollapsed: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const iconBg = 'var(--size-sidebar-icon-bg, 2.1875rem)';
  const iconColor = isActive ? 'var(--color-primary)' : hovered ? 'var(--color-text-primary)' : 'var(--color-text-secondary)';

  if (isCollapsed) {
    return (
      <>
        <button
          onClick={() => onSelect(item.id)}
          onMouseEnter={(e) => { setHovered(true); setAnchorRect(e.currentTarget.getBoundingClientRect()); }}
          onMouseLeave={() => { setHovered(false); setAnchorRect(null); }}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: '100%', minHeight: iconBg, border: 'none', padding: 0,
            background: isActive ? 'var(--color-bg-hover)' : hovered ? 'var(--color-bg-muted)' : 'transparent',
            borderRadius: 'var(--radius-md)', cursor: 'pointer', color: iconColor,
            transition: 'background var(--transition-fast)',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: iconBg, height: iconBg }}>
            <item.IconComponent size={18} />
          </span>
        </button>
        <FixedTooltip label={item.label} anchorRect={hovered ? anchorRect : null} />
      </>
    );
  }

  return (
    <button
      onClick={() => onSelect(item.id)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'grid',
        gridTemplateColumns: `16px minmax(0, 1fr)`,
        alignItems: 'center',
        gap: '0 var(--spacing-sm, 0.5rem)',
        width: '100%', minHeight: iconBg,
        paddingLeft: `calc(${iconBg} + var(--spacing-sm, 0.5rem) + var(--size-sidebar-nav-inline-padding, 0.5rem))`,
        paddingRight: 'var(--size-sidebar-nav-inline-padding, 0.5rem)',
        border: 'none',
        background: isActive ? 'var(--color-bg-hover)' : hovered ? 'var(--color-bg-muted)' : 'transparent',
        color: iconColor,
        fontSize: 'var(--font-size-sidebar-item, 0.8125rem)',
        fontWeight: isActive ? 500 : 400,
        cursor: 'pointer', textAlign: 'left',
        borderRadius: 'var(--radius-md)',
        transition: 'background var(--transition-fast), color var(--transition-fast)',
      }}
    >
      <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <item.IconComponent size={14} />
      </span>
      <span style={{
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        color: isActive ? 'var(--color-text-primary)' : hovered ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
      }}>
        {item.label}
      </span>
    </button>
  );
}

// ─── Observability nav item ───────────────────────────────────────────────────
function ObsNavButton({ item, isActive, onSelect, isCollapsed, extra }: {
  item: NavItem; isActive: boolean; onSelect: (id: string) => void; isCollapsed: boolean; extra?: React.ReactNode;
}) {
  const [hovered, setHovered] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const iconBg = 'var(--size-sidebar-icon-bg, 2.1875rem)';
  const iconColor = isActive ? 'var(--color-primary)' : hovered ? 'var(--color-text-primary)' : 'var(--color-text-secondary)';

  if (isCollapsed) {
    return (
      <>
        <button
          onClick={() => onSelect(item.id)}
          onMouseEnter={(e) => { setHovered(true); setAnchorRect(e.currentTarget.getBoundingClientRect()); }}
          onMouseLeave={() => { setHovered(false); setAnchorRect(null); }}
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: '100%', minHeight: iconBg, border: 'none', padding: 0,
            background: isActive ? 'var(--color-bg-hover)' : hovered ? 'var(--color-bg-muted)' : 'transparent',
            borderRadius: 'var(--radius-md)', cursor: 'pointer', color: iconColor,
            transition: 'background var(--transition-fast)',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: iconBg, height: iconBg }}>
            <SvgIcon src={item.icon} size={18} />
          </span>
        </button>
        <FixedTooltip label={item.label} anchorRect={hovered ? anchorRect : null} />
      </>
    );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <button
        onClick={() => onSelect(item.id)}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: 'grid',
          gridTemplateColumns: `${iconBg} minmax(0, 1fr)`,
          alignItems: 'center',
          gap: '0 var(--spacing-sm, 0.5rem)',
          flex: 1, minWidth: 0, minHeight: iconBg,
          padding: '0 var(--size-sidebar-nav-inline-padding, 0.5rem)',
          border: 'none',
          background: isActive ? 'var(--color-bg-hover)' : hovered ? 'var(--color-bg-muted)' : 'transparent',
          color: iconColor,
          fontSize: 'var(--font-size-sidebar-item, 0.8125rem)',
          fontWeight: isActive ? 500 : 400,
          cursor: 'pointer', textAlign: 'left',
          borderRadius: 'var(--radius-md)',
          transition: 'background var(--transition-fast), color var(--transition-fast)',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: iconBg, height: iconBg, flexShrink: 0 }}>
          <SvgIcon src={item.icon} size={16} />
        </span>
        <span style={{
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          color: isActive ? 'var(--color-text-primary)' : hovered ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
        }}>
          {item.label}
        </span>
      </button>
      {extra}
    </div>
  );
}

// ─── Delete button ────────────────────────────────────────────────────────────
function DeleteMonitorButton({ onDelete }: { onDelete: () => void }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onDelete(); }}
      title="Delete monitor"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 20, height: 20, border: 'none', borderRadius: 'var(--radius-sm)',
        background: hovered ? 'var(--color-danger-subtle, #fee2e2)' : 'transparent',
        color: hovered ? 'var(--color-danger, #ef4444)' : 'var(--color-text-muted)',
        cursor: 'pointer', marginRight: 'var(--size-sidebar-nav-inline-padding, 0.5rem)',
        fontSize: 14, lineHeight: 1, transition: 'background var(--transition-fast), color var(--transition-fast)',
      }}
    >×</button>
  );
}

// ─── Monitors group ───────────────────────────────────────────────────────────
function MonitorsGroup({ dashboards, activeSection, onSelect, onCreateMonitor, onDelete, isExpanded, onToggle }: {
  dashboards: NavItem[]; activeSection: string; onSelect: (id: string) => void;
  onCreateMonitor: () => void; onDelete: (id: string) => void; isExpanded: boolean; onToggle: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const iconBg = 'var(--size-sidebar-icon-bg, 2.1875rem)';
  const isActive = dashboards.some((d) => d.id === activeSection);
  const iconColor = isActive ? 'var(--color-primary)' : hovered ? 'var(--color-text-primary)' : 'var(--color-text-secondary)';

  return (
    <div>
      <button
        onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
        onClick={onToggle}
        style={{
          display: 'grid', gridTemplateColumns: `${iconBg} minmax(0, 1fr) auto`,
          alignItems: 'center', gap: '0 var(--spacing-sm, 0.5rem)',
          width: '100%', minHeight: iconBg,
          padding: '0 var(--size-sidebar-nav-inline-padding, 0.5rem)',
          border: 'none',
          background: isActive ? 'var(--color-bg-hover)' : hovered ? 'var(--color-bg-muted)' : 'transparent',
          color: iconColor, fontSize: 'var(--font-size-sidebar-item, 0.8125rem)',
          fontWeight: isActive ? 500 : 400, cursor: 'pointer', textAlign: 'left',
          borderRadius: 'var(--radius-md)', transition: 'background var(--transition-fast), color var(--transition-fast)',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: iconBg, height: iconBg, flexShrink: 0 }}>
          <SvgIcon src={CP_ICON('dashboards')} size={16} />
        </span>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          color: isActive ? 'var(--color-text-primary)' : hovered ? 'var(--color-text-primary)' : 'var(--color-text-secondary)' }}>
          Monitors
        </span>
        <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', color: 'var(--color-text-muted)' }}>
          {isExpanded ? <RiArrowDownSLine size={12} /> : <RiArrowRightSLine size={12} />}
        </span>
      </button>

      {isExpanded && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1, marginTop: 1 }}>
          {dashboards.map((d) => (
            <ObsNavButton key={d.id} item={d} isActive={activeSection === d.id} onSelect={(id) => { onSelect(id); }} isCollapsed={false}
              extra={d.isCustom ? <DeleteMonitorButton onDelete={() => onDelete(d.id)} /> : undefined}
            />
          ))}
          <button
            onClick={onCreateMonitor}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, width: '100%',
              padding: '5px var(--size-sidebar-nav-inline-padding, 0.5rem) 5px calc(var(--size-sidebar-icon-bg, 2.1875rem) + var(--spacing-sm, 0.5rem) + var(--size-sidebar-nav-inline-padding, 0.5rem))',
              border: 'none', borderRadius: 'var(--radius-md)', background: 'transparent',
              color: 'var(--color-text-muted)', fontSize: 'var(--font-size-sidebar-item, 0.8125rem)',
              cursor: 'pointer', textAlign: 'left', transition: 'color var(--transition-fast)',
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-primary)'; (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-muted)'; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-text-muted)'; (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; }}
          >
            <span style={{ fontSize: 15, lineHeight: 1, marginTop: -1 }}>+</span>
            <span>New monitor</span>
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Identity Management collapsible group ────────────────────────────────────
function IdentityManagementGroup({ items, activeSection, onSelect, isCollapsed }: {
  items: AdminNavItem[]; activeSection: string; onSelect: (id: string) => void; isCollapsed: boolean;
}) {
  const [expanded, setExpanded] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const iconBg = 'var(--size-sidebar-icon-bg, 2.1875rem)';
  const isGroupActive = items.some((i) => i.id === activeSection);
  const iconColor = isGroupActive ? 'var(--color-primary)' : hovered ? 'var(--color-text-primary)' : 'var(--color-text-secondary)';

  if (isCollapsed) {
    return (
      <>
        {items.map((item) => (
          <AdminNavButton key={item.id} item={item} isActive={activeSection === item.id} onSelect={onSelect} isCollapsed={true} />
        ))}
      </>
    );
  }

  return (
    <div>
      <button
        onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
        onClick={() => setExpanded((p) => !p)}
        style={{
          display: 'grid', gridTemplateColumns: `${iconBg} minmax(0, 1fr) auto`,
          alignItems: 'center', gap: '0 var(--spacing-sm, 0.5rem)',
          width: '100%', minHeight: iconBg,
          padding: '0 var(--size-sidebar-nav-inline-padding, 0.5rem)',
          border: 'none',
          background: isGroupActive && !expanded ? 'var(--color-bg-hover)' : hovered ? 'var(--color-bg-muted)' : 'transparent',
          color: iconColor, fontSize: 'var(--font-size-sidebar-item, 0.8125rem)',
          fontWeight: isGroupActive ? 600 : 500, cursor: 'pointer', textAlign: 'left',
          borderRadius: 'var(--radius-md)', transition: 'background var(--transition-fast), color var(--transition-fast)',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: iconBg, height: iconBg, flexShrink: 0 }}>
          <RiShieldLine size={18} />
        </span>
        <span style={{
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          color: isGroupActive ? 'var(--color-text-primary)' : hovered ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
        }}>
          Identity Management
        </span>
        <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', color: 'var(--color-text-muted)' }}>
          {expanded ? <RiArrowDownSLine size={12} /> : <RiArrowRightSLine size={12} />}
        </span>
      </button>

      {expanded && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1, marginTop: 1 }}>
          {items.map((item) => (
            <AdminNavButton key={item.id} item={item} isActive={activeSection === item.id} onSelect={onSelect} isCollapsed={false} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Project Management collapsible group ─────────────────────────────────────
function ProjectManagementGroup({ items, activeSection, onSelect, isCollapsed }: {
  items: AdminNavItem[]; activeSection: string; onSelect: (id: string) => void; isCollapsed: boolean;
}) {
  const [expanded, setExpanded] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const iconBg = 'var(--size-sidebar-icon-bg, 2.1875rem)';
  const isGroupActive = items.some((i) => i.id === activeSection);
  const iconColor = isGroupActive ? 'var(--color-primary)' : hovered ? 'var(--color-text-primary)' : 'var(--color-text-secondary)';

  if (isCollapsed) {
    return (
      <>
        {items.map((item) => (
          <AdminNavButton key={item.id} item={item} isActive={activeSection === item.id} onSelect={onSelect} isCollapsed={true} />
        ))}
      </>
    );
  }

  return (
    <div>
      <button
        onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
        onClick={() => setExpanded((p) => !p)}
        style={{
          display: 'grid', gridTemplateColumns: `${iconBg} minmax(0, 1fr) auto`,
          alignItems: 'center', gap: '0 var(--spacing-sm, 0.5rem)',
          width: '100%', minHeight: iconBg,
          padding: '0 var(--size-sidebar-nav-inline-padding, 0.5rem)',
          border: 'none',
          background: isGroupActive && !expanded ? 'var(--color-bg-hover)' : hovered ? 'var(--color-bg-muted)' : 'transparent',
          color: iconColor, fontSize: 'var(--font-size-sidebar-item, 0.8125rem)',
          fontWeight: isGroupActive ? 600 : 500, cursor: 'pointer', textAlign: 'left',
          borderRadius: 'var(--radius-md)', transition: 'background var(--transition-fast), color var(--transition-fast)',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: iconBg, height: iconBg, flexShrink: 0 }}>
          <RiFolderLine size={18} />
        </span>
        <span style={{
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          color: isGroupActive ? 'var(--color-text-primary)' : hovered ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
        }}>
          Project Management
        </span>
        <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center', color: 'var(--color-text-muted)' }}>
          {expanded ? <RiArrowDownSLine size={12} /> : <RiArrowRightSLine size={12} />}
        </span>
      </button>

      {expanded && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 1, marginTop: 1 }}>
          {items.map((item) => (
            <AdminNavButton key={item.id} item={item} isActive={activeSection === item.id} onSelect={onSelect} isCollapsed={false} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────
export default function ControlPlaneSidebar({ activeSection, onSelectSection, onCreateMonitor }: ControlPlaneSidebarProps) {
  const { setActiveDashboard, removeCustomDashboard } = useControlPlaneStore();
  const allDashboards = useAllDashboards();

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [monitorsExpanded, setMonitorsExpanded] = useState(true);

  // Derive mode from activeSection — admin IDs → admin mode, everything else → observability
  const mode: 'admin' | 'observability' = ADMIN_IDS.has(activeSection) ? 'admin' : 'observability';

  const dashboardNavItems: NavItem[] = allDashboards.map((d) => ({
    id: d.id, label: d.title, icon: CP_ICON('dashboards'), isCustom: d.isCustom,
  }));

  return (
    <div style={{
      width: isCollapsed ? 'var(--size-sidebar-collapsed, 4.625rem)' : 'var(--size-sidebar-expanded, 15.5rem)',
      flexShrink: 0, display: 'flex', flexDirection: 'column',
      borderRight: '1px solid var(--color-border-default)',
      background: 'var(--color-bg-panel)', overflowY: 'auto', overflowX: 'hidden',
      height: '100%', transition: 'width 200ms ease',
    }}>
      {/* ── Header ──────────────────────────────────────────────── */}
      <div style={{
        padding: '0 var(--size-sidebar-nav-inline-padding, 0.5rem)',
        borderBottom: '1px solid var(--color-border-default)',
        display: 'flex', alignItems: 'center',
        justifyContent: isCollapsed ? 'center' : 'flex-start',
        gap: 'var(--spacing-sm, 0.5rem)', flexShrink: 0, minHeight: 48,
      }}>
        <div
          onClick={isCollapsed ? () => setIsCollapsed(false) : undefined}
          style={{
            width: 'var(--size-sidebar-icon-bg, 2.1875rem)', height: 'var(--size-sidebar-icon-bg, 2.1875rem)',
            borderRadius: 'var(--radius-md)', background: 'var(--color-primary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexShrink: 0, cursor: isCollapsed ? 'pointer' : 'default',
          }}
        >
          <RiCpuLine size={16} color="var(--color-text-inverse)" />
        </div>

        {!isCollapsed && (
          <>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 'var(--font-size-sidebar-item, 0.8125rem)', fontWeight: 600, color: 'var(--color-text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Control Plane
              </p>
              <p style={{ margin: 0, fontSize: 'var(--font-size-sidebar-section, 0.625rem)', color: 'var(--color-text-muted)', whiteSpace: 'nowrap', letterSpacing: '0.02em' }}>
                {mode === 'admin' ? 'Admin · IMA' : 'Observability'}
              </p>
            </div>
            <button
              onClick={() => setIsCollapsed(true)}
              title="Collapse sidebar"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 'var(--size-sidebar-collapse, 1.5rem)', height: 'var(--size-sidebar-collapse, 1.5rem)',
                border: '1px solid var(--color-border-default)', borderRadius: 'var(--radius-sm)',
                background: 'transparent', color: 'var(--color-text-muted)', cursor: 'pointer', flexShrink: 0, padding: 0,
                transition: 'background var(--transition-fast)',
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-muted)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'transparent'; }}
            >
              <RiArrowLeftSLine size={13} />
            </button>
          </>
        )}
      </div>

      {/* ── Nav ─────────────────────────────────────────────────── */}
      <nav style={{
        flex: 1, padding: 'var(--spacing-sm, 0.5rem) var(--size-sidebar-nav-inline-padding, 0.5rem)',
        display: 'flex', flexDirection: 'column', gap: 2, overflowY: 'auto', overflowX: 'hidden',
      }}>
        {mode === 'admin' ? (
          /* ── Admin: Identity Management + Project Management ─── */
          <>
            <IdentityManagementGroup
              items={ADMIN_ITEMS}
              activeSection={activeSection}
              onSelect={onSelectSection}
              isCollapsed={isCollapsed}
            />
            {!isCollapsed && (
              <div style={{ height: 6 }} />
            )}
            <ProjectManagementGroup
              items={PLATFORM_ITEMS}
              activeSection={activeSection}
              onSelect={onSelectSection}
              isCollapsed={isCollapsed}
            />
          </>
        ) : (
          /* ── Observability modules ──────────────────────────── */
          <>
            {OBS_ITEMS.map((item) => (
              <ObsNavButton
                key={item.id}
                item={item}
                isActive={activeSection === item.id}
                onSelect={onSelectSection}
                isCollapsed={isCollapsed}
              />
            ))}
            {!isCollapsed && (
              <MonitorsGroup
                dashboards={dashboardNavItems}
                activeSection={activeSection}
                onSelect={(id) => { onSelectSection(id); setActiveDashboard(id); }}
                onCreateMonitor={onCreateMonitor}
                onDelete={removeCustomDashboard}
                isExpanded={monitorsExpanded}
                onToggle={() => setMonitorsExpanded((p) => !p)}
              />
            )}
          </>
        )}
      </nav>
    </div>
  );
}
