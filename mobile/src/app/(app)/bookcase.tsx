import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import { Accelerometer } from "expo-sensors";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  LayoutAnimation,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  UIManager,
  View,
  useWindowDimensions,
} from "react-native";
import { formatDay } from "../../api/dates";
import type { ShelfItem } from "../../api/models";
import { useAPI } from "../../auth/AuthContext";
import { BookCover } from "../../components/BookCover";
import { coverColor, elevation, fonts, radius, type, useTheme, type Theme } from "../../components/theme";
import { Button, Empty, ErrorView, Loading, Segmented } from "../../components/ui";
import {
  bookcaseSections,
  bookSeed,
  createShakeDetector,
  customOrder,
  hasCustomOrder,
  moveBefore,
  packShelves,
  pagesRead,
  spineSize,
} from "../../features/bookcase/layout";
import { NoteEditor } from "../../features/books/NoteEditor";
import { shareBook } from "../../features/books/shareBook";
import { useReloadOnFocus } from "../../features/books/useReloadOnFocus";
import { L, plural } from "../../i18n";
import { attempt } from "../../lib/alerts";
import { routes } from "../../lib/routes";
import { useLoad } from "../../lib/useLoad";

const SIDE = 16;
const GAP = 3;
const ROW_HEIGHT = 142;
const FLOOR_HEIGHT = 190;

type Arrangement = "years" | "custom";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) UIManager.setLayoutAnimationEnabledExperimental(true);

/**
 * Виртуальная полка: прочитанные книги стоят корешками. Нажатие выдвигает книгу и показывает обложку.
 * Если потрясти телефон (или нажать «Уронить»), книги падают на пол — их поднимают по одной и расставляют заново.
 * В режиме «Переставить» книгу можно перенести на другое место. Своя расстановка хранится на сервере.
 */
export default function BookcaseScreen() {
  const api = useAPI();
  const theme = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const state = useLoad(() => api.shelf("READ"), [api]);
  const [refreshing, setRefreshing] = useState(false);
  const [arrangement, setArrangement] = useState<Arrangement | null>(null);
  /** Своя расстановка, пока её меняют (id книг слева направо); null — берём с сервера. */
  const [order, setOrder] = useState<string[] | null>(null);
  /** Книги упали: id поднятых и поставленных обратно, по порядку. null — книги стоят. */
  const [picked, setPicked] = useState<string[] | null>(null);
  const [rearranging, setRearranging] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [opened, setOpened] = useState<ShelfItem | null>(null);
  const fall = useRef(new Animated.Value(1)).current;
  const busy = picked !== null || rearranging;
  useReloadOnFocus(useCallback(async () => (busy ? undefined : state.reload()), [busy, state.reload]));

  const items = useMemo(() => (state.data?.items ?? []).filter((i) => i.entry.status === "READ"), [state.data]);
  const byId = useMemo(() => new Map(items.map((i) => [i.book.id, i])), [items]);
  const mode: Arrangement = arrangement ?? (hasCustomOrder(items) ? "custom" : "years");
  const rowWidth = width - SIDE * 2 - 20;

  /** Книги в своей расстановке. */
  const ordered = useMemo(() => {
    if (!order) return customOrder(items);
    const known = order.map((id) => byId.get(id)).filter((i): i is ShelfItem => !!i);
    const rest = customOrder(items).filter((i) => !order.includes(i.book.id));
    return [...known, ...rest];
  }, [order, items, byId]);

  const total = items.length;
  const pages = useMemo(() => pagesRead(items), [items]);

  async function refresh() {
    setRefreshing(true);
    await state.reload();
    setRefreshing(false);
  }

  const saveOrder = useCallback(
    async (ids: string[]) => {
      setOrder(ids);
      await attempt(
        () => api.setShelfOrder(ids),
        () => undefined,
      );
    },
    [api],
  );

  // Падение

  const drop = useCallback(() => {
    if (picked !== null || items.length === 0) return;
    setRearranging(false);
    setSelected(null);
    setOpened(null);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    fall.setValue(0);
    setPicked([]);
    Animated.timing(fall, { toValue: 1, duration: 900, easing: Easing.bounce, useNativeDriver: true }).start();
  }, [picked, items.length, fall]);

  function pickUp(id: string) {
    if (picked === null) return;
    void Haptics.selectionAsync().catch(() => undefined);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const next = [...picked, id];
    if (next.length >= items.length) finishPickUp(next);
    else setPicked(next);
  }

  function finishPickUp(ids: string[]) {
    setPicked(null);
    setArrangement("custom");
    void saveOrder(ids);
  }

  function pickUpAll() {
    if (picked === null) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    // Остальные встают в прежнем порядке после уже поднятых.
    const rest = ordered.map((i) => i.book.id).filter((id) => !picked.includes(id));
    finishPickUp([...picked, ...rest]);
  }

  // Тряска телефона роняет книги (только пока открыт этот экран).
  const dropRef = useRef(drop);
  dropRef.current = drop;
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === "web") return;
      let subscription: { remove: () => void } | null = null;
      let cancelled = false;
      const detect = createShakeDetector(() => dropRef.current());
      Accelerometer.isAvailableAsync()
        .then((available) => {
          if (!available || cancelled) return;
          Accelerometer.setUpdateInterval(100);
          subscription = Accelerometer.addListener((a) => detect(a));
        })
        .catch(() => undefined);
      return () => {
        cancelled = true;
        subscription?.remove();
      };
    }, []),
  );

  // Перестановка

  function tapWhileRearranging(id: string) {
    void Haptics.selectionAsync().catch(() => undefined);
    if (selected === null) return setSelected(id);
    if (selected === id) return setSelected(null);
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const next = moveBefore(
      ordered.map((i) => i.book.id),
      selected,
      id,
    );
    setSelected(null);
    void saveOrder(next);
  }

  function moveToEnd() {
    if (selected === null) return;
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const next = moveBefore(
      ordered.map((i) => i.book.id),
      selected,
      null,
    );
    setSelected(null);
    void saveOrder(next);
  }

  function startRearranging() {
    setArrangement("custom");
    setRearranging(true);
    setSelected(null);
  }

  async function resetOrder() {
    setRearranging(false);
    setSelected(null);
    setArrangement("years");
    setOrder(null);
    await attempt(
      async () => {
        await api.setShelfOrder([]);
        await state.reload();
      },
      () => undefined,
    );
  }

  function onSpinePress(item: ShelfItem) {
    if (rearranging) tapWhileRearranging(item.book.id);
    else setOpened(item);
  }

  const title = <Stack.Screen options={{ title: L("Моя книжная полка") }} />;
  if (state.data === undefined) {
    return (
      <>
        {title}
        {state.error ? <ErrorView message={state.error} onRetry={() => void state.reload()} /> : <Loading />}
      </>
    );
  }

  const fallen = picked !== null;
  const onFloor = fallen ? ordered.filter((i) => !picked.includes(i.book.id)) : [];
  const standing = fallen ? picked.map((id) => byId.get(id)).filter((i): i is ShelfItem => !!i) : ordered;
  const customRows = packShelves(standing, rowWidth, GAP);
  // Пока книги на полу, пустые полки остаются на месте — их столько же, сколько было.
  const shelfCount = Math.max(customRows.length, fallen ? packShelves(ordered, rowWidth, GAP).length : 1);

  return (
    <>
      {title}
      <ScrollView
        testID="bookcase"
        style={{ flex: 1, backgroundColor: theme.groupedBackground }}
        contentContainerStyle={{ paddingVertical: 16, gap: 18 }}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={busy ? undefined : <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={theme.accent} />}
      >
        {total === 0 ? (
          <Empty icon="library-outline" title={L("Полка пока пустая")} message={L("Отметьте книгу «Прочитал» — она встанет сюда.")}>
            <Button title={L("Найти книгу")} icon="search-outline" onPress={() => router.navigate("/search")} />
          </Empty>
        ) : (
          <>
            <Text style={[styles.summary, { color: theme.secondaryText }]} accessibilityRole="header">
              {total} {plural(total, "книга", "книги", "книг")}
              {pages > 0 ? ` · ${pages.toLocaleString()} ${plural(pages, "страница", "страницы", "страниц")}` : ""}
            </Text>

            {fallen ? (
              <View style={styles.toolbar}>
                <Text style={[type.callout, { color: theme.text, flex: 1 }]} testID="bookcase-fallen-hint">
                  {L("Книги упали! Нажимайте на них по одной — они встанут на полку в этом порядке.")}
                </Text>
                <Button title={L("Поднять все")} onPress={pickUpAll} testID="bookcase-pick-all" style={styles.smallButton} />
              </View>
            ) : rearranging ? (
              <View style={styles.toolbar}>
                <Text style={[type.callout, { color: theme.text, flex: 1 }]}>
                  {selected ? L("Теперь нажмите на книгу, перед которой её поставить.") : L("Нажмите на книгу, которую хотите переставить.")}
                </Text>
                {selected && <Button title={L("В конец")} onPress={moveToEnd} style={styles.smallButton} />}
                <Button kind="prominent" title={L("Готово")} onPress={() => (setRearranging(false), setSelected(null))} testID="bookcase-done" style={styles.smallButton} />
              </View>
            ) : (
              <>
                <View style={{ paddingHorizontal: SIDE }}>
                  <Segmented<Arrangement>
                    options={[
                      { value: "years", label: L("По годам") },
                      { value: "custom", label: L("Моя расстановка") },
                    ]}
                    value={mode}
                    onChange={setArrangement}
                  />
                </View>
                <View style={styles.toolbar}>
                  <Button title={L("Переставить")} icon="swap-horizontal-outline" onPress={startRearranging} testID="bookcase-rearrange" style={styles.smallButton} />
                  <Button title={L("Уронить")} icon="arrow-down-outline" onPress={drop} testID="bookcase-drop" style={styles.smallButton} />
                  {hasCustomOrder(items) || order ? <Button kind="plain" title={L("Сбросить")} onPress={() => void resetOrder()} /> : null}
                </View>
              </>
            )}

            {mode === "years" && !fallen && !rearranging ? (
              bookcaseSections(items, 1000).map((section) => (
                <View key={String(section.year)} style={{ gap: 8 }}>
                  <Text style={[styles.year, { color: theme.text }]} accessibilityRole="header">
                    {section.year ?? L("Без даты")}
                    <Text style={{ color: theme.secondaryText, fontFamily: fonts.serifRegular, fontSize: 17 }}>
                      {"  "}
                      {section.count} {plural(section.count, "книга", "книги", "книг")}
                    </Text>
                  </Text>
                  <Case theme={theme} rows={packShelves(section.rows.flat(), rowWidth, GAP)} onPress={onSpinePress} selected={null} />
                </View>
              ))
            ) : (
              <View>
                <Case theme={theme} rows={customRows} minRows={shelfCount} onPress={fallen ? undefined : onSpinePress} selected={selected} />
                {fallen && (
                  <View style={[styles.floor, { backgroundColor: theme.surfaceMuted, borderColor: theme.separator }]} testID="bookcase-floor">
                    {onFloor.map((item) => (
                      <FallenBook key={item.book.id} item={item} theme={theme} fall={fall} areaWidth={width - SIDE * 2} dropHeight={shelfCount * ROW_HEIGHT} onPress={() => pickUp(item.book.id)} />
                    ))}
                  </View>
                )}
              </View>
            )}

            {!fallen && !rearranging && Platform.OS !== "web" && (
              <Text style={[type.footnote, styles.hint, { color: theme.secondaryText }]}>{L("Потрясите телефон — и книги посыплются с полки.")}</Text>
            )}
          </>
        )}
      </ScrollView>

      <PulledOutBook item={opened} theme={theme} onClose={() => setOpened(null)} onOpenBook={(id) => (setOpened(null), router.push(routes.book(id)))} onNoteSaved={(id, note) => state.setData((cur) => (cur ? { ...cur, items: cur.items.map((i) => (i.book.id === id ? { ...i, entry: { ...i.entry, note } } : i)) } : cur))} />
    </>
  );
}

/** Шкаф: полки с корешками. */
function Case({ theme, rows, minRows = 1, onPress, selected }: { theme: Theme; rows: ShelfItem[][]; minRows?: number; onPress?: (item: ShelfItem) => void; selected: string | null }) {
  const all = [...rows, ...Array.from({ length: Math.max(0, minRows - rows.length) }, () => [] as ShelfItem[])];
  return (
    <View style={[styles.case, { backgroundColor: theme.woodBack, borderColor: theme.woodEdge }]}>
      {all.map((row, i) => (
        <View key={i}>
          <View style={[styles.books, { gap: GAP, height: ROW_HEIGHT }]}>
            {row.map((item) => (
              <SpineBook key={item.book.id} item={item} theme={theme} lifted={selected === item.book.id} onPress={onPress ? () => onPress(item) : undefined} />
            ))}
          </View>
          <View style={[styles.plank, { backgroundColor: theme.wood, borderBottomColor: theme.woodEdge }]} />
        </View>
      ))}
    </View>
  );
}

/** Корешок: цвет переплёта, золотые полоски, название вдоль корешка. */
function Spine({ item, theme }: { item: ShelfItem; theme: Theme }) {
  const { width, height } = spineSize(item);
  const rating = item.entry.rating;
  const starred = rating != null && rating >= 9;
  return (
    <View style={[styles.spine, { width, height, backgroundColor: coverColor(theme, item.book.title) }]}>
      <View style={[styles.band, { top: 9 }]} />
      <View style={[styles.band, { bottom: 9 }]} />
      {starred && <Ionicons name="star" size={Math.min(11, width - 12)} color={theme.star} style={styles.spineStar} />}
      {/* Название идёт вдоль корешка; под звездой оставляем место. */}
      <View style={{ width: height - (starred ? 66 : 40), height: width, marginTop: starred ? 16 : 0, alignItems: "center", justifyContent: "center", transform: [{ rotate: "-90deg" }] }}>
        <Text style={[styles.spineTitle, { fontSize: width >= 30 ? 11 : 10 }]} numberOfLines={width >= 34 ? 2 : 1}>
          {item.book.title}
        </Text>
      </View>
      <View style={styles.spineShade} pointerEvents="none" />
    </View>
  );
}

function SpineBook({ item, theme, lifted, onPress }: { item: ShelfItem; theme: Theme; lifted: boolean; onPress?: () => void }) {
  const rating = item.entry.rating;
  const label = [item.book.title, item.book.author, rating != null ? `${rating}/10` : null].filter(Boolean).join(", ");
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      testID={`spine-${item.book.id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: lifted }}
      style={({ pressed }) => [(pressed || lifted) && { transform: [{ translateY: lifted ? -12 : -5 }] }, lifted && elevation(theme, 2)]}
    >
      <Spine item={item} theme={theme} />
    </Pressable>
  );
}

/** Упавшая книга: лежит на полу под случайным углом; нажатие поднимает её на полку. */
function FallenBook({ item, theme, fall, areaWidth, dropHeight, onPress }: { item: ShelfItem; theme: Theme; fall: Animated.Value; areaWidth: number; dropHeight: number; onPress: () => void }) {
  const a = bookSeed(item.book.id + "x");
  const b = bookSeed(item.book.id + "y");
  const c = bookSeed(item.book.id + "r");
  const { width, height } = spineSize(item);
  // Книга лежит на боку: длинная сторона горизонтально, с небольшим случайным наклоном.
  const angle = (c < 0.5 ? -90 : 90) + (c - 0.5) * 50;
  const left = 8 + a * Math.max(0, areaWidth - height - 16) + (height - width) / 2;
  const top = 14 + b * (FLOOR_HEIGHT - 70) - (height - width) / 2;
  const translateY = fall.interpolate({ inputRange: [0, 1], outputRange: [-(dropHeight * (0.5 + b * 0.5)) - top, 0] });
  const rotate = fall.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${angle}deg`] });
  return (
    <Animated.View style={{ position: "absolute", left, top, transform: [{ translateY }, { rotate }] }}>
      <Pressable onPress={onPress} hitSlop={6} testID={`fallen-${item.book.id}`} accessibilityRole="button" accessibilityLabel={L("Поднять книгу «%@»", item.book.title)}>
        <Spine item={item} theme={theme} />
      </Pressable>
    </Animated.View>
  );
}

/** Книга, выдвинутая с полки: обложка, оценка, заметка, «Поделиться» и переход на страницу книги. */
function PulledOutBook({ item, theme, onClose, onOpenBook, onNoteSaved }: { item: ShelfItem | null; theme: Theme; onClose: () => void; onOpenBook: (id: string) => void; onNoteSaved: (id: string, note: string | null) => void }) {
  const scale = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    if (!item) return;
    scale.setValue(0.6);
    Animated.spring(scale, { toValue: 1, friction: 7, tension: 80, useNativeDriver: true }).start();
  }, [item, scale]);
  return (
    <Modal visible={!!item} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={L("Закрыть")} testID="pulled-backdrop">
          {item && (
            <Pressable onPress={() => undefined} style={[styles.sheet, elevation(theme, 2), { backgroundColor: theme.card }]} testID="pulled-book" accessibilityViewIsModal>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ alignItems: "center", gap: 14, padding: 20 }}>
                <Animated.View style={[{ transform: [{ scale }] }, elevation(theme, 2)]}>
                  <BookCover url={item.book.coverUrl} title={item.book.title} author={item.book.author} width={150} />
                </Animated.View>
                <View style={{ alignItems: "center", gap: 4 }}>
                  <Text style={[type.title, { color: theme.text, textAlign: "center" }]}>{item.book.title}</Text>
                  <Text style={[type.callout, { color: theme.secondaryText, textAlign: "center" }]}>{item.book.author}</Text>
                  <View style={styles.meta}>
                    {item.entry.rating != null && (
                      <View style={styles.metaItem}>
                        <Ionicons name="star" size={14} color={theme.star} />
                        <Text style={[type.footnote, { color: theme.star, fontWeight: "600" }]}>{item.entry.rating}/10</Text>
                      </View>
                    )}
                    {item.entry.finishedAt && <Text style={[type.footnote, { color: theme.secondaryText }]}>{L("Закончил %@", formatDay(item.entry.finishedAt))}</Text>}
                  </View>
                </View>
                <View style={[styles.noteBox, { borderColor: theme.separator }]}>
                  <NoteEditor bookId={item.book.id} note={item.entry.note} onSaved={(note) => onNoteSaved(item.book.id, note)} />
                </View>
                <View style={styles.sheetActions}>
                  <Button title={L("Поделиться")} icon="share-outline" onPress={() => shareBook(item.book, item.entry)} testID="pulled-share" style={{ flex: 1 }} />
                  <Button kind="prominent" title={L("Открыть")} icon="book-outline" onPress={() => onOpenBook(item.book.id)} testID="pulled-open" style={{ flex: 1 }} />
                </View>
              </ScrollView>
            </Pressable>
          )}
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  summary: { fontSize: 15, paddingHorizontal: SIDE + 4 },
  year: { fontSize: 22, fontFamily: fonts.serifBold, paddingHorizontal: SIDE + 4 },
  toolbar: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: SIDE, flexWrap: "wrap" },
  smallButton: { minHeight: 40, paddingHorizontal: 14 },
  hint: { textAlign: "center", paddingHorizontal: SIDE },
  case: { marginHorizontal: SIDE, borderRadius: 6, borderWidth: 2, paddingHorizontal: 8, paddingTop: 10 },
  books: { flexDirection: "row", alignItems: "flex-end", paddingHorizontal: 2 },
  plank: { height: 10, borderBottomWidth: 4, borderRadius: 2, marginBottom: 12, marginHorizontal: -8 },
  floor: { marginHorizontal: SIDE, height: FLOOR_HEIGHT, borderWidth: 1, borderTopWidth: 0, borderBottomLeftRadius: radius.m, borderBottomRightRadius: radius.m },
  spine: {
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 2,
    shadowOffset: { width: 1, height: 1 },
    elevation: 2,
  },
  band: { position: "absolute", left: 0, right: 0, height: 3, borderTopWidth: 1, borderBottomWidth: 1, borderColor: "rgba(255,225,170,0.55)" },
  spineStar: { position: "absolute", top: 15 },
  spineTitle: { color: "#FBF1E1", fontFamily: fonts.serif, textAlign: "center", lineHeight: 13 },
  spineShade: { position: "absolute", top: 0, bottom: 0, left: 0, right: 0, borderLeftWidth: 2, borderLeftColor: "rgba(255,255,255,0.14)", borderRightWidth: 2, borderRightColor: "rgba(0,0,0,0.16)" },
  backdrop: { flex: 1, backgroundColor: "rgba(20,12,6,0.55)", alignItems: "center", justifyContent: "center", padding: 24 },
  sheet: { width: "100%", maxWidth: 380, maxHeight: "90%", borderRadius: radius.xl, overflow: "hidden" },
  meta: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  noteBox: { alignSelf: "stretch", borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 14 },
  sheetActions: { flexDirection: "row", gap: 10, alignSelf: "stretch" },
});
