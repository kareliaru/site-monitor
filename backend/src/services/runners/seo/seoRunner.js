const { chromium } = require("@playwright/test");
const cheerio = require("cheerio");

const { buildSeoReport } = require("../../reports/seoReportsBuilder");

// --- настройки ---
const SLOW_LOAD_MS = Number(process.env.SLOW_LOAD_MS || 10000);
const HTTP_RETRY_DELAY_MS = 400;

// --- утилиты ---
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const toMs = (value, defaultValue) => {
  return Number.isFinite(+value) ? +value : defaultValue;
};

const BASE_DELAY_MS = toMs(process.env.BASE_DELAY_MS, 500);
const MAX_RETRIES = toMs(process.env.MAX_RETRIES, 1);
const CONNECT_TIMEOUT_MS = toMs(process.env.CONNECT_TIMEOUT_MS, 8000);
const READ_TIMEOUT_MS = toMs(process.env.READ_TIMEOUT_MS, 12000);

const UAS = {
  google:
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
  bing:
    "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
  yandex:
    "Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)",
  chrome:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
};

// --- fetch с UA/таймаутами/ретраями ---
async function fetchOnce(
  url,
  {
    ua,
    method = "GET",
    connectTimeout = CONNECT_TIMEOUT_MS,
    readTimeout = READ_TIMEOUT_MS,
  } = {}
) {
  const controller = new AbortController();
  const connectTimer = setTimeout(() => controller.abort(), connectTimeout);

  try {
    const response = await fetch(url, {
      method,
      headers: {
        "User-Agent": ua || UAS.google,
        Accept: "*/*",
      },
      redirect: "follow",
      signal: controller.signal,
    });

    clearTimeout(connectTimer);

    const bodyTimer = setTimeout(() => controller.abort(), readTimeout);
    const buffer = new Uint8Array(await response.arrayBuffer());

    clearTimeout(bodyTimer);

    return {
      res: response,
      buf: buffer,
      finalUrl: response.url,
    };
  } finally {
    clearTimeout(connectTimer);
  }
}

async function fetchWithUA(
  url,
  { ua, method = "GET", retries = MAX_RETRIES, httpRetry = true } = {}
) {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const { res, buf, finalUrl } = await fetchOnce(url, {
        ua,
        method,
      });

      if (httpRetry && res.status >= 400) {
        await sleep(HTTP_RETRY_DELAY_MS);

        const {
          res: retryRes,
          buf: retryBuf,
          finalUrl: retryFinalUrl,
        } = await fetchOnce(url, {
          ua,
          method,
        });

        return {
          res: retryRes,
          buf: retryBuf,
          finalUrl: retryFinalUrl,
          retriedHttp: true,
        };
      }

      return {
        res,
        buf,
        finalUrl,
        retriedHttp: false,
      };
    } catch (error) {
      lastError = error;

      if (attempt === retries) {
        break;
      }

      await sleep(200 * (attempt + 1));
    }
  }

  throw lastError;
}

// --- robots.txt ---
const robotsCache = new Map();

function parseRobots(text) {
  const lines = (text || "").split(/\r?\n/);
  const groups = [];

  let currentGroup = {
    agents: new Set(),
    rules: [],
    crawlDelay: undefined,
  };

  const pushGroup = () => {
    if (
      currentGroup.agents.size ||
      currentGroup.rules.length ||
      currentGroup.crawlDelay !== undefined
    ) {
      groups.push({
        agents: new Set(currentGroup.agents),
        rules: currentGroup.rules.slice(),
        crawlDelay: currentGroup.crawlDelay,
      });
    }

    currentGroup = {
      agents: new Set(),
      rules: [],
      crawlDelay: undefined,
    };
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (!line || line.startsWith("#")) {
      continue;
    }

    const match = line.match(
      /^([Uu]ser-[Aa]gent|[Aa]llow|[Dd]isallow|[Cc]rawl-[Dd]elay)\s*:\s*(.+)$/
    );

    if (!match) {
      continue;
    }

    const key = match[1].toLowerCase();
    const value = match[2].trim();

    if (key === "user-agent") {
      if (
        currentGroup.agents.size ||
        currentGroup.rules.length ||
        currentGroup.crawlDelay !== undefined
      ) {
        pushGroup();
      }

      currentGroup.agents.add(value.toLowerCase());
    } else if (key === "allow" || key === "disallow") {
      currentGroup.rules.push({
        type: key,
        path: value,
      });
    } else if (key === "crawl-delay") {
      const delay = parseFloat(value);

      if (Number.isFinite(delay)) {
        currentGroup.crawlDelay = Math.max(0, delay);
      }
    }
  }

  pushGroup();

  return groups;
}

function matchGroup(ua, groups) {
  const lowerUA = (ua || "").toLowerCase();
  let starGroup = null;

  for (const group of groups) {
    for (const agent of group.agents) {
      if (agent === "*") {
        starGroup = group;
        continue;
      }

      if (lowerUA.includes(agent)) {
        return group;
      }
    }
  }

  return starGroup;
}

function pathMatches(rulePath, urlPath) {
  if (!rulePath) {
    return true;
  }

  return urlPath.startsWith(rulePath);
}

function isAllowedByRules(urlPath, rules) {
  let allowLength = -1;
  let disallowLength = -1;

  for (const rule of rules) {
    if (!rule.path) {
      continue;
    }

    if (pathMatches(rule.path, urlPath)) {
      const length = rule.path.length;

      if (rule.type === "allow" && length > allowLength) {
        allowLength = length;
      }

      if (rule.type === "disallow" && length > disallowLength) {
        disallowLength = length;
      }
    }
  }

  return !(disallowLength > allowLength);
}

async function getRobotsPolicy(baseUrl, ua) {
  const url = new URL(baseUrl);
  const key = url.origin;

  if (robotsCache.has(key)) {
    return robotsCache.get(key);
  }

  let robotsText = "";

  try {
    const { res, buf } = await fetchWithUA(
      new URL("/robots.txt", url.origin).toString(),
      {
        ua,
        httpRetry: false,
      }
    );

    if (res.ok) {
      robotsText = Buffer.from(buf).toString("utf8");
    }
  } catch (error) {
    // robots.txt недоступен — считаем, что проверки разрешены
  }

  const groups = parseRobots(robotsText);
  const group = matchGroup(ua, groups);

  const policy = {
    allow: (path) => {
      return !group ? true : isAllowedByRules(path, group.rules);
    },
    crawlDelay: group?.crawlDelay ?? null,
    raw: robotsText,
  };

  robotsCache.set(key, policy);

  return policy;
}

// --- SEO extraction ---
const norm = (value) => {
  return (value ?? "").toString().trim().replace(/\s+/g, " ");
};

const abs = (href, base) => {
  try {
    return new URL(href, base).toString();
  } catch (error) {
    return href || null;
  }
};

function extractSeoFromHtml(html, headersObj, baseUrl) {
  const $ = cheerio.load(html || "");
  const head = $("head");

  const title = norm($("title").first().text());
  const description = norm($('meta[name="description"]').attr("content"));

  const canonicalRaw = $('link[rel="canonical"]').attr("href") || null;
  const canonical = canonicalRaw ? abs(canonicalRaw, baseUrl) : null;

  const robotsMeta =
    norm($('meta[name="robots"]').attr("content")) || null;

  const charset =
    $("meta[charset]").attr("charset") ||
    $('meta[http-equiv="content-type"]').attr("content") ||
    null;

  const viewport = $('meta[name="viewport"]').attr("content") || null;
  const htmlLang = $("html").attr("lang") || null;

  const contentLanguage =
    $('meta[http-equiv="content-language"]').attr("content") ||
    $('meta[name="content-language"]').attr("content") ||
    null;

  const h1 = $("h1")
    .map((_, element) => norm($(element).text()))
    .get();

  const h2 = $("h2")
    .map((_, element) => norm($(element).text()))
    .get();

  const h3 = $("h3")
    .map((_, element) => norm($(element).text()))
    .get();

  const og = {};
  head.find('meta[property^="og:"]').each((_, element) => {
    const property = $(element).attr("property");
    const value = $(element).attr("content");

    if (property) {
      og[property] = value || "";
    }
  });

  const twitter = {};
  head.find('meta[name^="twitter:"]').each((_, element) => {
    const name = $(element).attr("name");
    const value = $(element).attr("content");

    if (name) {
      twitter[name] = value || "";
    }
  });

  return {
    title,
    titleLength: title.length,
    description,
    descriptionLength: description.length,
    canonical,
    canonicalRaw,
    robotsMeta,
    xRobotsTag: headersObj["x-robots-tag"] || null,
    charset,
    viewport,
    htmlLang,
    contentLanguage,
    headings: {
      h1,
      h2,
      h3,
    },
    og,
    twitter,
  };
}

// --- Playwright render ---
async function renderWithPlaywright(url, ua) {
  const browser = await chromium.launch({
    headless: true,
  });

  let context;
  let page;

  try {
    context = await browser.newContext({
      userAgent: ua,
      javaScriptEnabled: true,
    });

    const i18nConsole = [];

    const i18nRegExp =
      /(i18n|i18next|missing\s*translation|missingkey|formatjs|IntlMessageFormat|Cannot\s+format\s+message)/i;

    context.on("page", (currentPage) => {
      currentPage.on("console", (message) => {
        const text = message.text();

        if (i18nRegExp.test(text)) {
          i18nConsole.push({
            type: message.type(),
            text,
          });
        }
      });
    });

    page = await context.newPage();

    async function navigateAndChain(targetUrl) {
      const startTime = Date.now();

      const response = await page.goto(targetUrl, {
        waitUntil: "domcontentloaded",
        timeout: 25000,
      });

      const navChain = [];
      let request = response?.request() || null;

      while (request) {
        const requestResponse = await request.response();

        navChain.push({
          url: request.url(),
          status: requestResponse?.status() ?? null,
        });

        request = request.redirectedFrom();
      }

      navChain.reverse();

      await page
        .waitForLoadState("networkidle", {
          timeout: 8000,
        })
        .catch(() => {});

      const elapsedMs = Date.now() - startTime;

      return {
        navChain,
        elapsedMs,
      };
    }

    let { navChain, elapsedMs } = await navigateAndChain(url);

    const finalStatus = navChain.length
      ? navChain[navChain.length - 1].status
      : null;

    if (finalStatus >= 400) {
      await sleep(HTTP_RETRY_DELAY_MS);

      const retry = await navigateAndChain(url);

      const retryFinalStatus = retry.navChain.length
        ? retry.navChain[retry.navChain.length - 1].status
        : null;

      if (retryFinalStatus && retryFinalStatus < 400) {
        navChain = retry.navChain;
        elapsedMs = retry.elapsedMs;
      }
    }

    const title = await page.title().catch(() => "");

    const bodyText = await page
      .evaluate(() => document.body?.innerText || "")
      .catch(() => "");

    const has500Symptom = (() => {
      const final = navChain[navChain.length - 1] || {};

      if (final.status !== 200) {
        return false;
      }

      const text = `${title}\n${bodyText}`.toLowerCase();

      const patterns = [
        "internal server error",
        "ошибка 500",
        "server error",
        "application error",
        "something went wrong",
        "http 500",
      ];

      return patterns.some((pattern) => text.includes(pattern));
    })();

    const h1 = await page
      .locator('h1, [role="heading"][aria-level="1"]')
      .allInnerTexts()
      .catch(() => []);

    const h2 = await page
      .locator('h2, [role="heading"][aria-level="2"]')
      .allInnerTexts()
      .catch(() => []);

    const h3 = await page
      .locator('h3, [role="heading"][aria-level="3"]')
      .allInnerTexts()
      .catch(() => []);

    return {
      ok: true,
      finalUrl: page.url(),
      elapsedMs,
      navChain,
      non200Nav: navChain.filter((item) => {
        return item.status !== 200 && item.status != null;
      }),
      i18nConsole,
      fake500At200: has500Symptom,
      dom: {
        title,
        h1,
        h2,
        h3,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error?.message || String(error),
    };
  } finally {
    try {
      await page?.close();
    } catch (error) {}

    try {
      await context?.close();
    } catch (error) {}

    try {
      await browser?.close();
    } catch (error) {}
  }
}

// --- основная проверка одного URL ---
function headersToObject(res) {
  const obj = {};

  for (const [key, value] of res.headers.entries()) {
    obj[key.toLowerCase()] = value;
  }

  return obj;
}

function contentTypeOf(res) {
  return (res.headers.get("content-type") || "").toLowerCase();
}

function bufferToText(buffer) {
  return Buffer.from(buffer).toString("utf8");
}

async function auditOne(url, { bot = "google", withJsRender = true } = {}) {
  const ua = UAS[bot] || UAS.google;
  const parsedUrl = new URL(url);

  const robots = await getRobotsPolicy(parsedUrl.origin, ua);

  const robotsAllowed = robots.allow(
    parsedUrl.pathname + (parsedUrl.search || "")
  );

  const crawlDelay = robots.crawlDelay;

  await sleep(
    (crawlDelay ? crawlDelay * 1000 : BASE_DELAY_MS) +
      Math.floor(Math.random() * 150)
  );

  let fetchDiag = null;
  let renderedDiag = null;
  let seo = null;

  const logs = {
    slow: false,
    non200Nav: [],
    i18nErrors: [],
    fake500At200: false,
  };

  if (robotsAllowed) {
    try {
      const { res, buf, finalUrl, retriedHttp } = await fetchWithUA(
        url,
        {
          ua,
          httpRetry: true,
        }
      );

      const headersObj = headersToObject(res);
      const contentType = contentTypeOf(res);
      const isHtml = contentType.includes("text/html");
      const htmlRaw = isHtml ? bufferToText(buf) : null;

      fetchDiag = {
        status: res.status,
        finalUrl,
        contentType,
        retriedHttp,
      };

      if (isHtml && htmlRaw) {
        seo = extractSeoFromHtml(htmlRaw, headersObj, finalUrl);
      }

      if (withJsRender && isHtml) {
        renderedDiag = await renderWithPlaywright(finalUrl, ua);

        if (renderedDiag.ok) {
          if (renderedDiag.dom) {
            seo = seo || {};

            seo.headings = {
              h1: renderedDiag.dom.h1 || [],
              h2: renderedDiag.dom.h2 || [],
              h3: renderedDiag.dom.h3 || [],
            };

            seo.title = renderedDiag.dom.title || seo.title;
            seo.titleLength = (seo.title || "").length;
          }

          logs.non200Nav = renderedDiag.non200Nav || [];
          logs.i18nErrors = renderedDiag.i18nConsole || [];
          logs.fake500At200 = !!renderedDiag.fake500At200;
          logs.slow = renderedDiag.elapsedMs > SLOW_LOAD_MS;

          fetchDiag.elapsedMs = renderedDiag.elapsedMs;
          fetchDiag.navChain = renderedDiag.navChain;
        } else {
          fetchDiag.renderError = renderedDiag.error;
        }
      }
    } catch (error) {
      fetchDiag = {
        error: error?.message || String(error),
      };
    }
  } else {
    fetchDiag = {
      skipped: true,
      reason: "disallowed_by_robots",
    };
  }

  return {
    url,
    bot,
    robotsAllowed,
    crawlDelaySec: crawlDelay,
    fetch: fetchDiag,
    seo,
    logs,
  };
}

// --- runner для  backend ---
async function runSeoCheck({ urls, config = {}, check }) {
  const bot = config.bot || "google";
  const withJsRender = config.withJsRender ?? true;

  const results = [];
  const errors = [];

  for (const url of urls) {
    try {
      const result = await auditOne(url, {
        bot,
        withJsRender,
      });

      results.push(result);
    } catch (error) {
      const errorResult = {
        url,
        error: error?.message || String(error),
      };

      results.push(errorResult);
      errors.push(errorResult);
    }
  }

  const failedResults = results.filter((item) => {
    return item.error || item.fetch?.error;
  });

  const checkedCount = results.length;
  const failedCount = failedResults.length;
  const passedCount = checkedCount - failedCount;

  const status = failedCount > 0 ? "failed" : "passed";

  const summary = `SEO checked: ${checkedCount}. Passed: ${passedCount}. Failed: ${failedCount}.`;

  const reportText = buildSeoReport({
    checkName: check.name,
    results,
    summary,
  });

  return {
    status,
    summary,
    reportText,
    rawResult: {
      results,
      errors,
    },
  };
}

module.exports = {
  runSeoCheck,
  auditOne,
  extractSeoFromHtml,
};