function RunCheckNotice({ savedCheckId, notAllowed }) {
  if (!savedCheckId) {
    return (
      <div className="alert alert-warning notice-font-size">
        Сначала сохраните конфиг проверки. После сохранения станет доступен запуск.
      </div>
    );
  }

  if (notAllowed) {
    return (
      <div className="alert alert-info notice-font-size">
        У вас есть несохранённые изменения. Сохраните конфиг перед запуском проверки.
      </div>
    );
  }

  return null;
}

export default RunCheckNotice;