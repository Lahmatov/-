import type { ShelfItem } from "../src/api/models";
import { bookcaseSections, booksPerShelf, bookSeed, pagesRead } from "../src/features/bookcase/layout";

const item = (id: string, status: ShelfItem["entry"]["status"], finishedAt: string | null, pages: number | null = null): ShelfItem => ({
  book: { id, title: id, author: "A", year: null, isbn: null, coverUrl: null, pageCount: pages },
  entry: { status, startedAt: null, finishedAt, rating: null, review: null, isPublic: true, currentPage: null, totalPages: null, updatedAt: "2026-01-01T00:00:00.000Z" },
});

test("only read books, grouped by year, newest first, undated last", () => {
  const sections = bookcaseSections(
    [
      item("a", "READ", "2025-03-01T00:00:00.000Z"),
      item("b", "READ", "2026-05-01T00:00:00.000Z"),
      item("c", "READING", null),
      item("d", "READ", null),
      item("e", "READ", "2026-09-01T00:00:00.000Z"),
    ],
    10,
  );
  expect(sections.map((s) => s.year)).toEqual([2026, 2025, null]);
  expect(sections[0].rows[0].map((i) => i.book.id)).toEqual(["e", "b"]);
  expect(sections.reduce((n, s) => n + s.count, 0)).toBe(4);
});

test("books are split into shelves of the given size", () => {
  const books = Array.from({ length: 7 }, (_, i) => item(`b${i}`, "READ", `2026-01-0${i + 1}T00:00:00.000Z`));
  const [section] = bookcaseSections(books, 3);
  expect(section.rows.map((r) => r.length)).toEqual([3, 3, 1]);
});

test("shelf capacity, pages and stable seeds", () => {
  expect(booksPerShelf(340)).toBe(5);
  expect(booksPerShelf(100)).toBe(3);
  expect(pagesRead([item("a", "READ", null, 300), item("b", "WANT", null, 500)])).toBe(300);
  expect(bookSeed("x")).toBe(bookSeed("x"));
  expect(bookSeed("x")).toBeGreaterThanOrEqual(0);
  expect(bookSeed("x")).toBeLessThan(1);
});

import { createShakeDetector, customOrder, hasCustomOrder, moveBefore, packShelves, spineSize } from "../src/features/bookcase/layout";
import { shareText } from "../src/features/books/shareBook";

const placed = (id: string, pos: number | null, finishedAt: string | null = null): ShelfItem => {
  const i = item(id, "READ", finishedAt);
  return { ...i, entry: { ...i.entry, shelfPosition: pos } };
};

test("custom order: placed books first by position, the rest newest first", () => {
  const items = [placed("a", null, "2025-01-01T00:00:00.000Z"), placed("b", 1), placed("c", 0), placed("d", null, "2026-01-01T00:00:00.000Z"), item("e", "READING", null)];
  expect(hasCustomOrder(items)).toBe(true);
  expect(customOrder(items).map((i) => i.book.id)).toEqual(["c", "b", "d", "a"]);
  expect(hasCustomOrder([placed("a", null)])).toBe(false);
});

test("moving a book before another, or to the end", () => {
  expect(moveBefore(["a", "b", "c", "d"], "d", "b")).toEqual(["a", "d", "b", "c"]);
  expect(moveBefore(["a", "b", "c"], "a", null)).toEqual(["b", "c", "a"]);
  expect(moveBefore(["a", "b", "c"], "a", "a")).toEqual(["a", "b", "c"]);
  expect(moveBefore(["a", "b"], "a", "zzz")).toEqual(["a", "b"]);
});

test("spines are packed onto shelves by width and thicker for long books", () => {
  const books = Array.from({ length: 12 }, (_, i) => item(`b${i}`, "READ", null, 400));
  const w = spineSize(books[0]).width;
  expect(spineSize(item("long", "READ", null, 1400)).width).toBeGreaterThan(spineSize(item("short", "READ", null, 120)).width);
  const rows = packShelves(books, w * 5 + 3 * 4, 3);
  expect(rows.map((r) => r.length)).toEqual([5, 5, 2]);
  expect(packShelves([], 300, 3)).toEqual([]);
});

test("shake needs several hard jolts in a short window, then cools down", () => {
  const onShake = jest.fn();
  const detect = createShakeDetector(onShake);
  const jolt = { x: 2.2, y: 0.4, z: 0.3 };
  detect({ x: 0, y: 0, z: 1 }, 0); // телефон лежит
  detect(jolt, 100);
  detect(jolt, 1500); // слишком редко
  expect(onShake).not.toHaveBeenCalled();
  detect(jolt, 1700);
  detect(jolt, 1900);
  expect(onShake).toHaveBeenCalledTimes(1);
  detect(jolt, 2000);
  detect(jolt, 2100);
  detect(jolt, 2200); // пауза после срабатывания
  expect(onShake).toHaveBeenCalledTimes(1);
});

test("share text says what I'm reading and never includes the private note", () => {
  const b = item("x", "READING", null, 824);
  const reading = { ...b.entry, currentPage: 312, note: "секрет" };
  expect(shareText({ ...b.book, title: "Братья Карамазовы", author: "Фёдор Достоевский" }, reading)).toBe("Читаю «Братья Карамазовы» — Фёдор Достоевский, стр. 312 из 824");
  const done = { ...b.entry, status: "READ" as const, rating: 9, note: "секрет" };
  expect(shareText(b.book, done)).toBe("Прочитано: «x» — A. Моя оценка: 9/10");
  expect(shareText(b.book, done)).not.toContain("секрет");
});
