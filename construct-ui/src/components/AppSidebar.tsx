import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Sidebar } from '@riai/canvas-ui';
import {
  SidebarNavItem,
  RecentChatsSection,
  ProjectsSection,
  ArchivedSection,
  useSidebarData,
} from '@riai/canvas-shell';
import { useAuth } from '@riai/canvas-contracts';
import { ServiceNowChatsSection } from '../sidebar/ServiceNowChatsSection';
import { CollabChatsSection } from '../sidebar/CollabChatsSection';
import { selectRiaiRecentChats } from '../sidebar/selectors';
import { openNewChat, openRegularChat } from '../sidebar/openChatNavigation';
import { getRoleByEmail } from '@/utils/userRoles';
import { useLanguageStore } from '../shared/stores/languageStore';
/**
 * construct-ui's sidebar — nav items match the legacy web/ sidebar one-for-one,
 * and the data sections (Projects, Chats, Archive) replace the old Sidebar.tsx logic.
 *
 * Nav items intentionally avoid plugin-registry discovery: these are RIAI product
 * links, not framework plugin routes. Add items here as pages are extracted from web/.
 */
export const AppSidebar: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { allChats } = useSidebarData();
  const { i18n } = useTranslation();
  const languageOptions = useLanguageStore((s) => s.options);
  const [isLanguageLoading, setIsLanguageLoading] = useState(false);
  const loadedLangsRef = useRef(new Set<string>());

  // On initial mount (after manifest loads), silently fetch the current language's API
  // translations and merge them as overrides on top of the bundled code translations.
  // This runs without a loading spinner — the user sees the bundled English immediately
  // and the overrides apply in the background.
  useEffect(() => {
    if (languageOptions.length === 0) return;
    const current = languageOptions.find((l) => l.code === i18n.language);
    const source = current?.source;
    if (!source || source.type !== 'loader') return;
    if (loadedLangsRef.current.has(current.code)) return;

    loadedLangsRef.current.add(current.code);
    void (async () => {
      try {
        const bundles = await source.load();
        for (const [ns, resources] of Object.entries(bundles)) {
          i18n.addResourceBundle(current.code, ns, resources, true, true);
        }
        void i18n.changeLanguage(current.code);
      } catch (err) {
        console.error(`[i18n] Failed to load initial "${current.code}" overrides:`, err);
      }
    })();
  }, [languageOptions, i18n]);

  const displayLanguages = useMemo(
    () => languageOptions.map(({ code, label, flag }) => ({ code, label, flag })),
    [languageOptions],
  );

  const handleLanguageChange = useCallback(
    async (code: string) => {
      const option = languageOptions.find((l) => l.code === code);
      if (!option) return;
      if (option.source?.type === 'loader' && !loadedLangsRef.current.has(code)) {
        setIsLanguageLoading(true);
        try {
          const bundles = await option.source.load();
          for (const [ns, resources] of Object.entries(bundles)) {
            i18n.addResourceBundle(code, ns, resources, true, true);
          }
          loadedLangsRef.current.add(code);
        } catch (err) {
          console.error(`[i18n] Failed to load "${code}" bundle:`, err);
        } finally {
          setIsLanguageLoading(false);
        }
      }
      void i18n.changeLanguage(code);
    },
    [i18n, languageOptions],
  );

  const handleRecentChatClick = useCallback(
    (id: string, title: string | null) => {
      const chat = allChats.find((c: { chat_id: string }) => c.chat_id === id);
      openRegularChat(
        navigate,
        chat ?? {
          chat_id: id,
          title,
          project_id: null,
          journey_ids: [],
          type: null,
        },
        pathname,
      );
    },
    [allChats, navigate, pathname],
  );

  const handleChatCreated = useCallback(
    (id: string) => {
      openNewChat(navigate, id, 'Untitled', pathname);
    },
    [navigate, pathname],
  );

  return (
    <Sidebar
      nav={
        <>
          <SidebarNavItem
            to="/playground"
            label="New chat"
            icon="sparkles"
            action
            state={{ tabLabel: 'New chat' }}
          />
          <SidebarNavItem to="/home/dashboard" label="Dashboards" icon="dashboard" />
          <SidebarNavItem to="/home/marketplace" label="Marketplace" icon="marketplace" />
          <SidebarNavItem to="/home/projects" label="Projects" icon="projects" />
          <SidebarNavItem to="/home/agents" label="Agents" icon="agents" />
          <SidebarNavItem to="/home/favorites" label="Favorites" icon="favorites" />
        </>
      }
      user={{ name: user?.name, email: user?.email, subtitle: getRoleByEmail(user?.email) }}
      onSignOut={() => void logout()}
      onAccountMenuClick={() => navigate('/profile')}
      storageKey="riai-sidebar-collapsed"
      languages={displayLanguages.length >= 2 ? displayLanguages : undefined}
      currentLanguage={i18n.language}
      onLanguageChange={handleLanguageChange}
      isLanguageLoading={isLanguageLoading}
    >
      <ProjectsSection />
      <RecentChatsSection
        filter={selectRiaiRecentChats}
        onChatClick={handleRecentChatClick}
        onChatCreated={handleChatCreated}
      />
      <ServiceNowChatsSection />
      <CollabChatsSection />
      <ArchivedSection />
    </Sidebar>
  );
};
