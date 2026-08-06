export type HeaderWorkspaceTranslations = {
  selectWorkspace: string;
  selectTenantWorkspace: string;
  failedToLoad: string;
  noneAvailable: string;
  loading: string;
  tenant: string;
  workspace: string;
};

const ENGLISH: HeaderWorkspaceTranslations = {
  selectWorkspace: 'Select workspace',
  selectTenantWorkspace: 'Select tenant and workspace',
  failedToLoad: 'Failed to load workspaces',
  noneAvailable: 'No workspaces available',
  loading: 'Loading workspaces…',
  tenant: 'Tenant',
  workspace: 'Workspace',
};

const TRANSLATIONS: Record<string, HeaderWorkspaceTranslations> = {
  en: ENGLISH,
  fr: {
    selectWorkspace: 'Sélectionner un espace de travail',
    selectTenantWorkspace: 'Sélectionner un tenant et un espace de travail',
    failedToLoad: 'Échec du chargement des espaces de travail',
    noneAvailable: 'Aucun espace de travail disponible',
    loading: 'Chargement des espaces de travail…',
    tenant: 'Tenant',
    workspace: 'Espace de travail',
  },
  de: {
    selectWorkspace: 'Arbeitsbereich auswählen',
    selectTenantWorkspace: 'Mandant und Arbeitsbereich auswählen',
    failedToLoad: 'Arbeitsbereiche konnten nicht geladen werden',
    noneAvailable: 'Keine Arbeitsbereiche verfügbar',
    loading: 'Arbeitsbereiche werden geladen…',
    tenant: 'Mandant',
    workspace: 'Arbeitsbereich',
  },
  es: {
    selectWorkspace: 'Seleccionar espacio de trabajo',
    selectTenantWorkspace: 'Seleccionar inquilino y espacio de trabajo',
    failedToLoad: 'No se pudieron cargar los espacios de trabajo',
    noneAvailable: 'No hay espacios de trabajo disponibles',
    loading: 'Cargando espacios de trabajo…',
    tenant: 'Inquilino',
    workspace: 'Espacio de trabajo',
  },
  it: {
    selectWorkspace: 'Seleziona area di lavoro',
    selectTenantWorkspace: 'Seleziona tenant e area di lavoro',
    failedToLoad: 'Impossibile caricare le aree di lavoro',
    noneAvailable: 'Nessuna area di lavoro disponibile',
    loading: 'Caricamento delle aree di lavoro…',
    tenant: 'Tenant',
    workspace: 'Area di lavoro',
  },
  pt: {
    selectWorkspace: 'Selecionar espaço de trabalho',
    selectTenantWorkspace: 'Selecionar tenant e espaço de trabalho',
    failedToLoad: 'Falha ao carregar espaços de trabalho',
    noneAvailable: 'Nenhum espaço de trabalho disponível',
    loading: 'Carregando espaços de trabalho…',
    tenant: 'Tenant',
    workspace: 'Espaço de trabalho',
  },
  cs: {
    selectWorkspace: 'Vybrat pracovní prostor',
    selectTenantWorkspace: 'Vybrat tenanta a pracovní prostor',
    failedToLoad: 'Pracovní prostory se nepodařilo načíst',
    noneAvailable: 'Nejsou k dispozici žádné pracovní prostory',
    loading: 'Načítání pracovních prostorů…',
    tenant: 'Tenant',
    workspace: 'Pracovní prostor',
  },
  hu: {
    selectWorkspace: 'Munkaterület kiválasztása',
    selectTenantWorkspace: 'Bérlő és munkaterület kiválasztása',
    failedToLoad: 'A munkaterületek betöltése sikertelen',
    noneAvailable: 'Nincs elérhető munkaterület',
    loading: 'Munkaterületek betöltése…',
    tenant: 'Bérlő',
    workspace: 'Munkaterület',
  },
  ja: {
    selectWorkspace: 'ワークスペースを選択',
    selectTenantWorkspace: 'テナントとワークスペースを選択',
    failedToLoad: 'ワークスペースを読み込めませんでした',
    noneAvailable: '利用可能なワークスペースはありません',
    loading: 'ワークスペースを読み込み中…',
    tenant: 'テナント',
    workspace: 'ワークスペース',
  },
  ko: {
    selectWorkspace: '작업 공간 선택',
    selectTenantWorkspace: '테넌트 및 작업 공간 선택',
    failedToLoad: '작업 공간을 불러오지 못했습니다',
    noneAvailable: '사용 가능한 작업 공간이 없습니다',
    loading: '작업 공간 불러오는 중…',
    tenant: '테넌트',
    workspace: '작업 공간',
  },
  zh: {
    selectWorkspace: '选择工作区',
    selectTenantWorkspace: '选择租户和工作区',
    failedToLoad: '无法加载工作区',
    noneAvailable: '没有可用的工作区',
    loading: '正在加载工作区…',
    tenant: '租户',
    workspace: '工作区',
  },
  ar: {
    selectWorkspace: 'تحديد مساحة العمل',
    selectTenantWorkspace: 'تحديد المستأجر ومساحة العمل',
    failedToLoad: 'تعذر تحميل مساحات العمل',
    noneAvailable: 'لا توجد مساحات عمل متاحة',
    loading: 'جارٍ تحميل مساحات العمل…',
    tenant: 'المستأجر',
    workspace: 'مساحة العمل',
  },
};

export function getHeaderWorkspaceTranslations(
  language: string | undefined,
): HeaderWorkspaceTranslations {
  const code = language?.trim().toLowerCase().split('-')[0] ?? 'en';
  return TRANSLATIONS[code] ?? ENGLISH;
}
