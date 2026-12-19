import { useState, useContext } from "react";
import { useDispatch } from "react-redux";
import SavedCheckSelect from "../../components/checks/SavedChecksSelect";
import { ThemeContext } from "../../components/contexts/ThemeContext";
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

function FullScreen() {
  const { theme } = useContext(ThemeContext);
  const dispatch = useDispatch();

  const [name, setName] = useState("");
  // const [baseUrl, setBaseUrl] = useState("");
  const [urls, setUrls] = useState("");
  const [maskLocators, setMaskLocators] = useState("");
  const [needAuthorize, setNeedAuthorize] = useState(false);
  const [schedule, setSchedule] = useState(() => {
    return scheduleFromCheck(null);
  });
  const [scheduleMessage, setScheduleMessage] = useState("");

  function createEmptyAuthSettings() {
    return {
      loginUrl: "",
      login: "",
      password: "",
      loginLocator: "",
      passwordLocator: "",
      submitLocator: "",
      successLocator: "",
      hasPassword: false,
    };
  }

  const [authSettings, setAuthSettings] = useState(createEmptyAuthSettings);

  const [selectedCheck, setSelectedCheck] = useState(null);
  const { downloadAllResults, isDownloading, downloadError } =
    useDownloadAllResults(selectedCheck?.id);
  const [nameError, setNameError] = useState(false);
  const [urlError, setUrlError] = useState(false);
  const [notAllowed, setNotAllowed] = useState(false);
  const [runResult, setRunResult] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isUpdate, setIsUpdate] = useState(false)

  //валидация поля url

  function parsePageUrls(value) {
    const lines = value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      return null;
    }

    try {
      const parsed = lines.map((line) => new URL(line));
      const origin = parsed[0].origin;

      const valid = parsed.every((url) => {
        return (
          ["http:", "https:"].includes(url.protocol) && url.origin === origin
        );
      });

      if (!valid) {
        return null;
      }

      const uniqueUrls = [...new Set(parsed.map((url) => url.toString()))];

      // Для одного URL
      if (uniqueUrls.length === 1) {
        return {
          baseUrl: uniqueUrls[0],
          paths: [],
        };
      }

      return {
        baseUrl: origin,
        paths: uniqueUrls.map((value) => {
          const url = new URL(value);

          return `${url.pathname}${url.search}${url.hash}`;
        }),
      };
    } catch {
      return null;
    }
  }
  // обработка локаторов mask
  function parseMaskLocators(value) {
    return value
      .split("\n")
      .map((locator) => locator.trim())
      .filter(Boolean);
  }
  // сохранение конфига
  async function handleSave() {
    setNameError(false);
    setUrlError(false);

    if (!name.trim()) {
      setNameError(true);
      return;
    }

    const parsedUrls = parsePageUrls(urls);

    if (!parsedUrls) {
      setUrlError(true);
      return;
    }
    const config = {
      maskLocators: parseMaskLocators(maskLocators),
      needAuthorize,
      ...(needAuthorize && {
        auth: authSettings,
      }),
    };

    const result = await dispatch(
      saveCheck({
        type: "fullscreen",
        name,
        // baseUrl,
        // paths: [],
        baseUrl: parsedUrls.baseUrl,
        paths: parsedUrls.paths,
        config,
        schedule,
      }),
    );

    if (saveCheck.fulfilled.match(result)) {
      applySavedCheck(result.payload);
      setNotAllowed(false);
      console.log("Fullscreen конфиг сохранён");
    } else {
      setScheduleMessage(result.payload || "Не удалось сохранить конфиг");
    }
  }

  // вывод данных из конфига в форму
  function handleSelectCheck(check) {
    setRunResult(null);
    setSelectedCheck(check);
    setNameError(false);
    setUrlError(false);
    setNotAllowed(false);
    setName(check?.name || "");
    setSchedule(scheduleFromCheck(check));
    setScheduleMessage("");
    // setBaseUrl(check?.baseUrl || "");
    if (!check) {
      setUrls("");
    } else if (check.paths?.length) {
      setUrls(
        check.paths
          .map((pagePath) => {
            return new URL(pagePath, check.baseUrl).toString();
          })
          .join("\n"),
      );
    } else {
      setUrls(check.baseUrl || "");
    }

    setMaskLocators(check?.config?.maskLocators?.join("\n") || "");

    setNeedAuthorize(check?.config?.needAuthorize === true);

    setAuthSettings({
      ...createEmptyAuthSettings(),
      ...(check?.config?.auth || {}),
      password: "",
    });
  }

  // изменение выбранного конфига
  async function handleUpdate() {
    if (!selectedCheck) {
      return;
    }

    setNameError(false);
    setUrlError(false);

    if (!name.trim()) {
      setNameError(true);
      return;
    }


    const parsedUrls = parsePageUrls(urls);

    if (!parsedUrls) {
      setUrlError(true);
      return;
    }

    const config = {
      maskLocators: parseMaskLocators(maskLocators),
      needAuthorize,
      ...(needAuthorize && {
        auth: authSettings,
      }),
    };

    const result = await dispatch(
      updateCheck({
        id: selectedCheck.id,
        type: "fullscreen",
        name,
        baseUrl: parsedUrls.baseUrl,
        paths: parsedUrls.paths,
        config,
        schedule,
      }),
    );

    if (updateCheck.fulfilled.match(result)) {
      applySavedCheck(result.payload);
      console.log("Fullscreen конфиг обновлён");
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
      handleSelectCheck(null);
      setRunResult(null)
      console.log("Fullscreen конфиг удалён");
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

  // обновление эталонов
  async function handleUpdateBaseline() {
    if (!selectedCheck?.id || notAllowed) {
      return;
    }

    const confirmed = window.confirm(
      "Обновить baseline? Текущий эталон будет заменён новым скриншотом.",
    );

    if (!confirmed) {
      return;
    }
    setIsUpdate(true)
    setRunResult(null);
    try {
      const data = await runConfig(selectedCheck.id, {
        updateBaseline: true,
      });

      setRunResult(data);
    } catch (error) {
      console.error("Ошибка обновления baseline:", error);
    } finally {
      setIsUpdate(false)
    }
  }

  function handleAuthChange(event) {
    const { name, value } = event.target;

    setAuthSettings((previous) => ({
      ...previous,
      [name]: value,
    }));

    setNotAllowed(true);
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
      <h1 className="mb-4">Fullscreen Check</h1>

      <div
        className={`card ${theme === "dark" ? "border-light text-white dark-card-bg" : "border-dark light-card-bg"}`}
      >
        <div className="card-body">
          {/* URLs textarea */}

          {/* <div className="mb-3">
            <label className="form-label">URL</label>

            <input
              type="text"
              className={`form-control ${
                theme === "dark"
                  ? "border-light text-white dark-input-bg dark-input"
                  : "border-dark"
              }`}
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
          </div> */}

          <textarea
            className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
            rows="6"
            placeholder={`https://example.com/\nhttps://example.com/blog\nhttps://example.com/support`}
            value={urls}
            onChange={(event) => {
              setUrls(event.target.value);
              setUrlError(false);
              setNotAllowed(true);
            }}
          />
          <div
            className={`form-text ${
              theme === "dark" ? "text-light" : "text-secondary"
            }`}
          >
            Укажите один или несколько URL одного сайта, каждый с новой строки.
          </div>

          {urlError && (
            <div className="text-danger mt-1">
              Введите корректные HTTP/HTTPS-адреса одного сайта с одинаковым
              протоколом и портом.
            </div>
          )}

          <div className="mb-4">
            <div className="form-check mb-3">
              <input
                id="fullscreen-need-authorize"
                className="form-check-input"
                type="checkbox"
                checked={needAuthorize}
                onChange={(event) => {
                  setNeedAuthorize(event.target.checked);
                  setNotAllowed(true);
                }}
              />

              <label
                className="form-check-label"
                htmlFor="fullscreen-need-authorize"
              >
                Требуется авторизация
              </label>
            </div>

            {needAuthorize && (
              <fieldset className="border rounded p-3">
                <legend className="float-none w-auto px-2 fs-6">
                  Авторизация на проверяемом сайте
                </legend>

                <div className="row g-3">
                  <div className="col-12">
                    <label
                      className="form-label"
                      htmlFor="fullscreen-login-url"
                    >
                      URL страницы входа
                    </label>

                    <input
                      id="fullscreen-login-url"
                      name="loginUrl"
                      type="url"
                      className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                      placeholder="https://example.com/login"
                      value={authSettings.loginUrl}
                      onChange={handleAuthChange}
                    />
                  </div>

                  <div className="col-md-6">
                    <label
                      className="form-label"
                      htmlFor="fullscreen-auth-login"
                    >
                      Логин
                    </label>

                    <input
                      id="fullscreen-auth-login"
                      name="login"
                      type="text"
                      className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                      placeholder="Введите логин"
                      autoComplete="off"
                      value={authSettings.login}
                      onChange={handleAuthChange}
                    />
                  </div>

                  <div className="col-md-6">
                    <label
                      className="form-label"
                      htmlFor="fullscreen-auth-password"
                    >
                      Пароль
                    </label>

                    <input
                      id="fullscreen-auth-password"
                      name="password"
                      type="password"
                      className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                      placeholder={
                        authSettings.hasPassword
                          ? "Пароль сохранён. Введите новый для замены"
                          : "Введите пароль"
                      }
                      autoComplete="new-password"
                      value={authSettings.password}
                      onChange={handleAuthChange}
                    />
                  </div>

                  <div className="col-md-6">
                    <label
                      className="form-label"
                      htmlFor="fullscreen-login-locator"
                    >
                      CSS-селектор поля логина
                    </label>

                    <input
                      id="fullscreen-login-locator"
                      name="loginLocator"
                      type="text"
                      className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                      placeholder='input[name="email"]'
                      value={authSettings.loginLocator}
                      onChange={handleAuthChange}
                    />
                  </div>

                  <div className="col-md-6">
                    <label
                      className="form-label"
                      htmlFor="fullscreen-password-locator"
                    >
                      CSS-селектор поля пароля
                    </label>

                    <input
                      id="fullscreen-password-locator"
                      name="passwordLocator"
                      type="text"
                      className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                      placeholder='input[type="password"]'
                      value={authSettings.passwordLocator}
                      onChange={handleAuthChange}
                    />
                  </div>

                  <div className="col-md-6">
                    <label
                      className="form-label"
                      htmlFor="fullscreen-submit-locator"
                    >
                      CSS-селектор кнопки входа
                    </label>

                    <input
                      id="fullscreen-submit-locator"
                      name="submitLocator"
                      type="text"
                      className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                      placeholder='button[type="submit"]'
                      value={authSettings.submitLocator}
                      onChange={handleAuthChange}
                    />
                  </div>

                  <div className="col-md-6">
                    <label
                      className="form-label"
                      htmlFor="fullscreen-success-locator"
                    >
                      CSS-селектор элемента после входа
                    </label>

                    <input
                      id="fullscreen-success-locator"
                      name="successLocator"
                      type="text"
                      className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
                      placeholder='[data-test="user-menu"]'
                      value={authSettings.successLocator}
                      onChange={handleAuthChange}
                    />
                  </div>

                  <div className="col-12">
                    <div
                      className={`small ${
                        theme === "dark" ? "text-light" : "text-secondary"
                      }`}
                    >
                      Элемент после входа должен появляться при успешной
                      авторизации, например меню пользователя или кнопка выхода.
                    </div>
                  </div>
                </div>
              </fieldset>
            )}
          </div>

          {/* Mask locators */}
          <div>
            <label className="form-label">Mask locators</label>

            <textarea
              className={`form-control ${
                theme === "dark"
                  ? "border-light text-white dark-input-bg dark-input"
                  : "border-dark"
              }`}
              rows="4"
              placeholder={`[data-test="example"]\n.some-class-locator\n#some-id-locator`}
              value={maskLocators}
              onChange={(e) => {
                setMaskLocators(e.target.value);
                setNotAllowed(true);
              }}
            />

            <div
              className={`form-text ${
                theme === "dark" ? " text-white" : "text-dark"
              }`}
            >
              Укажите один или несколько локаторов, каждый с новой строки. Эти
              элементы будут замаскированы на скриншотах
            </div>
          </div>

          {/* Run/save button/*/}
          <span
            className={`text-secondary small mt-2 mb-2 title-text ${
              theme === "dark" ? " text-white" : "text-dark"
            }`}
            title={
              "Первый запуск сохранённого конфига создаёт baseline. " +
              "Визуальное сравнение выполняется только со второго запуска. " +
              "После изменения URL или масок потребуется новый baseline."
            }
          >
            Первый запуск конфига ⓘ
          </span>
          <div className="m-6 d-flex gap-4 mt-2">
            <button
              className="btn btn-primary"
              type="button"
              onClick={handleRunCheck}
              disabled={!selectedCheck?.id || notAllowed}
            >
              Run FS check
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
                <div className="text-danger mt-1">
                  Введите название проверки
                </div>
              )}
            </div>
            <>
              <SavedCheckSelect
                type="fullscreen"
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
          <div className="d-flex flex-wrap gap-4 my-3">
            <button
              className="btn btn-outline-warning flex-shrink-0"
              type="button"
              onClick={handleUpdateBaseline}
              disabled={!selectedCheck?.id || notAllowed}
            >
              Update baseline
            </button>

            {selectedCheck && (
              <>
                <button
                  className="btn btn-primary flex-shrink-0"
                  type="button"
                  onClick={handleUpdate}
                >
                  Save Changes
                </button>

                <button
                  className="btn btn-danger flex-shrink-0"
                  type="button"
                  onClick={handleDelete}
                >
                  Delete Config
                </button>
              </>
            )}
          </div>

          <>
            <RunCheckNotice
              savedCheckId={selectedCheck?.id}
              notAllowed={notAllowed}
            />
          </>
          {/* Text summary */}
          <div className="mb-4">
            <label className="form-label">Summary</label>

            <textarea
              className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark"}`}
              rows="14"
              placeholder="Fullscreen check summary will be displayed here..."
              value={ isRunning ? "Проверка выполняется…" : isUpdate ? "Обновление эталонов выполняется…" : runResult?.reportText || runResult?.summary || ""}
              readOnly
            />
          </div>
        </div>
      </div>
      {/* Result actions */}
      <div className="mt-4 d-flex gap-3">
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

export default FullScreen;
