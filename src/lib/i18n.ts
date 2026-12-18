export type AppLanguage = 'en' | 'hi' | 'kn' | 'es';

export const LANGUAGE_OPTIONS: { code: AppLanguage; label: string; nativeLabel: string }[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
];

export type TranslationKey =
  | 'nav.dashboard'
  | 'nav.complaints'
  | 'nav.cases'
  | 'nav.notifications'
  | 'nav.profile'
  | 'nav.settings'
  | 'brand.subtitle'
  | 'topbar.searchPlaceholder'
  | 'topbar.registerComplaint'
  | 'topbar.signOut'
  | 'topbar.darkMode'
  | 'topbar.lightMode'
  | 'banner.kicker'
  | 'banner.welcome'
  | 'banner.summary'
  | 'kpi.total'
  | 'kpi.pending'
  | 'kpi.underReview'
  | 'kpi.inProgress'
  | 'kpi.resolved'
  | 'kpi.escalated'
  | 'kpi.avgTime'
  | 'kpi.sla'
  | 'dashboard.trackTitle'
  | 'dashboard.viewAll'
  | 'dashboard.notifications'
  | 'dashboard.departmentStats'
  | 'dashboard.officerWorkload'
  | 'dashboard.citizenFeedback'
  | 'dashboard.recentActivity'
  | 'dashboard.needHelp'
  | 'dashboard.helpDesc'
  | 'dashboard.contactSupport'
  | 'dashboard.mapTitle'
  | 'dashboard.overdueAlert'
  | 'dashboard.viewOverdue'
  | 'empty.noComplaints'
  | 'empty.noComplaintsSub'
  | 'btn.register'
  | 'btn.cancel'
  | 'btn.clearFilters'
  | 'btn.printPdf'
  | 'btn.applyBulk'
  | 'btn.useGps'
  | 'settings.appearance'
  | 'settings.appearanceDesc'
  | 'settings.language'
  | 'settings.languageDesc';

type Dict = Record<TranslationKey, string>;

const EN: Dict = {
  'nav.dashboard': 'Dashboard',
  'nav.complaints': 'Complaints',
  'nav.cases': 'My Cases',
  'nav.notifications': 'Notifications',
  'nav.profile': 'Profile',
  'nav.settings': 'Settings',
  'brand.subtitle': 'Smart Civic Platform',
  'topbar.searchPlaceholder': 'Search complaints, services...',
  'topbar.registerComplaint': 'Register Complaint',
  'topbar.signOut': 'Sign out',
  'topbar.darkMode': 'Dark mode',
  'topbar.lightMode': 'Light mode',
  'banner.kicker': 'Smart Civic Community Management Platform',
  'banner.welcome': 'Welcome back',
  'banner.summary':
    'Monitor registered complaints, departmental workload, SLA compliance, and verified resolution evidence from live records.',
  'kpi.total': 'Total Complaints Registered',
  'kpi.pending': 'Pending Complaints',
  'kpi.underReview': 'Complaints Under Review',
  'kpi.inProgress': 'Complaints In Progress',
  'kpi.resolved': 'Resolved Complaints',
  'kpi.escalated': 'Escalated Complaints',
  'kpi.avgTime': 'Average Resolution Time',
  'kpi.sla': 'SLA Compliance',
  'dashboard.trackTitle': 'Track Your Complaint',
  'dashboard.viewAll': 'View all',
  'dashboard.notifications': 'Notifications',
  'dashboard.departmentStats': 'Department-wise Statistics',
  'dashboard.officerWorkload': 'Officer Workload',
  'dashboard.citizenFeedback': 'Citizen Feedback',
  'dashboard.recentActivity': 'Recent Activity',
  'dashboard.needHelp': 'Need Help?',
  'dashboard.helpDesc':
    'Our civic support team can help with escalations, delays, or evidence uploads.',
  'dashboard.contactSupport': 'Contact Support',
  'dashboard.mapTitle': 'Civic Complaints Map',
  'dashboard.overdueAlert': 'active complaint(s) have exceeded their SLA target time.',
  'dashboard.viewOverdue': 'Review overdue',
  'empty.noComplaints': 'No complaints registered yet.',
  'empty.noComplaintsSub':
    'Your complaint statistics will appear here once citizens submit complaints.',
  'btn.register': 'Register Complaint',
  'btn.cancel': 'Cancel',
  'btn.clearFilters': 'Clear Filters',
  'btn.printPdf': 'Print / PDF Report',
  'btn.applyBulk': 'Apply to Selected',
  'btn.useGps': 'Use My GPS',
  'settings.appearance': 'Appearance',
  'settings.appearanceDesc': 'Choose light or dark mode across the dashboard and forms.',
  'settings.language': 'Portal Language',
  'settings.languageDesc': 'Translate navigation and key citizen labels into your preferred language.',
};

const HI: Dict = {
  'nav.dashboard': 'डैशबोर्ड',
  'nav.complaints': 'शिकायतें',
  'nav.cases': 'मेरे मामले',
  'nav.notifications': 'सूचनाएं',
  'nav.profile': 'प्रोफ़ाइल',
  'nav.settings': 'सेटिंग्स',
  'brand.subtitle': 'स्मार्ट नागरिक मंच',
  'topbar.searchPlaceholder': 'शिकायतें या सेवाएं खोजें...',
  'topbar.registerComplaint': 'शिकायत दर्ज करें',
  'topbar.signOut': 'साइन आउट',
  'topbar.darkMode': 'डार्क मोड',
  'topbar.lightMode': 'लाइट मोड',
  'banner.kicker': 'स्मार्ट नागरिक सामुदायिक प्रबंधन मंच',
  'banner.welcome': 'वापसी पर स्वागत है',
  'banner.summary':
    'लाइव रिकॉर्ड से पंजीकृत शिकायतों, विभागीय कार्यभार, एसएलए अनुपालन और समाधान प्रमाण की निगरानी करें।',
  'kpi.total': 'कुल दर्ज शिकायतें',
  'kpi.pending': 'लंबित शिकायतें',
  'kpi.underReview': 'समीक्षाधीन शिकायतें',
  'kpi.inProgress': 'प्रगति पर शिकायतें',
  'kpi.resolved': 'हल की गई शिकायतें',
  'kpi.escalated': 'उच्च स्तर पर भेजी शिकायतें',
  'kpi.avgTime': 'औसत समाधान समय',
  'kpi.sla': 'एसएलए अनुपालन',
  'dashboard.trackTitle': 'अपनी शिकायत ट्रैक करें',
  'dashboard.viewAll': 'सभी देखें',
  'dashboard.notifications': 'सूचनाएं',
  'dashboard.departmentStats': 'विभागवार आँकड़े',
  'dashboard.officerWorkload': 'अधिकारी कार्यभार',
  'dashboard.citizenFeedback': 'नागरिक प्रतिक्रिया',
  'dashboard.recentActivity': 'हाल की गतिविधि',
  'dashboard.needHelp': 'मदद चाहिए?',
  'dashboard.helpDesc':
    'हमारी सहायता टीम देरी, एस्केलेशन या प्रमाण अपलोड में मदद करती है।',
  'dashboard.contactSupport': 'सहायता से संपर्क करें',
  'dashboard.mapTitle': 'नागरिक शिकायत मानचित्र',
  'dashboard.overdueAlert': 'सक्रिय शिकायतें अपनी एसएलए समयसीमा पार कर चुकी हैं।',
  'dashboard.viewOverdue': 'समयसीमा पार देखें',
  'empty.noComplaints': 'अभी कोई शिकायत दर्ज नहीं है।',
  'empty.noComplaintsSub':
    'नागरिकों द्वारा शिकायत दर्ज करने पर आँकड़े यहाँ दिखाई देंगे।',
  'btn.register': 'शिकायत दर्ज करें',
  'btn.cancel': 'रद्द करें',
  'btn.clearFilters': 'फ़िल्टर हटाएं',
  'btn.printPdf': 'प्रिंट / पीडीएफ रिपोर्ट',
  'btn.applyBulk': 'चयनित पर लागू करें',
  'btn.useGps': 'मेरा जीपीएस उपयोग करें',
  'settings.appearance': 'दिखावट',
  'settings.appearanceDesc': 'डैशबोर्ड और फ़ॉर्म के लिए लाइट या डार्क मोड चुनें।',
  'settings.language': 'पोर्टल भाषा',
  'settings.languageDesc': 'मुख्य मेनू और नागरिक लेबल अपनी पसंदीदा भाषा में देखें।',
};

const KN: Dict = {
  'nav.dashboard': 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
  'nav.complaints': 'ದೂರುಗಳು',
  'nav.cases': 'ನನ್ನ ಪ್ರಕರಣಗಳು',
  'nav.notifications': 'ಅಧಿಸೂಚನೆಗಳು',
  'nav.profile': 'ಪ್ರೊಫೈಲ್',
  'nav.settings': 'ಸೆಟ್ಟಿಂಗ್ಸ್',
  'brand.subtitle': 'ಸ್ಮಾರ್ಟ್ ನಾಗರಿಕ ವೇದಿಕೆ',
  'topbar.searchPlaceholder': 'ದೂರುಗಳು, ಸೇವೆಗಳನ್ನು ಹುಡುಕಿ...',
  'topbar.registerComplaint': 'ದೂರು ದಾಖಲಿಸಿ',
  'topbar.signOut': 'ಸೈನ್ ಔಟ್',
  'topbar.darkMode': 'ಡಾರ್ಕ್ ಮೋಡ್',
  'topbar.lightMode': 'ಲೈಟ್ ಮೋಡ್',
  'banner.kicker': 'ಸ್ಮಾರ್ಟ್ ನಾಗರಿಕ ಸಮುದಾಯ ನಿರ್ವಹಣಾ ವೇದಿಕೆ',
  'banner.welcome': 'ಮರಳಿ ಸ್ವಾಗತ',
  'banner.summary':
    'ನೇರ ದಾಖಲೆಗಳಿಂದ ದೂರುಗಳು, ಇಲಾಖೆಯ ಕಾರ್ಯಭಾರ, SLA ಪಾಲನೆ ಮತ್ತು ಪರಿಹಾರ ಪುರಾವೆಗಳನ್ನು ಮೇಲ್ವಿಚಾರಣೆ ಮಾಡಿ.',
  'kpi.total': 'ಒಟ್ಟು ದಾಖಲಾದ ದೂರುಗಳು',
  'kpi.pending': 'ಬಾಕಿ ಇರುವ ದೂರುಗಳು',
  'kpi.underReview': 'ಪರಿಶೀಲನೆಯಲ್ಲಿರುವ ದೂರುಗಳು',
  'kpi.inProgress': 'ಪ್ರಗತಿಯಲ್ಲಿರುವ ದೂರುಗಳು',
  'kpi.resolved': 'ಪರಿಹಾರವಾದ ದೂರುಗಳು',
  'kpi.escalated': 'ಉನ್ನತೀಕರಿಸಿದ ದೂರುಗಳು',
  'kpi.avgTime': 'ಸರಾಸರಿ ಪರಿಹಾರ ಸಮಯ',
  'kpi.sla': 'SLA ಪಾಲನೆ',
  'dashboard.trackTitle': 'ನಿಮ್ಮ ದೂರನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ',
  'dashboard.viewAll': 'ಎಲ್ಲವನ್ನೂ ನೋಡಿ',
  'dashboard.notifications': 'ಅಧಿಸೂಚನೆಗಳು',
  'dashboard.departmentStats': 'ಇಲಾಖಾವಾರು ಅಂಕಿಅಂಶಗಳು',
  'dashboard.officerWorkload': 'ಅಧಿಕಾರಿ ಕಾರ್ಯಭಾರ',
  'dashboard.citizenFeedback': 'ನಾಗರಿಕ ಪ್ರತಿಕ್ರಿಯೆ',
  'dashboard.recentActivity': 'ಇತ್ತೀಚಿನ ಚಟುವಟಿಕೆ',
  'dashboard.needHelp': 'ಸಹಾಯ ಬೇಕೇ?',
  'dashboard.helpDesc':
    'ವಿಳಂಬ, ಉನ್ನತೀಕರಣ ಅಥವಾ ಪುರಾವೆ ಅಪ್‌ಲೋಡ್‌ಗೆ ನಮ್ಮ ಸಹಾಯ ತಂಡ ನೆರವಾಗುತ್ತದೆ.',
  'dashboard.contactSupport': 'ಬೆಂಬಲವನ್ನು ಸಂಪರ್ಕಿಸಿ',
  'dashboard.mapTitle': 'ನಾಗರಿಕ ದೂರುಗಳ ನಕ್ಷೆ',
  'dashboard.overdueAlert': 'ಸಕ್ರಿಯ ದೂರುಗಳು SLA ಸಮಯಮಿತಿಯನ್ನು ಮೀರಿವೆ.',
  'dashboard.viewOverdue': 'ವಿಳಂಬವಾದವು ನೋಡಿ',
  'empty.noComplaints': 'ಇನ್ನೂ ಯಾವುದೇ ದೂರುಗಳು ದಾಖಲಾಗಿಲ್ಲ.',
  'empty.noComplaintsSub':
    'ನಾಗರಿಕರು ದೂರುಗಳನ್ನು ಸಲ್ಲಿಸಿದ ನಂತರ ಅಂಕಿಅಂಶಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.',
  'btn.register': 'ದೂರು ದಾಖಲಿಸಿ',
  'btn.cancel': 'ರದ್ದುಮಾಡಿ',
  'btn.clearFilters': 'ಫಿಲ್ಟರ್ ತೆರವುಗೊಳಿಸಿ',
  'btn.printPdf': 'ಮುದ್ರಿಸಿ / PDF ವರದಿ',
  'btn.applyBulk': 'ಆಯ್ದವುಗಳಿಗೆ ಅನ್ವಯಿಸಿ',
  'btn.useGps': 'ನನ್ನ GPS ಬಳಸಿ',
  'settings.appearance': 'ನೋಟ',
  'settings.appearanceDesc': 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಮತ್ತು ಫಾರ್ಮ್‌ಗಳಿಗೆ ಲೈಟ್ ಅಥವಾ ಡಾರ್ಕ್ ಮೋಡ್ ಆಯ್ಕೆಮಾಡಿ.',
  'settings.language': 'ಪೋರ್ಟಲ್ ಭಾಷೆ',
  'settings.languageDesc': 'ನ್ಯಾವಿಗೇಷನ್ ಮತ್ತು ಪ್ರಮುಖ ಲೇಬಲ್‌ಗಳನ್ನು ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ವೀಕ್ಷಿಸಿ.',
};

const ES: Dict = {
  'nav.dashboard': 'Panel',
  'nav.complaints': 'Quejas',
  'nav.cases': 'Mis casos',
  'nav.notifications': 'Notificaciones',
  'nav.profile': 'Perfil',
  'nav.settings': 'Ajustes',
  'brand.subtitle': 'Plataforma Cívica Inteligente',
  'topbar.searchPlaceholder': 'Buscar quejas, servicios...',
  'topbar.registerComplaint': 'Registrar queja',
  'topbar.signOut': 'Cerrar sesión',
  'topbar.darkMode': 'Modo oscuro',
  'topbar.lightMode': 'Modo claro',
  'banner.kicker': 'Plataforma Inteligente de Gestión Comunitaria',
  'banner.welcome': 'Bienvenido de nuevo',
  'banner.summary':
    'Supervise las quejas registradas, carga departamental, cumplimiento de SLA y evidencia verificada en vivo.',
  'kpi.total': 'Total de quejas',
  'kpi.pending': 'Quejas pendientes',
  'kpi.underReview': 'En revisión',
  'kpi.inProgress': 'En progreso',
  'kpi.resolved': 'Resueltas',
  'kpi.escalated': 'Escaladas',
  'kpi.avgTime': 'Tiempo promedio',
  'kpi.sla': 'Cumplimiento SLA',
  'dashboard.trackTitle': 'Rastrear su queja',
  'dashboard.viewAll': 'Ver todo',
  'dashboard.notifications': 'Notificaciones',
  'dashboard.departmentStats': 'Estadísticas por departamento',
  'dashboard.officerWorkload': 'Carga de oficiales',
  'dashboard.citizenFeedback': 'Opinión ciudadana',
  'dashboard.recentActivity': 'Actividad reciente',
  'dashboard.needHelp': '¿Necesita ayuda?',
  'dashboard.helpDesc':
    'Nuestro equipo de soporte ayuda con retrasos, escalaciones o carga de evidencias.',
  'dashboard.contactSupport': 'Contactar soporte',
  'dashboard.mapTitle': 'Mapa de quejas cívicas',
  'dashboard.overdueAlert': 'queja(s) activa(s) han superado su plazo SLA.',
  'dashboard.viewOverdue': 'Revisar vencidas',
  'empty.noComplaints': 'No hay quejas registradas todavía.',
  'empty.noComplaintsSub':
    'Las estadísticas aparecerán aquí cuando los ciudadanos envíen quejas.',
  'btn.register': 'Registrar queja',
  'btn.cancel': 'Cancelar',
  'btn.clearFilters': 'Limpiar filtros',
  'btn.printPdf': 'Imprimir / PDF',
  'btn.applyBulk': 'Aplicar a seleccionados',
  'btn.useGps': 'Usar mi GPS',
  'settings.appearance': 'Apariencia',
  'settings.appearanceDesc': 'Elija modo claro u oscuro en el panel y formularios.',
  'settings.language': 'Idioma del portal',
  'settings.languageDesc': 'Traduzca la navegación y etiquetas principales a su idioma.',
};

const DICTIONARIES: Record<AppLanguage, Dict> = { en: EN, hi: HI, kn: KN, es: ES };

export function translate(lang: AppLanguage, key: TranslationKey): string {
  return DICTIONARIES[lang]?.[key] ?? EN[key] ?? key;
}
