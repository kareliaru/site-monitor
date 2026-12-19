const fs = require("node:fs/promises");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");

const FULLSCREEN_ROOT = path.resolve(__dirname, "../../storage/fullscreen");

// Выполняет SELECT и возвращает массив записей.
function getRows(db, sql, params) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (error, rows) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(rows);
    });
  });
}

// Добавляет HTTP-статус к ошибке экспорта.
function exportError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Форматирует серверную дату без изменения часового пояса.
function formatDate(value) {
  return value
    ? value.replace("T", " ").replace(/Z$/, "") + " UTC"
    : "не указано";
}

// Читает отчёт только из папки соответствующего конфига.
async function readReport(row) {
  if (!row.report_file_path) {
    return null;
  }

  const directory = path.resolve(
    process.cwd(),
    "reports",
    `user-${row.user_id}`,
    row.type,
    `check-${row.check_id}`,
  );

  const filePath = path.resolve(process.cwd(), row.report_file_path);

  if (path.dirname(filePath) !== directory) {
    throw exportError("Некорректный путь отчёта", 500);
  }

  try {
    return await fs.readFile(filePath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }

    throw error;
  }
}

// Читает PNG только из папки конкретного прогона.
async function collectDiffs(row, archiveFiles) {
  if (!row.diff_screenshot_dir_path) {
    return "";
  }

  const expectedDirectory = path.join(
    FULLSCREEN_ROOT,
    String(row.check_id),
    "diff",
    `run-${row.id}`,
  );

  const storedDirectory = path.resolve(
    process.cwd(),
    row.diff_screenshot_dir_path,
  );

  if (storedDirectory !== expectedDirectory) {
    return "\nDiff этого прогона недоступен: старая структура хранения.\n";
  }

  let entries;

  try {
    entries = await fs.readdir(expectedDirectory, {
      withFileTypes: true,
    });
  } catch (error) {
    if (error.code === "ENOENT") {
      return "\nDiff этого прогона больше не хранится.\n";
    }

    throw error;
  }

  const links = [];
  let missing = false;

  entries.sort((first, second) => {
    return first.name.localeCompare(second.name);
  });

  for (const entry of entries) {
    if (!entry.isFile() || !/^[a-f0-9]{64}\.png$/.test(entry.name)) {
      continue;
    }

    try {
      const buffer = await fs.readFile(
        path.join(expectedDirectory, entry.name),
      );

      const archivePath = `diff/run-${row.id}/${entry.name}`;

      archiveFiles.push({
        name: archivePath,
        content: buffer,
      });

      links.push(
        `Файл: ${entry.name}`,
        "",
        `![Diff прогона №${row.id}](${archivePath})`,
        "",
      );
    } catch (error) {
      // Новый запуск мог удалить старый diff во время чтения.
      if (error.code !== "ENOENT") {
        throw error;
      }

      missing = true;
    }
  }

  if (links.length === 0) {
    return "\nDiff этого прогона больше не хранится.\n";
  }

  if (missing) {
    links.push("Часть diff уже удалена следующим запуском.", "");
  }

  return ["", "### Изображения различий", "", ...links].join("\n");
}

// Собирает историю или один прогон и отправляет файл пользователю.
async function exportCheckResults({ db, userId, checkId, resultId, res }) {
  const checks = await getRows(
    db,
    "select id, type from saved_checks where id = ? and user_id = ?",
    [checkId, userId],
  );

  if (checks.length === 0) {
    throw exportError("Конфиг не найден", 404);
  }

  const check = checks[0];
  const params = [checkId, userId];

  let sql = `
    select *
    from check_results
    where check_id = ? and user_id = ?
  `;

  if (resultId !== null) {
    sql += " and id = ?";
    params.push(resultId);
  }

  sql += " order by id asc";

  const rows = await getRows(db, sql, params);

  if (rows.length === 0) {
    throw exportError("Результаты не найдены", 404);
  }

  if (resultId !== null && rows[0].status === "running") {
    throw exportError("Проверка ещё выполняется", 409);
  }

  const archiveFiles = [];
  const sections = [];

  if (resultId === null) {
    sections.push(
      `# Все результаты конфига №${checkId}`,
      "",
      `Количество запусков: ${rows.length}`,
      "",
    );
  }

  for (const row of rows) {
    sections.push(
      `${resultId === null ? "##" : "#"} Результат проверки №${row.id}`,
      "",
      `Конфиг: №${checkId}`,
      `Начало: ${formatDate(row.started_at)}`,
      `Завершение: ${formatDate(row.finished_at)}`,
      `Статус: ${row.status}`,
      "",
    );

    if (row.status === "running") {
      sections.push("Проверка ещё выполняется.");
    } else {
      const report = await readReport(row);

      sections.push(
        report ??
          [
            row.summary || "Краткое описание отсутствует.",
            "",
            "Подробный файл отчёта отсутствует.",
          ].join("\n"),
      );

      if (check.type === "fullscreen") {
        sections.push(await collectDiffs(row, archiveFiles));
      }
    }

    sections.push("", "---", "");
  }

  const content = sections.join("\n");

  const fileName =
    resultId === null
      ? `check-${checkId}-all-results`
      : `check-${checkId}-run-${resultId}-report`;

  if (check.type !== "fullscreen") {
    res.attachment(`${fileName}.md`);
    res.type("text/markdown");
    res.send(content);
    return;
  }

  
  const { ZipArchive } = await import("archiver");

  const archive = new ZipArchive({
    zlib: { level: 6 },
  });

  archive.on("warning", (error) => {
    archive.destroy(error);
  });

  res.attachment(`${fileName}.zip`);
  res.type("application/zip");

  const transfer = pipeline(archive, res);

  // Обработчик регистрируется до начала формирования архива.
  transfer.catch(() => {});

  archive.append(content, { name: "report.md" });

  for (const file of archiveFiles) {
    archive.append(file.content, { name: file.name });
  }

  await Promise.all([archive.finalize(), transfer]);
}

module.exports = {
  exportCheckResults,
};
