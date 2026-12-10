import { Platform, useColorScheme, type TextStyle, type ViewStyle } from "react-native";

// Дизайн-система «Полки»: бумага и чернила.
// Тёплый бумажный фон, тёмно-коричневый «чернильный» текст, терракотовый акцент цвета книжного переплёта,
// заголовки антиквой Literata (шрифт для чтения книг, с кириллицей), текст интерфейса — системным шрифтом.
// Экраны берут цвета только из useTheme(), размеры шрифтов — из type, отступы — из spacing.

export type Theme = {
  dark: boolean;
  /** Акцент: кнопки, ссылки, активная вкладка. */
  accent: string;
  /** Текст и иконки на заливке акцентом. */
  onAccent: string;
  /** Мягкая подложка акцента: вторичные кнопки, выбранные чипы. */
  accentSoft: string;
  background: string;
  groupedBackground: string;
  card: string;
  /** Приглушённая поверхность внутри карточки: поля ввода, сегменты. */
  surfaceMuted: string;
  text: string;
  secondaryText: string;
  separator: string;
  placeholder: string;
  danger: string;
  star: string;
  warningBackground: string;
  success: string;
  /** Тень карточек (на тёмной теме вместо тени — тонкая рамка). */
  shadow: string;
  /** Виртуальная полка: стенка шкафа, доска и её нижняя кромка. */
  woodBack: string;
  wood: string;
  woodEdge: string;
  /** Цвета «тканевых» обложек для книг без картинки. */
  covers: readonly string[];
};

const covers = ["#7C2D35", "#2E5A54", "#3B3F5C", "#6A4C6E", "#4E7A63", "#8A5A3B", "#24475A", "#6B4A2E", "#5B6B3A", "#8C3B2E"] as const;

const light: Theme = {
  dark: false,
  accent: "#B4532A",
  onAccent: "#FFF8F0",
  accentSoft: "#F6E5D8",
  background: "#FBF7F0",
  groupedBackground: "#F5EFE5",
  card: "#FFFDF9",
  surfaceMuted: "#F1E9DC",
  text: "#2A211A",
  secondaryText: "#7A6A5A",
  separator: "#E8DECF",
  placeholder: "#ECE3D5",
  danger: "#B42318",
  star: "#C98A12",
  warningBackground: "#F6E3C3",
  success: "#3F7D4E",
  shadow: "#5A3E26",
  woodBack: "#EFE3D1",
  wood: "#B07A4A",
  woodEdge: "#7F532D",
  covers,
};

const dark: Theme = {
  dark: true,
  accent: "#E38B5E",
  onAccent: "#1A120C",
  accentSoft: "#3A2619",
  background: "#15110D",
  groupedBackground: "#15110D",
  card: "#211B15",
  surfaceMuted: "#2B231C",
  text: "#F3EADC",
  secondaryText: "#B4A592",
  separator: "#3A3027",
  placeholder: "#2D251E",
  danger: "#F07B6B",
  star: "#E3A93A",
  warningBackground: "#4A3416",
  success: "#7FC08E",
  shadow: "#000000",
  woodBack: "#1E1712",
  wood: "#6B4728",
  woodEdge: "#3E2915",
  covers,
};

export function useTheme(): Theme {
  return useColorScheme() === "dark" ? dark : light;
}

/** Шрифты Literata загружаются в корневом _layout (useFonts). */
export const fonts = {
  serif: "Literata_600SemiBold",
  serifBold: "Literata_700Bold",
  serifRegular: "Literata_400Regular",
  serifItalic: "Literata_400Regular_Italic",
} as const;

/** Шкала текста. Заголовки — антиква, остальное — системный шрифт. */
export const type = {
  display: { fontFamily: fonts.serifBold, fontSize: 32, lineHeight: 38, letterSpacing: -0.4 },
  title: { fontFamily: fonts.serifBold, fontSize: 24, lineHeight: 30, letterSpacing: -0.2 },
  headline: { fontFamily: fonts.serif, fontSize: 17, lineHeight: 22 },
  bookTitle: { fontFamily: fonts.serif, fontSize: 16, lineHeight: 21 },
  quote: { fontFamily: fonts.serifItalic, fontSize: 17, lineHeight: 25 },
  body: { fontSize: 16, lineHeight: 22 },
  callout: { fontSize: 15, lineHeight: 20 },
  footnote: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16 },
  overline: { fontSize: 11.5, lineHeight: 14, letterSpacing: 1.1, fontWeight: "600", textTransform: "uppercase" },
} satisfies Record<string, TextStyle>;

export const spacing = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 };

export const radius = { s: 8, m: 12, l: 16, xl: 22, pill: 999 };

/** Мягкая тень карточки; на тёмной теме — рамка вместо тени. */
export function elevation(theme: Theme, level: 1 | 2 = 1): ViewStyle {
  if (theme.dark) return { borderWidth: 1, borderColor: theme.separator };
  const base: ViewStyle = {
    shadowColor: theme.shadow,
    shadowOpacity: level === 1 ? 0.07 : 0.12,
    shadowRadius: level === 1 ? 10 : 18,
    shadowOffset: { width: 0, height: level === 1 ? 3 : 8 },
  };
  return Platform.OS === "android" ? { ...base, elevation: level === 1 ? 1 : 4 } : base;
}

/** Стабильный цвет обложки по строке (id или названию книги). */
export function coverColor(theme: Theme, key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) >>> 0;
  return theme.covers[h % theme.covers.length];
}
