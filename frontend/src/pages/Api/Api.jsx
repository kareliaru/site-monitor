import { useContext, useState } from "react";
import { ThemeContext } from "../../components/contexts/ThemeContext";
import { useDispatch, useSelector } from "react-redux";
import SavedCheckSelect from "../../components/checks/SavedChecksSelect";
import RunCheckNotice from "../../components/checks/RunCheckNotice";
import LatestCheckResult from "../../components/checks/LatestCheckResult";
import {
  saveCheck,
  updateCheck,
  deleteCheck,
} from "../../features/check/checkSlice";
import { runConfig } from "../../api/checksApi";
import { useDownloadAllResults } from "../../utils/useDownloadAllResults";
import CheckSchedule, {
  scheduleFromCheck,
} from "../../components/checks/CheckSchedule";

function ApiPage() {
  const { theme } = useContext(ThemeContext);
  const dispatch = useDispatch();
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [paths, setPaths] = useState([]);
  const [method, setMethod] = useState("GET");
  const [requestBody, setRequestBody] = useState("");
  const [expectedStatus, setExpectedStatus] = useState(200);
  const [expectedText, setExpectedText] = useState("");
  const [expectedFormat, setExpectedFormat] = useState("Any");
  const [selectedCheck, setSelectedCheck] = useState(null);
  const { downloadAllResults, isDownloading, downloadError } =
    useDownloadAllResults(selectedCheck?.id);
  const [headers, setHeaders] = useState([
    {
      name: "",
      value: "",
      secret: false,
    },
  ]);
  const [runResult, setRunResult] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [notAllowed, setNotAllowed] = useState(false);

  const [urlError, setUrlError] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [statusError, setStatusError] = useState(false);
  const [jsonError, setJsonError] = useState("");
  const [schedule, setSchedule] = useState(() => {
    return scheduleFromCheck(null);
  });
  const [scheduleMessage, setScheduleMessage] = useState("");

  // валидация инпут baseUrl
  function isValidUrl(value) {
    try {
      const url = new URL(value);

      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  }
  // валидация json textarea
  function parseJson(value) {
    if (!value.trim()) {
      return {};
    }

    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  // управление headers
  function handleHeaderChange(index, field, value) {
    setHeaders((prevHeaders) =>
      prevHeaders.map((header, i) =>
        i === index
          ? {
              ...header,
              [field]: value,
            }
          : header,
      ),
    );

    setNotAllowed(true);
  }

  function addHeader() {
    setHeaders((prevHeaders) => [
      ...prevHeaders,
      {
        name: "",
        value: "",
        secret: false,
      },
    ]);

    setNotAllowed(true);
  }

  function removeHeader(index) {
    setHeaders((prevHeaders) => prevHeaders.filter((_, i) => i !== index));

    setNotAllowed(true);
  }
  // сохранение конфига
  async function handleSave() {
    setNameError(false);
    setUrlError(false);
    setStatusError(false);
    setJsonError("");

  
    const preparedHeaders = headers.filter(
      (header) => header.name.trim() && header.value.trim(),
    );

    const parsedBody = parseJson(requestBody);

    if (parsedBody === null) {
      setJsonError("Некорректный JSON в Request body");
      return;
    }

    if (!name.trim()) {
      setNameError(true);
      return;
    }

    if (!isValidUrl(baseUrl)) {
      setUrlError(true);
      return;
    }

    if (expectedStatus < 100 || expectedStatus > 599) {
      setStatusError(true);
      return;
    }

    const config = {
      method,
      requestBody: parsedBody,
      expectedStatus,
      expectedText,
      expectedFormat,
      headers: preparedHeaders,
    };

    const result = await dispatch(
      saveCheck({
        type: "api",
        name,
        baseUrl,
        paths,
        config,
        schedule,
      }),
    );
    if (saveCheck.fulfilled.match(result)) {
      applySavedCheck(result.payload);
      console.log("Api конфиг сохранён");
      setNotAllowed(false);
    } else {
      setScheduleMessage(result.payload || "Не удалось сохранить конфиг");
    }
  }

  // заполнение полей из выбранного конфига

  function handleSelectCheck(check) {
    setScheduleMessage("");
    if (!check) {
      setSelectedCheck(null);
      setName("");
      setBaseUrl("");
      setMethod("GET");
      setRequestBody("");
      setExpectedStatus(200);
      setExpectedText("");
      setExpectedFormat("Any");
      setHeaders([
        {
          name: "",
          value: "",
          secret: false,
        },
      ]);
      setRunResult(null);
      setNotAllowed(false);

      return;
    }

    setSelectedCheck(check);

    setName(check.name || "");
    setBaseUrl(check.baseUrl || "");
    setMethod(check.config?.method || "GET");
    setSchedule(scheduleFromCheck(check));
    setRequestBody(
      check.config?.requestBody
        ? JSON.stringify(check.config.requestBody, null, 2)
        : "",
    );

    setExpectedStatus(check.config?.expectedStatus ?? 200);

    setExpectedText(check.config?.expectedText || "");

    setExpectedFormat(check.config?.expectedFormat || "Any");

    if (
      Array.isArray(check.config?.headers) &&
      check.config.headers.length > 0
    ) {
      setHeaders(check.config.headers);
    } else {
      setHeaders([
        {
          name: "",
          value: "",
          secret: false,
        },
      ]);
    }

    setRunResult(null);
    setNotAllowed(false);
  }
  // изменение сохраненного конфига
  async function handleUpdate() {
    if (!selectedCheck) {
      return;
    }

    setJsonError("");

    const preparedHeaders = headers.filter(
      (header) =>
        header.name.trim() && (header.value.trim() || header.hasValue),
    );

    const parsedBody = parseJson(requestBody);

    if (parsedBody === null) {
      setJsonError("Некорректный JSON в Request body");
      return;
    }

    if (!name.trim()) {
      setNameError(true);
      return;
    }

    if (!isValidUrl(baseUrl)) {
      setUrlError(true);
      return;
    }

    if (expectedStatus < 100 || expectedStatus > 599) {
      setStatusError(true);
      return;
    }

    const config = {
      method,
      requestBody: parsedBody,
      expectedStatus,
      expectedText,
      expectedFormat,
      headers: preparedHeaders,
    };

    const result = await dispatch(
      updateCheck({
        id: selectedCheck.id,
        type: "api",
        name,
        baseUrl,
        paths: [],
        config,
        schedule,
      }),
    );

    if (updateCheck.fulfilled.match(result)) {
      applySavedCheck(result.payload);
      setNotAllowed(false);
      console.log("Api конфиг обновлён");
    } else {
      setScheduleMessage(result.payload || "Не удалось обновить конфиг");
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
      setNotAllowed(false);
      setName("");
      setBaseUrl("");
      setMethod("GET");
      setRequestBody("");
      setHeaders([
        {
          name: "",
          value: "",
          secret: false,
        },
      ]);
      setJsonError("");
      setExpectedStatus(200);
      setExpectedText("");
      setExpectedFormat("Any");

      console.log("Конфиг удалён");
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

  const apiResult = runResult?.rawResult?.results?.[0];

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
    <div className={`container py-4 ${theme === "dark" && "text-white"}`}>
      <h1 className="m-6">API Check</h1>

      {/* Request block */}
      <div
        className={`card m-6 ${theme === "dark" ? "border-light text-white dark-card-bg" : "border-dark light-card-bg"}`}
      >
        <div className="card-header">Request</div>

        <div className="card-body">
          {/* Method + URL */}
          <div className="d-flex-column">
            <div className="input-group mb-3 ">
              <button
                className="btn btn-outline-secondary dropdown-toggle"
                type="button"
                data-bs-toggle="dropdown"
                aria-expanded="false"
              >
                {method}
              </button>

              <ul className="dropdown-menu">
                <li>
                  <button
                    className="dropdown-item"
                    type="button"
                    onClick={() => {
                      setMethod("GET");
                      setNotAllowed(true);
                    }}
                  >
                    GET
                  </button>
                </li>

                <li>
                  <button
                    className="dropdown-item"
                    type="button"
                    onClick={() => {
                      setMethod("POST");
                      setNotAllowed(true);
                    }}
                  >
                    POST
                  </button>
                </li>

                <li>
                  <button
                    className="dropdown-item"
                    type="button"
                    onClick={() => {
                      setMethod("PUT");
                      setNotAllowed(true);
                    }}
                  >
                    PUT
                  </button>
                </li>

                <li>
                  <button
                    className="dropdown-item"
                    type="button"
                    onClick={() => {
                      setMethod("DELETE");
                      setNotAllowed(true);
                    }}
                  >
                    DELETE
                  </button>
                </li>
              </ul>

              <input
                type="text"
                className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                placeholder="https://example.com/api/users"
                value={baseUrl}
                onChange={(e) => {
                  setBaseUrl(e.target.value);
                  setUrlError(false);
                  setNotAllowed(true);
                }}
              />
            </div>
            {urlError && (
              <div className="text-danger mt-1">
                Введите корректный URL, например https://example.com/api/users
              </div>
            )}
          </div>

          {/* Headers */}
          <div className="mb-3">
            <label className="form-label">Headers</label>

            {headers.map((header, index) => (
              <div className="d-flex gap-2 mb-2 align-items-center" key={index}>
                <input
                  type="text"
                  className={`form-control ${
                    theme === "dark"
                      ? "border-light text-white dark-input-bg dark-input"
                      : "border-dark"
                  }`}
                  placeholder="Header name"
                  value={header.name}
                  onChange={(e) =>
                    handleHeaderChange(index, "name", e.target.value)
                  }
                />

                <input
                  type={header.secret ? "password" : "text"}
                  className={`form-control ${
                    theme === "dark"
                      ? "border-light text-white dark-input-bg dark-input"
                      : "border-dark"
                  }`}
                  placeholder="Header value"
                  value={header.value}
                  onChange={(e) =>
                    handleHeaderChange(index, "value", e.target.value)
                  }
                />

                <div className="form-check">
                  <input
                    className="form-check-input"
                    type="checkbox"
                    checked={header.secret}
                    onChange={(e) =>
                      handleHeaderChange(index, "secret", e.target.checked)
                    }
                  />

                  <label className="form-check-label">Secret</label>
                </div>

                <button
                  type="button"
                  className="btn btn-outline-danger"
                  onClick={() => removeHeader(index)}
                >
                  ×
                </button>
              </div>
            ))}

            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={addHeader}
            >
              + Add header
            </button>
          </div>

          {/* Body */}
          <div className="mb-3">
            <label className="form-label">Request body (json only)</label>

            <textarea
              className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
              rows="8"
              value={requestBody}
              onChange={(e) => {
                setRequestBody(e.target.value);
                setJsonError("");
                setNotAllowed(true);
              }}
              placeholder='{"name": "Ivan", "role": "qa"}'
            />
            <div className="form-text">Enter body as JSON.</div>
            {jsonError && <div className="text-danger mt-1">{jsonError}</div>}
          </div>
        </div>
      </div>

      {/* Expectations block */}
      <div
        className={`card m-6 ${theme === "dark" ? "border-light text-white dark-card-bg" : "border-dark light-card-bg"}`}
      >
        <div className="card-header">Expected values</div>

        <div className="card-body">
          <div className="row g-3">
            {/* Expected status code */}
            <div className="col-md-4">
              <label className="form-label">Expected status code</label>

              <input
                type="number"
                className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                placeholder="200"
                value={expectedStatus}
                onChange={(e) => {
                  setExpectedStatus(Number(e.target.value));
                  setStatusError(false);
                  setNotAllowed(true);
                }}
              />
              {statusError && (
                <div className="text-danger mt-1">Не верный Status code</div>
              )}
            </div>

            {/* Expected text */}
            <div className="col-md-4">
              <label className="form-label">Expected text in response</label>

              <input
                type="text"
                className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                placeholder="success"
                value={expectedText}
                onChange={(e) => {
                  setExpectedText(e.target.value);
                  setNotAllowed(true);
                }}
              />
            </div>

            {/* Expected response format */}
            <div className="col-md-4">
              <label className="form-label">Expected response format</label>

              <select
                className={`form-select ${theme === "dark" ? "dark-select text-white border-light dark-input" : ""}`}
                value={expectedFormat}
                onChange={(e) => {
                  setExpectedFormat(e.target.value);
                  setNotAllowed(true);
                }}
              >
                <option className="options-text" value="Any">
                  Any
                </option>
                <option className="options-text" value="JSON">
                  JSON
                </option>
                <option className="options-text" value="XML">
                  XML
                </option>
                <option className="options-text" value="HTML">
                  HTML
                </option>
                <option className="options-text" value="Text">
                  Text
                </option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Run/save button/*/}
      <div className="m-6 d-flex gap-4">
        <button
          className="btn btn-primary"
          type="button"
          disabled={!selectedCheck?.id || notAllowed}
          onClick={handleRunCheck}
        >
          Run API check
        </button>
        <button
          className="btn btn-primary"
          type="button"
          onClick={handleSave}
          disabled={selectedCheck !== null}
        >
          Save Config
        </button>
        <div className="select-size">
          <input
            type="text"
            id="check_name"
            className={`form-control  ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
            placeholder="check name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameError(false);
              setNotAllowed(true);
            }}
          />
          {nameError && (
            <div className="text-danger mt-1">Введите название проверки</div>
          )}
        </div>
        <>
          <SavedCheckSelect type="api" onSelect={handleSelectCheck} />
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

      {/* Response block */}
      <div
        className={`card m-6 ${theme === "dark" ? "border-light text-white dark-card-bg" : "border-dark light-card-bg"}`}
      >
        <div className="card-header">Response</div>

        <div className="card-body">
          <div className="d-flex flex-wrap gap-4 mb-3">
            <div>
              Status:{" "}
              <strong>{apiResult?.checks?.status?.actual ?? "-"}</strong>
            </div>

            <div>
              Time:{" "}
              <strong>
                {apiResult?.elapsedMs != null
                  ? `${apiResult.elapsedMs} ms`
                  : "-"}
              </strong>
            </div>

            <div>
              Format:{" "}
              <strong>{apiResult?.checks?.format?.actual ?? "-"}</strong>
            </div>
          </div>

          <textarea
            className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark "}`}
            rows="10"
            readOnly
            placeholder="Response body will be here..."
            value={
              isRunning ? "Проверка выполняется…" : runResult?.rawResult?.results?.[0]?.responsePreview || "" }
          />
        </div>
      </div>

      {/* Test results block */}
      <div
        className={`card ${theme === "dark" ? "border-light text-white dark-card-bg" : "border-dark light-card-bg"}`}
      >
        <div className="card-header">Test results</div>

        <div className="card-body">
          <table
            className={`table table-bordered align-middle mb-0 ${theme === "dark" ? "dark-table" : ""}`}
          >
            <thead>
              <tr>
                <th>Check</th>
                <th>Expected</th>
                <th>Actual</th>
                <th>Result</th>
              </tr>
            </thead>

            <tbody>
              {/* Status */}
              <tr>
                <td>Status code</td>

                <td>{apiResult?.checks?.status?.expected ?? "-"}</td>

                <td>{apiResult?.checks?.status?.actual ?? "-"}</td>

                <td>
                  {!apiResult ? (
                    <span className="badge text-bg-secondary">NOT RUN</span>
                  ) : apiResult.checks.status.passed ? (
                    <span className="badge text-bg-success">PASSED</span>
                  ) : (
                    <span className="badge text-bg-danger">FAILED</span>
                  )}
                </td>
              </tr>

              {/* Format */}
              <tr>
                <td>Response format</td>

                <td>{apiResult?.checks?.format?.expected ?? "-"}</td>

                <td>{apiResult?.checks?.format?.actual ?? "-"}</td>

                <td>
                  {!apiResult ? (
                    <span className="badge text-bg-secondary">NOT RUN</span>
                  ) : apiResult.checks.format.passed ? (
                    <span className="badge text-bg-success">PASSED</span>
                  ) : (
                    <span className="badge text-bg-danger">FAILED</span>
                  )}
                </td>
              </tr>

              {/* Text */}
              <tr>
                <td>Response contains text</td>

                <td>{apiResult?.checks?.text?.expected ?? "-"}</td>

                <td>{apiResult?.checks?.text?.actual ?? "-"}</td>

                <td>
                  {!apiResult ? (
                    <span className="badge text-bg-secondary">NOT RUN</span>
                  ) : apiResult.checks.text.passed ? (
                    <span className="badge text-bg-success">PASSED</span>
                  ) : (
                    <span className="badge text-bg-danger">FAILED</span>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div className="ms-2 mt-3 d-flex gap-3">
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

export default ApiPage;
