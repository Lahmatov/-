import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Укажите имя").max(80),
  email: z.string().trim().toLowerCase().email("Некорректный email"),
  password: z.string().min(8, "Пароль — минимум 8 символов").max(200),
});

const maxYear = () => new Date().getFullYear() + 2;

/** Книга из JSON API: год — число или null. */
export const bookJsonSchema = z.object({
  title: z.string().trim().min(1, "Укажите название").max(300),
  author: z.string().trim().min(1, "Укажите автора").max(300),
  year: z
    .number()
    .int()
    .refine((v) => v > -3000 && v <= maxYear(), "Некорректный год")
    .nullish()
    .transform((v) => v ?? null),
});

const isoDate = z
  .string()
  .datetime({ offset: true })
  .or(z.string().date())
  .nullish()
  .transform((v) => (v ? new Date(v) : null));

export const reviewJsonSchema = z.object({
  rating: z.number().int().min(1, "Оценка — от 1 до 10").max(10, "Оценка — от 1 до 10").nullish().transform((v) => v ?? null),
  review: z
    .string()
    .max(10000, "Слишком длинный отзыв")
    .nullish()
    .transform((v) => v?.trim() || null),
  isPublic: z.boolean().default(true),
  startedAt: isoDate,
  finishedAt: isoDate,
});

export const firstIssue = (e: z.ZodError) => e.issues[0]?.message ?? "Некорректные данные";

export const goalSchema = z.object({
  // Верхняя граница считается при каждой проверке, а не при старте сервера (иначе «застрянет» после Нового года).
  year: z
    .number()
    .int()
    .min(1900, "Некорректный год")
    .refine((v) => v <= new Date().getUTCFullYear() + 1, "Некорректный год"),
  // null — убрать цель
  target: z.number().int().min(1, "Цель — от 1 книги").max(1000, "Слишком большая цель").nullable(),
});

export const nameSchema = z.object({ name: z.string().trim().min(1, "Укажите имя").max(80, "Слишком длинное имя") });

export const listSchema = z.object({
  title: z.string().trim().min(1, "Укажите название списка").max(120, "Слишком длинное название"),
  description: z
    .string()
    .max(1000, "Слишком длинное описание")
    .nullish()
    .transform((v) => v?.trim() || null),
  isPublic: z.boolean().default(true),
});

/** Книга из результатов Open Library — и для JSON API, и для формы на сайте. */
export const openLibraryHitSchema = z.object({
  key: z.string().regex(/^\/works\/OL\w+$/, "Некорректный ключ Open Library"),
  title: z.string().trim().min(1).max(300),
  author: z.string().trim().min(1).max(300),
  year: z.number().int().nullish().transform((v) => v ?? null),
  isbn: z.string().max(20).nullish().transform((v) => v ?? null),
  coverUrl: z
    .string()
    .url()
    .refine((u) => u.startsWith("https://covers.openlibrary.org/"), "Обложка не из Open Library")
    .nullish()
    .transform((v) => v ?? null),
  pageCount: z.number().int().min(1).max(20000).nullish().transform((v) => v ?? null),
  subjects: z.array(z.string().max(200)).max(30).nullish().transform((v) => v ?? null),
});

export const progressSchema = z.object({
  currentPage: z.number().int().min(0, "Страница не может быть отрицательной").max(20000).nullable(),
  totalPages: z.number().int().min(1).max(20000).nullish(),
});

export const noteSchema = z.object({
  note: z.string().trim().max(5000, "Слишком длинная заметка").nullable(),
});

export const shelfOrderSchema = z.object({
  bookIds: z.array(z.string().min(1).max(64)).max(5000),
});

export const commentSchema = z.object({
  text: z.string().trim().min(1, "Пустой комментарий").max(2000, "Слишком длинный комментарий"),
});

const optionalText = (max: number) =>
  z
    .string()
    .max(max, "Слишком длинный текст")
    .nullish()
    .transform((v) => v?.trim() || null);

export const quoteSchema = z.object({
  text: z.string().trim().min(1, "Пустая цитата").max(5000, "Слишком длинная цитата"),
  page: z.number().int().min(1).max(100000).nullish().transform((v) => v ?? null),
  note: optionalText(2000),
  isPublic: z.boolean().default(false),
});

export const quotePatchSchema = z.object({
  text: z.string().trim().min(1, "Пустая цитата").max(5000, "Слишком длинная цитата").optional(),
  page: z.number().int().min(1).max(100000).nullable().optional(),
  note: optionalText(2000).optional(),
  isPublic: z.boolean().optional(),
});

export const clubSchema = z.object({
  name: z.string().trim().min(1, "Введите название клуба").max(100, "Слишком длинное название"),
  description: optionalText(1000),
  bookId: z.string().min(1, "Выберите книгу"),
  chapters: z.number().int().min(1).max(1000).nullish().transform((v) => v ?? null),
});

export const clubPatchSchema = clubSchema.partial();

export const clubPostSchema = z.object({
  text: z.string().trim().min(1, "Пустое сообщение").max(4000, "Слишком длинное сообщение"),
  chapter: z.number().int().min(1).max(1000).nullish().transform((v) => v ?? null),
});

export const chapterSchema = z.object({ chapter: z.number().int().min(0).max(1000) });

const DAY_MS = 24 * 60 * 60 * 1000;

/** Даты — дни "YYYY-MM-DD" (UTC); конец периода включительно до конца дня. */
export const challengeSchema = z
  .object({
    title: z.string().trim().min(1, "Введите название").max(100, "Слишком длинное название"),
    description: optionalText(1000),
    goal: z.number().int().min(1, "Цель — хотя бы одна книга").max(1000, "Слишком большая цель"),
    startsAt: z.string().date("Некорректная дата начала"),
    endsAt: z.string().date("Некорректная дата окончания"),
    genre: z.string().trim().min(1).max(64).nullish().transform((v) => v ?? null),
    isPublic: z.boolean().default(true),
  })
  .transform((v) => ({
    title: v.title,
    description: v.description,
    goal: v.goal,
    startsAt: new Date(`${v.startsAt}T00:00:00.000Z`),
    endsAt: new Date(`${v.endsAt}T23:59:59.999Z`),
    genreSlug: v.genre,
    isPublic: v.isPublic,
  }))
  .refine((v) => v.endsAt > v.startsAt, "Окончание должно быть позже начала")
  .refine((v) => v.endsAt.getTime() - v.startsAt.getTime() <= 2 * 366 * DAY_MS, "Челлендж — не дольше двух лет");
