import type { ChangeEvent, MouseEvent as ReactMouseEvent, RefObject } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Member, MemberRole } from './shared';
import { isoToDateInput, toEndOfDayISO } from './shared';

interface UseAssignMembersUIParams {
  members: Member[];
  availableUsers: Array<{ id: string; name: string; email: string }>;
  onMembersChange: (updater: Member[] | ((currentMembers: Member[]) => Member[])) => void;
  dropdownRef: RefObject<HTMLDivElement | null>;
}

export const useAssignMembersUI = ({
  members,
  availableUsers,
  onMembersChange,
  dropdownRef,
}: UseAssignMembersUIParams) => {
  const [query, setQuery] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const [activeDateMember, setActiveDateMember] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const memberIds = new Set(members.map((member) => member.id));
    const available = availableUsers.filter((user) => !memberIds.has(user.id));
    const term = query.trim().toLowerCase();
    if (!term) return available;

    return available.filter(
      (user) => user.name.toLowerCase().includes(term) || user.email.toLowerCase().includes(term)
    );
  }, [availableUsers, members, query]);

  const toggleSelection = useCallback((id: string) => {
    setSelectedIds((currentIds) =>
      currentIds.includes(id) ? currentIds.filter((value) => value !== id) : [...currentIds, id]
    );
  }, []);

  const handleAdd = useCallback(() => {
    const membersToAdd: Member[] = availableUsers
      .filter((user) => selectedIds.includes(user.id))
      .map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'Review' as MemberRole,
      }));

    onMembersChange((currentMembers) => {
      const existingIds = new Set(currentMembers.map((member) => member.id));
      const uniqueToAdd = membersToAdd.filter((member) => !existingIds.has(member.id));
      return [...currentMembers, ...uniqueToAdd];
    });

    setSelectedIds([]);
    setQuery('');
    setShowDropdown(false);
  }, [availableUsers, onMembersChange, selectedIds]);

  const handleCancel = useCallback(() => {
    setSelectedIds([]);
    setQuery('');
    setShowDropdown(false);
  }, []);

  useEffect(() => {
    if (!showDropdown) return;

    const onClickOutside = (event: Event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };

    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowDropdown(false);
    };

    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onEscape);

    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, [dropdownRef, showDropdown]);

  const handleDateInputChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const value = event.target.value;
      if (!activeDateMember) return;

      onMembersChange((currentMembers) =>
        currentMembers.map((member) =>
          member.id === activeDateMember ? { ...member, due_date: value || undefined } : member
        )
      );

      setActiveDateMember(null);
      if (dateInputRef.current) dateInputRef.current.value = '';
    },
    [activeDateMember, onMembersChange]
  );

  const handleDateInputBlur = useCallback(() => {
    setActiveDateMember(null);
    const input = dateInputRef.current;
    if (!input) return;

    input.style.left = '0px';
    input.style.top = '0px';
    input.style.width = '1px';
    input.style.height = '1px';
    input.style.opacity = '0';
  }, []);

  const openDatePicker = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>, member: Member) => {
      event.preventDefault();
      setActiveDateMember(member.id);

      const input = dateInputRef.current;
      if (!input) return;

      let value = '';
      if (member.due_date) {
        value = isoToDateInput(member.due_date);
      } else {
        value = isoToDateInput(toEndOfDayISO(undefined));
      }
      input.value = value;

      try {
        const button = event.currentTarget as HTMLElement;
        const rect = button.getBoundingClientRect();
        input.style.position = 'fixed';
        input.style.left = `${Math.max(2, rect.left)}px`;
        input.style.top = `${rect.bottom + 6}px`;
        input.style.width = '1px';
        input.style.height = '1px';
        input.style.opacity = '0';
        input.style.pointerEvents = 'auto';
      } catch (_error) {
        // ignore positioning errors
      }

      const openPicker = () => {
        // @ts-expect-error showPicker is not in all TS DOM types yet
        if (typeof input.showPicker === 'function') {
          try {
            // @ts-expect-error showPicker is not in all TS DOM types yet
            input.showPicker();
            return;
          } catch (_error) {
            // fall through to focus+click fallback
          }
        }

        try {
          input.focus();
        } catch (_error) {
          // ignore
        }

        try {
          input.click();
        } catch (_error) {
          // ignore
        }
      };

      input.offsetHeight;
      Promise.resolve().then(openPicker);
    },
    []
  );

  return {
    query,
    setQuery,
    showDropdown,
    setShowDropdown,
    selectedIds,
    filteredUsers,
    toggleSelection,
    handleAdd,
    handleCancel,
    dateInputRef,
    handleDateInputChange,
    handleDateInputBlur,
    openDatePicker,
  };
};
