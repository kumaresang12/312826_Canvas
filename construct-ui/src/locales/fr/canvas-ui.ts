// Mock French translations for @riai/canvas-ui.
// Only the keys most visible during a demo are provided here — i18next falls
// back to English for any key not listed (fallbackLng: 'en').
export const canvasUiFr = {
  sidebar: {
    expandSidebar: 'Développer',
    collapseSidebar: 'Réduire',
    accountLabel: 'Compte',
    signOut: 'Se déconnecter',
  },
  chatInput: {
    placeholder: 'Posez une question',
    agentLabel: 'Agent',
    modelLabel: 'Auto',
    modelAriaLabel: 'Modèle',
    attachLabel: 'Joindre',
    sendMessage: 'Envoyer',
  },
  commandBar: {
    placeholder: 'Rechercher',
    ariaLabel: 'Barre de commandes',
    closeLabel: 'Fermer',
  },
  notFound: {
    title: 'Page introuvable',
    description: 'La page que vous cherchez a été déplacée ou supprimée.',
    backLabel: "Retour à l'accueil",
  },
  errorBoundary: {
    title: 'Une erreur est survenue',
    description: 'Quelque chose a mal tourné. Veuillez réessayer.',
    retryLabel: 'Réessayer',
  },
  landing: {
    heroSubtitle: "Propulsé par l'IA",
    heroBadgeText: 'PROPULSÉ PAR IA',
    cardTitle: 'Commencer',
    loginButtonText: 'Connexion avec SSO',
    sessionExpired: 'Session expirée — veuillez vous reconnecter.',
    dismissSessionBanner: 'Fermer',
    supportText: 'Problème de connexion ?',
    supportLinkText: "Contacter l'assistance informatique",
  },
  headerBar: {
    primaryNavLabel: 'Navigation principale',
    notificationsLabel: 'Notifications',
    unreadNotifications_one: '{{count}} notification non lue',
    unreadNotifications_other: '{{count}} notifications non lues',
    toggleDarkMode: 'Basculer en mode sombre',
  },
  alert: {
    closeLabel: 'Fermer',
  },
} as const;
