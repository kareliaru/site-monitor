const SERVER_URL = "http://localhost:8888";

// сохранение конфига
export async function saveConfig(checksData) {
    const token = JSON.parse(localStorage.getItem("accessToken"));
    const response = await fetch(`${SERVER_URL}/api/checks`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
        },
        body: JSON.stringify(checksData),
    });

    
    if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
    }

    return response.json();
}

// изменение конфига по id
export async function updateConfig(check) {
    const token = JSON.parse(localStorage.getItem("accessToken"));

    const response = await fetch(
        `${SERVER_URL}/api/checks/${check.id}`,
        {
            method: "PUT",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
                Accept: "application/json",
            },

            body: JSON.stringify(check),
            // body: JSON.stringify({
            //     type: check.type,
            //     name: check.name,
            //     baseUrl: check.baseUrl,
            //     paths: check.paths,
            //     config: check.config,
            // }),
        }
    );

    if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
    }

    return response.json();
}

// получение конфига одной проверки
export async function getConfigById(id) {
    const token = JSON.parse(localStorage.getItem("accessToken"));
    const response = await fetch(`${SERVER_URL}/api/checks/${id}`, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
        },
    });

    if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
    }

    return response.json();
}

// получение сохранённых конфигов по типу
export async function getConfigsByType(type) {
    const token = JSON.parse(localStorage.getItem("accessToken"));
    const response = await fetch(`${SERVER_URL}/api/checks?type=${type}`, {
        method: "GET",
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
        },
    });

    if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
    }

    return response.json();
}

// удаление конфига одной проверки
export async function deleteConfigById(id) {
    const token = JSON.parse(localStorage.getItem("accessToken"));
    const response = await fetch(`${SERVER_URL}/api/checks/${id}`, {
        method: "DELETE",
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
        },
    });

    if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error);
    }

    return response.json();
}



// изменение baseline скриншотов
export async function runConfig(id, options = {}) {
  const token = JSON.parse(
    localStorage.getItem("accessToken")
  );

  const response = await fetch(
    `http://localhost:8888/api/checks/${id}/run`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(options),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error ||
      data.message ||
      "Ошибка запуска проверки"
    );
  }

  return data;
}

export async function getCheckResults(checkId, signal) {
  const token = JSON.parse(localStorage.getItem("accessToken"));

  const response = await fetch(
    `${SERVER_URL}/api/checks/${checkId}/results`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal,
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error || data.message || "Ошибка получения результатов",
    );
  }

  return data.results || [];
}

export async function getLatestCheckResult(checkId, signal) {
  const results = await getCheckResults(checkId, signal);

  // Незавершённый запуск не мешает открыть предыдущий отчёт.
  const completed = results.filter((result) => {
    return result.status === "passed" || result.status === "failed";
  });

  return completed.reduce((latest, result) => {
    return !latest || result.id > latest.id ? result : latest;
  }, null);
}

export async function getResultReport(resultId, signal) {
  const token = JSON.parse(localStorage.getItem("accessToken"));

  const response = await fetch(
    `${SERVER_URL}/api/results/${resultId}/file?type=report`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal,
    },
  );

  const data = await response.json();

  if (!response.ok) {
    // Некоторые технически неудачные запуски имеют только summary.
    if (response.status === 404) {
      return null;
    }

    throw new Error(
      data.error || data.message || "Ошибка чтения отчёта",
    );
  }

  return data.content;
}

// Сохраняет включение, отключение и интервал расписания.
export async function saveCheckSchedule(checkId, schedule) {
  const token = JSON.parse(localStorage.getItem("accessToken"));

  const response = await fetch(
    `${SERVER_URL}/api/checks/${checkId}/schedule`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(schedule),
    },
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data.error || data.message || "Ошибка сохранения расписания",
    );
  }

  return data.schedule;
}

// Получает готовый Markdown или ZIP от сервера.
export async function getCheckExport(
  checkId,
  { resultId, signal } = {},
) {
  const token = JSON.parse(localStorage.getItem("accessToken"));
  const query = new URLSearchParams();

  if (resultId !== undefined) {
    query.set("resultId", String(resultId));
  }

  const response = await fetch(
    `${SERVER_URL}/api/checks/${checkId}/export?${query}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  );

  if (!response.ok) {
    const data = await response.json();

    throw new Error(
      data.error || "Не удалось выгрузить результаты",
    );
  }

  const blob = await response.blob();

  const extension = response.headers
    .get("Content-Type")
    ?.includes("application/zip")
      ? "zip"
      : "md";

  const name = resultId === undefined
    ? `check-${checkId}-all-results`
    : `check-${checkId}-run-${resultId}-report`;

  return {
    blob,
    fileName: `${name}.${extension}`,
  };
}