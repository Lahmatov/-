import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { coverColor, fonts, useTheme } from "./theme";

/**
 * Обложка с дисковым кэшем (видна и без сети). Без картинки — «тканевый» переплёт:
 * цвет по названию, тонкая тиснёная рамка, название антиквой и автор.
 */
export function BookCover({ url, title, author, width = 48 }: { url: string | null | undefined; title: string; author?: string; width?: number }) {
  const theme = useTheme();
  const [failed, setFailed] = useState(false);
  const height = width * 1.5;
  const showImage = !!url && !failed;
  const small = width < 60;
  return (
    <View
      style={[styles.box, { width, height, borderRadius: Math.max(3, width / 16), backgroundColor: showImage ? theme.placeholder : coverColor(theme, title) }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {showImage ? (
        <Image source={{ uri: url! }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" onError={() => setFailed(true)} transition={150} />
      ) : (
        <>
          {/* корешок: тёмная полоска слева, как у переплёта */}
          <View style={[styles.spine, { width: Math.max(2, width / 14) }]} />
          <View style={[styles.frame, { margin: Math.max(3, width / 12), borderRadius: Math.max(2, width / 24) }]}>
            <Text style={[styles.title, { fontSize: Math.max(7, width / (small ? 6.5 : 8)), lineHeight: Math.max(9, width / (small ? 5.2 : 6.4)) }]} numberOfLines={small ? 4 : 5}>
              {title}
            </Text>
            {author && !small && (
              <Text style={[styles.author, { fontSize: Math.max(7, width / 12) }]} numberOfLines={2}>
                {author}
              </Text>
            )}
          </View>
        </>
      )}
      {/* блик и тень по краю — объём книги */}
      <View style={styles.sheen} pointerEvents="none" />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: "hidden" },
  spine: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.18)" },
  frame: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: "rgba(255,240,215,0.45)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    gap: 4,
  },
  title: { fontFamily: fonts.serif, color: "#FBF1E1", textAlign: "center" },
  author: { color: "rgba(251,241,225,0.75)", textAlign: "center", letterSpacing: 0.3 },
  sheen: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderLeftWidth: 1,
    borderLeftColor: "rgba(255,255,255,0.18)",
    borderRightWidth: 1,
    borderRightColor: "rgba(0,0,0,0.12)",
  },
});
