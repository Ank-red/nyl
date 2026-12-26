/**
 * 歴代年賀状アーカイブ定義と年別カードメタデータ取得ヘルパー（欠番年を許容）
 */

import type { CardArchiveEntry } from "./types.ts";

/**
 * 歴代年賀状アーカイブ（2018〜2027 年・欠番年を許容）
 *
 * 例として 2021 年を欠番としており、UI 側で欠番年があっても滑らかに切替・表示できる。
 */
export const CARD_ARCHIVE: readonly [CardArchiveEntry, ...CardArchiveEntry[]] =
  [
    {
      year: 2027,
      title: "2027 丁未 — 新春の灯り",
      zodiac: "未（ひつじ）",
      themeColor: "#b91c1c",
      imageUrl: "/cards/2027.svg",
      downloadUrl: "/cards/2027.svg",
      licenseLabel: "CC BY-NC-ND 4.0 / ANKRED",
      description:
        "2027 年（丁未）の新しい門出を祝うデジタル年賀状アートワーク。",
    },
    {
      year: 2026,
      title: "2026 丙午 — 暁の疾走",
      zodiac: "午（うま）",
      themeColor: "#c2410c",
      imageUrl: "/cards/2026.svg",
      downloadUrl: "/cards/2026.svg",
      licenseLabel: "CC BY-NC-ND 4.0 / ANKRED",
      description: "2026 年（丙午）の初日の出と朱の紋様。",
    },
    {
      year: 2025,
      title: "2025 乙巳 — 静寂の結び",
      zodiac: "巳（へび）",
      themeColor: "#047857",
      imageUrl: "/cards/2025.svg",
      downloadUrl: "/cards/2025.svg",
      licenseLabel: "CC BY-NC-ND 4.0 / ANKRED",
      description: "2025 年（乙巳）の松緑と金水引。",
    },
    {
      year: 2024,
      title: "2024 甲辰 — 雲海の昇龍",
      zodiac: "辰（たつ）",
      themeColor: "#1d4ed8",
      imageUrl: "/cards/2024.svg",
      downloadUrl: "/cards/2024.svg",
      licenseLabel: "CC BY-NC-ND 4.0 / ANKRED",
      description: "2024 年（甲辰）の群青と雲紋。",
    },
    {
      year: 2023,
      title: "2023 癸卯 — 満月の跳躍",
      zodiac: "卯（うさぎ）",
      themeColor: "#7e22ce",
      imageUrl: "/cards/2023.svg",
      downloadUrl: "/cards/2023.svg",
      licenseLabel: "CC BY-NC-ND 4.0 / ANKRED",
      description: "2023 年（癸卯）の紫紺と満月。",
    },
    {
      year: 2022,
      title: "2022 壬寅 — 竹林の初風",
      zodiac: "寅（とら）",
      themeColor: "#b45309",
      imageUrl: "/cards/2022.svg",
      downloadUrl: "/cards/2022.svg",
      licenseLabel: "CC BY-NC-ND 4.0 / ANKRED",
      description: "2022 年（壬寅）の山吹と竹林。",
    },
    // 2021 年は欠番（欠番許容仕様の検証・保持）
    {
      year: 2020,
      title: "2020 庚子 — 白銀の夜明け",
      zodiac: "子（ねずみ）",
      themeColor: "#334155",
      imageUrl: "/cards/2020.svg",
      downloadUrl: "/cards/2020.svg",
      licenseLabel: "CC BY-NC-ND 4.0 / ANKRED",
      description: "2020 年（庚子）の雪輪と白銀。",
    },
    {
      year: 2019,
      title: "2019 己亥 — 山里の初雪",
      zodiac: "亥（いのしし）",
      themeColor: "#9f1239",
      imageUrl: "/cards/2019.svg",
      downloadUrl: "/cards/2019.svg",
      licenseLabel: "CC BY-NC-ND 4.0 / ANKRED",
      description: "2019 年（己亥）の紅梅と初雪。",
    },
    {
      year: 2018,
      title: "2018 戊戌 — 黎明の印",
      zodiac: "戌（いぬ）",
      themeColor: "#115e59",
      imageUrl: "/cards/2018.svg",
      downloadUrl: "/cards/2018.svg",
      licenseLabel: "CC BY-NC-ND 4.0 / ANKRED",
      description: "2018 年（戊戌）の浅葱と初日。",
    },
  ];

/**
 * 指定年のカードメタデータを取得する（欠番時は最新年へフォールバック）
 */
export function getCardByYear(year: number): CardArchiveEntry {
  return CARD_ARCHIVE.find((c) => c.year === year) ?? CARD_ARCHIVE[0];
}
