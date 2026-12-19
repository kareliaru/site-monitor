const { buildApiReport } = require("../../reports/apiReportsBuilder");

const DEFAULT_TIMEOUT_MS = 15000;

function normalizeMethod(method) {
  return String(method || "GET").trim().toUpperCase();
}

function normalizeExpectedFormat(format) {
  if (!format) return "any";

  const value = String(format).trim().toLowerCase();

  const allowedFormats = ["any", "json", "text", "html"];

  return allowedFormats.includes(value) ? value : "any";
}

function prepareRequestBody(method, body, headers) {
  if (method === "GET" || method === "HEAD") {
    return undefined;
  }

  if (body === undefined || body === null || body === "") {
    return undefined;
  }

  if (typeof body === "string") {
    return body;
  }

  if (typeof body === "object") {
    if (!headers["Content-Type"] && !headers["content-type"]) {
      headers["Content-Type"] = "application/json";
    }

    return JSON.stringify(body);
  }

  return String(body);
}

async function fetchWithTimeout(url, options = {}) {
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;

  const controller = new AbortController();

  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {

    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
   

    const text = await response.text();

    return {
      response,
      text,
      
    };
  } finally {
    clearTimeout(timer);
  }
}

function checkStatus(actualStatus, expectedStatus) {
  if (expectedStatus === undefined || expectedStatus === null || expectedStatus === "") {
    return {
      enabled: false,
      passed: true,
      expected: null,
      actual: actualStatus,
      message: "Ожидаемый статус не задан",
    };
  }

  const expected = Number(expectedStatus);

  if (!Number.isInteger(expected)) {
    return {
      enabled: true,
      passed: false,
      expected: expectedStatus,
      actual: actualStatus,
      message: "Ожидаемый статус должен быть числом",
    };
  }

  const passed = actualStatus === expected;

  return {
    enabled: true,
    passed,
    expected,
    actual: actualStatus,
    message: passed
      ? `Статус совпал: ${actualStatus}`
      : `Ожидали статус ${expected}, получили ${actualStatus}`,
  };
}

function checkExpectedText(responseText, expectedText) {
  if (expectedText === undefined || expectedText === null || expectedText === "") {
    return {
      enabled: false,
      passed: true,
      expected: null,
      actual: null,
      message: "Ожидаемая строка не задана",
    };
  }

  const expected = String(expectedText);
  const passed = responseText.includes(expected);

  return {
    enabled: true,
    passed,
    expected,
    actual: passed ? expected : null,
    message: passed
      ? `Ответ содержит строку: ${expected}`
      : `Ответ не содержит строку: ${expected}`,
  };
}

function checkExpectedFormat(responseText, contentType, expectedFormat) {
  const format = normalizeExpectedFormat(expectedFormat);

  if (format === "any") {
    return {
      enabled: false,
      passed: true,
      expected: "any",
      actual: contentType || null,
      message: "Ожидаемый формат не задан",
    };
  }

  if (format === "json") {
    try {
      JSON.parse(responseText);

      return {
        enabled: true,
        passed: true,
        expected: "json",
        actual: contentType || null,
        message: "Ответ является валидным JSON",
      };
    } catch (error) {
      return {
        enabled: true,
        passed: false,
        expected: "json",
        actual: contentType || null,
        message: "Ответ не является валидным JSON",
      };
    }
  }

  if (format === "html") {
    const passed = contentType.includes("text/html");

    return {
      enabled: true,
      passed,
      expected: "html",
      actual: contentType || null,
      message: passed
        ? "Content-Type соответствует HTML"
        : `Ожидали HTML, получили Content-Type: ${contentType || "—"}`,
    };
  }

  if (format === "text") {
    const passed = contentType.includes("text/plain");

    return {
      enabled: true,
      passed,
      expected: "text",
      actual: contentType || null,
      message: passed
        ? "Content-Type соответствует plain text"
        : `Ожидали text/plain, получили Content-Type: ${contentType || "—"}`,
    };
  }

  return {
    enabled: true,
    passed: false,
    expected: expectedFormat,
    actual: contentType || null,
    message: `Неизвестный ожидаемый формат: ${expectedFormat}`,
  };
}

async function checkOneUrl(url, config = {}) {
  const method = normalizeMethod(config.method);
  const headers = {
    ...(config.headers || {}),
  };

  const body = prepareRequestBody(
  method,
  config.requestBody,
  headers
);

  const startedAt = Date.now();

  try {
    const { response, text } = await fetchWithTimeout(url, {
      method,
      headers,
      body,
      redirect: "follow",
      timeoutMs: config.timeoutMs || DEFAULT_TIMEOUT_MS,
    });

    const elapsedMs = Date.now() - startedAt;

    const contentType = response.headers.get("content-type") || "";

    const checks = {
      status: checkStatus(response.status, config.expectedStatus),
      text: checkExpectedText(text, config.expectedText),
      format: checkExpectedFormat(
        text,
        contentType,
        config.expectedFormat
      ),
    };

    const passed = Object.values(checks).every((check) => {
      return check.passed;
    });

    return {
      url,
      method,
      passed,
      status: response.status,
      ok: response.ok,
      finalUrl: response.url,
      contentType,
      elapsedMs,
      responseSize: text.length,
      responsePreview: text.slice(0, 10000),
      checks,
    };
  } catch (error) {
    return {
      url,
      method,
      passed: false,
      error: error?.message || String(error),
      checks: {
        status: {
          enabled: true,
          passed: false,
          expected: config.expectedStatus ?? null,
          actual: null,
          message: "Запрос не выполнился",
        },
        text: {
          enabled: !!config.expectedText,
          passed: false,
          expected: config.expectedText ?? null,
          actual: null,
          message: "Проверка текста невозможна: запрос не выполнился",
        },
        format: {
          enabled: !!config.expectedFormat,
          passed: false,
          expected: config.expectedFormat ?? null,
          actual: null,
          message: "Проверка формата невозможна: запрос не выполнился",
        },
      },
    };
  }
}

async function runApiCheck({ urls, config = {}, check }) {
  const results = [];

  for (const url of urls) {
    const result = await checkOneUrl(url, config);
    results.push(result);
  }

  const checkedCount = results.length;

  const failedCount = results.filter((result) => {
    return !result.passed;
  }).length;

  const passedCount = checkedCount - failedCount;

  const status = failedCount > 0 ? "failed" : "passed";

  const summary = `API checked: ${checkedCount}. Passed: ${passedCount}. Failed: ${failedCount}.`;

  const reportText = buildApiReport({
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
    },
  };
}

module.exports = {
  runApiCheck,
  checkOneUrl,
  checkStatus,
  checkExpectedText,
  checkExpectedFormat,
};