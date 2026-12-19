const fs = require("fs");
const path = require("path");
// const { chromium, expect } = require("@playwright/test");
const { chromium, expect, devices } = require("@playwright/test");

const { compareResult } = require("./utils/compare");
const { KEY_MAP, DISPLAY_NAMES } = require("./utils/labels");
const { createReportHelpers } = require("../../reports/pageSpeedReportBuilder");

const PAGE_SPEED_TIMEOUT = 300000;
const EXPECT_TIMEOUT = 180000;

function formatRunDate(date, timeZone = "Europe/Amsterdam") {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

function norm(s) {
  return s
    ?.replace(/\u00A0/g, " ")
    .replace(",", ".")
    .replace(/\s*(сек\.?|с|sec|s)\s*$/i, "")
    .replace(/\s*(мс|ms|m)\s*$/i, "")
    .replace(/^н\/д$/i, "–")
    .trim();
}


async function prevRunTest(page, url) {
  await page.goto("https://pagespeed.web.dev");

  await page.getByRole("button", { name: "Ok, Got it" }).click();

  await page.locator("#i2").fill(url);
  await page.getByRole("button", { name: "Analyze" }).click();

  const mobileTab = page.getByRole("tab", { name: "Mobile" });
  const desktopTab = page.getByRole("tab", { name: "Desktop" });

  await expect(mobileTab).toBeVisible({
    timeout: EXPECT_TIMEOUT,
  });

  await expect(desktopTab).toBeVisible({
    timeout: EXPECT_TIMEOUT,
  });

  await waitForTabData(page, mobileTab);
  await waitForTabData(page, desktopTab);
}

async function readScoresFrom(page) {
  const header = page.locator(".lh-scores-header:visible");

  const getScore = async (href) => {
    return (
      await header
        .locator(`a[href="${href}"] .lh-gauge__percentage`)
        .innerText()
    ).trim();
  };

  return {
    performance: await getScore("#performance"),
    accessibility: await getScore("#accessibility"),
    bestPractices: await getScore("#best-practices"),
    seo: await getScore("#seo"),
  };
}

async function readMetricsFrom(page) {
  const container = page.locator(".lh-metrics-container:visible");
  const items = container.locator(":scope > .lh-metric");
  const count = await items.count();

  if (count === 0) {
    throw new Error("В активной вкладке отсутствуют лабораторные метрики");
  }

  const result = {};

  for (let index = 0; index < count; index += 1) {
    const item = items.nth(index);

    const title = (await item.locator(".lh-metric__title").innerText()).trim();

    const value = (await item.locator(".lh-metric__value").innerText()).trim();

    result[title] = norm(value);
  }

  return result;
}

async function readExtraBlock(root) {
  const items = root.locator(":scope > .PZeSbe");
  const count = await items.count();
  const result = {};

  if (count === 0) {
    return null;
  }

  for (let i = 0; i < count; i++) {
    const item = items.nth(i);

    const key = (await item.locator("a.eNGozb").first().innerText())?.trim();

    const rawValue = (
      await item.locator(".QKDQJb .cOTkPe").first().innerText()
    )?.trim();

    result[key] = norm(rawValue);
  }

  return result;
}

async function waitForTabData(page, tab) {
  await tab.click();

  await expect(tab).toHaveAttribute("aria-selected", "true", {
    timeout: EXPECT_TIMEOUT,
  });

  const scoresHeader = page.locator(".lh-scores-header:visible");
  const metricsContainer = page.locator(".lh-metrics-container:visible");

  await expect(scoresHeader).toHaveCount(1, {
    timeout: EXPECT_TIMEOUT,
  });

  await expect(metricsContainer).toHaveCount(1, {
    timeout: EXPECT_TIMEOUT,
  });

  await expect(
    scoresHeader.locator('a[href="#performance"] .lh-gauge__percentage'),
  ).toHaveText(/\d+/, {
    timeout: EXPECT_TIMEOUT,
  });

  await expect(
    metricsContainer.locator(".lh-metric__value").first(),
  ).toHaveText(/\S+/, {
    timeout: EXPECT_TIMEOUT,
  });

  await page.waitForTimeout(2000);
}

function readPreviousSnapshot(previousResultFilePath) {
  if (!previousResultFilePath) {
    return null;
  }

  const absolutePreviousPath = path.join(process.cwd(), previousResultFilePath);

  if (!fs.existsSync(absolutePreviousPath)) {
    return null;
  }

  const parsed = JSON.parse(fs.readFileSync(absolutePreviousPath, "utf8"));

  if (parsed && parsed.results) {
    return parsed.results;
  }

  return parsed;
}

function getLabel(key) {
  const shortKey = KEY_MAP[key] || key;
  return DISPLAY_NAMES[shortKey] || shortKey;
}

function buildBackendPageSpeedReport({ checkName, items, errors = [] }) {
  const { renderBlock } = createReportHelpers({ getLabel });

  const md = [`# ${checkName || "PageSpeed"} — сводка`, ""];

  for (const item of items) {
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
        "Оценки (scores) Выше- лучше",
        diff.desktop?.scores,
      ).trimEnd(),
    );

    md.push(
      renderBlock(
        "Лаб. метрики (lab) Ниже- лучше",
        diff.desktop?.lab,
      ).trimEnd(),
    );

    md.push(
      renderBlock(
        "Полевые метрики (extra) Ниже- лучше",
        diff.desktop?.extra,
      ).trimEnd(),
    );

    md.push("");
    md.push("## Mobile");
    md.push(
      renderBlock("Оценки (scores) Выше- лучше", diff.mobile?.scores).trimEnd(),
    );

    md.push(
      renderBlock("Лаб. метрики (lab) Ниже- лучше", diff.mobile?.lab).trimEnd(),
    );

    md.push(
      renderBlock(
        "Полевые метрики (extra) Ниже- лучше",
        diff.mobile?.extra,
      ).trimEnd(),
    );

    md.push("");
    md.push("---");
    md.push("");
  }

  if (errors.length > 0) {
    md.push("## Ошибки выполнения", "");

    for (const item of errors) {
      const reason = String(item.error || "Причина не указана").replace(
        /\u001b\[[0-9;]*m/g,
        "",
      );

      md.push(`### ${item.url}`, "", "Статус: failed", "", "**Причина:**", "");

      // Цитирование сохраняет многострочную диагностику читаемой.
      md.push(...reason.split(/\r?\n/).map((line) => `> ${line}`), "");

      if (item.pageUrl) {
        md.push(`Страница в момент ошибки: ${item.pageUrl}`, "");
      }

      if (item.pageTitle) {
        md.push(`Заголовок страницы: ${item.pageTitle}`, "");
      }

      if (item.pageText) {
        md.push(
          "**Текст страницы в момент ошибки:**",
          "",
          ...item.pageText
            .slice(0, 2000)
            .split(/\r?\n/)
            .map((line) => `> ${line}`),
          "",
        );
      }

      md.push("---", "");
    }
  }

  return md.join("\n");
}

async function collectPageSpeedForUrl(page, url, timeZone) {
  await prevRunTest(page, url);

  await page.goto("https://pagespeed.web.dev");

  await page.locator("#i2").fill(url);
  await page.getByRole("button", { name: "Analyze" }).click();

  const date = new Date();

  const runDate = formatRunDate(date, timeZone);
  const runId = date.toISOString();

  const mobileTab = page.getByRole("tab", { name: "Mobile" });
  const desktopTab = page.getByRole("tab", { name: "Desktop" });

  await expect(mobileTab).toBeVisible({ timeout: EXPECT_TIMEOUT });
  await expect(desktopTab).toBeVisible({ timeout: EXPECT_TIMEOUT });


  const container = page.locator(".OyzgL");

  const mobileContainer = container.nth(0);
  const desktopContainer = container.nth(1);

  // Сначала переключаем вкладку, затем полностью считываем её данные.
  await waitForTabData(page, mobileTab);

  const mobileScores = await readScoresFrom(page);
  const mobileMetrics = await readMetricsFrom(page);
  const mobileMetricsExtra = await readExtraBlock(mobileContainer);

  await waitForTabData(page, desktopTab);

  const desktopScores = await readScoresFrom(page);
  const desktopMetrics = await readMetricsFrom(page);
  const desktopMetricsExtra = await readExtraBlock(desktopContainer);

  const cruxUrl = page.locator('a[href*="cruxvis.withgoogle.com"]').nth(2);
  let historyUrl = null;

  if (await cruxUrl.isVisible()) {
    historyUrl = await cruxUrl.getAttribute("href");
  }

  return {
    runId,
    runDate,
    url,
    reportUrl: page.url(),
    historyUrl,
    mobile: {
      scores: mobileScores,
      lab: mobileMetrics,
      extra: mobileMetricsExtra,
    },
    desktop: {
      scores: desktopScores,
      lab: desktopMetrics,
      extra: desktopMetricsExtra,
    },
  };
}

async function runPageSpeedCheck({ urls, config = {}, check }) {
  const timeZone = config.timeZone || process.env.TZ || "Europe/Amsterdam";

  const previousSnapshot = readPreviousSnapshot(
    check.previous_result_file_path,
  );

  const browser = await chromium.launch({
    headless: config.headless ?? true,
  });

  const current = {};
  const reportItems = [];
  const errors = [];

  try {
    for (const url of urls) {
      const context = await browser.newContext({
        ...devices["Desktop Chrome"],
      });
      const page = await context.newPage();

      page.setDefaultTimeout(PAGE_SPEED_TIMEOUT);
      page.setDefaultNavigationTimeout(PAGE_SPEED_TIMEOUT);

      try {
        const currentUrlResult = await collectPageSpeedForUrl(
          page,
          url,
          timeZone,
        );

        current[url] = currentUrlResult;

        const diff = compareResult(previousSnapshot, current, url);

        reportItems.push({
          url,
          current: currentUrlResult,
          diff,
        });
      } catch (urlError) {
        const pageTitle = await page.title().catch(() => "");

        const pageText = await page
          .locator("body")
          .innerText({ timeout: 5000 })
          .catch(() => "");

        errors.push({
          url,
          error: urlError.message,
          pageUrl: page.url(),
          pageTitle,
          pageText: pageText.slice(0, 6000),
        });
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  const reportText = buildBackendPageSpeedReport({
    checkName: check.name,
    items: reportItems,
    errors
  });

  const checkedCount = urls.length;
  const failedCount = errors.length;
  const passedCount = checkedCount - failedCount;

  const status = failedCount > 0 ? "failed" : "passed";

  const summary = `PageSpeed checked: ${checkedCount}. Passed: ${passedCount}. Failed: ${failedCount}.`;

  return {
    status,
    summary,
    reportText,
    rawResult:
      failedCount > 0
        ? {
            results: current,
            errors,
          }
        : current,
  };
}

module.exports = {
  runPageSpeedCheck,
};
