// Mock French translations for @riai/canvas-shell.
// Only the keys most visible in the sidebar are provided here — i18next falls
// back to English for any key not listed (fallbackLng: 'en').
export const canvasShellFr = {
  recentChats: {
    title: 'Discussions récentes',
    startNewChat: 'Nouvelle discussion',
    noRecentChats: 'Aucune discussion récente',
    failedToFetch: 'Échec du chargement',
    deleteSuccess: '"{{title}}" supprimée',
    deleteFailed: 'Impossible de supprimer la discussion',
    createFailed: 'Impossible de démarrer une nouvelle discussion',
    confirmTitle: 'Êtes-vous sûr ?',
    confirmDescription:
      'Cette action est irréversible. La discussion et toutes les données associées seront définitivement supprimées.',
    cancelLabel: 'Non, annuler',
    confirmLabel: 'Oui, continuer',
    deleteConfirmTitle: 'Êtes-vous sûr ?',
    deleteConfirmDescription:
      'Cette action est irréversible. La discussion et toutes les données associées seront définitivement supprimées.',
    noAdapterConfigured: 'Aucun adaptateur configuré',
  },
  projects: {
    title: 'Projets',
    noProjects: 'Aucun projet',
    rename: 'Renommer',
    archive: 'Archiver',
    projectOptionsAriaLabel: 'Options du projet',
    archiveSuccess: '"{{title}}" archivé',
    archiveFailed: "Impossible d'archiver le projet",
    archiveConfirmTitle: 'Archiver le projet ?',
    archiveConfirmDescription:
      'Il est dans un état partagé et les étapes associées seront également affectées. Cette action peut être annulée ultérieurement.',
    deleteSuccess: '"{{title}}" supprimé',
    deleteFailed: 'Impossible de supprimer',
    cancelLabel: 'Non, annuler',
    confirmLabel: 'Oui, continuer',
    deleteConfirmTitle: 'Êtes-vous sûr ?',
    deleteConfirmDescription:
      'Cette action est irréversible. La discussion et toutes les données associées seront définitivement supprimées.',
    noAdapterConfigured: 'Aucun adaptateur configuré',
  },
  favorites: {
    title: 'Favoris',
    noFavoritesYet: 'Aucun favori pour le moment',
    untitled: 'Sans titre',
  },
  archived: {
    title: 'Archives',
    noArchivedProjects: 'Aucun projet archivé',
    projectOptionsAriaLabel: 'Options du projet',
    restore: 'Restaurer',
  },
  chatItem: {
    removeFromFavorites: 'Retirer des favoris',
    addToFavorites: 'Ajouter aux favoris',
    rename: 'Renommer',
    share: 'Partager',
    delete: 'Supprimer',
    moreOptionsAriaLabel: "Plus d'options",
    untitled: 'Sans titre',
  },
  layout: {
    homeAriaLabel: 'Accueil',
    supportLabel: 'Assistance',
  },
  userProfile: {
    title: 'Profil utilisateur',
    subtitle: 'Page native de la plateforme — non enregistrée par un plugin.',
    emailLabel: 'Adresse e-mail',
    nameLabel: 'Nom',
    groupsLabel: 'Groupes',
    groupsFallback: 'aucun',
  },
} as const;
