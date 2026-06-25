import React, { useState } from 'react';
import ReactDOM from 'react-dom';
import {
  RiArrowDownSLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCpuLine,
  RiPushpinLine,
} from 'react-icons/ri';

import { selectAllDashboards, useControlPlaneStore } from '../../stores/useControlPlaneStore';

interface ControlPlaneSidebarProps {
  activeSection: string;
  onSelectSection: (id: string) => void;
  onCreateMonitor: () => void;
}

interface NavItem {
  id: string;
  label: string;
  icon: string; // path to SVG in /images/control-plane/
  children?: NavItem[];
  isCustom?: boolean;
}

const CP_ICON = (name: string) => `/images/control-plane/${name}.svg`;

const NAV_SECTIONS: NavItem[] = [
  { id: 'overview',    label: 'Overview',        icon: CP_ICON('overview') },
  { id: 'agents-list', label: 'Agents',           icon: CP_ICON('agents') },
  {
    id: '__observability__',
    label: 'Observability',
    icon: CP_ICON('observability'),
    children: [
      { id: 'obs-traces',  label: 'Traces',         icon: CP_ICON('traces') },
      { id: 'obs-errors',  label: 'Error Explorer', icon: CP_ICON('errors') },
      { id: 'obs-latency', label: 'Latency',        icon: CP_ICON('latency') },
    ],
  },
  // '__dashboards__' children are injected dynamically in the component
  {
    id: '__dashboards__',
    label: 'Monitors',
    icon: CP_ICON('dashboards'),
    children: [],
  },
  { id: 'cost',         label: 'Cost Management', icon: CP_ICON('cost') },
  { id: 'alerts',       label: 'Alerts',           icon: CP_ICON('alerts') },
  { id: 'datasets',     label: 'Datasets',         icon: CP_ICON('datasets') },
  { id: 'evaluations',  label: 'Evaluations',      icon: CP_ICON('evaluations') },
  { id: 'integrations', label: 'Integrations',     icon: CP_ICON('integrations') },
  { id: 'settings',     label: 'Settings',         icon: CP_ICON('settings') },
];

const FAVORITES: { id: string; label: string; subtitle: string }[] = [
  { id: 'agents-support',  label: 'Support Agent',     subtitle: 'agent' },
  { id: 'agents-research', label: 'Research Agent',    subtitle: 'agent' },
  { id: 'obs-prod-errors', label: 'Prod Error Traces', subtitle: 'trace view' },
];

// ─── Fixed tooltip (portal-based, escapes overflow: hidden) ──────────────────

function FixedTooltip({ label, anchorRect }: { label: string; anchorRect: DOMRect | null }) {
  if (!anchorRect) return null;
  return ReactDOM.createPortal(
    <span
      style={{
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
      }}
    >
      {label}
    </span>,
    document.body
  );
}

// ─── SVG icon via CSS mask-image (inherits `color` like currentColor) ─────────
// Matches main sidebar pattern: 14px icon inside 35px icon-bg container

function SvgIcon({ src, size = 20 }: { src: string; size?: number }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        width: size,
        height: size,
        flexShrink: 0,
        backgroundColor: 'currentColor',
        maskImage: `url(${src})`,
        maskSize: 'contain',
        maskRepeat: 'no-repeat',
        maskPosition: 'center',
        WebkitMaskImage: `url(${src})`,
        WebkitMaskSize: 'contain',
        WebkitMaskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
      } as React.CSSProperties}
    />
  );
}

// ─── Nav button — exactly mirrors main sidebar item structure ─────────────────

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
  icon: string;
  label: string;
  hasChildren?: boolean;
  isExpanded?: boolean;
  isCollapsed: boolean;
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);

  // Matches: --size-sidebar-icon-bg = 2.1875rem (35px)
  // Matches: --size-sidebar-item-collapsed = 2.1875rem (35px) min-height
  // Matches: --size-sidebar-nav-inline-padding = 0.5rem (8px) horizontal padding
  // Matches: --spacing-sm = 0.5rem (8px) icon→label gap
  // Icon itself: 14px (same as main sidebar w-[14px] h-[14px])
  // Icon container: 35px (same as main sidebar --size-sidebar-icon-bg)
  // Child items: 13px icon, indent via padding-left

  const iconBg = 'var(--size-sidebar-icon-bg, 2.1875rem)';
  const iconSize = depth === 0 ? 20 : 16;
  const iconColor = isActive
    ? 'var(--color-primary)'
    : hovered
      ? 'var(--color-text-primary)'
      : 'var(--color-text-secondary)';

  if (isCollapsed) {
    return (
      <>
        <button
          onClick={onClick}
          onMouseEnter={(e) => {
            setHovered(true);
            setAnchorRect(e.currentTarget.getBoundingClientRect());
          }}
          onMouseLeave={() => {
            setHovered(false);
            setAnchorRect(null);
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            minHeight: iconBg,
            border: 'none',
            background: isActive
              ? 'var(--color-bg-hover)'
              : hovered ? 'var(--color-bg-muted)' : 'transparent',
            borderRadius: 'var(--radius-md)',
            cursor: 'pointer',
            transition: 'background var(--transition-fast)',
            color: iconColor,
            padding: 0,
          }}
        >
          <span style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            width: iconBg, height: iconBg, flexShrink: 0,
          }}>
            <SvgIcon src={icon} size={iconSize} />
          </span>
        </button>
        <FixedTooltip label={label} anchorRect={hovered ? anchorRect : null} />
      </>
    );
  }

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'grid',
        gridTemplateColumns: depth === 0
          ? `${iconBg} minmax(0, 1fr) auto`
          : '16px minmax(0, 1fr) auto',
        alignItems: 'center',
        gap: '0 var(--spacing-sm, 0.5rem)',
        width: '100%',
        minHeight: iconBg,
        padding: depth === 0
          ? '0 var(--size-sidebar-nav-inline-padding, 0.5rem)'
          : '0 var(--size-sidebar-nav-inline-padding, 0.5rem) 0 calc(var(--size-sidebar-icon-bg, 2.1875rem) + var(--spacing-sm, 0.5rem) + var(--size-sidebar-nav-inline-padding, 0.5rem))',
        border: 'none',
        background: isActive
          ? 'var(--color-bg-hover)'
          : hovered ? 'var(--color-bg-muted)' : 'transparent',
        color: iconColor,
        fontSize: 'var(--font-size-sidebar-item, 0.8125rem)',
        fontWeight: isActive ? 500 : 400,
        cursor: 'pointer',
        textAlign: 'left',
        borderRadius: 'var(--radius-md)',
        transition: 'background var(--transition-fast), color var(--transition-fast)',
        flexShrink: 0,
      }}
    >
      {/* Icon container — same 35×35 as main sidebar icon-bg */}
      {depth === 0 && (
        <span style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: iconBg, height: iconBg, flexShrink: 0,
        }}>
          <SvgIcon src={icon} size={iconSize} />
        </span>
      )}
      {depth > 0 && (
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <SvgIcon src={icon} size={iconSize} />
        </span>
      )}

      {/* Label */}
      <span style={{
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        color: isActive ? 'var(--color-text-primary)' : hovered ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
      }}>
        {label}
      </span>

      {/* Chevron for groups */}
      {hasChildren ? (
        <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center',
          color: 'var(--color-text-muted)' }}>
          {isExpanded ? <RiArrowDownSLine size={12} /> : <RiArrowRightSLine size={12} />}
        </span>
      ) : <span />}
    </button>
  );
}

// ─── Delete button for custom monitors ───────────────────────────────────────

function DeleteMonitorButton({ onDelete }: { onDelete: () => void }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onDelete(); }}
      title="Delete monitor"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 20, height: 20,
        border: 'none',
        borderRadius: 'var(--radius-sm)',
        background: hovered ? 'var(--color-danger-subtle, #fee2e2)' : 'transparent',
        color: hovered ? 'var(--color-danger, #ef4444)' : 'var(--color-text-muted)',
        cursor: 'pointer',
        marginRight: 'var(--size-sidebar-nav-inline-padding, 0.5rem)',
        fontSize: 14, lineHeight: 1,
        transition: 'background var(--transition-fast), color var(--transition-fast)',
      }}
    >
      ×
    </button>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function ControlPlaneSidebar({ activeSection, onSelectSection, onCreateMonitor }: ControlPlaneSidebarProps) {
  const { setActiveDashboard, removeCustomDashboard } = useControlPlaneStore();
  const allDashboards = useControlPlaneStore(selectAllDashboards);

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    __dashboards__: true,
    __observability__: false,
  });

  function toggleExpand(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function handleClick(item: NavItem) {
    if (item.children !== undefined && item.id.startsWith('__')) {
      if (isCollapsed) {
        setIsCollapsed(false);
        setExpanded((prev) => ({ ...prev, [item.id]: true }));
      } else {
        toggleExpand(item.id);
      }
    } else {
      onSelectSection(item.id);
      const isDashboard = allDashboards.some((d) => d.id === item.id);
      if (isDashboard) setActiveDashboard(item.id);
    }
  }

  // Build dynamic nav sections — inject all dashboards into the Monitors group
  const dynamicNavSections = NAV_SECTIONS.map((item) => {
    if (item.id === '__dashboards__') {
      return {
        ...item,
        children: allDashboards.map((d) => ({
          id: d.id,
          label: d.title,
          icon: CP_ICON('dashboards'),
          isCustom: d.isCustom,
        })),
      };
    }
    return item;
  });

  return (
    <div
      style={{
        width: isCollapsed ? 'var(--size-sidebar-collapsed, 4.625rem)' : 'var(--size-sidebar-expanded, 15.5rem)',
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
      {/* ── Brand header — same height as sidebar item ─────────────── */}
      <div
        style={{
          padding: '0 var(--size-sidebar-nav-inline-padding, 0.5rem)',
          borderBottom: '1px solid var(--color-border-default)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: isCollapsed ? 'center' : 'flex-start',
          gap: 'var(--spacing-sm, 0.5rem)',
          flexShrink: 0,
          minHeight: 48,
        }}
      >
        {/* Logo — click to expand when collapsed */}
        <div
          onClick={isCollapsed ? () => setIsCollapsed(false) : undefined}
          style={{
            width: 'var(--size-sidebar-icon-bg, 2.1875rem)',
            height: 'var(--size-sidebar-icon-bg, 2.1875rem)',
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-primary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexShrink: 0,
            cursor: isCollapsed ? 'pointer' : 'default',
          }}
        >
          <RiCpuLine size={16} color="var(--color-text-inverse)" />
        </div>

        {!isCollapsed && (
          <>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{
                margin: 0,
                fontSize: 'var(--font-size-sidebar-item, 0.8125rem)',
                fontWeight: 600,
                color: 'var(--color-text-primary)',
                whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
              }}>
                Control Plane
              </p>
              <p style={{
                margin: 0,
                fontSize: 'var(--font-size-sidebar-section, 0.625rem)',
                color: 'var(--color-text-muted)',
                whiteSpace: 'nowrap',
                letterSpacing: '0.02em',
              }}>
                AI Monitoring & Ops
              </p>
            </div>

            <button
              onClick={() => setIsCollapsed(true)}
              title="Collapse sidebar"
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 'var(--size-sidebar-collapse, 1.5rem)',
                height: 'var(--size-sidebar-collapse, 1.5rem)',
                border: '1px solid var(--color-border-default)',
                borderRadius: 'var(--radius-sm)',
                background: 'transparent',
                color: 'var(--color-text-muted)',
                cursor: 'pointer', flexShrink: 0, padding: 0,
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

      {/* ── Nav items ─────────────────────────────────────────────── */}
      <nav
        style={{
          flex: 1,
          padding: 'var(--spacing-sm, 0.5rem) var(--size-sidebar-nav-inline-padding, 0.5rem)',
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          overflowY: 'auto',
          overflowX: 'hidden',
        }}
      >
        {dynamicNavSections.map((item) => {
          const hasChildren = !!(item.children && item.children.length > 0);
          // Groups with 0 children (could be Monitors if all deleted) still render expand toggle
          const isGroup = item.id.startsWith('__');
          const isGroupExpanded = expanded[item.id] ?? false;
          const isActive = !isGroup && activeSection === item.id;

          return (
            <div key={item.id}>
              <NavButton
                isActive={isActive}
                icon={item.icon}
                label={item.label}
                hasChildren={isGroup}
                isExpanded={isGroupExpanded}
                isCollapsed={isCollapsed}
                onClick={() => handleClick(item)}
              />

              {!isCollapsed && isGroup && isGroupExpanded && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 1, marginTop: 1 }}>
                  {(item.children ?? []).map((child) => (
                    <div key={child.id} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <NavButton
                          isActive={activeSection === child.id}
                          depth={1}
                          icon={child.icon}
                          label={child.label}
                          isCollapsed={false}
                          onClick={() => handleClick(child)}
                        />
                      </div>
                      {child.isCustom && (
                        <DeleteMonitorButton
                          onDelete={() => {
                            removeCustomDashboard(child.id);
                          }}
                        />
                      )}
                    </div>
                  ))}

                  {/* + New Monitor — only for Monitors group */}
                  {item.id === '__dashboards__' && (
                    <button
                      onClick={onCreateMonitor}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        width: '100%',
                        padding: '5px calc(var(--size-sidebar-icon-bg, 2.1875rem) + var(--spacing-sm, 0.5rem) + var(--size-sidebar-nav-inline-padding, 0.5rem))',
                        border: 'none',
                        borderRadius: 'var(--radius-md)',
                        background: 'transparent',
                        color: 'var(--color-text-muted)',
                        fontSize: 'var(--font-size-sidebar-item, 0.8125rem)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'color var(--transition-fast)',
                      }}
                      onMouseEnter={(e) => {
                        (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-primary)';
                        (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-muted)';
                      }}
                      onMouseLeave={(e) => {
                        (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-text-muted)';
                        (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
                      }}
                    >
                      <span style={{ fontSize: 15, lineHeight: 1, marginTop: -1 }}>+</span>
                      <span>New monitor</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Favorites (hidden for now) */}
      {false && !isCollapsed && (
        <div style={{ borderTop: '1px solid var(--color-border-default)', padding: 'var(--spacing-sm)', flexShrink: 0 }}>
          <p style={{
            margin: '0 0 4px var(--size-sidebar-nav-inline-padding)',
            fontSize: 'var(--font-size-sidebar-section, 0.625rem)',
            fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em',
            color: 'var(--color-text-muted)',
          }}>
            Favorites
          </p>
          {FAVORITES.map((fav) => (
            <button key={fav.id} onClick={() => onSelectSection(fav.id)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                padding: '5px var(--size-sidebar-nav-inline-padding)',
                border: 'none',
                background: activeSection === fav.id ? 'var(--color-bg-hover)' : 'transparent',
                color: 'var(--color-text-secondary)',
                fontSize: 'var(--font-size-sidebar-item, 0.8125rem)',
                cursor: 'pointer', textAlign: 'left', borderRadius: 'var(--radius-md)',
                transition: 'background var(--transition-fast)',
              }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-muted)'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.background = activeSection === fav.id ? 'var(--color-bg-hover)' : 'transparent'; }}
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
