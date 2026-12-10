import type { ShelfItem } from "../../api/models";

// Виртуальная книжная полка: прочитанные книги стоят на полках по годам, новые — первыми.

export type BookcaseSection = {
  /** Год окончания чтения; null — дата не указана. */
  year: number | null;
  count: number;
  /** Ряды полки: книги слева направо. */
  rows: ShelfItem[][];
};

/** Сколько книг помещается на одной полке при ширине ряда width (книга ~56 pt + промежуток). */
export function booksPerShelf(width: number): number {
  return Math.max(3, Math.floor((width + 6) / 62));
}

function finishedTime(item: ShelfItem): number | null {
  const value = item.entry.finishedAt ?? null;
  if (!value) return null;
  const t = Date.parse(value);
  return Number.isNaN(t) ? null : t;
}

/** Только прочитанные, по годам (новые годы сверху), внутри года — последняя прочитанная первой. */
export function bookcaseSections(items: ShelfItem[], perShelf: number): BookcaseSection[] {
  const read = items.filter((i) => i.entry.status === "READ");
  const byYear = new Map<number | null, ShelfItem[]>();
  for (const item of read) {
    const t = finishedTime(item);
    const year = t == null ? null : new Date(t).getUTCFullYear();
    const list = byYear.get(year) ?? [];
    list.push(item);
    byYear.set(year, list);
  }
  const years = [...byYear.keys()].sort((a, b) => (a == null ? 1 : b == null ? -1 : b - a));
  return years.map((year) => {
    const books = [...byYear.get(year)!].sort((a, b) => {
      const ta = finishedTime(a) ?? Date.parse(a.entry.updatedAt);
      const tb = finishedTime(b) ?? Date.parse(b.entry.updatedAt);
      return tb - ta;
    });
    const rows: ShelfItem[][] = [];
    for (let i = 0; i < books.length; i += perShelf) rows.push(books.slice(i, i + perShelf));
    return { year, count: books.length, rows };
  });
}

/** Сумма страниц прочитанных книг (издание читателя, иначе из каталога). */
export function pagesRead(items: ShelfItem[]): number {
  return items
    .filter((i) => i.entry.status === "READ")
    .reduce((sum, i) => sum + (i.entry.totalPages ?? i.book.pageCount ?? 0), 0);
}

/** Стабильное число 0..1 по id книги: от него зависят высота корешка и цвет книги без обложки. */
export function bookSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

// Корешки и своя расстановка

export type Spine = { width: number; height: number };

/** Размер корешка: толщина — по числу страниц (если известно), высота слегка разная у каждой книги. */
export function spineSize(item: ShelfItem): Spine {
  const seed = bookSeed(item.book.id);
  const pages = item.entry.totalPages ?? item.book.pageCount ?? null;
  const width = pages ? Math.max(22, Math.min(42, Math.round(18 + pages / 40))) : Math.round(24 + seed * 12);
  const height = Math.round(112 + bookSeed(item.book.id + "h") * 26);
  return { width, height };
}

/** Раскладывает книги по полкам слева направо, пока помещаются по ширине. */
export function packShelves(items: ShelfItem[], rowWidth: number, gap: number): ShelfItem[][] {
  const rows: ShelfItem[][] = [];
  let row: ShelfItem[] = [];
  let used = 0;
  for (const item of items) {
    const w = spineSize(item).width;
    if (row.length > 0 && used + gap + w > rowWidth) {
      rows.push(row);
      row = [];
      used = 0;
    }
    used += (row.length > 0 ? gap : 0) + w;
    row.push(item);
  }
  if (row.length > 0) rows.push(row);
  return rows;
}

export function hasCustomOrder(items: ShelfItem[]): boolean {
  return items.some((i) => i.entry.status === "READ" && i.entry.shelfPosition != null);
}

/** Прочитанные книги в своей расстановке: сначала с местом (по возрастанию), затем остальные — свежие первыми. */
export function customOrder(items: ShelfItem[]): ShelfItem[] {
  const read = items.filter((i) => i.entry.status === "READ");
  const time = (i: ShelfItem) => finishedTime(i) ?? Date.parse(i.entry.updatedAt);
  return [...read].sort((a, b) => {
    const pa = a.entry.shelfPosition ?? null;
    const pb = b.entry.shelfPosition ?? null;
    if (pa != null && pb != null) return pa - pb;
    if (pa != null) return -1;
    if (pb != null) return 1;
    return time(b) - time(a);
  });
}

/** Переставляет книгу id на место перед книгой beforeId (или в конец, если beforeId = null). */
export function moveBefore(order: string[], id: string, beforeId: string | null): string[] {
  if (id === beforeId) return order;
  const rest = order.filter((x) => x !== id);
  const index = beforeId == null ? rest.length : rest.indexOf(beforeId);
  if (index < 0) return order;
  return [...rest.slice(0, index), id, ...rest.slice(index)];
}

/** Тряска телефона: несколько резких рывков подряд. Чистая логика — данные акселерометра подаются снаружи. */
export function createShakeDetector(onShake: () => void, options: { threshold?: number; hits?: number; windowMs?: number; cooldownMs?: number } = {}) {
  const { threshold = 1.9, hits = 3, windowMs = 900, cooldownMs = 2500 } = options;
  let times: number[] = [];
  let lastShake = -Infinity;
  return (a: { x: number; y: number; z: number }, now: number = Date.now()) => {
    const g = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
    if (g < threshold || now - lastShake < cooldownMs) return;
    times = [...times.filter((t) => now - t < windowMs), now];
    if (times.length >= hits) {
      times = [];
      lastShake = now;
      onShake();
    }
  };
}
