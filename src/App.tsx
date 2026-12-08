import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Globe2, Heart, BarChart3, Settings, Shuffle,
  ArrowLeft, CheckCircle2, CircleHelp, Home, SkipForward
} from "lucide-react";
import { categories } from "./data/categories";
import { allQuestions } from "./data/questionLoader";
import { languages, t, isRTL } from "./i18n";
import type { Language, CategoryId, QuizQuestion } from "./types";

type Page =
  | "home" | "category" | "quiz" | "result"
  | "favorites" | "stats" | "settings" | "random";

type QuizResult = {
  score: number;
  total: number;
  answered?: number;
  skipped?: number;
  mode?: "series" | "random";
  seriesId?: string | null;
  completedAt?: number;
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
      answered: Number(item.answered ?? item.total) || 0,
      skipped: Number(item.skipped) || 0,
      mode: item.mode === "random" ? "random" as const : "series" as const,
      seriesId: typeof item.seriesId === "string" ? item.seriesId : null,
      completedAt: Number(item.completedAt) || 0,
    })).filter((item) => item.total > 0);
  } catch {
    return [];
  }
};

const ui: Record<Language, Record<string, string>> = {
  fr: {
    randomIntro: "Choisis le nombre de questions pour ton quiz aléatoire.", quantity: "Nombre de questions", notEnough: "Il n’y a pas assez de questions disponibles pour ce choix.", totalQuestions: "Questions répondues",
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
    randomIntro: "Choose how many questions you want in your random quiz.", quantity: "Number of questions", notEnough: "There are not enough available questions for this choice.", totalQuestions: "Questions answered",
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
    randomIntro: "Elige cuántas preguntas quieres en tu quiz aleatorio.", quantity: "Número de preguntas", notEnough: "No hay suficientes preguntas disponibles para esta elección.", totalQuestions: "Preguntas respondidas",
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
    randomIntro: "Escolha quantas perguntas deseja no quiz aleatório.", quantity: "Número de perguntas", notEnough: "Não há perguntas suficientes disponíveis para esta escolha.", totalQuestions: "Perguntas respondidas",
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
    randomIntro: "Chwazi kantite kesyon ou vle nan quiz o aza a.", quantity: "Kantite kesyon", notEnough: "Pa gen ase kesyon ki disponib pou chwa sa a.", totalQuestions: "Kesyon ou reponn",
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
    randomIntro: "Wähle die Anzahl der Fragen für dein Zufallsquiz.", quantity: "Anzahl der Fragen", notEnough: "Für diese Auswahl sind nicht genügend Fragen verfügbar.", totalQuestions: "Beantwortete Fragen",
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
    randomIntro: "اختر عدد الأسئلة في الاختبار العشوائي.", quantity: "عدد الأسئلة", notEnough: "لا توجد أسئلة متاحة كافية لهذا الاختيار.", totalQuestions: "الأسئلة المجاب عنها",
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
    randomIntro: "选择随机测验中的题目数量。", quantity: "题目数量", notEnough: "可用题目数量不足，无法满足此选择。", totalQuestions: "已回答题目",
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


const APP_STYLES = `
:root{font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color-scheme:light;}
*{box-sizing:border-box} .app{--bg:#f2f5fa;--surface:#ffffff;--surface-2:#e9eff7;--text:#14243a;--muted:#64748b;--primary:#1455a3;--primary-2:#0d376c;--accent:#d6a83f;--border:#d9e2ee;--shadow:0 14px 36px rgba(15,39,70,.10);min-height:100vh;background:var(--bg);color:var(--text);padding:0 0 92px;transition:background .2s,color .2s}
.app.dark{--bg:#0b1626;--surface:#13243a;--surface-2:#1c3450;--text:#f4f7fb;--muted:#a9bbcf;--primary:#5b9be8;--primary-2:#2869b2;--accent:#e4bd62;--border:#29425e;--shadow:0 14px 36px rgba(0,0,0,.28);color-scheme:dark}
.topbar{position:sticky;top:0;z-index:20;display:flex;align-items:center;justify-content:space-between;padding:14px max(18px,calc((100% - 1120px)/2));background:var(--surface);border-bottom:1px solid var(--border)}
.brand{display:inline-flex;align-items:center;gap:10px;border:0;background:transparent;color:var(--text);font-size:20px;font-weight:850;cursor:pointer}.brand-icon{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;background:var(--surface-2);font-size:21px}
main{width:min(1120px,calc(100% - 32px));margin:0 auto;padding:28px 0 36px}.hero{position:relative;overflow:hidden;padding:clamp(28px,6vw,64px);border-radius:26px;background:linear-gradient(125deg,#3730a3,#4f46e5 58%,#0ea5e9);color:#fff;box-shadow:var(--shadow)}.hero:after{content:"";position:absolute;width:280px;height:280px;border-radius:50%;right:-70px;top:-110px;background:rgba(255,255,255,.12)}.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:13px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--primary)}.hero .eyebrow{color:#e0e7ff}.hero h1{max-width:700px;margin:16px 0;font-size:clamp(30px,6vw,54px);line-height:1.08}.hero p{max-width:620px;color:#e8eaff;font-size:17px;line-height:1.6}.section{padding:38px 0}.section-head{display:flex;align-items:end;justify-content:space-between;margin-bottom:20px}.section h2{margin:8px 0 0;font-size:clamp(24px,4vw,32px)}
.category-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.category-card{position:relative;display:flex;min-height:170px;flex-direction:column;align-items:flex-start;gap:10px;padding:20px;text-align:left;border:1px solid var(--border);border-radius:18px;background:var(--surface);color:var(--text);box-shadow:var(--shadow);cursor:pointer;transition:transform .18s,border-color .18s}.category-card:hover{transform:translateY(-3px);border-color:var(--primary)}.category-card strong{font-size:17px;line-height:1.35}.category-card small{color:var(--muted);font-size:13px;line-height:1.45}.category-icon{font-size:28px}.category-icon.big{font-size:42px;margin-top:24px}.card-arrow{position:absolute;right:18px;bottom:17px;color:var(--primary);font-size:20px}
.panel,.quiz-panel{margin:16px auto;padding:clamp(20px,4vw,36px);border:1px solid var(--border);border-radius:22px;background:var(--surface);box-shadow:var(--shadow)}.panel h1{margin:18px 0 10px;font-size:clamp(28px,5vw,40px);line-height:1.15}.panel p{color:var(--muted);line-height:1.6}.back{display:inline-flex;align-items:center;gap:8px;padding:9px 13px;border:1px solid var(--border);border-radius:11px;background:var(--surface-2);color:var(--text);font-weight:700;cursor:pointer}.primary,.secondary,.text-button,.icon-btn{display:inline-flex;align-items:center;justify-content:center;gap:9px;border-radius:12px;padding:12px 18px;font-weight:750;cursor:pointer;transition:filter .15s,transform .15s}.primary{border:0;background:var(--primary);color:#fff}.primary:hover{filter:brightness(1.08)}.primary.large{margin-top:14px;padding:14px 22px}.secondary{border:1px solid var(--border);background:var(--surface-2);color:var(--text)}.full{width:100%;margin-top:14px}.text-button{border:0;background:transparent;color:var(--primary);padding:12px 4px}.quiz-panel{max-width:820px}.quiz-meta{display:flex;justify-content:space-between;gap:12px;margin:24px 0 10px;color:var(--muted);font-size:14px;font-weight:700}.progress{height:9px;overflow:hidden;border-radius:20px;background:var(--surface-2)}.progress span{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--primary),#06b6d4);transition:width .25s}.quiz-panel h2{margin:28px 0;font-size:clamp(22px,4vw,30px);line-height:1.4}.question-image{display:block;width:100%;max-width:100%;max-height:420px;aspect-ratio:16/9;object-fit:contain;margin:0 auto 26px;border-radius:16px;background:var(--surface-2)}.answers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.answer{display:flex;align-items:center;gap:12px;min-height:64px;padding:14px;text-align:left;border:1px solid var(--border);border-radius:14px;background:var(--surface);color:var(--text);font-size:15px;cursor:pointer}.answer>span{display:grid;place-items:center;flex:0 0 30px;height:30px;border-radius:9px;background:var(--surface-2);font-weight:800}.answer:disabled{cursor:default}.answer.chosen{border-color:var(--primary)}.answer.right{border-color:#16a34a;background:rgba(22,163,74,.12)}.answer.incorrect{border-color:#dc2626;background:rgba(220,38,38,.1)}.explanation{display:flex;gap:10px;margin:18px 0;padding:16px;border:1px solid rgba(22,163,74,.3);border-radius:14px;background:rgba(22,163,74,.09);line-height:1.6}.explanation svg{flex:0 0 auto;color:#16a34a}.timer-display{display:inline-flex;margin-top:16px;padding:7px 12px;border-radius:99px;background:var(--surface-2);font-weight:800}
.quantity-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:18px 0 22px}.quantity-option{padding:14px 8px;border:1px solid var(--border);border-radius:12px;background:var(--surface-2);color:var(--text);font-weight:800;font-size:16px;cursor:pointer}.quantity-option.selected{border-color:var(--primary);background:var(--primary);color:white;box-shadow:0 5px 16px rgba(79,70,229,.22)}.notice{margin:18px 0;padding:15px;border:1px solid var(--border);border-radius:13px;background:var(--surface-2);color:var(--muted)}.error-notice{border-color:#dc2626;color:#dc2626}.result-panel{text-align:center;max-width:720px}.result-icon{font-size:48px}.result-grid,.stat-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:24px 0}.result-grid>div,.stat-grid>div{display:flex;flex-direction:column;gap:8px;padding:18px 10px;border:1px solid var(--border);border-radius:15px;background:var(--surface-2)}.result-grid strong,.stat-grid strong{font-size:27px}.result-grid span,.stat-grid span{color:var(--muted);font-size:13px}.ad-placeholder{display:flex;flex-direction:column;gap:6px;margin:22px 0;padding:20px;border:1px dashed var(--border);border-radius:14px;color:var(--muted)}.favorite-item{display:grid;grid-template-columns:1fr auto;gap:8px 12px;padding:16px 0;border-bottom:1px solid var(--border)}.favorite-item small{grid-column:1/-1;color:var(--muted);line-height:1.5}.favorite-item button{border:0;background:transparent;color:#e11d48}.setting-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:16px 0;border-bottom:1px solid var(--border);font-weight:700}.setting-row select,.setting-row input{max-width:55%;padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--surface);color:var(--text)}.volume-row input{width:55%}.muted{color:var(--muted)}.bottom-nav{position:fixed;z-index:30;left:50%;bottom:12px;transform:translateX(-50%);display:flex;justify-content:space-around;gap:4px;width:min(760px,calc(100% - 24px));padding:9px;background:var(--surface);border:1px solid var(--border);border-radius:18px;box-shadow:0 12px 35px rgba(0,0,0,.18)}.bottom-nav button{display:flex;flex:1;flex-direction:column;align-items:center;gap:4px;padding:7px 3px;border:0;border-radius:11px;background:transparent;color:var(--muted);font-size:11px;font-weight:700;cursor:pointer}.bottom-nav button.active{background:var(--surface-2);color:var(--primary)}footer{display:flex;justify-content:center;gap:10px;padding:18px;color:var(--muted);font-size:12px}
@media(max-width:760px){main{width:min(100% - 22px,620px);padding-top:16px}.category-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.category-card{min-height:150px;padding:15px}.answers{grid-template-columns:1fr}.hero{border-radius:20px}.bottom-nav{bottom:7px}.bottom-nav button{font-size:10px}.bottom-nav svg{width:18px;height:18px}.quantity-grid{grid-template-columns:repeat(5,minmax(0,1fr));gap:7px}.quantity-option{padding:12px 4px}.setting-row{align-items:flex-start}.setting-row select{max-width:58%}}
@media(max-width:380px){.category-grid{grid-template-columns:1fr}.quantity-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.bottom-nav button span{font-size:9px}}
/* GLOBAL QUIZ visual refresh: preserve category and series grid geometry */
.topbar{background:var(--surface);box-shadow:0 3px 16px rgba(10,35,65,.05)}
.brand{gap:11px;letter-spacing:.02em;color:var(--text)}
.brand-logo{width:46px;height:46px;object-fit:contain;border-radius:12px;border:1px solid var(--border);background:#eef3f8}
.hero{display:flex;align-items:center;justify-content:space-between;gap:28px;background:linear-gradient(125deg,#0d376c 0%,#1455a3 58%,#247fbd 100%);border:1px solid rgba(228,189,98,.45)}
.hero-copy{position:relative;z-index:1;flex:1;min-width:0}
.hero-logo{position:relative;z-index:1;display:block;flex:0 0 auto;width:clamp(132px,22vw,220px);aspect-ratio:1;object-fit:cover;border:3px solid #e4bd62;border-radius:22px;box-shadow:0 12px 30px rgba(0,0,0,.24);background:#e8eef4}
.hero .primary{background:linear-gradient(135deg,#f0cf7b,#c9952f);color:#14243a;box-shadow:0 6px 18px rgba(0,0,0,.18)}
.eyebrow{color:var(--primary)}
.category-card{border-radius:18px;box-shadow:0 8px 22px rgba(15,39,70,.07);transition:transform .18s,border-color .18s,box-shadow .18s}
.category-card:hover{box-shadow:0 12px 26px rgba(15,39,70,.12)}
.category-icon{filter:saturate(.9)}
.primary{background:linear-gradient(135deg,var(--primary),var(--primary-2))}
.answer:focus-visible,.category-card:focus-visible,button:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
/* Quiz: one-screen layout with no page scrolling */
.app.quiz-mode{height:100dvh;min-height:100dvh;max-height:100dvh;overflow:hidden;padding:0}
.quiz-mode .topbar,.quiz-mode footer{display:none}
.quiz-mode main{width:min(100% - 20px,920px);height:100dvh;max-height:100dvh;margin:0 auto;padding:10px 0;overflow:hidden;display:flex;align-items:stretch}
.quiz-mode .quiz-panel{width:100%;height:100%;max-height:100%;min-height:0;margin:0;padding:clamp(10px,2.2vh,20px) clamp(12px,2.5vw,24px);overflow:hidden;display:flex;flex-direction:column;gap:clamp(5px,1vh,10px);border-radius:20px}
.quiz-mode .quiz-panel>.back{align-self:flex-start;flex:0 0 auto}
.quiz-mode .quiz-meta{flex:0 0 auto;margin:2px 0 0}
.quiz-mode .progress{flex:0 0 8px}
.quiz-mode .timer-display{flex:0 0 auto;align-self:center;margin:0;padding:5px 12px;font-size:13px}
.quiz-mode .quiz-panel h2{flex:0 1 auto;min-height:0;margin:clamp(5px,1.2vh,12px) 0;font-size:clamp(17px,2.7vh,25px);line-height:1.25;overflow-wrap:anywhere}
.quiz-mode .question-image{flex:0 1 19dvh;width:auto;max-width:100%;height:auto;min-height:0;max-height:19dvh;aspect-ratio:16/9;margin:0 auto;object-fit:contain}
.quiz-mode .answers{flex:0 1 auto;min-height:0;grid-template-columns:repeat(2,minmax(0,1fr));gap:clamp(6px,1.2vh,10px)}
.quiz-mode .answer{min-height:clamp(42px,7.5vh,62px);padding:clamp(7px,1.4vh,12px);font-size:clamp(12px,1.8vh,15px);line-height:1.2;overflow-wrap:anywhere}
.quiz-mode .answer>span{flex-basis:26px;height:26px}
.quiz-mode .explanation{flex:0 1 auto;min-height:0;margin:2px 0;padding:clamp(8px,1.4vh,12px);font-size:clamp(11px,1.7vh,14px);line-height:1.3;overflow:hidden}
.quiz-mode .primary.full,.quiz-mode .secondary.full{flex:0 0 auto;margin-top:2px;padding:clamp(9px,1.5vh,13px)}
.quiz-mode .text-button{flex:0 0 auto;align-self:center;padding:5px 8px}
@media(max-width:560px){.hero{flex-direction:column;text-align:center;gap:18px}.hero-logo{width:clamp(145px,42vw,190px)}.hero-copy .eyebrow{justify-content:center}.quiz-mode main{width:calc(100% - 12px);padding:6px 0}.quiz-mode .quiz-panel{padding:9px 10px;border-radius:15px}.quiz-mode .answers{grid-template-columns:repeat(2,minmax(0,1fr))}.quiz-mode .answer{gap:6px}.quiz-mode .answer>span{flex-basis:23px;height:23px}}
@media(max-height:650px){.quiz-mode .quiz-panel{gap:4px;padding-top:6px;padding-bottom:6px}.quiz-mode .quiz-panel h2{font-size:clamp(15px,2.5vh,20px);margin:4px 0}.quiz-mode .question-image{max-height:14dvh;flex-basis:14dvh}.quiz-mode .answer{min-height:38px;padding:6px;font-size:12px}.quiz-mode .explanation{font-size:11px;padding:6px}}
`;

export default function App() {
  const [lang, setLang] = useState<Language>(() => stored("cg-lang", "fr"));
  const [dark, setDark] = useState(() => stored("cg-dark", true));
  const [page, setPage] = useState<Page>("home");
  const [selectedCategory, setSelectedCategory] = useState<CategoryId>("capitals");
  const [quiz, setQuiz] = useState<QuizQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [randomQuantity, setRandomQuantity] = useState<number>(() => stored("cg-random-quantity", 20));
  const [randomError, setRandomError] = useState("");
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
        window.AudioContext ||
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;

      const context = new AudioContextClass();

      // Sur mobile, le navigateur peut créer le contexte en état "suspended".
      // On le reprend avant de jouer le son.
      void context.resume().then(() => {
        if (context.state === "closed") return;

        const oscillator = context.createOscillator();
        const gain = context.createGain();

        oscillator.type = "sine";
        oscillator.frequency.value = success ? 660 : 240;
        gain.gain.setValueAtTime((volume / 100) * 0.12, context.currentTime);

        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + 0.16);
        oscillator.onended = () => {
          void context.close();
        };
      }).catch(() => {
        void context.close();
      });
    } catch {
      // Les effets sonores restent facultatifs.
    }
  };

  const finish = useCallback((finalSkippedIds = skippedIds) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const answered = Object.keys(answers).length;
    const result: QuizResult = {
      score: correctCount,
      total: answered,
      answered,
      skipped: finalSkippedIds.length,
      mode: randomMode ? "random" : "series",
      seriesId: activeSeriesId,
      completedAt: Date.now(),
    };
    const nextHistory = [...history, result];

    setSkippedIds(finalSkippedIds);
    setHistory(nextHistory);
    localStorage.setItem("cg-history", JSON.stringify(nextHistory));
    localStorage.removeItem("cg-active-quiz");
    setPage("result");
  }, [answers, correctCount, history, skippedIds, randomMode, activeSeriesId]);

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
    const unique = new Map<string, QuizQuestion>();
    allQuestions.forEach((question) => {
      if (!unique.has(question.id)) unique.set(question.id, question);
    });
    const pool = Array.from(unique.values());
    if (pool.length < randomQuantity) {
      setRandomError(text("notEnough"));
      return;
    }
    setRandomError("");
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    startQuiz(shuffled.slice(0, randomQuantity), null, true);
  };

  const updateRandomQuantity = (value: number) => {
    setRandomQuantity(value);
    setRandomError("");
    localStorage.setItem("cg-random-quantity", JSON.stringify(value));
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

  const totalAnswered = history.reduce((sum, item) => sum + (item.answered ?? item.total), 0);
  const totalCorrect = history.reduce((sum, item) => sum + item.score, 0);
  const accuracy = totalAnswered
    ? Math.round((totalCorrect / totalAnswered) * 100)
    : 0;

  const showBottomNav = ["home", "favorites", "stats", "settings", "random"].includes(page);

  return (
    <div className={`${dark ? "app dark" : "app"} ${page === "quiz" ? "quiz-mode" : ""}`} dir={rtl ? "rtl" : "ltr"}>
      <style>{APP_STYLES}</style>
      <header className="topbar">
        <button className="brand" onClick={() => setPage("home")}>
          <img className="brand-logo" src="/global-quiz-logo.webp" alt="Logo Global Quiz" />
          <span>Global Quiz</span>
        </button>


      </header>

      <main>
        {page === "home" && (
          <>
            <section className="hero">
              <div className="hero-copy">
                <div className="eyebrow"><Globe2 size={15} /> Global Quiz</div>
                <h1>{text("welcome")}</h1>
                <p>{text("subtitle")}</p>
              </div>
              <img className="hero-logo" src="/global-quiz-logo.webp" alt="Global Quiz" />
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

        {page === "random" && (
          <section className="panel random-panel">
            <div className="eyebrow"><Shuffle size={16} /> {text("random")}</div>
            <h1>{text("random")}</h1>
            <p>{text("randomIntro")}</p>
            <h3>{text("quantity")}</h3>
            <div className="quantity-grid">
              {[5, 10, 15, 20, 25, 30, 40, 50, 75, 100].map((amount) => (
                <button
                  type="button"
                  key={amount}
                  className={`quantity-option ${randomQuantity === amount ? "selected" : ""}`}
                  aria-pressed={randomQuantity === amount}
                  onClick={() => updateRandomQuantity(amount)}
                >{amount}</button>
              ))}
            </div>
            {randomError && <div className="notice error-notice" role="alert">{randomError}</div>}
            <button className="primary full" onClick={beginRandom}>{text("start")} →</button>
          </section>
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

            {current.imageUrl && (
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

            <button className="secondary full" onClick={() => setPage(randomMode ? "home" : "category")}>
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
          <button className={page === "random" ? "active" : ""} onClick={() => { setRandomError(""); setPage("random"); }}>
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
