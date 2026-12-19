// шифрование чувствительных заголовков при сохранении и при изменении конфига для api модуля
const { encrypt, decrypt } = require("./cryptoHelper");

function encryptApiHeaders(headers = []) {
  if (!Array.isArray(headers)) {
    return [];
  }

  return headers
    .filter((header) => header.name?.trim())
    .map((header) => ({
      name: header.name.trim(),

      value: header.secret
        ? encrypt(header.value)
        : header.value,

      secret: Boolean(header.secret),
    }));
}

function maskApiHeaders(headers = []) {
  if (!Array.isArray(headers)) {
    return [];
  }

  return headers.map((header) => ({
    name: header.name,
    value: header.secret
      ? ""
      : header.value,
    secret: Boolean(header.secret),

    
    // секрет существует, значение скрыто
    hasValue: header.secret
      ? Boolean(header.value)
      : undefined,
  }));
}

function prepareApiHeadersForRun(headers = []) {
  if (!Array.isArray(headers)) {
    return {};
  }

  const result = {};

  for (const header of headers) {
    if (!header.name) {
      continue;
    }

    result[header.name] = header.secret
      ? decrypt(header.value)
      : header.value;
  }

  return result;
}



function updateApiHeaders(newHeaders = [], oldHeaders = []) {
  if (!Array.isArray(newHeaders)) {
    return [];
  }

  return newHeaders
    .filter((header) => header.name?.trim())
    .map((header) => {
      const name = header.name.trim();

      // Header с таким именем, который уже хранится в БД
      const oldHeader = oldHeaders.find(
        (item) =>
          item.name.toLowerCase() === name.toLowerCase()
      );

      // Secret уже существовал, а пользователь
      // не вводил новое значение
      if (
        header.secret &&
        header.hasValue &&
        !header.value &&
        oldHeader?.secret
      ) {
        return {
          name,
          value: oldHeader.value,
          secret: true,
        };
      }

      // Пользователь ввёл новое secret-значение
      if (header.secret) {
        return {
          name,
          value: encrypt(header.value),
          secret: true,
        };
      }

      // Обычный header
      return {
        name,
        value: header.value,
        secret: false,
      };
    });
}

module.exports = {
  encryptApiHeaders,
  maskApiHeaders,
  prepareApiHeadersForRun,
  updateApiHeaders
};