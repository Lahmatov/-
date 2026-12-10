import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useAPI } from "../../auth/AuthContext";
import { radius, type, useTheme } from "../../components/theme";
import { Button } from "../../components/ui";
import { L } from "../../i18n";
import { attempt } from "../../lib/alerts";

/**
 * Личная заметка о книге: видна только владельцу. Нажатие открывает редактор на месте;
 * без сети изменение уходит в очередь, а заметка показывается сразу.
 */
export function NoteEditor({ bookId, note, onSaved }: { bookId: string; note: string | null | undefined; onSaved?: (note: string | null) => void }) {
  const api = useAPI();
  const theme = useTheme();
  const [value, setValue] = useState(note ?? null);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setValue(note ?? null), [note]);

  async function save() {
    const next = (draft ?? "").trim() || null;
    setBusy(true);
    const apply = () => {
      setValue(next);
      setDraft(null);
      onSaved?.(next);
    };
    let saved = false;
    await attempt(
      async () => {
        await api.setNote(next, bookId);
        saved = true;
      },
      () => {
        saved = true;
      },
    );
    setBusy(false);
    if (saved) apply();
  }

  if (draft !== null) {
    return (
      <View style={{ gap: 10 }}>
        <TextInput
          testID="note-input"
          value={draft}
          onChangeText={setDraft}
          multiline
          autoFocus
          maxLength={5000}
          placeholder={L("Мысли о книге, кому посоветовать, что перечитать…")}
          placeholderTextColor={theme.secondaryText}
          style={[type.body, styles.input, { color: theme.text, backgroundColor: theme.surfaceMuted }]}
        />
        <View style={styles.actions}>
          <Button kind="plain" title={L("Отмена")} onPress={() => setDraft(null)} />
          <Button kind="prominent" title={L("Сохранить")} onPress={() => void save()} busy={busy} testID="note-save" style={{ minHeight: 40 }} />
        </View>
      </View>
    );
  }
  return (
    <Pressable onPress={() => setDraft(value ?? "")} accessibilityRole="button" accessibilityLabel={value ? L("Заметка: %@", value) : L("Добавить заметку")} testID="note-open" style={styles.row}>
      <Ionicons name={value ? "document-text-outline" : "create-outline"} size={20} color={theme.accent} />
      <View style={{ flex: 1, gap: 2 }}>
        {value ? (
          <>
            <Text style={[type.body, { color: theme.text }]}>{value}</Text>
            <Text style={[type.caption, { color: theme.secondaryText }]}>{L("Заметка видна только вам")}</Text>
          </>
        ) : (
          <Text style={[type.body, { color: theme.accent }]}>{L("Добавить заметку")}</Text>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  input: { minHeight: 90, borderRadius: radius.m, padding: 12, textAlignVertical: "top" },
  actions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 16 },
});
