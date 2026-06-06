import { useEffect, useMemo, useRef, useState } from 'react';

import { STORAGE_KEYS } from '../authUtils';
import { refreshBffSession } from '../services/BffAuthAPI';
import { ROUTE_PATHS } from '../../router/paths';
import { getRouteUrl } from '../../utils/assets';

const IDLE_TIMEOUT_MS = 30 * 1000; // 30 seconds for testing
const REFRESH_BEFORE_EXPIRY_MS = 30 * 1000; // 30 seconds before refresh-token expiry
const STATUS_POLL_MS = 1000;
const SSO_REDIRECT_GUARD_KEY = 'sso_redirect_in_progress';

type IdleStatus = 'active' | 'idle';

export interface IdleSessionStatus {
	status: IdleStatus;
	idleForSeconds: number;
	idleThresholdSeconds: number;
	accessExpiresAt: string | null;
	refreshExpiresAt: string | null;
}

export function useIdleSessionManager(isAuthenticated: boolean): IdleSessionStatus {
	const lastActivityRef = useRef<number>(Date.now());
	const [now, setNow] = useState<number>(Date.now());
	const isRefreshingRef = useRef(false);
	const lastRefreshAttemptAtRef = useRef(0);

	const redirectToLogin = () => {
		const alreadyRedirecting = sessionStorage.getItem(SSO_REDIRECT_GUARD_KEY) === '1';
		if (alreadyRedirecting) return;
		sessionStorage.setItem(SSO_REDIRECT_GUARD_KEY, '1');
		sessionStorage.setItem(STORAGE_KEYS.SESSION_EXPIRED_TOAST, '1');
		const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
		localStorage.setItem(STORAGE_KEYS.AUTH_REDIRECT, returnTo || ROUTE_PATHS.HOME);
		window.location.assign(getRouteUrl(ROUTE_PATHS.LOGIN));
	};

	const parseRefreshExpiryMs = () => {
		const raw = sessionStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN_EXPIRES_AT);
		if (!raw) return null;
		const ms = new Date(raw).getTime();
		return Number.isFinite(ms) ? ms : null;
	};

	useEffect(() => {
		if (!isAuthenticated) return;

		const markActive = () => {
			lastActivityRef.current = Date.now();
			setNow(lastActivityRef.current);
		};

		const EVENTS = ['mousedown', 'mousemove', 'keydown', 'touchstart', 'scroll', 'click'] as const;
		EVENTS.forEach((evt) => document.addEventListener(evt, markActive, { passive: true }));

		const timer = window.setInterval(() => {
			setNow(Date.now());
		}, STATUS_POLL_MS);

		const evaluateSession = async () => {
			const refreshExpiryMs = parseRefreshExpiryMs();
			if (!refreshExpiryMs) return;

			const nowMs = Date.now();
			const idleForMs = nowMs - lastActivityRef.current;
			const isActive = idleForMs < IDLE_TIMEOUT_MS;
			const msToRefreshExpiry = refreshExpiryMs - nowMs;

			if (msToRefreshExpiry <= 0) {
				// Refresh token is expired; force user back to login.
				redirectToLogin();
				return;
			}

			// Only refresh proactively when user is active in the last 30 seconds
			// before refresh-token expiry.
			if (isActive && msToRefreshExpiry <= REFRESH_BEFORE_EXPIRY_MS) {
				if (isRefreshingRef.current) return;
				if (nowMs - lastRefreshAttemptAtRef.current < 5000) return;

				isRefreshingRef.current = true;
				lastRefreshAttemptAtRef.current = nowMs;
				try {
					const refreshed = await refreshBffSession();
					if (!refreshed?.refresh_token_expires_at) {
						redirectToLogin();
					}
				} finally {
					isRefreshingRef.current = false;
				}
			}
		};

		void evaluateSession();
		const sessionTimer = window.setInterval(() => {
			void evaluateSession();
		}, STATUS_POLL_MS);

		return () => {
			EVENTS.forEach((evt) => document.removeEventListener(evt, markActive));
			window.clearInterval(timer);
			window.clearInterval(sessionTimer);
		};
	}, [isAuthenticated]);

	useEffect(() => {
		if (!isAuthenticated) {
			lastActivityRef.current = Date.now();
			setNow(Date.now());
		}
	}, [isAuthenticated]);

	const idleForMs = Math.max(0, now - lastActivityRef.current);
	const status: IdleStatus = idleForMs >= IDLE_TIMEOUT_MS ? 'idle' : 'active';

	return useMemo(
		() => ({
			status,
			idleForSeconds: Math.floor(idleForMs / 1000),
			idleThresholdSeconds: Math.floor(IDLE_TIMEOUT_MS / 1000),
			accessExpiresAt: sessionStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN_EXPIRES_AT),
			refreshExpiresAt: sessionStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN_EXPIRES_AT),
		}),
		[idleForMs, status],
	);
}
