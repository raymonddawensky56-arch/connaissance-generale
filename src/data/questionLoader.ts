import type { Language, QuizQuestion } from "../types";

/**
 * Charge et normalise les fichiers JSON de séries.
 * Accepte les formats historiques (objet { questions: [...] }),
 * les tableaux de questions et le format QuizQuestion actuel.
 */
const modules = import.meta.glob("./categories/**/*.json", {
  eager: true,
  import: "default",
});

type AnyRecord = Record<string, any>;

const LANGUAGES: Language[] = ["fr", "en", "es", "pt", "ht", "de", "ar", "zh-CN"];
const OPTION_KEYS = ["A", "B", "C", "D"];

function normalizeCategory(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const key = value.trim().toLowerCase();
  const aliases: Record<string, string> = {
    history: "history",
    economy: "economy",
    economie: "economy",
    economics: "economy",
    world: "world",
    geography: "world",
    geographie: "world",
    arts: "arts",
    art: "arts",
    science: "science",
    sciences: "science",
    people: "people",
    personalities: "people",
    flags: "flags",
    drapeaux: "flags",
    capitals: "capitals",
    capitales: "capitals",
  };
  return aliases[key] ?? key;
}

function inferSeriesId(value: unknown, questionId: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof questionId === "string") {
    const match = questionId.match(/^([A-Za-z]+-\d{3})-/);
    if (match) return match[1].toUpperCase();
  }
  return undefined;
}

function normalizeOptions(options: unknown, language?: Language): Record<string, string> {
  if (Array.isArray(options)) {
    return Object.fromEntries(
      options.slice(0, 4).map((value, index) => {
        const localizedValue = value && typeof value === "object" && language
          ? (value as AnyRecord)[language]
          : value;
        return [OPTION_KEYS[index], String(localizedValue ?? "")];
      }),
    );
  }
  if (options && typeof options === "object") {
    const source = options as AnyRecord;
    return Object.fromEntries(
      OPTION_KEYS.filter((key) => source[key] !== undefined).map((key) => [key, String(source[key])]),
    );
  }
  return {};
}

function normalizeTranslations(question: AnyRecord): QuizQuestion["translations"] | undefined {
  const source = question.translations ?? {};
  const legacyQuestion = question.question;
  const legacyOptions = question.options;
  const legacyExplanation = question.explanation;
  const result: AnyRecord = {};

  for (const language of LANGUAGES) {
    const entry = source[language] ?? {};
    const questionText = entry.question ?? (legacyQuestion && typeof legacyQuestion === "object" ? legacyQuestion[language] : undefined);
    const optionSource = entry.options ?? (
      Array.isArray(legacyOptions)
        ? legacyOptions
        : legacyOptions && typeof legacyOptions === "object"
          ? legacyOptions[language]
          : undefined
    );
    const explanationText = entry.explanation ?? (legacyExplanation && typeof legacyExplanation === "object" ? legacyExplanation[language] : undefined);

    if (typeof questionText !== "string") return undefined;
    const options = normalizeOptions(optionSource, language);
    if (OPTION_KEYS.some((key) => typeof options[key] !== "string" || !options[key])) return undefined;
    if (typeof explanationText !== "string") return undefined;

    result[language] = { question: questionText, options, explanation: explanationText };
  }
  return result as QuizQuestion["translations"];
}

function normalizeQuestion(raw: unknown, parent: AnyRecord, fileName: string): QuizQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const question = raw as AnyRecord;
  const id = typeof question.id === "string" ? question.id : undefined;
  const categoryId = normalizeCategory(question.categoryId ?? parent.categoryId ?? parent.category);
  const seriesId = inferSeriesId(question.seriesId ?? parent.seriesId ?? parent.id, id);
  const translations = normalizeTranslations(question);

  if (!id || !categoryId || !seriesId || !translations) {
    console.warn(`[Global Quiz] Question ignorée (format incomplet) dans ${fileName}:`, id ?? "sans ID");
    return null;
  }

  let correctOptionId = question.correctOptionId;
  if (typeof correctOptionId !== "string" && Number.isInteger(question.correctIndex)) {
    correctOptionId = OPTION_KEYS[question.correctIndex];
  }
  if (typeof correctOptionId !== "string" || !OPTION_KEYS.includes(correctOptionId)) {
    console.warn(`[Global Quiz] Réponse correcte invalide dans ${fileName}:`, id);
    return null;
  }

  return {
    id,
    categoryId: categoryId as QuizQuestion["categoryId"],
    seriesId,
    correctOptionId,
    imageUrl: question.imageUrl ?? null,
    imageAlt: question.imageAlt ?? null,
    translations,
  };
}

const normalizedQuestions: QuizQuestion[] = [];

for (const [fileName, imported] of Object.entries(modules)) {
  const file = imported as unknown;
  let parent: AnyRecord = {};
  let rawQuestions: unknown[] = [];

  if (Array.isArray(file)) {
    rawQuestions = file;
  } else if (file && typeof file === "object") {
    parent = file as AnyRecord;
    if (Array.isArray(parent.questions)) rawQuestions = parent.questions;
    else if (parent.id && (parent.translations || parent.question)) rawQuestions = [parent];
  }

  for (const rawQuestion of rawQuestions) {
    const normalized = normalizeQuestion(rawQuestion, parent, fileName);
    if (normalized) normalizedQuestions.push(normalized);
  }
}

export const allQuestions = normalizedQuestions;

export function getQuestionsByCategory(categoryId: string): QuizQuestion[] {
  return allQuestions.filter((question) => question.categoryId === categoryId);
}

export function getQuestionsBySeries(seriesId: string): QuizQuestion[] {
  return allQuestions.filter((question) => question.seriesId === seriesId);
}

export function getQuestionsByCategoryAndSeries(categoryId: string, seriesId: string): QuizQuestion[] {
  return allQuestions.filter(
    (question) => question.categoryId === categoryId && question.seriesId === seriesId,
  );
}
