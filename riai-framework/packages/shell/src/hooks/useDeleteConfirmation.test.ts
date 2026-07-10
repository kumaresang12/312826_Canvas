// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useDeleteConfirmation } from './useDeleteConfirmation';

describe('useDeleteConfirmation', () => {
  it('starts with closed state', () => {
    const onConfirm = vi.fn();
    const { result } = renderHook(() => useDeleteConfirmation(onConfirm));

    expect(result.current.target).toBeNull();
    expect(result.current.isOpen).toBe(false);
    expect(result.current.isDeleting).toBe(false);
  });

  it('opens modal when requestConfirmation is called', () => {
    const onConfirm = vi.fn();
    const { result } = renderHook(() => useDeleteConfirmation(onConfirm));

    act(() => {
      result.current.requestConfirmation({ id: 'chat-1', title: 'My Chat' });
    });

    expect(result.current.target).toEqual({ id: 'chat-1', title: 'My Chat' });
    expect(result.current.isOpen).toBe(true);
    expect(result.current.isDeleting).toBe(false);
  });

  it('closes modal when cancel is called', () => {
    const onConfirm = vi.fn();
    const { result } = renderHook(() => useDeleteConfirmation(onConfirm));

    act(() => {
      result.current.requestConfirmation({ id: 'chat-1', title: 'My Chat' });
    });
    expect(result.current.isOpen).toBe(true);

    act(() => {
      result.current.cancel();
    });

    expect(result.current.target).toBeNull();
    expect(result.current.isOpen).toBe(false);
  });

  it('calls onConfirm and closes modal on successful confirm', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onSuccess = vi.fn();
    const { result } = renderHook(() =>
      useDeleteConfirmation(onConfirm, { onSuccess })
    );

    act(() => {
      result.current.requestConfirmation({ id: 'chat-1', title: 'My Chat' });
    });

    await act(async () => {
      await result.current.confirm();
    });

    expect(onConfirm).toHaveBeenCalledWith({ id: 'chat-1', title: 'My Chat' });
    expect(onSuccess).toHaveBeenCalledWith({ id: 'chat-1', title: 'My Chat' });
    expect(result.current.isOpen).toBe(false);
    expect(result.current.target).toBeNull();
  });

  it('sets isDeleting while confirm is in progress', async () => {
    let resolveDelete: () => void;
    const onConfirm = vi.fn(
      () => new Promise<void>((resolve) => (resolveDelete = resolve))
    );
    const { result } = renderHook(() => useDeleteConfirmation(onConfirm));

    act(() => {
      result.current.requestConfirmation({ id: 'chat-1', title: 'My Chat' });
    });

    let confirmPromise: Promise<void>;
    act(() => {
      confirmPromise = result.current.confirm();
    });

    // Should be deleting
    expect(result.current.isDeleting).toBe(true);
    expect(result.current.isOpen).toBe(true);

    // Complete the delete
    await act(async () => {
      resolveDelete!();
      await confirmPromise;
    });

    expect(result.current.isDeleting).toBe(false);
    expect(result.current.isOpen).toBe(false);
  });

  it('prevents cancel while deleting', async () => {
    let resolveDelete: () => void;
    const onConfirm = vi.fn(
      () => new Promise<void>((resolve) => (resolveDelete = resolve))
    );
    const { result } = renderHook(() => useDeleteConfirmation(onConfirm));

    act(() => {
      result.current.requestConfirmation({ id: 'chat-1', title: 'My Chat' });
    });

    let confirmPromise: Promise<void>;
    act(() => {
      confirmPromise = result.current.confirm();
    });

    // Try to cancel while deleting - should be ignored
    act(() => {
      result.current.cancel();
    });

    expect(result.current.isOpen).toBe(true); // Still open
    expect(result.current.isDeleting).toBe(true);

    // Complete the delete
    await act(async () => {
      resolveDelete!();
      await confirmPromise;
    });
  });

  it('calls onError and keeps modal open on failure', async () => {
    const error = new Error('Delete failed');
    const onConfirm = vi.fn().mockRejectedValue(error);
    const onError = vi.fn();
    const { result } = renderHook(() =>
      useDeleteConfirmation(onConfirm, { onError })
    );

    act(() => {
      result.current.requestConfirmation({ id: 'chat-1', title: 'My Chat' });
    });

    await act(async () => {
      await result.current.confirm();
    });

    expect(onError).toHaveBeenCalledWith({ id: 'chat-1', title: 'My Chat' }, error);
    // Modal stays open so user can retry or cancel
    expect(result.current.isOpen).toBe(true);
    expect(result.current.isDeleting).toBe(false);
  });

  it('does nothing when confirm called without target', async () => {
    const onConfirm = vi.fn();
    const { result } = renderHook(() => useDeleteConfirmation(onConfirm));

    await act(async () => {
      await result.current.confirm();
    });

    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('does nothing when confirm called while already deleting', async () => {
    let resolveDelete: () => void;
    const onConfirm = vi.fn(
      () => new Promise<void>((resolve) => (resolveDelete = resolve))
    );
    const { result } = renderHook(() => useDeleteConfirmation(onConfirm));

    act(() => {
      result.current.requestConfirmation({ id: 'chat-1', title: 'My Chat' });
    });

    let confirmPromise: Promise<void>;
    act(() => {
      confirmPromise = result.current.confirm();
    });

    // Try to confirm again while deleting
    await act(async () => {
      await result.current.confirm();
    });

    // Should only have been called once
    expect(onConfirm).toHaveBeenCalledTimes(1);

    // Complete the first delete
    await act(async () => {
      resolveDelete!();
      await confirmPromise;
    });
  });
});
