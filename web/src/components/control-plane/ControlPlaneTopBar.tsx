import React, { useEffect, useRef, useState } from 'react';
import {
  RiAddLine,
  RiArrowDownSLine,
  RiBuildingLine,
  RiNotification3Line,
  RiRobotLine,
  RiSearchLine,
  RiUserLine,
} from 'react-icons/ri';

import { MOCK_ALERTS } from '../../mocks/controlPlane/mockAlerts';

const ORGS = ['Default Organization', 'Acme Corp', 'Demo Tenant', 'Sandbox'];

const FIRING_COUNT = MOCK_ALERTS.filter((a) => a.status === 'firing').length;

const DASHBOARD_IDS = ['ai-ops-overview', 'cost-and-usage', 'agent-monitoring'];

interface ControlPlaneTopBarProps {
  onAddWidget: () => void;
  activeSection: string;
  showAnalyst: boolean;
  onToggleAnalyst: () => void;
}

export default function ControlPlaneTopBar({ onAddWidget, activeSection, showAnalyst, onToggleAnalyst }: ControlPlaneTopBarProps) {
  const isDashboard = DASHBOARD_IDS.includes(activeSection);
  const [orgOpen, setOrgOpen] = useState(false);
  const [selectedOrg, setSelectedOrg] = useState(ORGS[0]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const orgRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on outside click
  useEffect(() => {
    function handle(e: MouseEvent) {
      if (orgRef.current && !orgRef.current.contains(e.target as Node)) setOrgOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    }
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--spacing-12)',
        height: 'var(--size-header-height)',
        padding: '0 var(--spacing-16)',
        borderBottom: '1px solid var(--color-border-default)',
        background: 'var(--color-bg-panel)',
        flexShrink: 0,
        zIndex: 'var(--z-sticky)',
      }}
    >
      {/* ── Org selector ─────────────────────────────────────── */}
      <div ref={orgRef} style={{ position: 'relative', flexShrink: 0 }}>
        <button
          onClick={() => setOrgOpen((o) => !o)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '5px 10px',
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-bg-elevated)',
            color: 'var(--color-text-primary)',
            fontSize: 'var(--font-size-body-sm)',
            fontWeight: 500,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          <RiBuildingLine size={14} style={{ color: 'var(--color-text-secondary)', flexShrink: 0 }} />
          {selectedOrg}
          <RiArrowDownSLine size={14} style={{ color: 'var(--color-text-muted)', flexShrink: 0 }} />
        </button>

        {orgOpen && (
          <div
            style={{
              position: 'absolute',
              top: 'calc(100% + 6px)',
              left: 0,
              minWidth: 200,
              background: 'var(--color-bg-panel)',
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-lg)',
              boxShadow: 'var(--shadow-dropdown)',
              zIndex: 'var(--z-dropdown)',
              overflow: 'hidden',
              padding: 4,
            }}
          >
            {ORGS.map((org) => (
              <button
                key={org}
                onClick={() => { setSelectedOrg(org); setOrgOpen(false); }}
                style={{
                  display: 'block',
                  width: '100%',
                  padding: '7px 12px',
                  border: 'none',
                  background: org === selectedOrg ? 'var(--color-bg-hover)' : 'transparent',
                  color: org === selectedOrg ? 'var(--color-text-primary)' : 'var(--color-text-secondary)',
                  fontSize: 'var(--font-size-body-sm)',
                  fontWeight: org === selectedOrg ? 500 : 400,
                  cursor: 'pointer',
                  textAlign: 'left',
                  borderRadius: 'var(--radius-md)',
                  transition: 'background var(--transition-fast)',
                }}
                onMouseEnter={(e) => {
                  if (org !== selectedOrg)
                    (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-bg-muted)';
                }}
                onMouseLeave={(e) => {
                  if (org !== selectedOrg)
                    (e.currentTarget as HTMLButtonElement).style.background = 'transparent';
                }}
              >
                {org}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── Global search ─────────────────────────────────────── */}
      <div
        style={{
          flex: 1,
          maxWidth: 480,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 12px',
          border: `1px solid ${searchFocused ? 'var(--color-primary)' : 'var(--color-border-default)'}`,
          borderRadius: 'var(--radius-lg)',
          background: 'var(--color-bg-elevated)',
          transition: 'border-color var(--transition-fast)',
          cursor: 'text',
        }}
      >
        <RiSearchLine size={14} style={{ color: 'var(--color-text-muted)', flexShrink: 0 }} />
        <input
          type="text"
          placeholder="Search agents, metrics, traces, alerts…"
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          style={{
            flex: 1,
            border: 'none',
            background: 'transparent',
            outline: 'none',
            fontSize: 'var(--font-size-body-sm)',
            color: 'var(--color-text-primary)',
            minWidth: 0,
          }}
        />
        <span
          style={{
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 2,
            padding: '1px 6px',
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-sm)',
            fontSize: 'var(--font-size-sidebar-section)',
            color: 'var(--color-text-muted)',
            background: 'var(--color-bg-muted)',
            letterSpacing: '0.04em',
          }}
        >
          ⌘K
        </span>
      </div>

      {/* ── Spacer ────────────────────────────────────────────── */}
      <div style={{ flex: 1 }} />

      {/* ── Add Widget button — only shown on dashboard sections ── */}
      {isDashboard && (
        <button
          onClick={onAddWidget}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '6px 14px',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            background: 'var(--color-primary)',
            color: 'var(--color-text-inverse)',
            fontSize: 'var(--font-size-body-sm)',
            fontWeight: 600,
            cursor: 'pointer',
            flexShrink: 0,
            transition: 'opacity var(--transition-fast)',
          }}
          onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.opacity = '0.88')}
          onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.opacity = '1')}
        >
          <RiAddLine size={15} />
          Add Widget
        </button>
      )}

      {/* ── AI Analyst toggle ────────────────────────────────── */}
      <button
        onClick={onToggleAnalyst}
        title={showAnalyst ? 'Close AI Analyst' : 'Open AI Analyst'}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          padding: '5px 12px',
          border: `1px solid ${showAnalyst ? 'var(--color-primary)' : 'var(--color-border-default)'}`,
          borderRadius: 'var(--radius-md)',
          background: showAnalyst ? 'var(--color-primary)' : 'transparent',
          color: showAnalyst ? 'var(--color-text-inverse)' : 'var(--color-text-secondary)',
          fontSize: 'var(--font-size-body-sm)',
          fontWeight: 500,
          cursor: 'pointer',
          flexShrink: 0,
          transition: 'background var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast)',
        }}
      >
        <RiRobotLine size={14} />
        AI Analyst
      </button>

      {/* ── Notification bell ─────────────────────────────────── */}
      <div ref={notifRef} style={{ position: 'relative', flexShrink: 0 }}>
        <button
          onClick={() => setNotifOpen((o) => !o)}
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 34,
            height: 34,
            border: '1px solid var(--color-border-default)',
            borderRadius: 'var(--radius-md)',
            background: 'transparent',
            color: 'var(--color-text-secondary)',
            cursor: 'pointer',
          }}
        >
          <RiNotification3Line size={16} />
          {FIRING_COUNT > 0 && (
            <span
              style={{
                position: 'absolute',
                top: 4,
                right: 4,
                minWidth: 16,
                height: 16,
                borderRadius: 'var(--radius-full)',
                background: 'var(--color-danger)',
                color: 'var(--color-text-inverse)',
                fontSize: 10,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0 3px',
                lineHeight: 1,
              }}
            >
              {FIRING_COUNT}
            </span>
          )}
        </button>

        {notifOpen && (
          <div
            style={{
              position: 'absolute',
              top: 'calc(100% + 8px)',
              right: 0,
              width: 320,
              background: 'var(--color-bg-panel)',
              border: '1px solid var(--color-border-default)',
              borderRadius: 'var(--radius-lg)',
              boxShadow: 'var(--shadow-dropdown)',
              zIndex: 'var(--z-dropdown)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: 'var(--spacing-12) var(--spacing-16)',
                borderBottom: '1px solid var(--color-border-default)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                Alerts
              </p>
              <span
                style={{
                  padding: '1px 6px',
                  borderRadius: 'var(--radius-full)',
                  background: 'var(--color-danger)',
                  color: 'var(--color-text-inverse)',
                  fontSize: 10,
                  fontWeight: 700,
                }}
              >
                {FIRING_COUNT} firing
              </span>
            </div>
            <div style={{ maxHeight: 280, overflowY: 'auto' }}>
              {MOCK_ALERTS.filter((a) => a.status === 'firing').map((alert) => (
                <div
                  key={alert.id}
                  style={{
                    padding: 'var(--spacing-10) var(--spacing-16)',
                    borderBottom: '1px solid var(--color-border-muted)',
                    display: 'flex',
                    gap: 10,
                    alignItems: 'flex-start',
                  }}
                >
                  <span
                    style={{
                      marginTop: 2,
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      flexShrink: 0,
                      background:
                        alert.severity === 'critical'
                          ? 'var(--color-danger)'
                          : alert.severity === 'high'
                            ? 'var(--color-warning)'
                            : 'var(--color-info)',
                    }}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 500, color: 'var(--color-text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {alert.name}
                    </p>
                    <p style={{ margin: '2px 0 0', fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)' }}>
                      {alert.source} · {alert.firedAt}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div style={{ padding: 'var(--spacing-10) var(--spacing-16)', textAlign: 'center' }}>
              <button
                style={{
                  fontSize: 'var(--font-size-body-sm)',
                  color: 'var(--color-primary)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  fontWeight: 500,
                }}
              >
                View all alerts →
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── User profile chip ─────────────────────────────────── */}
      <button
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '4px 10px 4px 4px',
          border: '1px solid var(--color-border-default)',
          borderRadius: 'var(--radius-full)',
          background: 'var(--color-bg-elevated)',
          cursor: 'pointer',
          flexShrink: 0,
        }}
      >
        <span
          style={{
            width: 26,
            height: 26,
            borderRadius: '50%',
            background: 'var(--color-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <RiUserLine size={13} style={{ color: 'var(--color-text-inverse)' }} />
        </span>
        <div style={{ textAlign: 'left' }}>
          <p style={{ margin: 0, fontSize: 'var(--font-size-body-sm)', fontWeight: 500, color: 'var(--color-text-primary)', lineHeight: 1.2 }}>
            John Doe
          </p>
          <p style={{ margin: 0, fontSize: 'var(--font-size-sidebar-section)', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Admin
          </p>
        </div>
      </button>
    </div>
  );
}
