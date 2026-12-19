import { useContext } from "react";
import { ThemeContext } from "./contexts/ThemeContext";
function ResultModal({
  show,
  title = "Check result",
  content = "",
  onClose,
  onDownload,
  isDownloading = false,
  downloadError = "",
}) {
  const { theme } = useContext(ThemeContext);

  if (!show) {
    return null;
  }

  return (
    <div
      className="modal d-block"
      tabIndex="-1"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
    >
      <div className="modal-dialog modal-xl modal-dialog-centered">
        <div
          className={`modal-content ${theme === "dark" ? "border-light text-white dark-card-bg" : "border-dark light-card-bg"}`}
        >
          {/* Header */}
          <div className="modal-header">
            <h5 className="modal-title">{title}</h5>

            <button
              type="button"
              className="btn-close"
              aria-label="Закрыть"
              onClick={onClose}
            ></button>
          </div>

          {/* Body */}
          <div className="modal-body">
            <textarea
              className={`form-control ${theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark "}`}
              rows="24"
              value={content}
              readOnly
            />
            {downloadError && (
              <div className="text-danger mt-2" role="alert">
                {downloadError}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="modal-footer">
            {onDownload && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={onDownload}
                disabled={isDownloading}
              >
                {isDownloading ? "Подготовка файла..." : "Download"}
              </button>
            )}

            <button type="button" className="btn btn-primary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ResultModal;
