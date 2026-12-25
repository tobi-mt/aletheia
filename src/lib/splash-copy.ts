export type SplashLanguage =
  | "en"
  | "es"
  | "fr"
  | "de"
  | "pt"
  | "yo"
  | "ig"
  | "ha"
  | "tl"
  | "ar"
  | "hi";

export const SPLASH_LANGUAGES: readonly SplashLanguage[] = [
  "en",
  "es",
  "fr",
  "de",
  "pt",
  "yo",
  "ig",
  "ha",
  "tl",
  "ar",
  "hi",
];

type SplashCopy = {
  appTagline: string;
  loading: string;
  startupRecovery: {
    title: string;
    body: string;
    reload: string;
  };
};

/**
 * Tiny startup-only copy bundle. Keeping this separate from the full locale
 * files prevents the landing page from downloading every app translation
 * before a visitor even opens the app.
 */
export const SPLASH_COPY: Record<SplashLanguage, SplashCopy> = {
  en: {
    appTagline: "Wisdom for stewardship",
    loading: "Loading…",
    startupRecovery: {
      title: "Aletheia needs a fresh start",
      body: "Your information is safe. Reload the app to continue.",
      reload: "Reload Aletheia",
    },
  },
  es: {
    appTagline: "Sabiduría para mayordomía",
    loading: "Cargando…",
    startupRecovery: {
      title: "Aletheia necesita reiniciarse",
      body: "Tu información está segura. Vuelve a cargar la aplicación para continuar.",
      reload: "Volver a cargar Aletheia",
    },
  },
  fr: {
    appTagline: "Sagesse pour l'intendance",
    loading: "Chargement…",
    startupRecovery: {
      title: "Aletheia doit redémarrer",
      body: "Vos informations sont en sécurité. Rechargez l’application pour continuer.",
      reload: "Recharger Aletheia",
    },
  },
  pt: {
    appTagline: "Sabedoria para mordomia",
    loading: "Carregando…",
    startupRecovery: {
      title: "Aletheia precisa de reiniciar",
      body: "As suas informações estão seguras. Recarregue a aplicação para continuar.",
      reload: "Recarregar Aletheia",
    },
  },
  de: {
    appTagline: "Weisheit für Verwaltung",
    loading: "Lädt…",
    startupRecovery: {
      title: "Aletheia benötigt einen Neustart",
      body: "Deine Daten sind sicher. Lade die App neu, um fortzufahren.",
      reload: "Aletheia neu laden",
    },
  },
  yo: {
    appTagline: "Ọgbọ́n fún ìṣàkóso",
    loading: "Nkojọpọ…",
    startupRecovery: {
      title: "Aletheia nílò ìbẹ̀rẹ̀ tuntun",
      body: "Àlàyé rẹ wà láìléwu. Tún ohun èlò náà gbé wọlé láti tẹ̀síwájú.",
      reload: "Tún Aletheia gbé wọlé",
    },
  },
  ig: {
    appTagline: "Amamihe maka ịkpa mkpebi",
    loading: "Na-ebugo…",
    startupRecovery: {
      title: "Aletheia chọrọ ịmalitegharị",
      body: "Ozi gị dị nchebe. Bugharịa ngwa ahụ ọzọ ka ị gaa n’ihu.",
      reload: "Bugharịa Aletheia ọzọ",
    },
  },
  ha: {
    appTagline: "Hikima don yanke shawara",
    loading: "Ana lodawa…",
    startupRecovery: {
      title: "Aletheia na buƙatar sabon farawa",
      body: "Bayananka suna nan lafiya. Sake loda manhajar don ci gaba.",
      reload: "Sake loda Aletheia",
    },
  },
  tl: {
    appTagline: "Karunungan para sa pangangasiwa",
    loading: "Naglo-load…",
    startupRecovery: {
      title: "Kailangang magsimulang muli ang Aletheia",
      body: "Ligtas ang iyong impormasyon. I-reload ang app para magpatuloy.",
      reload: "I-reload ang Aletheia",
    },
  },
  ar: {
    appTagline: "حكمة للوكالة",
    loading: "تحميل…",
    startupRecovery: {
      title: "تحتاج أليثيا إلى بداية جديدة",
      body: "معلوماتك آمنة. أعد تحميل التطبيق للمتابعة.",
      reload: "إعادة تحميل أليثيا",
    },
  },
  hi: {
    appTagline: "प्रबंधन के लिए बुद्धि",
    loading: "लोड हो रहा है...",
    startupRecovery: {
      title: "Aletheia को नए सिरे से शुरू करना होगा",
      body: "आपकी जानकारी सुरक्षित है। जारी रखने के लिए ऐप को फिर से लोड करें।",
      reload: "Aletheia फिर से लोड करें",
    },
  },
};
