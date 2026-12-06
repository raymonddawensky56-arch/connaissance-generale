import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Globe2, Heart, Moon, Sun, BarChart3, Settings, Shuffle,
  ArrowLeft, CheckCircle2, CircleHelp, Home, SkipForward
} from "lucide-react";
import { categories } from "./data/categories";
import { allQuestions } from "./data/questionLoader";
import { languages, t, isRTL } from "./i18n";
import type { Language, CategoryId, QuizQuestion } from "./types";

type Page =
  | "home" | "category" | "quiz" | "result"
  | "favorites" | "stats" | "settings";

type QuizResult = {
  score: number;
  total: number;
};

type SeriesInfo = {
  id: string;
  count: number;
};

const stored = <T,>(key: string, fallback: T): T => {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) as T : fallback;
  } catch {
    return fallback;
  }
};

const storedHistory = (): QuizResult[] => {
  try {
    const value = localStorage.getItem("cg-history");
    if (!value) return [];
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      score: Number(item.score) || 0,
      total: Number(item.total) || 0,
    })).filter((item) => item.total > 0);
  } catch {
    return [];
  }
};

const ui: Record<Language, Record<string, string>> = {
  fr: {
    home: "Accueil", random: "Quiz aléatoire", stats: "Statistiques",
    favorites: "Favoris", settings: "Paramètres", skip: "Passer",
    correct: "Bonnes réponses", incorrect: "Mauvaises réponses",
    skipped: "Questions passées", nextSeries: "Série suivante",
    categories: "Retour aux catégories", ad: "Espace publicitaire",
    sound: "Effets sonores", volume: "Volume sonore",
    timer: "Chronomètre", timerDuration: "Durée par question",
    off: "Désactivé", seconds: "secondes", completed: "Quiz terminés",
    accuracy: "Précision", noFavorites: "Aucun favori pour le moment.",
    soundNote: "Aucune musique de fond n'est utilisée.",
    addFavorite: "Ajouter aux favoris", removeFavorite: "Retirer des favoris",
    question: "Question", result: "Résultat", score: "Ton score",
    replay: "Rejouer", back: "Retour", language: "Langue",
    theme: "Thème", dark: "Sombre", light: "Clair",
    choose: "Choisis une série", noSeries: "Aucune série disponible.",
    questions: "questions", series: "Série", start: "Commencer",
    welcome: "Bienvenue sur Global Quiz",
    subtitle: "Teste tes connaissances et découvre le monde.",
    answer: "Réponse", next: "Suivant", finish: "Terminer",
    soundOn: "Activés", soundOff: "Désactivés",
    timerOn: "Activé", timerOff: "Désactivé",
    adInfo: "La publicité apparaîtra ici après son intégration.", resetStats: "Réinitialiser les statistiques", resetConfirm: "Réinitialiser toutes les statistiques ? Cette action est irréversible."
  },
  en: {
    home: "Home", random: "Random quiz", stats: "Statistics",
    favorites: "Favorites", settings: "Settings", skip: "Skip",
    correct: "Correct answers", incorrect: "Incorrect answers",
    skipped: "Skipped questions", nextSeries: "Next series",
    categories: "Back to categories", ad: "Advertisement",
    sound: "Sound effects", volume: "Sound volume",
    timer: "Timer", timerDuration: "Time per question",
    off: "Off", seconds: "seconds", completed: "Completed quizzes",
    accuracy: "Accuracy", noFavorites: "No favorites yet.",
    soundNote: "No background music is used.",
    addFavorite: "Add to favorites", removeFavorite: "Remove from favorites",
    question: "Question", result: "Result", score: "Your score",
    replay: "Play again", back: "Back", language: "Language",
    theme: "Theme", dark: "Dark", light: "Light",
    choose: "Choose a series", noSeries: "No series available.",
    questions: "questions", series: "Series", start: "Start",
    welcome: "Welcome to Global Quiz",
    subtitle: "Test your knowledge and discover the world.",
    answer: "Answer", next: "Next", finish: "Finish",
    soundOn: "On", soundOff: "Off", timerOn: "On", timerOff: "Off",
    adInfo: "Advertising will appear here after integration.", resetStats: "Reset statistics", resetConfirm: "Reset all statistics? This cannot be undone."
  },
  es: {
    home: "Inicio", random: "Quiz aleatorio", stats: "Estadísticas",
    favorites: "Favoritos", settings: "Ajustes", skip: "Saltar",
    correct: "Respuestas correctas", incorrect: "Respuestas incorrectas",
    skipped: "Preguntas saltadas", nextSeries: "Serie siguiente",
    categories: "Volver a categorías", ad: "Publicidad",
    sound: "Efectos de sonido", volume: "Volumen",
    timer: "Temporizador", timerDuration: "Tiempo por pregunta",
    off: "Desactivado", seconds: "segundos", completed: "Quizzes completados",
    accuracy: "Precisión", noFavorites: "Aún no hay favoritos.",
    soundNote: "No se utiliza música de fondo.",
    addFavorite: "Añadir a favoritos", removeFavorite: "Quitar de favoritos",
    question: "Pregunta", result: "Resultado", score: "Tu puntuación",
    replay: "Volver a jugar", back: "Volver", language: "Idioma",
    theme: "Tema", dark: "Oscuro", light: "Claro",
    choose: "Elige una serie", noSeries: "No hay series disponibles.",
    questions: "preguntas", series: "Serie", start: "Comenzar",
    welcome: "Bienvenido a Global Quiz",
    subtitle: "Pon a prueba tus conocimientos y descubre el mundo.",
    answer: "Responder", next: "Siguiente", finish: "Terminar",
    soundOn: "Activados", soundOff: "Desactivados",
    timerOn: "Activado", timerOff: "Desactivado",
    adInfo: "La publicidad aparecerá aquí después de integrarla.", resetStats: "Restablecer estadísticas", resetConfirm: "¿Restablecer todas las estadísticas? Esta acción no se puede deshacer."
  },
  pt: {
    home: "Início", random: "Quiz aleatório", stats: "Estatísticas",
    favorites: "Favoritos", settings: "Configurações", skip: "Pular",
    correct: "Respostas corretas", incorrect: "Respostas incorretas",
    skipped: "Perguntas puladas", nextSeries: "Próxima série",
    categories: "Voltar às categorias", ad: "Publicidade",
    sound: "Efeitos sonoros", volume: "Volume",
    timer: "Cronômetro", timerDuration: "Tempo por pergunta",
    off: "Desativado", seconds: "segundos", completed: "Quizzes concluídos",
    accuracy: "Precisão", noFavorites: "Ainda não há favoritos.",
    soundNote: "Não há música de fundo.",
    addFavorite: "Adicionar aos favoritos", removeFavorite: "Remover dos favoritos",
    question: "Pergunta", result: "Resultado", score: "Sua pontuação",
    replay: "Jogar novamente", back: "Voltar", language: "Idioma",
    theme: "Tema", dark: "Escuro", light: "Claro",
    choose: "Escolha uma série", noSeries: "Não há séries disponíveis.",
    questions: "perguntas", series: "Série", start: "Começar",
    welcome: "Bem-vindo ao Global Quiz",
    subtitle: "Teste seus conhecimentos e descubra o mundo.",
    answer: "Responder", next: "Próxima", finish: "Terminar",
    soundOn: "Ativados", soundOff: "Desativados",
    timerOn: "Ativado", timerOff: "Desactivado",
    adInfo: "A publicidade aparecerá aqui após a integração.", resetStats: "Redefinir estatísticas", resetConfirm: "Redefinir todas as estatísticas? Esta ação não pode ser desfeita."
  },
  ht: {
    home: "Akèy", random: "Quiz o aza", stats: "Estatistik",
    favorites: "Favori", settings: "Paramèt", skip: "Pase",
    correct: "Bon repons", incorrect: "Move repons",
    skipped: "Kesyon ou pase", nextSeries: "Seri apre a",
    categories: "Retounen nan kategori yo", ad: "Piblisite",
    sound: "Efè son", volume: "Volim son",
    timer: "Kwonomèt", timerDuration: "Tan pou chak kesyon",
    off: "Dezaktive", seconds: "segonn", completed: "Quiz fini",
    accuracy: "Presizyon", noFavorites: "Pa gen favori pou kounye a.",
    soundNote: "Pa gen mizik an fon.",
    addFavorite: "Ajoute nan favori", removeFavorite: "Retire nan favori",
    question: "Kesyon", result: "Rezilta", score: "Nòt ou",
    replay: "Jwe ankò", back: "Retounen", language: "Lang",
    theme: "Tèm", dark: "Fè nwa", light: "Klè",
    choose: "Chwazi yon seri", noSeries: "Pa gen seri ki disponib.",
    questions: "kesyon", series: "Seri", start: "Kòmanse",
    welcome: "Byenveni nan Global Quiz",
    subtitle: "Teste konesans ou epi dekouvri mond lan.",
    answer: "Reponn", next: "Apre", finish: "Fini",
    soundOn: "Aktive", soundOff: "Dezaktive",
    timerOn: "Aktive", timerOff: "Dezaktive",
    adInfo: "Piblisite ap parèt isit la apre entegrasyon.", resetStats: "Reyajiste estatistik yo", resetConfirm: "Èske ou vle reyajiste tout estatistik yo? Aksyon sa a pa ka anile."
  },
  de: {
    home: "Startseite", random: "Zufallsquiz", stats: "Statistiken",
    favorites: "Favoriten", settings: "Einstellungen", skip: "Überspringen",
    correct: "Richtige Antworten", incorrect: "Falsche Antworten",
    skipped: "Übersprungene Fragen", nextSeries: "Nächste Serie",
    categories: "Zurück zu Kategorien", ad: "Werbung",
    sound: "Soundeffekte", volume: "Lautstärke",
    timer: "Timer", timerDuration: "Zeit pro Frage",
    off: "Aus", seconds: "Sekunden", completed: "Abgeschlossene Quizze",
    accuracy: "Genauigkeit", noFavorites: "Noch keine Favoriten.",
    soundNote: "Es wird keine Hintergrundmusik verwendet.",
    addFavorite: "Zu Favoriten hinzufügen", removeFavorite: "Aus Favoriten entfernen",
    question: "Frage", result: "Ergebnis", score: "Deine Punktzahl",
    replay: "Erneut spielen", back: "Zurück", language: "Sprache",
    theme: "Design", dark: "Dunkel", light: "Hell",
    choose: "Wähle eine Serie", noSeries: "Keine Serie verfügbar.",
    questions: "Fragen", series: "Serie", start: "Starten",
    welcome: "Willkommen bei Global Quiz",
    subtitle: "Teste dein Wissen und entdecke die Welt.",
    answer: "Antworten", next: "Weiter", finish: "Beenden",
    soundOn: "Ein", soundOff: "Aus", timerOn: "Ein", timerOff: "Aus",
    adInfo: "Werbung erscheint hier nach der Integration.", resetStats: "Statistiken zurücksetzen", resetConfirm: "Alle Statistiken zurücksetzen? Dies kann nicht rückgängig gemacht werden."
  },
  ar: {
    home: "الرئيسية", random: "اختبار عشوائي", stats: "الإحصائيات",
    favorites: "المفضلة", settings: "الإعدادات", skip: "تخطي",
    correct: "الإجابات الصحيحة", incorrect: "الإجابات الخاطئة",
    skipped: "الأسئلة المتخطاة", nextSeries: "السلسلة التالية",
    categories: "العودة إلى الفئات", ad: "إعلان",
    sound: "المؤثرات الصوتية", volume: "مستوى الصوت",
    timer: "المؤقت", timerDuration: "الوقت لكل سؤال",
    off: "إيقاف", seconds: "ثانية", completed: "الاختبارات المكتملة",
    accuracy: "الدقة", noFavorites: "لا توجد مفضلات بعد.",
    soundNote: "لا توجد موسيقى في الخلفية.",
    addFavorite: "أضف إلى المفضلة", removeFavorite: "إزالة من المفضلة",
    question: "سؤال", result: "النتيجة", score: "نتيجتك",
    replay: "العب مرة أخرى", back: "رجوع", language: "اللغة",
    theme: "المظهر", dark: "داكن", light: "فاتح",
    choose: "اختر سلسلة", noSeries: "لا توجد سلاسل متاحة.",
    questions: "أسئلة", series: "السلسلة", start: "ابدأ",
    welcome: "مرحبًا بك في Global Quiz",
    subtitle: "اختبر معلوماتك واكتشف العالم.",
    answer: "إجابة", next: "التالي", finish: "إنهاء",
    soundOn: "تشغيل", soundOff: "إيقاف",
    timerOn: "تشغيل", timerOff: "إيقاف",
    adInfo: "ستظهر الإعلانات هنا بعد دمجها.", resetStats: "إعادة تعيين الإحصائيات", resetConfirm: "هل تريد إعادة تعيين جميع الإحصائيات؟ لا يمكن التراجع عن هذا الإجراء."
  },
  "zh-CN": {
    home: "首页", random: "随机测验", stats: "统计",
    favorites: "收藏", settings: "设置", skip: "跳过",
    correct: "正确答案", incorrect: "错误答案",
    skipped: "跳过的问题", nextSeries: "下一系列",
    categories: "返回分类", ad: "广告",
    sound: "音效", volume: "音量",
    timer: "计时器", timerDuration: "每题时间",
    off: "关闭", seconds: "秒", completed: "已完成测验",
    accuracy: "正确率", noFavorites: "暂时没有收藏。",
    soundNote: "不播放背景音乐。",
    addFavorite: "添加到收藏", removeFavorite: "取消收藏",
    question: "问题", result: "结果", score: "你的分数",
    replay: "再玩一次", back: "返回", language: "语言",
    theme: "主题", dark: "深色", light: "浅色",
    choose: "选择一个系列", noSeries: "暂无可用系列。",
    questions: "道题", series: "系列", start: "开始",
    welcome: "欢迎来到 Global Quiz",
    subtitle: "测试你的知识，探索世界。",
    answer: "回答", next: "下一题", finish: "完成",
    soundOn: "开启", soundOff: "关闭",
    timerOn: "开启", timerOff: "关闭",
    adInfo: "整合广告后将在此处显示。", resetStats: "重置统计数据", resetConfirm: "确定要重置所有统计数据吗？此操作无法撤销。"
  },
};

export default function App() {
  const [lang, setLang] = useState<Language>(() => stored("cg-lang", "fr"));
  const [dark, setDark] = useState(() => stored("cg-dark", true));
  const [page, setPage] = useState<Page>("home");
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>("capitals");
  const [quiz, setQuiz] = useState<QuizQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<string[]>(() => stored("cg-favorites", []));
  const [history, setHistory] = useState<QuizResult[]>(storedHistory);
  const [showExplanation, setShowExplanation] = useState(false);
  const [activeSeriesId, setActiveSeriesId] = useState<string | null>(null);
  const [randomMode, setRandomMode] = useState(false);
  const [soundOn, setSoundOn] = useState(() => stored("cg-sound", true));
  const [volume, setVolume] = useState<number>(() => stored("cg-volume", 50));
  const [timerOn, setTimerOn] = useState(() => stored("cg-timer", false));
  const [timerDuration, setTimerDuration] = useState<number>(() => stored("cg-timer-duration", 20));
  const [timeLeft, setTimeLeft] = useState(20);
  const answeredRef = useRef(false);
  const finishedRef = useRef(false);

  const rtl = isRTL(lang);
  const tr = (key: Parameters<typeof t>[1]) => t(lang, key);
  const text = (key: string) => ui[lang][key] ?? ui.fr[key] ?? key;
  const labels = {
    choose: text("choose"),
    noSeries: text("noSeries"),
    questions: text("questions"),
    series: text("series"),
  };

  const current = quiz[index];
  const currentText = current?.translations[lang] ?? current?.translations.fr;

  // Restaure le quiz en cours après une fermeture ou un rechargement.
  useEffect(() => {
    const saved = stored<any>("cg-active-quiz", null);
    if (!saved || !Array.isArray(saved.questionIds)) return;
    const restoredQuestions = saved.questionIds
      .map((id: string) => allQuestions.find((question) => question.id === id))
      .filter(Boolean) as QuizQuestion[];
    if (!restoredQuestions.length) {
      localStorage.removeItem("cg-active-quiz");
      return;
    }
    setQuiz(restoredQuestions);
    setIndex(Math.min(Number(saved.index) || 0, restoredQuestions.length - 1));
    setAnswers(saved.answers && typeof saved.answers === "object" ? saved.answers : {});
    setSkippedIds(Array.isArray(saved.skippedIds) ? saved.skippedIds : []);
    setShowExplanation(Boolean(saved.showExplanation));
    setActiveSeriesId(saved.activeSeriesId ?? null);
    setRandomMode(Boolean(saved.randomMode));
    if (saved.selectedCategory) setSelectedCategory(saved.selectedCategory);
    setPage("quiz");
  }, []);

  // Sauvegarde automatique de la progression du quiz.
  useEffect(() => {
    if (page !== "quiz" || quiz.length === 0) return;
    localStorage.setItem("cg-active-quiz", JSON.stringify({
      questionIds: quiz.map((question) => question.id), index, answers, skippedIds,
      showExplanation, activeSeriesId, randomMode, selectedCategory,
    }));
  }, [page, quiz, index, answers, skippedIds, showExplanation, activeSeriesId, randomMode, selectedCategory]);

  useEffect(() => {
    answeredRef.current = Boolean(showExplanation || (current && skippedIds.includes(current.id)));
  }, [index, current, showExplanation, skippedIds]);

  const categoryTitle = (id: CategoryId) =>
    categories.find((c) => c.id === id)?.title[lang] ?? "";

  const availableSeries = useMemo(() => {
    const grouped = new Map<string, number>();

    allQuestions
      .filter((q) => q.categoryId === selectedCategory)
      .forEach((q) => grouped.set(q.seriesId, (grouped.get(q.seriesId) ?? 0) + 1));

    return Array.from(grouped.entries())
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
      .slice(0, 10);
  }, [selectedCategory]);

  const getSeriesTitle = (series: SeriesInfo) => {
    const match = series.id.match(/(\d+)$/);
    const number = match ? Number(match[1]) : 0;
    return `${labels.series} ${number || series.id}`;
  };

  const correctCount = Object.entries(answers).filter(
    ([id, answer]) => quiz.find((q) => q.id === id)?.correctOptionId === answer
  ).length;

  const incorrectCount = Object.keys(answers).length - correctCount;
  const skippedCount = skippedIds.length;

  const playSound = (success: boolean) => {
    if (!soundOn || volume <= 0) return;

    try {
      const AudioContextClass =
        window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;

      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = "sine";
      oscillator.frequency.value = success ? 660 : 240;
      gain.gain.value = (volume / 100) * 0.12;

      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.12);
      oscillator.onended = () => void context.close();
    } catch {
      // Les effets sonores restent facultatifs.
    }
  };

  const finish = useCallback((finalSkippedIds = skippedIds) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const result = { score: correctCount, total: Object.keys(answers).length };
    const nextHistory = [...history, result];

    setSkippedIds(finalSkippedIds);
    setHistory(nextHistory);
    localStorage.setItem("cg-history", JSON.stringify(nextHistory));
    localStorage.removeItem("cg-active-quiz");
    setPage("result");
  }, [answers, correctCount, history, quiz.length, skippedIds]);

  const skipCurrent = useCallback(() => {
    if (!current || showExplanation || answeredRef.current) return;
    answeredRef.current = true;

    const nextSkipped = [...skippedIds, current.id];
    setSkippedIds(nextSkipped);
    setShowExplanation(false);

    if (index + 1 >= quiz.length) {
      finish(nextSkipped);
    } else {
      setIndex((value) => value + 1);
      setTimeLeft(timerDuration);
    }
  }, [current, finish, index, quiz.length, showExplanation, skippedIds, timerDuration]);

  useEffect(() => {
    if (page !== "quiz" || !timerOn || showExplanation || !current) return;

    setTimeLeft(timerDuration);
    const interval = window.setInterval(() => {
      setTimeLeft((remaining) => {
        if (remaining <= 1) {
          window.clearInterval(interval);
          skipCurrent();
          return 0;
        }
        return remaining - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [page, index, timerOn, timerDuration, showExplanation, current, skipCurrent]);

  const startQuiz = (items: QuizQuestion[], seriesId: string | null = null, isRandom = false) => {
    if (items.length === 0) return;

    setQuiz(items);
    setIndex(0);
    setAnswers({});
    setSkippedIds([]);
    setShowExplanation(false);
    setActiveSeriesId(seriesId);
    setRandomMode(isRandom);
    setTimeLeft(timerDuration);
    answeredRef.current = false;
    finishedRef.current = false;
    setPage("quiz");
  };

  const toggleFavorite = (id: string) => {
    const next = favorites.includes(id)
      ? favorites.filter((value) => value !== id)
      : [...favorites, id];

    setFavorites(next);
    localStorage.setItem("cg-favorites", JSON.stringify(next));
  };

  const beginCategory = (id: CategoryId) => {
    setSelectedCategory(id);
    setPage("category");
  };

  const beginSeries = (seriesId: string) => {
    const items = allQuestions
      .filter((q) => q.categoryId === selectedCategory && q.seriesId === seriesId)
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

    startQuiz(items, seriesId, false);
  };

  const beginRandom = () => {
    const allowedIds = new Set<string>();

    categories.forEach((category) => {
      const ids = Array.from(new Set(
        allQuestions.filter((q) => q.categoryId === category.id).map((q) => q.seriesId)
      ))
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
        .slice(0, 10);

      ids.forEach((id) => allowedIds.add(`${category.id}:${id}`));
    });

    const pool = allQuestions.filter((q) => allowedIds.has(`${q.categoryId}:${q.seriesId}`));
    const shuffled = [...pool].sort(() => Math.random() - 0.5);

    startQuiz(shuffled.slice(0, 20), null, true);
  };

  const submit = () => {
    if (!current || showExplanation) return;

    // La réponse est enregistrée dès que l'utilisateur la sélectionne.
    const selected = choice;
    if (!selected) return;
    setAnswers((previous) => ({ ...previous, [current.id]: selected }));
    setShowExplanation(true);
    playSound(selected === current.correctOptionId);
  };

  const chooseAnswer = (id: string) => {
    if (!current || showExplanation || answeredRef.current) return;
    answeredRef.current = true;
    setChoice(id);
    setAnswers((previous) => ({ ...previous, [current.id]: id }));
    setShowExplanation(true);
    playSound(id === current.correctOptionId);
  };

  const next = () => {
    if (index + 1 >= quiz.length) {
      finish();
      return;
    }
    setIndex((value) => value + 1);
    answeredRef.current = false;
    setShowExplanation(false);
    setTimeLeft(timerDuration);
  };

  const favoriteQuestions = useMemo(
    () => allQuestions.filter((q) => favorites.includes(q.id)),
    [favorites]
  );

  const changeLang = (value: Language) => {
    setLang(value);
    localStorage.setItem("cg-lang", JSON.stringify(value));
  };

  const changeTheme = () => {
    setDark((value) => {
      localStorage.setItem("cg-dark", JSON.stringify(!value));
      return !value;
    });
  };

  const changeSound = (value: boolean) => {
    setSoundOn(value);
    localStorage.setItem("cg-sound", JSON.stringify(value));
  };

  const changeVolume = (value: number) => {
    setVolume(value);
    localStorage.setItem("cg-volume", JSON.stringify(value));
  };

  const changeTimer = (value: boolean) => {
    setTimerOn(value);
    localStorage.setItem("cg-timer", JSON.stringify(value));
  };

  const changeTimerDuration = (value: number) => {
    setTimerDuration(value);
    setTimeLeft(value);
    localStorage.setItem("cg-timer-duration", JSON.stringify(value));
  };

  const resetStats = () => {
    if (!window.confirm(text("resetConfirm"))) return;
    setHistory([]);
    localStorage.setItem("cg-history", JSON.stringify([]));
  };

  const currentSeriesIndex = availableSeries.findIndex((series) => series.id === activeSeriesId);
  const nextSeriesInfo = currentSeriesIndex >= 0
    ? availableSeries[currentSeriesIndex + 1]
    : undefined;

  const totalAnswered = history.reduce((sum, item) => sum + item.total, 0);
  const totalCorrect = history.reduce((sum, item) => sum + item.score, 0);
  const accuracy = totalAnswered
    ? Math.round((totalCorrect / totalAnswered) * 100)
    : 0;

  const showBottomNav = ["home", "favorites", "stats", "settings"].includes(page);

  return (
    <div className={dark ? "app dark" : "app"} dir={rtl ? "rtl" : "ltr"}>
      <header className="topbar">
        <button className="brand" onClick={() => setPage("home")}>
          <span className="brand-icon">🧠</span>
          <span>Global Quiz</span>
        </button>

        <div className="top-actions">
          <select
            aria-label={tr("language")}
            value={lang}
            onChange={(event) => changeLang(event.target.value as Language)}
          >
            {languages.map((language) => (
              <option key={language.code} value={language.code}>
                {language.label}
              </option>
            ))}
          </select>

          <button className="icon-btn" onClick={changeTheme} aria-label={tr("theme")}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      <main>
        {page === "home" && (
          <>
            <section className="hero">
              <div className="eyebrow"><Globe2 size={15} /> Global Quiz</div>
              <h1>{text("welcome")}</h1>
              <p>{text("subtitle")}</p>
              <button
                className="primary large"
                onClick={() => document.getElementById("categories")?.scrollIntoView({ behavior: "smooth" })}
              >
                {text("start")} <span>→</span>
              </button>
            </section>

            <section id="categories" className="section">
              <div className="section-head">
                <div>
                  <span className="eyebrow">{tr("choose")}</span>
                  <h2>{tr("categories")}</h2>
                </div>
              </div>

              <div className="category-grid">
                {categories.map((category) => (
                  <button
                    className="category-card"
                    key={category.id}
                    onClick={() => beginCategory(category.id)}
                  >
                    <span className="category-icon">{category.icon}</span>
                    <strong>{category.title[lang]}</strong>
                    <small>{category.description[lang]}</small>
                    <span className="card-arrow">↗</span>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {page === "category" && (
          <section className="panel">
            <button className="back" onClick={() => setPage("home")}>
              <ArrowLeft size={16} /> {tr("back")}
            </button>

            <div className="category-icon big">
              {categories.find((category) => category.id === selectedCategory)?.icon}
            </div>

            <h1>{categoryTitle(selectedCategory)}</h1>
            <p>{labels.choose}</p>

            {availableSeries.length === 0 ? (
              <div className="notice"><CircleHelp /> {labels.noSeries}</div>
            ) : (
              <div className="category-grid">
                {availableSeries.map((series, index) => (
                  <button
                    className="category-card"
                    key={series.id}
                    onClick={() => beginSeries(series.id)}
                  >
                    <span className="category-icon">📚</span>
                    <strong>{getSeriesTitle(series) || `${labels.series} ${index + 1}`}</strong>
                    <small>{series.count} {labels.questions}</small>
                    <span className="card-arrow">↗</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {page === "quiz" && current && currentText && (
          <section className="quiz-panel">
            <button className="back" onClick={() => setPage(randomMode ? "home" : "category")}>
              <ArrowLeft size={16} /> {tr("back")}
            </button>

            <div className="quiz-meta">
              <span>{categoryTitle(current.categoryId)}</span>
              <span>{index + 1} / {quiz.length}</span>
            </div>

            <div className="progress">
              <span style={{ width: `${((index + 1) / quiz.length) * 100}%` }} />
            </div>

            {timerOn && (
              <div className="timer-display">
                {timeLeft} {text("seconds")}
              </div>
            )}

            <h2>{currentText.question}</h2>

            {(current.categoryId === "people" || current.categoryId === "flags") &&
              current.imageUrl && (
                <img
                  src={current.imageUrl}
                  alt={current.imageAlt ?? ""}
                  className="question-image"
                  loading="lazy"
                />
              )}

            <div className="answers">
              {Object.entries(currentText.options).map(([id, value]) => (
                <button
                  key={id}
                  disabled={showExplanation}
                  className={`answer ${
                    answers[current.id] === id ? "chosen" : ""
                  } ${
                    showExplanation && id === current.correctOptionId ? "right" : ""
                  } ${
                    showExplanation &&
                    answers[current.id] === id &&
                    id !== current.correctOptionId ? "incorrect" : ""
                  }`}
                  onClick={() => chooseAnswer(id)}
                >
                  <span>{id}</span>{value}
                </button>
              ))}
            </div>

            {showExplanation && (
              <div className="explanation">
                <CheckCircle2 size={18} />
                <span>{currentText.explanation}</span>
              </div>
            )}

            {showExplanation ? (
              <button className="primary full" onClick={next}>
                {index + 1 === quiz.length ? text("finish") : text("next")} →
              </button>
            ) : (
              <button className="secondary full" onClick={skipCurrent}>
                <SkipForward size={17} /> {text("skip")}
              </button>
            )}

            <button className="text-button" onClick={() => toggleFavorite(current.id)}>
              <Heart
                size={16}
                fill={favorites.includes(current.id) ? "currentColor" : "none"}
              />
              {favorites.includes(current.id) ? text("removeFavorite") : text("addFavorite")}
            </button>
          </section>
        )}

        {page === "result" && (
          <section className="panel result-panel">
            <div className="result-icon">🏆</div>
            <span className="eyebrow">{text("result")}</span>
            <h1>{correctCount} / {quiz.length}</h1>
            <p>{text("score")}</p>

            <div className="result-grid">
              <div><strong>{correctCount}</strong><span>{text("correct")}</span></div>
              <div><strong>{incorrectCount}</strong><span>{text("incorrect")}</span></div>
              <div><strong>{skippedCount}</strong><span>{text("skipped")}</span></div>
            </div>

            <div className="ad-placeholder">
              <strong>{text("ad")}</strong>
              <span>{text("adInfo")}</span>
            </div>

            <button className="primary full" onClick={() => startQuiz(quiz, activeSeriesId, randomMode)}>
              {text("replay")}
            </button>

            {nextSeriesInfo && !randomMode && (
              <button className="primary full" onClick={() => beginSeries(nextSeriesInfo.id)}>
                {text("nextSeries")} →
              </button>
            )}

            <button className="secondary full" onClick={() => setPage("category")}>
              {text("categories")}
            </button>
            <button className="text-button" onClick={() => setPage("home")}>
              {text("home")}
            </button>
          </section>
        )}

        {page === "favorites" && (
          <section className="panel">
            <h1>{text("favorites")}</h1>
            {favoriteQuestions.length === 0 ? (
              <p>{text("noFavorites")}</p>
            ) : (
              favoriteQuestions.map((question) => (
                <article className="favorite-item" key={question.id}>
                  <b>{question.translations[lang]?.question ?? question.translations.fr.question}</b>
                  <button onClick={() => toggleFavorite(question.id)}>
                    <Heart fill="currentColor" />
                  </button>
                  <small>
                    {question.translations[lang]?.explanation ?? question.translations.fr.explanation}
                  </small>
                </article>
              ))
            )}
          </section>
        )}

        {page === "stats" && (
          <section className="panel">
            <h1>{text("stats")}</h1>
            <div className="stat-grid">
              <div><strong>{history.length}</strong><span>{text("completed")}</span></div>
              <div><strong>{accuracy}%</strong><span>{text("accuracy")}</span></div>
              <div><strong>{favorites.length}</strong><span>{text("favorites")}</span></div>
            </div>
            <p className="muted">
              {lang === "fr"
                ? "Les statistiques sont enregistrées sur cet appareil."
                : "Statistics are saved on this device."}
            </p>
            <button className="secondary full" onClick={resetStats}>
              {text("resetStats")}
            </button>
          </section>
        )}

        {page === "settings" && (
          <section className="panel">
            <h1>{text("settings")}</h1>

            <label className="setting-row">
              <span>{text("language")}</span>
              <select value={lang} onChange={(event) => changeLang(event.target.value as Language)}>
                {languages.map((language) => (
                  <option key={language.code} value={language.code}>{language.label}</option>
                ))}
              </select>
            </label>

            <div className="setting-row">
              <span>{text("theme")}</span>
              <button className="secondary" onClick={changeTheme}>
                {dark ? text("dark") : text("light")}
              </button>
            </div>

            <div className="setting-row">
              <span>{text("sound")}</span>
              <button className="secondary" onClick={() => changeSound(!soundOn)}>
                {soundOn ? text("soundOn") : text("soundOff")}
              </button>
            </div>

            <label className="setting-row volume-row">
              <span>{text("volume")}: {volume}%</span>
              <input
                type="range"
                min="0"
                max="100"
                value={volume}
                onChange={(event) => changeVolume(Number(event.target.value))}
              />
            </label>

            <div className="setting-row">
              <span>{text("timer")}</span>
              <button className="secondary" onClick={() => changeTimer(!timerOn)}>
                {timerOn ? text("timerOn") : text("timerOff")}
              </button>
            </div>

            {timerOn && (
              <label className="setting-row">
                <span>{text("timerDuration")}</span>
                <select
                  value={timerDuration}
                  onChange={(event) => changeTimerDuration(Number(event.target.value))}
                >
                  {[15, 20, 30, 45, 60].map((seconds) => (
                    <option key={seconds} value={seconds}>
                      {seconds} {text("seconds")}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <p className="muted">{text("soundNote")}</p>
          </section>
        )}
      </main>

      {showBottomNav && (
        <nav className="bottom-nav">
          <button className={page === "home" ? "active" : ""} onClick={() => setPage("home")}>
            <Home size={19} /><span>{text("home")}</span>
          </button>
          <button onClick={beginRandom}>
            <Shuffle size={19} /><span>{text("random")}</span>
          </button>
          <button className={page === "stats" ? "active" : ""} onClick={() => setPage("stats")}>
            <BarChart3 size={19} /><span>{text("stats")}</span>
          </button>
          <button className={page === "favorites" ? "active" : ""} onClick={() => setPage("favorites")}>
            <Heart size={19} /><span>{text("favorites")}</span>
          </button>
          <button className={page === "settings" ? "active" : ""} onClick={() => setPage("settings")}>
            <Settings size={19} /><span>{text("settings")}</span>
          </button>
        </nav>
      )}

      <footer>
        <span>© {new Date().getFullYear()} Global Quiz</span>
        <span>Version 1.0.0</span>
      </footer>
    </div>
  );
}