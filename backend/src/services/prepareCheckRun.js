/**Подготавливает параметры сохранённой проверки для ручного
 и автоматического запуска: разбирает конфиг, расшифровывает
 API-заголовки, формирует и проверяет URL, определяет режим
 обновления эталона. Возвращает данные для запуска раннера. */ 


const {
  prepareApiHeadersForRun,
} = require("../utils/apiHeadersHelper");

function createPreparationError(message, status = 500, details = {}) {
  const error = new Error(message);

  error.status = status;
  error.details = details;

  return error;
}

function prepareCheckRun(check, options = {}) {
  let savedPaths;
  let config;

  try {
    savedPaths = JSON.parse(check.paths_json);
    config = JSON.parse(check.config_json || "{}");
  } catch {
    throw createPreparationError(
      "Ошибка чтения сохранённого конфига",
    );
  }

  if (!Array.isArray(savedPaths)) {
    throw createPreparationError(
      "Некорректный paths в сохранённом конфиге",
    );
  }

  if (check.type === "api") {
    config.headers = prepareApiHeadersForRun(config.headers || []);
  }

  let savedUrls;

  if (check.type === "seo" && savedPaths.length === 0) {
    throw createPreparationError(
      "В сохранённом конфиге нет URL для проверки",
    );
  }

  // try {
  //   savedUrls = check.type === "seo"
  //     ? savedPaths.map((pagePath) => {
  //         return new URL(pagePath, check.base_url).toString();
  //       })
  //     : [new URL(check.base_url).toString()];
  // } catch (error) {
  //   throw createPreparationError(
  //     `Некорректный URL в сохранённом конфиге: ${error.message}`,
  //   );
  // }
  try {
  const usePaths =
    check.type === "seo" ||
    (check.type === "fullscreen" && savedPaths.length > 0);

  if (usePaths) {
    savedUrls = savedPaths.map((pagePath) => {
      return new URL(pagePath, check.base_url).toString();
    });
  } else {
    // если конфиг API, PageSpeed и Fullscreen с одним URL.
    savedUrls = [new URL(check.base_url).toString()];
  }

  savedUrls = [...new Set(savedUrls)];
} catch (error) {
  throw createPreparationError(
    `Некорректный URL в сохранённом конфиге: ${error.message}`,
  );
}

  let urlsForRun = savedUrls;
  let pathsForRun = savedPaths;

  if (Object.prototype.hasOwnProperty.call(options, "urls")) {
    if (!Array.isArray(options.urls)) {
      throw createPreparationError(
        "Поле urls должно быть массивом",
        400,
      );
    }

    if (options.urls.length === 0) {
      throw createPreparationError(
        "Не переданы URL для запуска проверки",
        400,
      );
    }

    try {
      urlsForRun = options.urls
        .map((url) => String(url).trim())
        .filter(Boolean)
        .map((url) => new URL(url).toString());
    } catch (error) {
      throw createPreparationError(
        `Передан некорректный URL: ${error.message}`,
        400,
      );
    }

    if (urlsForRun.length === 0) {
      throw createPreparationError(
        "Не переданы URL для запуска проверки",
        400,
      );
    }

    const invalidUrls = urlsForRun.filter((url) => {
      return !savedUrls.includes(url);
    });

    if (invalidUrls.length > 0) {
      throw createPreparationError(
        "Переданы URL, которых нет в сохранённом конфиге",
        400,
        { invalidUrls },
      );
    }

    pathsForRun = urlsForRun.map((url) => {
      const parsedUrl = new URL(url);

      return `${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`;
    });
  }

  return {
    config,
    urlsForRun,
    pathsForRun,
    updateBaseline:
      check.type === "fullscreen" &&
      options.updateBaseline === true,
  };
}

module.exports = {
  prepareCheckRun,
};