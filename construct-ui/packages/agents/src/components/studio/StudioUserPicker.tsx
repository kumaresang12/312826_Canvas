import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  tenantUserAvatarTone,
  tenantUserDisplayName,
  tenantUserInitial,
  type TenantUser,
} from '../../api/users';

export type StudioUserPickerProps = {
  'aria-label'?: string;
  placeholder?: string;
  valueUserId: string;
  users: readonly TenantUser[];
  /** Already picked user ids (other rows) — hidden from suggestions. */
  excludeUserIds?: readonly string[];
  onSelect: (user: TenantUser | null) => void;
};

/**
 * Users combobox — search field + dropdown rows:
 * [avatar initial] Name, email
 */
export const StudioUserPicker: React.FC<StudioUserPickerProps> = ({
  'aria-label': ariaLabel = 'User name',
  placeholder = 'e.g. Maya Chen',
  valueUserId,
  users,
  excludeUserIds = [],
  onSelect,
}) => {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = users.find((u) => u.user_id === valueUserId) ?? null;
  const [query, setQuery] = useState(() =>
    selected ? tenantUserDisplayName(selected) : '',
  );
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (selected) {
      setQuery(tenantUserDisplayName(selected));
    } else if (!valueUserId) {
      setQuery('');
    }
  }, [selected, valueUserId]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const excluded = useMemo(() => new Set(excludeUserIds), [excludeUserIds]);

  const suggestions = useMemo(() => {
    const term = query.trim().toLowerCase();
    return users.filter((user) => {
      if (excluded.has(user.user_id) && user.user_id !== valueUserId) return false;
      if (!term) return true;
      const name = tenantUserDisplayName(user).toLowerCase();
      const email = (user.email ?? '').toLowerCase();
      return name.includes(term) || email.includes(term);
    });
  }, [excluded, query, users, valueUserId]);

  return (
    <div ref={rootRef} style={{ position: 'relative', width: '100%', minWidth: 0 }}>
      <input
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        placeholder={placeholder}
        value={query}
        onChange={(e) => {
          const next = e.target.value;
          setQuery(next);
          setOpen(true);
          if (selected && next.trim() !== tenantUserDisplayName(selected)) {
            onSelect(null);
          }
        }}
        onFocus={() => setOpen(true)}
        className="ui-text-field__input"
        style={{
          width: '100%',
          boxSizing: 'border-box',
          margin: 0,
          height: 40,
          padding: '0 12px',
          borderRadius: 8,
          border: '1px solid var(--color-border-secondary, #e5e7eb)',
          background: 'var(--color-bg-primary, #ffffff)',
          color: 'var(--color-text-primary, #101828)',
          font: 'inherit',
          fontSize: 14,
          outline: 'none',
        }}
      />

      {open ? (
        <ul
          id={listId}
          role="listbox"
          data-testid="studio-user-suggestions"
          style={{
            position: 'absolute',
            zIndex: 30,
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            margin: 0,
            padding: '8px 0',
            listStyle: 'none',
            maxHeight: 220,
            overflowY: 'auto',
            borderRadius: 10,
            border: '1px solid var(--color-border-secondary, #e5e7eb)',
            background: 'var(--color-bg-primary, #ffffff)',
            boxShadow: '0 8px 24px rgba(16, 24, 40, 0.08)',
          }}
        >
          {suggestions.length === 0 ? (
            <li
              style={{
                padding: '10px 14px',
                fontSize: 13,
                color: 'var(--color-text-tertiary, #98a2b3)',
              }}
            >
              No users found
            </li>
          ) : (
            suggestions.map((user) => {
              const name = tenantUserDisplayName(user);
              const email = user.email?.trim() || '';
              const tone = tenantUserAvatarTone(user.user_id);
              const active = user.user_id === valueUserId;
              return (
                <li key={user.user_id} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onSelect(user);
                      setQuery(name);
                      setOpen(false);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      width: '100%',
                      margin: 0,
                      padding: '8px 14px',
                      border: 'none',
                      background: active
                        ? 'var(--color-bg-secondary, #f9fafb)'
                        : 'transparent',
                      cursor: 'pointer',
                      textAlign: 'left',
                      font: 'inherit',
                    }}
                  >
                    <span
                      aria-hidden
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 32,
                        height: 32,
                        borderRadius: 999,
                        flexShrink: 0,
                        background: tone.bg,
                        color: tone.fg,
                        fontSize: 13,
                        fontWeight: 600,
                      }}
                    >
                      {tenantUserInitial(user)}
                    </span>
                    <span
                      style={{
                        minWidth: 0,
                        fontSize: 14,
                        lineHeight: 1.35,
                        color: 'var(--color-text-primary, #101828)',
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>{name}</span>
                      {email ? (
                        <>
                          <span style={{ fontWeight: 400 }}>, </span>
                          <span
                            style={{
                              fontWeight: 400,
                              color: 'var(--color-text-tertiary, #98a2b3)',
                            }}
                          >
                            {email}
                          </span>
                        </>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      ) : null}
    </div>
  );
};
