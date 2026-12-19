import { useContext, useState } from "react";
import { useDispatch } from "react-redux";
import { ThemeContext } from "../../components/contexts/ThemeContext";
import SavedCheckSelect from "../../components/checks/SavedChecksSelect";
import RunCheckNotice from "../../components/checks/RunCheckNotice";
import LatestCheckResult from "../../components/checks/LatestCheckResult";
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

function PageSpeed() {
  const { theme } = useContext(ThemeContext);
  const dispatch = useDispatch();
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");

  const [runResult, setRunResult] = useState(null);
  const [isRunning, setIsRunning] = useState(false);

  const [selectedCheck, setSelectedCheck] = useState(null);
  const { downloadAllResults, isDownloading, downloadError } =
    useDownloadAllResults(selectedCheck?.id);

  const [nameError, setNameError] = useState(false);
  const [urlError, setUrlError] = useState(false);
  const [notAllowed, setNotAllowed] = useState(false);
  const [schedule, setSchedule] = useState(() => {
    return scheduleFromCheck(null);
  });
  const [scheduleMessage, setScheduleMessage] = useState("");

  function isValidUrl(value) {
    try {
      const url = new URL(value);

      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }



  async function handleSave() {
    setNameError(false);
    setUrlError(false);

    if (!name.trim()) {
      setNameError(true);
      return;
    }

    if (!isValidUrl(baseUrl)) {
      setUrlError(true);
      return;
    }

    const result = await dispatch(
      saveCheck({
        type: "pagespeed",
        name,
        baseUrl,
        paths: [],
        config: {},
        schedule,
      }),
    );

    if (saveCheck.fulfilled.match(result)) {
      applySavedCheck(result.payload);
      setNotAllowed(false);
      console.log("PageSpeed конфиг сохранён");
    } else {
      setScheduleMessage(result.payload || "Не удалось сохранить конфиг");
    }
  }

  function handleSelectCheck(check) {
    setSelectedCheck(check);
    setSchedule(scheduleFromCheck(check));
    setScheduleMessage("");
    if (!check) {
      setName("");
      setBaseUrl("");
      setNameError(false);
      setUrlError(false);
      return;
    }
    setRunResult(null);
    setName(check.name);
    setBaseUrl(check.baseUrl);

    setNameError(false);
    setUrlError(false);
  }

  async function handleUpdate() {
    if (!selectedCheck) {
      return;
    }
    setRunResult(null);
    if (!name.trim()) {
      setNameError(true);
      return;
    }

    if (!isValidUrl(baseUrl)) {
      setUrlError(true);
      return;
    }

    const result = await dispatch(
      updateCheck({
        id: selectedCheck.id,
        type: "pagespeed",
        name,
        baseUrl,
        paths: [],
        config: {},
        schedule,
      }),
    );

    if (updateCheck.fulfilled.match(result)) {
      applySavedCheck(result.payload);
      console.log("PageSpeed конфиг обновлён");
      setNotAllowed(false);
    } else {
      setScheduleMessage(result.payload || "Не удалось обновить конфиг");
    }
  }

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
      setNotAllowed(false);
      setName("");
      setBaseUrl("");

      console.log("PageSpeed конфиг удалён");
    }
  }
  // запуск проверки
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
    <div className="flex-grow-1 p-4">
      <div className="container">
        <h1 className="mb-4">PageSpeed Check</h1>

        <div
          className={`card mb-4 ${theme === "dark" ? "border-light text-white dark-card-bg" : "border-dark light-card-bg"}`}
        >
          <div className="card-body">
            {/* URL */}
            <div className="mb-3">
              <label className="form-label">Page URL</label>
              <input
                type="text"
                className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                placeholder="https://example.com"
                value={baseUrl}
                onChange={(e) => {
                  setBaseUrl(e.target.value);
                  setUrlError(false);
                  setNotAllowed(true);
                }}
              />
              {urlError && (
                <div className="text-danger mt-1">Введите корректный URL</div>
              )}
            </div>

            {/* Run/save button/*/}
            <div className="mb-4 d-flex gap-4">
              <button
                className="btn btn-primary"
                type="button"
                disabled={!selectedCheck?.id || notAllowed}
                onClick={handleRunCheck}
              >
                Run PS check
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
                <SavedCheckSelect
                  type="pagespeed"
                  onSelect={handleSelectCheck}
                />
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
            <div
              className={`m-6  gap-4 ${selectedCheck ? "d-flex" : "d-none"}`}
            >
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
            {/* Result */}
            <div className="mb-3">
              <label className="form-label">Result</label>
              <textarea
                className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                rows="14"
                placeholder="PageSpeed summary will be displayed here..."
                value={isRunning ? "Проверка выполняется…" : runResult?.reportText || ""}
                readOnly
              />
            </div>
          </div>
        </div>
      </div>
      <div className=" ms-2 mt-3 d-flex gap-3">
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

export default PageSpeed;
