const fs = require("node:fs/promises");
const path = require("node:path");

const { prepareCheckRun } = require("./prepareCheckRun");
const { runCheckByType } = require("./checkRunService");

function createCheckExecutionService(db) {
  let busy = false;

  function getRow(sql, params) {
    return new Promise((resolve, reject) => {
      db.get(sql, params, (error, row) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(row);
      });
    });
  }

  function runSql(sql, params) {
    return new Promise((resolve, reject) => {
      db.run(sql, params, function (error) {
        if (error) {
          reject(error);
          return;
        }

        resolve({
          lastID: this.lastID,
          changes: this.changes,
        });
      });
    });
  }

  async function executeSavedCheck({
    checkId,
    userId,
    options = {},
  }) {
    if (!Number.isInteger(checkId) || checkId <= 0) {
      const error = new Error("Некорректный id проверки");
      error.status = 400;
      throw error;
    }

    if (busy) {
      const error = new Error(
        "Сейчас выполняется другая проверка. Дождитесь её завершения.",
      );
      error.status = 409;
      throw error;
    }

    busy = true;

    let resultId = null;
    let runStartedMs = null;
    let resultSaved = false;

    try {
      const check = await getRow(
        "select * from saved_checks where id = ? and user_id = ?",
        [checkId, userId],
      );

      if (!check) {
        const error = new Error("Конфиг не найден");
        error.status = 404;
        throw error;
      }

      const {
        config,
        urlsForRun,
        pathsForRun,
        updateBaseline,
      } = prepareCheckRun(check, options);

      const startedAt = new Date().toISOString();

      const inserted = await runSql(
        `insert into check_results (
          user_id,
          check_id,
          type,
          base_url,
          paths_json,
          status,
          started_at
        ) values (?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          checkId,
          check.type,
          check.base_url,
          JSON.stringify(pathsForRun),
          "running",
          startedAt,
        ],
      );

      resultId = inserted.lastID;
      runStartedMs = Date.now();

      const runResult = await runCheckByType({
        type: check.type,
        urls: urlsForRun,
        config,
        check,
        resultId,
        userId,
        updateBaseline,
      });

      const finishedAt = new Date().toISOString();
      const durationMs = Date.now() - runStartedMs;

      const status = runResult.status || "passed";
      const summary = runResult.summary || "";
      const reportText = runResult.reportText || summary;
      const rawResult = runResult.rawResult || runResult;

      const runDirectory = path.posix.join(
        "reports",
        `user-${userId}`,
        check.type,
        `check-${checkId}`,
      );

      const resultFilePath = path.posix.join(
        runDirectory,
        `run-${resultId}-result.json`,
      );

      const reportFilePath = path.posix.join(
        runDirectory,
        `run-${resultId}-summary.md`,
      );

      await fs.mkdir(
        path.join(process.cwd(), runDirectory),
        { recursive: true },
      );

      await fs.writeFile(
        path.join(process.cwd(), resultFilePath),
        JSON.stringify(rawResult, null, 2),
        "utf8",
      );

      await fs.writeFile(
        path.join(process.cwd(), reportFilePath),
        reportText,
        "utf8",
      );

      const screenshotDirPath =
        runResult.screenshotDirPath || null;

      const diffScreenshotDirPath =
        runResult.diffScreenshotDirPath || null;

      await runSql(
        `update check_results
         set status = ?,
             summary = ?,
             result_file_path = ?,
             report_file_path = ?,
             screenshot_dir_path = ?,
             diff_screenshot_dir_path = ?,
             finished_at = ?,
             duration_ms = ?
         where id = ? and user_id = ?`,
        [
          status,
          summary,
          resultFilePath,
          reportFilePath,
          screenshotDirPath,
          diffScreenshotDirPath,
          finishedAt,
          durationMs,
          resultId,
          userId,
        ],
      );

      resultSaved = true;

      const previousResultUpdated =
        check.type === "pagespeed" && status === "passed";

      if (previousResultUpdated) {
        await runSql(
          `update saved_checks
           set last_run_at = ?,
               previous_result_file_path = ?,
               updated_at = current_timestamp
           where id = ? and user_id = ?`,
          [finishedAt, resultFilePath, checkId, userId],
        );
      } else {
        await runSql(
          `update saved_checks
           set last_run_at = ?,
               updated_at = current_timestamp
           where id = ? and user_id = ?`,
          [finishedAt, checkId, userId],
        );
      }

      return {
        message: "Проверка выполнена",
        resultId,
        checkId,
        type: check.type,
        status,
        summary,
        reportText,
        rawResult,
        resultFilePath,
        reportFilePath,
        screenshotDirPath,
        diffScreenshotDirPath,
        previousResultUpdated,
      };
    } catch (error) {
      
      if (resultId !== null && !resultSaved) {
        const summary =
          `Ошибка запуска проверки: ${error.message}`;

        try {
          await runSql(
            `update check_results
             set status = ?,
                 summary = ?,
                 finished_at = ?,
                 duration_ms = ?
             where id = ? and user_id = ?`,
            [
              "failed",
              summary,
              new Date().toISOString(),
              Date.now() - runStartedMs,
              resultId,
              userId,
            ],
          );
        } catch (saveError) {
          console.error(
            "Не удалось записать ошибку проверки:",
            saveError.message,
          );
        }

        error.responseBody = {
          message: "Ошибка запуска проверки",
          resultId,
          status: "failed",
          summary,
        };
      }

      throw error;
    } finally {
      busy = false;
    }
  }

  return {
    executeSavedCheck,
    isBusy: () => busy,
  };
}

module.exports = {
  createCheckExecutionService,
};