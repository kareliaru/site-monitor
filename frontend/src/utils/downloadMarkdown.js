// Запускает сохранение готового файла через браузер.
export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;

  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Сохраняет совместимость с существующими вызовами.
export function downloadMarkdown(content, fileName) {
  downloadBlob(
    new Blob([content], {
      type: "text/markdown;charset=utf-8",
    }),
    fileName,
  );
}