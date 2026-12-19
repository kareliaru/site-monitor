import { useEffect, useRef, useState } from "react";
import ResultModal from "../ResultModal";
import {
  getLatestCheckResult,
  getResultReport,
  getCheckExport,
} from "../../api/checksApi";
import { downloadBlob } from "../../utils/downloadMarkdown";

function LatestCheckResult({ checkId, refreshKey }) {
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const downloadController = useRef(null);

  const openingController = useRef(null);

  useEffect(() => {
    setReport(null);
    setError("");
    setIsLoading(false);
    setIsDownloading(false);
    setDownloadError("");

    return () => {
      // Отменяем запросы при смене конфига или уходе со страницы.
      openingController.current?.abort();
      openingController.current = null;

      downloadController.current?.abort();
      downloadController.current = null;
    };
  }, [checkId, refreshKey]);

  // Исключаем показ отчёта другого конфига.
  const currentReport =
    report?.checkId === checkId && report?.refreshKey === refreshKey
      ? report
      : null;

  // По клику получает актуальный результат непосредственно с сервера.
  async function handleOpen() {
    if (openingController.current) {
      return;
    }

    if (!checkId) {
      window.alert("Выберите конфиг проверки");
      return;
    }

    const controller = new AbortController();
    openingController.current = controller;

    setIsLoading(true);
    setError("");

    try {
      const latest = await getLatestCheckResult(checkId, controller.signal);

      // Обрабатываем отсутствие завершённого результата.
      if (!latest) {
        if (!controller.signal.aborted) {
          window.alert("Нет результатов проверки");
        }

        return;
      }

      const content = await getResultReport(latest.id, controller.signal);

      if (controller.signal.aborted) {
        return;
      }

      // Даты сервера представлены в UTC.
      const formatDate = (value) => {
        return value
          ? value.replace("T", " ").replace(/Z$/, "") + " UTC"
          : "не указано";
      };

      const reportBody =
        content ??
        [
          `Status: ${latest.status}`,
          "",
          latest.summary || "Подробный отчёт отсутствует.",
        ].join("\n");

      // Общий текст для модалки и скачиваемого файла.
      const reportContent = [
        `# Результат проверки №${latest.id}`,
        "",
        `Конфиг: №${checkId}`,
        `Начало: ${formatDate(latest.started)}`,
        `Завершение: ${formatDate(latest.finished)}`,
        `Статус: ${latest.status}`,
        "",
        reportBody,
      ].join("\n");

      setReport({
        checkId,
        refreshKey,
        resultId: latest.id,
        content: reportContent,
      });
    } catch (requestError) {
      if (!controller.signal.aborted) {
        setError(requestError.message);
      }
    } finally {
      if (openingController.current === controller) {
        openingController.current = null;
        setIsLoading(false);
      }
    }
  }

  // Скачивает именно прогон, открытый в модалке.
  async function handleDownload() {
    if (!currentReport || downloadController.current) {
      return;
    }

    const controller = new AbortController();
    downloadController.current = controller;

    setIsDownloading(true);
    setDownloadError("");

    try {
      const file = await getCheckExport(currentReport.checkId, {
        resultId: currentReport.resultId,
        signal: controller.signal,
      });

      if (!controller.signal.aborted) {
        downloadBlob(file.blob, file.fileName);
      }
    } catch (requestError) {
      if (!controller.signal.aborted) {
        setDownloadError(requestError.message);
      }
    } finally {
      if (downloadController.current === controller) {
        downloadController.current = null;
        setIsDownloading(false);
      }
    }
  }

  return (
    <>
      <button
        type="button"
        className="btn btn-outline-primary"
        disabled={isLoading}
        onClick={handleOpen}
      >
        {isLoading ? "Загрузка..." : "Open result"}
      </button>

      {error && (
        <div className="text-danger" role="alert">
          {error}
        </div>
      )}

      <ResultModal
        show={Boolean(currentReport)}
        title={`Результат проверки №${currentReport?.resultId ?? ""}`}
        content={currentReport?.content || ""}
        onClose={() => setReport(null)}
        onDownload={handleDownload}
        isDownloading={isDownloading}
        downloadError={downloadError}
      />
    </>
  );
}

export default LatestCheckResult;
