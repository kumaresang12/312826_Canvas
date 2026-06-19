import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface DragState {
	pointerId: number;
	startX: number;
	startY: number;
	scrollLeft: number;
	scrollTop: number;
}

interface UseDragToPanResult {
	isDragging: boolean;
	overlayProps: React.HTMLAttributes<HTMLDivElement>;
}

interface UseDragToPanOptions {
	/** Forward wheel events to the scroll container (use when handlers sit on an overlay). */
	forwardWheel?: boolean;
}

export function useDragToPan(
	containerRef: React.RefObject<HTMLDivElement>,
	isEnabled: boolean,
	options: UseDragToPanOptions = {},
): UseDragToPanResult {
	const { forwardWheel = false } = options;
	const dragStateRef = useRef<DragState | null>(null);
	const [isDragging, setIsDragging] = useState(false);

	const endDrag = useCallback((target?: EventTarget | null, pointerId?: number) => {
		if (
			target instanceof Element &&
			typeof pointerId === 'number' &&
			target.hasPointerCapture(pointerId)
		) {
			target.releasePointerCapture(pointerId);
		}

		dragStateRef.current = null;
		setIsDragging(false);
	}, []);

	useEffect(() => {
		if (isEnabled) {
			return;
		}

		dragStateRef.current = null;
		setIsDragging(false);
	}, [isEnabled]);

	const onPointerDown = useCallback(
		(event: React.PointerEvent<HTMLDivElement>) => {
			if (!isEnabled || event.button !== 0 || !containerRef.current) {
				return;
			}

			dragStateRef.current = {
				pointerId: event.pointerId,
				startX: event.clientX,
				startY: event.clientY,
				scrollLeft: containerRef.current.scrollLeft,
				scrollTop: containerRef.current.scrollTop,
			};
			setIsDragging(true);
			event.currentTarget.setPointerCapture(event.pointerId);
			event.preventDefault();
		},
		[containerRef, isEnabled],
	);

	const onPointerMove = useCallback(
		(event: React.PointerEvent<HTMLDivElement>) => {
			const dragState = dragStateRef.current;
			if (!isEnabled || !containerRef.current || !dragState || dragState.pointerId !== event.pointerId) {
				return;
			}

			const deltaX = event.clientX - dragState.startX;
			const deltaY = event.clientY - dragState.startY;

			containerRef.current.scrollLeft = dragState.scrollLeft - deltaX;
			containerRef.current.scrollTop = dragState.scrollTop - deltaY;
			event.preventDefault();
		},
		[containerRef, isEnabled],
	);

	const onPointerUp = useCallback(
		(event: React.PointerEvent<HTMLDivElement>) => {
			endDrag(event.currentTarget, event.pointerId);
		},
		[endDrag],
	);

	const onPointerCancel = useCallback(
		(event: React.PointerEvent<HTMLDivElement>) => {
			endDrag(event.currentTarget, event.pointerId);
		},
		[endDrag],
	);

	const onWheel = useCallback(
		(event: React.WheelEvent<HTMLDivElement>) => {
			if (!isEnabled || !forwardWheel || !containerRef.current) {
				return;
			}

			containerRef.current.scrollTop += event.deltaY;
			containerRef.current.scrollLeft += event.deltaX;
			event.preventDefault();
		},
		[containerRef, forwardWheel, isEnabled],
	);

	const overlayProps = useMemo<React.HTMLAttributes<HTMLDivElement>>(
		() => ({
			onPointerDown,
			onPointerMove,
			onPointerUp,
			onPointerCancel,
			...(forwardWheel ? { onWheel } : {}),
		}),
		[forwardWheel, onPointerCancel, onPointerDown, onPointerMove, onPointerUp, onWheel],
	);

	return {
		isDragging,
		overlayProps,
	};
}