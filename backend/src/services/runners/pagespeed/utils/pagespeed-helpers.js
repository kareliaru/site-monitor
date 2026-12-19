function normalizeMetricValue(rawValue) {
  if (rawValue == null) return null;

  let value = String(rawValue)
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s*(сек\.?|sec|seconds?|s)\s*$/i, "")
    .replace(/\s*(мс|ms)\s*$/i, "")
    .trim();

  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) {
    value = value.replace(/,/g, "");
  } else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(value)) {
    value = value.replace(/\./g, "").replace(",", ".");
  } else if (value.includes(",") && !value.includes(".")) {
    value = value.replace(",", ".");
  }

  return value;
}

async function clickIfVisible(locator, timeout = 3000) {
  try {
    await locator.waitFor({ state: "visible", timeout });
    await locator.click({ timeout });
    return true;
  } catch {
    return false;
  }
}

async function readScoresFrom(reportRoot) {
  const header = reportRoot.locator(".lh-scores-header").first();

  const getValue = async (href) => {
    const text = await header
      .locator(`:scope > .lh-gauge__wrapper[href="${href}"] .lh-gauge__percentage`)
      .textContent();

    return text?.trim() ?? null;
  };

  return {
    performance: await getValue("#performance"),
    accessibility: await getValue("#accessibility"),
    bestPractices: await getValue("#best-practices"),
    seo: await getValue("#seo"),
  };
}

async function readMetricsFrom(reportRoot) {
  const container = reportRoot.locator(".lh-metrics-container").first();
  const items = container.locator(":scope > .lh-metric");
  const count = await items.count();

  if (count === 0) return null;

  const result = {};

  for (let index = 0; index < count; index += 1) {
    const item = items.nth(index);
    const title = (await item.locator(".lh-metric__title").textContent())?.trim();
    const rawValue = (await item.locator(".lh-metric__value").textContent())?.trim();

    if (title) {
      result[title] = normalizeMetricValue(rawValue);
    }
  }

  return result;
}

async function readExtraBlock(root) {
  const items = root.locator(":scope > .PZeSbe");
  const count = await items.count();

  if (count === 0) return null;

  const result = {};

  for (let index = 0; index < count; index += 1) {
    const item = items.nth(index);
    const key = (await item.locator("a.eNGozb").textContent())?.trim();
    const value = (await item.locator("span.Ykn2A").textContent())?.trim();

    if (key) {
      result[key] = normalizeMetricValue(value);
    }
  }

  return result;
}

function formatRunDate(date, timeZone = "Europe/Amsterdam") {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

module.exports = {
  normalizeMetricValue,
  clickIfVisible,
  readScoresFrom,
  readMetricsFrom,
  readExtraBlock,
  formatRunDate,
};