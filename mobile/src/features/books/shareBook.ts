import { Platform, Share } from "react-native";
import { seg } from "../../api/client";
import type { Book, ShelfEntry } from "../../api/models";
import { apiBaseURL } from "../../config";
import { L } from "../../i18n";

/** Текст для «Поделиться»: что читаю и где остановился, или что прочитано и с какой оценкой. Без личной заметки. */
export function shareText(book: Book, entry: ShelfEntry | null | undefined): string {
  const title = `«${book.title}» — ${book.author}`;
  if (!entry) return title;
  if (entry.status === "READING") {
    const total = entry.totalPages ?? book.pageCount;
    const where = entry.currentPage != null ? (total ? L("стр. %@ из %@", entry.currentPage, total) : L("стр. %@", entry.currentPage)) : null;
    return [L("Читаю %@", title), where].filter(Boolean).join(", ");
  }
  if (entry.status === "READ") {
    return [L("Прочитано: %@", title), entry.rating != null ? L("Моя оценка: %@/10", entry.rating) : null].filter(Boolean).join(". ");
  }
  if (entry.status === "WANT") return L("Хочу прочитать: %@", title);
  return title;
}

export function bookURL(bookId: string): string {
  return `${apiBaseURL().replace(/\/+$/, "")}/books/${seg(bookId)}`;
}

/** Системное «Поделиться» с текстом и ссылкой на страницу книги. */
export function shareBook(book: Book, entry: ShelfEntry | null | undefined): void {
  const message = shareText(book, entry);
  const url = bookURL(book.id);
  void Share.share(Platform.OS === "ios" ? { message, url, title: book.title } : { message: `${message}\n${url}`, title: book.title }).catch(() => undefined);
}
