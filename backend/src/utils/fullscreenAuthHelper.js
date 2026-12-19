const { encrypt } = require("./cryptoHelper");

function validationError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function prepareFullscreenConfig(config = {}, oldConfig = {}) {
  const { auth, ...settings } = config;

  if (
    settings.needAuthorize !== undefined &&
    typeof settings.needAuthorize !== "boolean"
  ) {
    throw validationError("needAuthorize должен быть true или false");
  }

  if (!settings.needAuthorize) {
    return {
      ...settings,
      needAuthorize: false,
    };
  }

  const source = auth || {};
  const preparedAuth = {};

  const requiredFields = [
    "loginUrl",
    "login",
    "loginLocator",
    "passwordLocator",
    "submitLocator",
    "successLocator",
  ];
   // Валидация заполнения полей для авторизации
  for (const field of requiredFields) {
    if (
      typeof source[field] !== "string" ||
      !source[field].trim()
    ) {
      throw validationError(`Заполните поле авторизации: ${field}`);
    }

    preparedAuth[field] = source[field].trim();
  }

  let loginUrl;
  // Валидация url формы логина
  try {
    loginUrl = new URL(preparedAuth.loginUrl);
  } catch {
    throw validationError("Некорректный URL страницы входа");
  }

  if (!["http:", "https:"].includes(loginUrl.protocol)) {
    throw validationError("URL страницы входа должен использовать HTTP или HTTPS");
  }
  
  if (
    source.password !== undefined &&
    typeof source.password !== "string"
  ) {
    throw validationError("Пароль должен быть строкой");
  }

  if (source.password) {
    // Пробелы в пароле допустимы - кодируем
    preparedAuth.password = encrypt(source.password);
    // При редактировании допускаем пустое поле пароля- применяем сохраненный ранее
  } else if (oldConfig.auth?.password) {
    preparedAuth.password = oldConfig.auth.password;
  } else {
    throw validationError("Введите пароль для авторизации");
  }

  return {
    ...settings,
    needAuthorize: true,
    auth: preparedAuth,
  };
}

function maskFullscreenConfig(config = {}) {
  const { auth, ...settings } = config;

  if (!auth) {
    return settings;
  }

  const { password, hasPassword, ...publicAuth } = auth;

  return {
    ...settings,
    auth: {
      ...publicAuth,
      password: "",
      hasPassword: Boolean(password),
    },
  };
}

module.exports = {
  prepareFullscreenConfig,
  maskFullscreenConfig,
};