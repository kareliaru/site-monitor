const KEY_MAP = {
  "First Contentful Paint": "FCP",
  "Largest Contentful Paint": "LCP",
  "Total Blocking Time": "TBT",
  "Cumulative Layout Shift": "CLS",
  "Speed Index": "SI",

  "Largest Contentful Paint (LCP)": "LCP",
  "Interaction to Next Paint (INP)": "INP",
  "Cumulative Layout Shift (CLS)": "CLS",
  "First Contentful Paint (FCP)": "FCP",
  "Time to First Byte (TTFB)": "TTFB",
};

const DISPLAY_NAMES = {
  performance: "Производительность",
  accessibility: "Доступность (для лиц с ограниченными возможностями)",
  bestPractices: "Рекомендации",
  seo: "SEO",

  FCP: "Первая отрисовка контента (FCP) (сек)",
  LCP: "Отрисовка крупнейшего элемента (LCP) (сек)",
  TBT: "Общее время блокировки (TBT) (мс)",
  CLS: "Совокупное смещение макета (CLS)",
  SI: "Индекс скорости загрузки (SI) (сек)",

  INP: "Время до следующей отрисовки (INP) (мс)",
  TTFB: "Время до первого байта (TTFB) (сек)",

  prevRunDate: "Дата предыдущего теста",
  currentRunDate: "Дата актуального теста",
};

module.exports = {
  KEY_MAP,
  DISPLAY_NAMES,
};
