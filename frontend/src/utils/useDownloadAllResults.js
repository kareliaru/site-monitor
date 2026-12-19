import { useEffect, useRef, useState } from "react";
import { getCheckExport } from "../api/checksApi";
import { downloadBlob } from "./downloadMarkdown";

export function useDownloadAllResults(checkId) {
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const controllerRef = useRef(null);

  useEffect(() => {
    setIsDownloading(false);
    setDownloadError("");

    return () => {
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [checkId]);

  // Выгружает всю историю выбранного конфига.
  async function downloadAllResults() {
    if (!checkId || controllerRef.current) {
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;

    setIsDownloading(true);
    setDownloadError("");

    try {
      const file = await getCheckExport(checkId, {
        signal: controller.signal,
      });

      if (!controller.signal.aborted) {
        downloadBlob(file.blob, file.fileName);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setDownloadError(error.message);
      }
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        setIsDownloading(false);
      }
    }
  }

  return {
    downloadAllResults,
    isDownloading,
    downloadError,
  };
}