/** Определяет тип проверки и запускает соответствующий раннер с данными из конфига */

const { runPageSpeedCheck } = require("./runners/pagespeed/pageSpeedRunner");
const { runSeoCheck } = require("./runners/seo/seoRunner");
const { runApiCheck } = require("./runners/api/apiRunner");
const { runFullscreenCheck } = require("./runners/fullscreen/fullscreenRunner");

async function runCheckByType({
  type,
  urls,
  config,
  check,
  resultId,
  userId,
  updateBaseline = false,
}) {
  if (type === "pagespeed") {
    return runPageSpeedCheck({
      urls,
      config,
      check,
      resultId,
      userId,
    });
  }

  if (type === "seo") {
    return runSeoCheck({
      urls,
      config,
      check,
      resultId,
      userId,
    });
  }

  if (type === "api") {
  return runApiCheck({
    urls,
    config,
    check,
    resultId,
    userId,
  });
}

if (type === "fullscreen") {
  return runFullscreenCheck({
    urls,
    config,
    check,
    resultId,
    updateBaseline,
  });
}

  throw new Error(`Неизвестный тип проверки: ${type}`);
}

module.exports = {
  runCheckByType,
};