import { useState, useContext } from "react";
import { useDispatch } from "react-redux";
import LatestCheckResult from "../../components/checks/LatestCheckResult";
import SavedCheckSelect from "../../components/checks/SavedChecksSelect";
import { ThemeContext } from "../../components/contexts/ThemeContext";
import RunCheckNotice from "../../components/checks/RunCheckNotice";
import { runConfig } from "../../api/checksApi";
import {
  saveCheck,
  updateCheck,
  deleteCheck,
} from "../../features/check/checkSlice";
import { useDownloadAllResults } from "../../utils/useDownloadAllResults";
import CheckSchedule, {
  scheduleFromCheck,
} from "../../components/checks/CheckSchedule";

function Seo() {
  const { theme } = useContext(ThemeContext);
  const dispatch = useDispatch();

  const [name, setName] = useState("");
  const [urls, setUrls] = useState("");
  const [bot, setBot] = useState("google");
  const [withJsRender, setWithJsRender] = useState(false);

  const [selectedCheck, setSelectedCheck] = useState(null);
  const { downloadAllResults, isDownloading, downloadError } =
    useDownloadAllResults(selectedCheck?.id);
  const [notAllowed, setNotAllowed] = useState(false);
  const [runResult, setRunResult] = useState(null);
  const [isRunning, setIsRunning] = useState(false);

  const [nameError, setNameError] = useState(false);
  const [urlsError, setUrlsError] = useState(false);
  const [schedule, setSchedule] = useState(() => {
    return scheduleFromCheck(null);
  });
  const [scheduleMessage, setScheduleMessage] = useState("");

  // отделяем пойнты от base url (с проверкой подлинности url) для отдельного хранения пойнтов в БД
  function parseUrls(value) {
    // формируем массив urls
    const urlsArray = value
      .split("\n")
      .map((url) => url.trim())
      .filter(Boolean);

    if (urlsArray.length === 0) {
      return null;
    }
    // формируем из url-ов объекты
    try {
      const parsedUrls = urlsArray.map((url) => new URL(url));
      // хост первого элемента массива берем за образец, с которым будем сравнивать остальные
      const baseUrl = parsedUrls[0].origin;
      // проверяем соответствие origin
      const sameOrigin = parsedUrls.every((url) => url.origin === baseUrl);

      if (!sameOrigin) {
        return null;
      }
      // массив пойнтов
      const paths = parsedUrls.map((url) => url.pathname + url.search);
      // возвращаем baseUrl  и  массив пойнтов
      return {
        baseUrl,
        paths,
      };
    } catch {
      return null;
    }
  }
  // сохранение проверок
  async function handleSave() {
    setNameError(false);
    setUrlsError(false);

    if (!name.trim()) {
      setNameError(true);
      return;
    }

    const parsed = parseUrls(urls);

    if (!parsed) {
      setUrlsError(true);
      return;
    }

    const config = {
      bot,
      withJsRender,
    };

    const result = await dispatch(
      saveCheck({
        type: "seo",
        name,
        baseUrl: parsed.baseUrl,
        paths: parsed.paths,
        config,
        schedule,
      }),
    );
    if (saveCheck.fulfilled.match(result)) {
      applySavedCheck(result.payload);
      setNotAllowed(false);
      console.log("SEO конфиг сохранён");
    } else {
      setScheduleMessage(result.payload || "Не удалось сохранить конфиг");
    }
  }
  // вывод сохраненных проверок
  function handleSelectCheck(check) {
    setSelectedCheck(check);
    setNotAllowed(false);
    setRunResult(null);
    setNameError(false);
    setUrlsError(false);
    setSchedule(scheduleFromCheck(check));
    setScheduleMessage("");
    if (!check) {
      setName("");
      setUrls("");
      setBot("google");
      setWithJsRender(false);
      return;
    }

    setName(check.name);

    const urlsString = check.paths
      .map((path) => `${check.baseUrl}${path}`)
      .join("\n");

    setUrls(urlsString);

    setBot(check.config.bot);
    setWithJsRender(check.config.withJsRender);
  }
  // изменение конфига
  async function handleUpdate() {
    if (!selectedCheck) {
      return;
    }

    setNameError(false);
    setUrlsError(false);

    if (!name.trim()) {
      setNameError(true);
      return;
    }

    const parsed = parseUrls(urls);

    if (!parsed) {
      setUrlsError(true);
      return;
    }

    const config = {
      bot,
      withJsRender,
    };

    const result = await dispatch(
      updateCheck({
        id: selectedCheck.id,
        type: "seo",
        name,
        baseUrl: parsed.baseUrl,
        paths: parsed.paths,
        config,
        schedule,
      }),
    );

    if (updateCheck.fulfilled.match(result)) {
      applySavedCheck(result.payload);
      console.log("SEO конфиг обновлён");
      setNotAllowed(false);
    } else {
      setScheduleMessage(result.payload || "Не удалось обновить конфиг");
    }
    
  }

  // запуск выбранной проверки
  async function handleRunCheck() {
  if (!selectedCheck?.id || notAllowed || isRunning) {
    return;
  }

  setIsRunning(true);
  setRunResult(null);

  try {
    const data = await runConfig(selectedCheck.id);
    setRunResult(data);
  } catch (error) {
    // Показываем ошибку пользователю в том же поле.
    setRunResult({
      summary: `Не удалось выполнить проверку: ${error.message}`,
    });
  } finally {
    // Убираем индикатор после ответа или ошибки.
    setIsRunning(false);
  }
}

  // удаление выбранного конфига
  async function handleDelete() {
    if (!selectedCheck) {
      return;
    }

    const confirmed = window.confirm(`Удалить конфиг "${selectedCheck.name}"?`);

    if (!confirmed) {
      return;
    }

    const result = await dispatch(deleteCheck(selectedCheck.id));

    if (deleteCheck.fulfilled.match(result)) {
      setSelectedCheck(null);
      setRunResult(null)
      setName("");
      setUrls("");
      setBot("google");
      setWithJsRender(false);

      console.log("SEO конфиг удалён");
    }
  }

  // Восстанавливает сохранённый конфиг и показывает ошибку расписания.
  function applySavedCheck(data) {
    const draftSchedule = schedule;

    handleSelectCheck(data.check);
    setNotAllowed(false);
    setScheduleMessage(data.scheduleError || "");

    if (data.scheduleError) {
      // Оставляем введённые настройки для повторного сохранения.
      setSchedule(draftSchedule);
      setNotAllowed(true);
    }
  }

  return (
    <div className="container py-4">
      <h1 className="mb-4">SEO Check</h1>

      <div
        className={`card mb-4 ${theme === "dark" ? "border-light text-white dark-card-bg" : "border-dark light-card-bg"}`}
      >
        <div className="card-body">
          {/* URLs */}
          <div className="mb-3">
            <label className="form-label">URLs</label>
            <textarea
              className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
              rows="5"
              placeholder={`https://example.com/\nhttps://example.com/blog\nhttps://example.com/support`}
              value={urls}
              onChange={(e) => {
                setUrls(e.target.value);
                setUrlsError(false);
                setNotAllowed(true);
              }}
            />
            {urlsError && (
              <div className="text-danger mt-1">
                Введите корректные URL одного сайта
              </div>
            )}
            <div className="form-text">Enter one URL per line.</div>
          </div>

          {/* Bot settings */}
          <div className="row mb-4">
            <div className="col-md-6">
              <label className="form-label">Bot</label>
              <select
                className={`form-select ${
                  theme === "dark"
                    ? "dark-select text-white border-light dark-input"
                    : ""
                }`}
                value={bot}
                onChange={(e) => {
                  setBot(e.target.value);
                  setNotAllowed(true);
                }}
              >
                <option className="options-text" value="google">
                  Googlebot
                </option>
                <option className="options-text" value="bing">
                  Bingbot
                </option>
                <option className="options-text" value="yandex">
                  YandexBot
                </option>
                <option className="options-text" value="chrome">
                  Chrome
                </option>
              </select>
            </div>

            <div className="col-md-6 d-flex align-items-end">
              <div className="form-check mb-2">
                <input
                  id="withJsRender"
                  type="checkbox"
                  className={`form-check-input  ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                  checked={withJsRender}
                  onChange={(e) => {
                    setWithJsRender(e.target.checked);
                    setNotAllowed(true);
                  }}
                />

                <label className="form-check-label" htmlFor="withJsRender">
                  JS render with Playwright
                </label>
              </div>
            </div>
          </div>

          {/* Buttons */}

          <div className="mb-4 d-flex gap-4">
            <button
              className="btn btn-primary"
              type="button"
              onClick={handleRunCheck}
              disabled={!selectedCheck?.id || notAllowed}
            >
              Run Seo check
            </button>
            <button
              className="btn btn-primary"
              type="button"
              onClick={handleSave}
              disabled={selectedCheck !== null}
            >
              Save Config
            </button>
            <div className="select-size d-flex flex-column">
              <input
                type="text"
                id="check_name"
                className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                placeholder="check name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setNameError(false);
                  setNotAllowed(true);
                }}
              />

              {nameError && (
                <div className="text-danger mt-1">
                  Введите название проверки
                </div>
              )}
            </div>
            <>
              <SavedCheckSelect type="seo" onSelect={handleSelectCheck} />
            </>
          </div>
          {/*Schedule block */}
          {selectedCheck && (
            <CheckSchedule
              value={schedule}
              onChange={(nextSchedule) => {
                setSchedule(nextSchedule);
                setNotAllowed(true);
              }}
            />
          )}
          {scheduleMessage && (
            <div className="alert alert-warning" role="alert">
              {scheduleMessage}
            </div>
          )}
          {/* Update/Delete button/*/}
          <div className={`m-6  gap-4 ${selectedCheck ? "d-flex" : "d-none"}`}>
            <>
              <button
                className="btn btn-primary"
                type="button"
                onClick={handleUpdate}
              >
                Save Changes
              </button>

              <button
                className="btn btn-danger"
                type="button"
                onClick={handleDelete}
              >
                Delete Config
              </button>
            </>
          </div>
          <>
            <RunCheckNotice
              savedCheckId={selectedCheck?.id}
              notAllowed={notAllowed}
            />
          </>

          {/* Current result */}
          <div className="mb-4">
            <label className="form-label">Current result</label>
            <textarea
              className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
              rows="14"
              placeholder="SEO summary will be displayed here..."
              value={isRunning ? "Проверка выполняется…" : runResult?.reportText || ""}
              readOnly
        
            />
          </div>
        </div>
      </div>
      <div className="d-flex gap-3">
        <LatestCheckResult
          checkId={selectedCheck?.id}
          refreshKey={runResult?.resultId}
        />

        <button
          type="button"
          className="btn btn-outline-primary"
          disabled={!selectedCheck?.id || isDownloading}
          onClick={downloadAllResults}
        >
          {isDownloading ? "Подготовка файла..." : "Download All Results"}
        </button>
      </div>
      {downloadError && (
        <div className="text-danger mt-2" role="alert">
          {downloadError}
        </div>
      )}
    </div>
  );
}

export default Seo;
