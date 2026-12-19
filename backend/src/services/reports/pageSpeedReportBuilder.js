const { KEY_MAP, DISPLAY_NAMES } = require("../runners/pagespeed/utils/labels");

function createReportHelpers({ getLabel }) {
  const round2 = (value) => {
    return Number.isFinite(value) ? Math.round(value * 100) / 100 : value;
  };

  const isMissing = (value) => {
    if (value == null) {
      return true;
    }

    return ["", "n/a", "н/д", "—", "–"].includes(
      String(value).trim().toLowerCase(),
    );
  };

  const formatValue = (value) => {
    if (isMissing(value)) {
      return "данные не получены";
    }

    const number = Number(value);

    return Number.isFinite(number) ? String(round2(number)) : String(value);
  };

  const trend = (prev, curr) => {
    if (isMissing(prev) || isMissing(curr)) {
      return "";
    }

    const previous = Number(prev);
    const current = Number(curr);

    if (!Number.isFinite(previous) || !Number.isFinite(current)) {
      return String(prev) === String(curr) ? "＝" : "↔︎";
    }

    if (current > previous) return "⬆️";
    if (current < previous) return "⬇️";

    return "➡️ Stable";
  };

  const line = (key, prev, curr) => {
    const name = getLabel(key);

    if (isMissing(curr)) {
      const previousText = isMissing(prev)
        ? ""
        : ` Предыдущее значение: ${formatValue(prev)}.`;

      return `- ${name}: данные не получены.${previousText}`;
    }

    if (isMissing(prev)) {
      return `- ${name}: ${formatValue(curr)} — нет предыдущих данных для сравнения.`;
    }

    let delta = "";

    const previous = Number(prev);
    const current = Number(curr);

    if (Number.isFinite(previous) && Number.isFinite(current)) {
      const difference = round2(current - previous);

      if (difference !== 0) {
        delta = ` (${difference > 0 ? "+" : ""}${difference})`;
      }
    }

    return (
      `- ${name}: ${formatValue(prev)} → ${formatValue(curr)} ` +
      `${trend(prev, curr)}${delta}`
    );
  };

  const renderBlock = (title, block) => {
    const keys = Object.keys(block || {});

    if (keys.length === 0) {
      return `### ${title}\nДанные не получены.\n`;
    }

    const lines = [`### ${title}`];

    for (const key of keys) {
      lines.push(line(key, block[key]?.prev, block[key]?.current));
    }

    return lines.join("\n") + "\n";
  };

  return {
    trend,
    round2,
    line,
    renderBlock,
  };
}

function getLabel(key) {
  const shortKey = KEY_MAP[key] || key;
  return DISPLAY_NAMES[shortKey] || shortKey;
}

function buildPageSpeedReport({ checkName, results }) {
  const { renderBlock } = createReportHelpers({ getLabel });

  const md = [`# ${checkName || "PageSpeed"} — сводка`, ""];

  for (const item of results) {
    const diff = item.diff;
    const current = item.current;

    md.push(`## ${item.url}`);
    md.push("");
    md.push(`**Дата предыдущего прогона:** ${diff.prevRunDate ?? "—"}`);
    md.push(`**Дата текущего прогона:** ${diff.currentRunDate ?? "—"}`);
    md.push(`Ссылка на отчёт: ${current.reportUrl ?? "—"}`);
    md.push(`CrUX история: ${current.historyUrl ?? "—"}`);
    md.push("");

    md.push("## Desktop");
    md.push(
      renderBlock(
        "Оценки (scores) Выше — лучше",
        diff.desktop?.scores,
      ).trimEnd(),
    );
    md.push(
      renderBlock(
        "Лаб. метрики (lab) Ниже — лучше",
        diff.desktop?.lab,
      ).trimEnd(),
    );
    md.push(
      renderBlock(
        "Полевые метрики (extra) Ниже — лучше",
        diff.desktop?.extra,
      ).trimEnd(),
    );

    md.push("");
    md.push("## Mobile");
    md.push(
      renderBlock(
        "Оценки (scores) Выше — лучше",
        diff.mobile?.scores,
      ).trimEnd(),
    );
    md.push(
      renderBlock(
        "Лаб. метрики (lab) Ниже — лучше",
        diff.mobile?.lab,
      ).trimEnd(),
    );
    md.push(
      renderBlock(
        "Полевые метрики (extra) Ниже — лучше",
        diff.mobile?.extra,
      ).trimEnd(),
    );

    md.push("");
    md.push("---");
    md.push("");
  }

  return md.join("\n");
}

module.exports = {
  createReportHelpers,
  buildPageSpeedReport,
};
