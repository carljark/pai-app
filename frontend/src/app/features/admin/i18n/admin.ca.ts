import { ADMIN_ES } from './admin.es';

/** Textos del panel d'administració en català (s'integren a `TRANSLATIONS_CA`). */
export const ADMIN_CA: typeof ADMIN_ES = {
  // Configuració del centre
  adminSettingsTitle: 'Configuració del centre educatiu',
  adminSettingsIntro:
    "Aquestes dades s'injectaran a la IA perquè adapti tots els projectes al vostre context particular.",
  adminSchoolName: 'Nom del centre',
  adminSchoolNamePlaceholder: 'Ex.: IES Antoni Maura',
  adminSchoolCity: 'Ciutat / localitat',
  adminSchoolCityPlaceholder: 'Ex.: Palma, Mallorca',
  adminSchoolContext: 'Context socioeconòmic (opcional)',
  adminSchoolContextPlaceholder:
    'Ex.: entorn rural amb predomini del sector agrícola, o barri perifèric amb alumnat multicultural.',
  adminSaving: 'Desant...',
  adminSaveSettings: 'Desar la configuració',

  // Usuaris
  adminUsersTitle: 'Usuaris registrats',
  adminRefreshList: 'Actualitzar la llista',
  adminCurrentRole: 'Rol actual:',
  adminAiPermission: 'Permís IA:',
  adminYes: 'SÍ',
  adminNo: 'NO',
  adminRegisteredOn: 'Registrat el:',
  adminRoles: {
    admin: 'Administrador',
    teacher: 'Professor',
    pending: 'Pendent',
  } as Record<string, string>,
  adminApproveTeacher: 'Aprovar (professor)',
  adminMakeAdmin: 'Fer admin',
  adminMakeTeacher: 'Fer professor',
  adminDisableAi: 'Desactivar IA',
  adminEnableAi: 'Activar IA',
  adminDelete: 'Eliminar',
  adminDeleteUserTitle: 'Eliminar usuari',
  adminDeleteUserConfirm:
    "Segur que vols eliminar el compte de {user}? Perdrà l'accés i se li tancarà la sessió. Aquesta acció no es pot desfer.",
  adminDeleteUserError: "No s'ha pogut eliminar l'usuari",

  // Analítica
  adminAnalyticsTitle: "Analítica i mètriques d'ús",
  adminRefreshMetrics: '🔄 Actualitzar mètriques',
  adminTotalUsage: "⏱️ Temps total d'ús",
  adminTotalSessions: '👥 Sessions totals',
  adminWordExports: '📝 Exportacions a Word',
  adminPdfExports: '📑 Exportacions a PDF',
  adminAiProjects: '✨ Projectes amb IA',
  adminUserMetricsTitle: "Temps d'ús i exportacions per usuari",
  adminColUser: 'Usuari',
  adminColRole: 'Rol',
  adminColUsage: "Temps d'ús",
  adminColSessions: 'Sessions',
  adminColWordExports: 'Exportacions Word',
  adminColLastActive: 'Darrera activitat',
  adminNoActivity: 'Sense activitat',
  adminExportTimelineTitle: "Historial d'exportacions recents (Word / PDF)",
  adminProjectFallback: 'Projecte',
  adminBy: 'per',
  adminTeacherFallback: 'Professor',
  adminNoExports: 'Encara no hi ha exportacions registrades.',
  adminLoadingAnalytics: 'Carregant analítiques...',

  // Bústia de suggeriments
  adminFeedbackTitle: "📬 Bústia de suggeriments i informes d'errors",
  adminFeedbackPending: 'pendents',
  adminRefreshFeedback: 'Actualitzar la bústia',
  adminFeedbackError: '⚠️ ERROR',
  adminFeedbackSuggestion: '💡 SUGGERIMENT',
  adminFeedbackStatusLabel: 'Estat',
  adminFeedbackStatuses: {
    pendiente: 'Pendent',
    en_revision: 'En revisió',
    resuelto: 'Resolt',
    descartado: 'Descartat',
  } as Record<string, string>,
  adminNotesPlaceholder: "Nota o resposta de l'administrador...",
  adminNoFeedback: "Encara no s'ha rebut cap suggeriment ni informe.",

  // Registre d'activitat
  adminLogsTitle: "Registre d'activitat de l'aplicació",
  adminRefreshLogs: 'Actualitzar els registres',
  adminUnknownUser: 'Desconegut',
  adminGenerationTime: '⏱️ Temps de generació de la IA:',
  adminAiModel: '🤖 Model IA:',
  adminProviderPrimary: 'Primari',
  adminProviderSecondary: 'Secundari',
  adminPromptSize: '📏 Mida del prompt:',
  adminPromptChars: 'prompt {n} car.',
  adminInstructionChars: 'instrucció {n} car.',
  adminLogError: '⚠️ Error:',
  adminRetryErrors: '⚠️ Errors en els reintents:',
  adminTriedModels: '📋 Models intentats:',
  adminNoLogs: 'Encara no hi ha activitat registrada.',

  // Sol·licituds de centres
  adminRequestsTitle: 'Sol·licituds de centres',
  adminReload: 'Recarregar',
  adminRequestsIntroBefore:
    "Centres i cicles que demanen els docents. Els cicles pendents s'incorporen des de Claude Code amb la skill",
  adminRequestsIntroAfter:
    "; després marca aquí cada cicle com a «incorporat» amb el seu número de tasca i tanca la sol·licitud. El docent rep un avís cada vegada que canvia l'estat de la seva sol·licitud.",
  adminRequestsLoadError: "No s'han pogut carregar les sol·licituds.",
  adminRequestsSaveError: "No s'ha pogut desar el canvi.",
  adminRequestStatusLabel: 'Estat de la sol·licitud',
  adminCycleStatusLabel: 'Estat del cicle',
  adminTaskPlaceholder: 'Tasca',
  adminTaskLabel: 'Número de tasca',
  adminNotesLabel: "Notes de l'administrador",
  adminNoRequests: 'No hi ha sol·licituds.',
  adminOtherCycle: 'Altre:',

  // Exportar i importar projectes
  adminTransferTitle: 'Exportar i importar projectes',
  adminTransferIntro:
    "Exporta a un fitxer JSON els projectes acabats (esborranys i publicats) de qualsevol usuari: tots o només els que seleccionis. En importar un fitxer, d'aquesta o d'una altra instal·lació de Plappin, els projectes es desen al teu nom; els que ja tinguis importats no es dupliquen.",
  adminExportHeading: 'Exportar',
  adminImportHeading: 'Importar',
  adminExporting: 'Exportant…',
  adminExportSelected: 'Exportar els seleccionats ({n})',
  adminExportAll: 'Exportar-los tots ({n})',
  adminImporting: 'Important…',
  adminImportFromFile: "Importar des d'un fitxer",
  adminImportProgress: 'Important projectes: {done} de {total}…',
  adminImportSummary:
    'Importats al teu nom: {imported} · Ja els tenies: {skipped} · Amb errors: {errors}',
  adminTransferListError: "No s'ha pogut carregar la llista de projectes.",
  adminTransferExportError: "No s'han pogut exportar els projectes.",
  adminTransferImportInterrupted:
    "La importació s'ha interromput. Els projectes ja importats es conserven; pots tornar a importar el fitxer.",
  adminTransferInvalidJson: 'El fitxer no és un JSON vàlid.',
  adminTransferNotPlappin: 'El fitxer no és una exportació de projectes de Plappin.',
  adminTransferBadVersion: "Versió d'exportació no compatible ({n}).",
  adminTransferNoProjects: "L'exportació no conté una llista de projectes.",
  adminSearch: 'Cercar',
  adminSearchPlaceholder: "Títol, nom o correu de l'autor",
  adminSelectAllVisible: 'Seleccionar tots els visibles',
  adminSelectedCount: '{n} seleccionats',
  adminNoAuthor: 'Sense autor',
  adminNoMatches: 'Cap projecte no coincideix amb la cerca.',
  adminNothingToExport: 'No hi ha projectes per exportar.',
};
