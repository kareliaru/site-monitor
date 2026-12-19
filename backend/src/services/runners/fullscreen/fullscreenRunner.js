const { chromium, errors } = require("@playwright/test");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { decrypt } = require("../../../utils/cryptoHelper");

const BASELINE_ROOT = path.resolve(__dirname, "../../../../storage/fullscreen");
const activeFullscreenChecks = new Set();

function getConfigHash(url, maskLocators) {
  const normalizedMasks = [...maskLocators].sort();

  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        url,
        maskLocators: normalizedMasks,
        viewport: { width: 1440, height: 900 },
        fullPage: true,
      }),
    )
    .digest("hex");
}

async function compareScreenshots(baselineBuffer, currentBuffer) {
  const { PNG } = require("pngjs");
  const { default: pixelmatch } = await import("pixelmatch");

  const baseline = PNG.sync.read(baselineBuffer);
  const current = PNG.sync.read(currentBuffer);

  const overlapWidth = Math.min(baseline.width, current.width);
  const overlapHeight = Math.min(baseline.height, current.height);

  const width = Math.max(baseline.width, current.width);
  const height = Math.max(baseline.height, current.height);

  const sizeChanged =
    baseline.width !== current.width || baseline.height !== current.height;

  // Сравниваем общую область изображений без масштабирования.
  const baselineOverlap = new PNG({
    width: overlapWidth,
    height: overlapHeight,
  });

  const currentOverlap = new PNG({
    width: overlapWidth,
    height: overlapHeight,
  });

  PNG.bitblt(
    baseline,
    baselineOverlap,
    0,
    0,
    overlapWidth,
    overlapHeight,
    0,
    0,
  );

  PNG.bitblt(current, currentOverlap, 0, 0, overlapWidth, overlapHeight, 0, 0);

  const overlapDiff = new PNG({
    width: overlapWidth,
    height: overlapHeight,
  });

  const threshold = 0.1;

  let diffPixels = pixelmatch(
    baselineOverlap.data,
    currentOverlap.data,
    overlapDiff.data,
    overlapWidth,
    overlapHeight,
    {
      threshold,
      includeAA: false,
    },
  );

  const diff = new PNG({ width, height });

  PNG.bitblt(overlapDiff, diff, 0, 0, overlapWidth, overlapHeight, 0, 0);

  // Области, существующие только в одном снимке, считаем различиями.
  if (sizeChanged) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const inBaseline = x < baseline.width && y < baseline.height;

        const inCurrent = x < current.width && y < current.height;

        if (inBaseline !== inCurrent) {
          const offset = (y * width + x) * 4;

          diff.data.set([255, 0, 0, 255], offset);
          diffPixels += 1;
        }
      }
    }
  }

  const totalPixels =
    baseline.width * baseline.height +
    current.width * current.height -
    overlapWidth * overlapHeight;

  const diffRatio = diffPixels / totalPixels;
  const maxDiffPixels = 300;
  const passed = !sizeChanged && diffPixels <= maxDiffPixels;

  return {
    status: passed ? "passed" : "failed",
    comparisonPerformed: true,
    diffPixels,
    diffRatio,
    diffPercent: Number((diffRatio * 100).toFixed(4)),
    sizeChanged,
    baselineSize: {
      width: baseline.width,
      height: baseline.height,
    },
    currentSize: {
      width: current.width,
      height: current.height,
    },
    threshold,
    diffBuffer: passed ? null : PNG.sync.write(diff),
  };
}

async function authorizePage(page, auth) {
  const requiredFields = [
    "loginUrl",
    "login",
    "password",
    "loginLocator",
    "passwordLocator",
    "submitLocator",
    "successLocator",
  ];

  if (
    !auth ||
    requiredFields.some((field) => {
      return typeof auth[field] !== "string" || !auth[field];
    })
  ) {
    throw new Error("Не заполнены параметры авторизации");
  }

  try {
    const password = decrypt(auth.password);

    await page.goto(auth.loginUrl, {
      waitUntil: "networkidle",
      timeout: 60000,
    });

    // Элемент подтверждения должен появиться именно после входа.
    await page.locator(auth.successLocator).waitFor({
      state: "hidden",
      timeout: 10000,
    });

    await page.locator(auth.loginLocator).fill(auth.login, {
      timeout: 15000,
    });

    await page.locator(auth.passwordLocator).fill(password, {
      timeout: 15000,
    });

    await page.locator(auth.submitLocator).click({
      timeout: 15000,
    });

    await page.locator(auth.successLocator).waitFor({
      state: "visible",
      timeout: 30000,
    });
  } catch {
    throw new Error(
      "Авторизация не подтверждена. Проверьте реквизиты, URL входа и локаторы.",
    );
  }
}

async function saveFullscreenImage(filePath, buffer) {
  const temporaryPath = `${filePath}.${crypto.randomUUID()}.tmp`;

  try {
    await fs.writeFile(temporaryPath, buffer);
    await fs.rename(temporaryPath, filePath);
  } finally {
    await fs.rm(temporaryPath, { force: true });
  }
}

// Открывает URL в отдельной вкладке.
// При сбросе соединения повторяет переход один раз.
async function openFullscreenPage(context, url) {
  const warnings = [];

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const page = await context.newPage();

    try {
      try {
        await page.goto(url, {
          waitUntil: "networkidle",
          timeout: 60000,
        });
      } catch (error) {
        if (error.name !== "TimeoutError") {
          throw error;
        }

        await page.waitForLoadState("domcontentloaded", {
          timeout: 15000,
        });

        if (!/^https?:\/\//.test(page.url())) {
          throw new Error("После тайм-аута страница сайта не открылась");
        }

        warnings.push(
          "Ожидание networkidle превысило время. " +
            "Проверка продолжена после DOMContentLoaded.",
        );
      }

      return {
        page,
        loadWarning: warnings.length > 0 ? warnings.join(" ") : null,
      };
    } catch (error) {
      // Закрываем вкладку с ошибкой до перехода к следующей попытке.
      await page.close().catch(() => {});

      const retryAllowed =
        attempt === 1 &&
        String(error.message).includes("net::ERR_CONNECTION_RESET");

      if (!retryAllowed) {
        throw error;
      }

      warnings.push("Соединение было сброшено. Выполнен повторный переход.");
    }
  }
}

async function runFullscreenCheck({
  urls,
  config = {},
  check,
  resultId,
  updateBaseline = false,
}) {
  if (
    !Array.isArray(urls) ||
    urls.length === 0 ||
    !urls.every((url) => typeof url === "string" && url)
  ) {
    throw new Error("URL для Fullscreen проверки отсутствуют");
  }
  //Проверяем корректность id проверки
  if (!Number.isInteger(check?.id) || check.id <= 0) {
    throw new Error("Некорректный ID сохранённого конфига");
  }
  // ID связывает изображения с конкретным запуском.
  if (!Number.isInteger(resultId) || resultId <= 0) {
    throw new Error("Некорректный ID результата проверки");
  }

  const maskLocators = config.maskLocators || [];

  if (
    !Array.isArray(maskLocators) ||
    !maskLocators.every((item) => typeof item === "string")
  ) {
    throw new Error("maskLocators должен быть массивом CSS-селекторов");
  }

  if (activeFullscreenChecks.has(check.id)) {
    throw new Error("Этот Fullscreen-конфиг уже выполняется");
  }

  activeFullscreenChecks.add(check.id);

  const urlsToCheck = [...new Set(urls)];
  const checkDirectory = path.join(BASELINE_ROOT, String(check.id));
  const diffRoot = path.join(checkDirectory, "diff");
  const diffRunName = `run-${resultId}`;
  const diffDirectory = path.join(diffRoot, diffRunName);

  const relativeDiffDirectory = path
    .relative(process.cwd(), diffDirectory)
    .split(path.sep)
    .join("/");

  const results = [];
  let browser;
  let hasDiff = false;

  try {
    await fs.mkdir(checkDirectory, { recursive: true });

    browser = await chromium.launch({
      headless: true,
    });

    // Все вкладки используют одну сессию браузера.
    const context = await browser.newContext({
      viewport: {
        width: 1440,
        height: 900,
      },
      deviceScaleFactor: 1,
    });

    if (config.needAuthorize === true) {
      const authPage = await context.newPage();

      try {
        await authorizePage(authPage, config.auth);

        // Переносим sessionStorage авторизованной страницы.
        // Cookies и localStorage уже общие для контекста.
        const session = await authPage.evaluate(() => ({
          origin: location.origin,
          entries: Object.entries(sessionStorage),
        }));

        await context.addInitScript(({ origin, entries }) => {
          if (location.origin === origin) {
            for (const [key, value] of entries) {
              sessionStorage.setItem(key, value);
            }
          }
        }, session);
      } finally {
        await authPage.close().catch(() => {});
      }
    }


    // Создаём общую папку diff конфига.
    await fs.mkdir(diffRoot, { recursive: true });

    const previousDiffs = await fs.readdir(diffRoot, {
      withFileTypes: true,
    });

    // Удаляем diff предыдущих прогонов.
    for (const file of previousDiffs) {
      if (
        file.isDirectory() &&
        /^run-\d+$/.test(file.name) &&
        file.name !== diffRunName
      ) {
        await fs.rm(path.join(diffRoot, file.name), {
          recursive: true,
          force: true,
        });
      }

      const isLegacyDiff =
        file.name === "diff.png" || /^[a-f0-9]{64}\.png$/.test(file.name);

      if (file.isFile() && isLegacyDiff) {
        await fs.unlink(path.join(diffRoot, file.name));
      }
    }

    // Создаём отдельную папку текущего прогона.
    await fs.mkdir(diffDirectory, { recursive: true });

    for (const url of urlsToCheck) {
      let comparisonPerformed = false;
      let page = null;

      try {
        const urlHash = crypto.createHash("sha256").update(url).digest("hex");

        const configHash = getConfigHash(url, maskLocators);

        const pageDirectory = path.join(checkDirectory, urlHash);
        const baselineFileName = `${configHash}.png`;
        const baselinePath = path.join(pageDirectory, baselineFileName);

        await fs.mkdir(pageDirectory, { recursive: true });

        const openedPage = await openFullscreenPage(context, url);

        page = openedPage.page;
        const loadWarning = openedPage.loadWarning;

        const finalUrl = page.url();
        await page.evaluate(() => document.fonts.ready);

        const masks = maskLocators.map((selector) => {
          return page.locator(selector);
        });

        const screenshot = await page.screenshot({
          fullPage: true,
          animations: "disabled",
          mask: masks,
          timeout: 30000,
        });

        let baselineExists = true;

        try {
          await fs.access(baselinePath);
        } catch (error) {
          if (error.code !== "ENOENT") {
            throw error;
          }

          baselineExists = false;
        }

        // Перенос эталона, созданного прежним раннером.
        if (!baselineExists) {
          const legacyPath = path.join(checkDirectory, baselineFileName);

          try {
            await fs.rename(legacyPath, baselinePath);
            baselineExists = true;

            await fs.rm(
              path.join(checkDirectory, `${configHash}.previous.png`),
              { force: true },
            );
          } catch (error) {
            if (error.code !== "ENOENT") {
              throw error;
            }
          }
        }

        if (updateBaseline || !baselineExists) {
          await saveFullscreenImage(baselinePath, screenshot);

          // Удаляем старые эталоны только этой страницы.
          const files = await fs.readdir(pageDirectory, {
            withFileTypes: true,
          });

          for (const file of files) {
            const isBaseline = /^[a-f0-9]{64}(?:\.previous)?\.png$/.test(
              file.name,
            );

            if (file.isFile() && isBaseline && file.name !== baselineFileName) {
              await fs.unlink(path.join(pageDirectory, file.name));
            }
          }

          results.push({
            url,
            finalUrl,
            status: "passed",
            summary: updateBaseline
              ? "Эталон успешно обновлён."
              : "Эталон успешно создан.",
            baselineCreated: !baselineExists,
            baselineUpdated: updateBaseline,
            baselineExists: true,
            comparisonPerformed: false,
            configHash,
            loadWarning,
          });

          continue;
        }

        const baselineBuffer = await fs.readFile(baselinePath);

        const { diffBuffer, ...comparison } = await compareScreenshots(
          baselineBuffer,
          screenshot,
        );

        comparisonPerformed = true;

        let diffFileName = null;

        if (diffBuffer) {
          diffFileName = `${urlHash}.png`;

          await saveFullscreenImage(
            path.join(diffDirectory, diffFileName),
            diffBuffer,
          );

          hasDiff = true;
        }

        let summary;

        if (comparison.status === "failed") {
          summary =
            `Обнаружены изменения: ${comparison.diffPixels} ` +
            `пикселей (${comparison.diffPercent}%).`;
        } else if (comparison.diffPixels > 0) {
          summary =
            `Проверка пройдена. Отличия в пределах допуска: ` +
            `${comparison.diffPixels} пикселей ` +
            `(${comparison.diffPercent}%).`;
        } else {
          summary = "Визуальных изменений нет.";
        }

        results.push({
          url,
          finalUrl,
          ...comparison,
          summary,
          baselineCreated: false,
          baselineUpdated: false,
          baselineExists: true,
          configHash,
          diffFileName,
          loadWarning,
        });
      } catch (error) {
        // Ошибка этой страницы не мешает остальным.
        results.push({
          url,
          finalUrl: page?.url() || null,
          status: "failed",
          summary: `Ошибка проверки страницы: ${error.message}`,
          comparisonPerformed,
          error: error.message,
        });
      } finally {
        // Закрываем вкладку и после сравнения, и после создания эталона.
        if (page) {
          await page.close().catch(() => {});
        }
      }
    }

    const failedCount = results.filter((result) => {
      return result.status === "failed";
    }).length;

    const passedCount = results.length - failedCount;
    const status = failedCount > 0 ? "failed" : "passed";

    const summary =
      `Проверено страниц: ${results.length}. ` +
      `Успешно: ${passedCount}. ` +
      `Не пройдено: ${failedCount}.`;

    const report = [
      "# FULLSCREEN CHECK",
      `Config ID: ${check.id}`,
      `Status: ${status}`,
      "",
      summary,
      "",
    ];

    for (const result of results) {
      report.push(
        `## ${result.url}`,
        `Status: ${result.status}`,
        "",
        result.summary,
      );
      if (result.loadWarning) {
        report.push(`Предупреждение: ${result.loadWarning}`);
      }

      if (result.baselineSize && result.currentSize) {
        report.push(
          `Эталон: ${result.baselineSize.width} × ${result.baselineSize.height}`,
          `Текущий снимок: ${result.currentSize.width} × ${result.currentSize.height}`,
          `Размер изменился: ${result.sizeChanged ? "да" : "нет"}`,
        );
      }

      if (result.status === "passed" && !result.comparisonPerformed) {
        report.push("Сравнение не выполнялось.");
      }

      if (result.diffFileName) {
        report.push(`Файл различий: ${result.diffFileName}`);
      }

      report.push("", "---", "");
    }

    return {
      status,
      summary,
      reportText: report.join("\n"),
      screenshotDirPath: null,
      diffScreenshotDirPath: hasDiff ? relativeDiffDirectory : null,
      rawResult: {
        checkedCount: results.length,
        passedCount,
        failedCount,
        maskLocators,
        results,
      },
    };
  } catch (error) {
    // Общая ошибка, например неудачная авторизация.
    const summary = `Ошибка Fullscreen проверки: ${error.message}`;

    return {
      status: "failed",
      summary,
      reportText: [
        "# FULLSCREEN CHECK",
        `Config ID: ${check.id}`,
        "Status: failed",
        "",
        summary,
      ].join("\n"),
      screenshotDirPath: null,
      diffScreenshotDirPath: hasDiff ? relativeDiffDirectory : null,
      rawResult: {
        urls: urlsToCheck,
        results,
        error: error.message,
      },
    };
  } finally {
    try {
      if (browser) {
        await browser.close();
      }
    } finally {
      activeFullscreenChecks.delete(check.id);
    }
  }
}

module.exports = {
  runFullscreenCheck,
};
