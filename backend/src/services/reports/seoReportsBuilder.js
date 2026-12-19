function valueOrDash(value) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  return String(value);
}

function boolText(value) {
  return value ? "да" : "нет";
}

function renderList(items, emptyText = "—") {
  if (!Array.isArray(items) || items.length === 0) {
    return emptyText;
  }

  return items.map((item) => `  - ${item}`).join("\n");
}

function renderObjectKeys(object) {
  if (!object || Object.keys(object).length === 0) {
    return "—";
  }

  return Object.keys(object).join(", ");
}

function renderNavigation(navChain) {
  if (!Array.isArray(navChain) || navChain.length === 0) {
    return "—";
  }

  return navChain
    .map((item) => {
      return `  - ${item.status ?? "?"} ${item.url}`;
    })
    .join("\n");
}

function renderNon200(non200Nav) {
  if (!Array.isArray(non200Nav) || non200Nav.length === 0) {
    return "—";
  }

  return non200Nav
    .map((item) => {
      return `  - ${item.status ?? "?"} ${item.url}`;
    })
    .join("\n");
}

function renderI18nErrors(errors) {
  if (!Array.isArray(errors) || errors.length === 0) {
    return "—";
  }

  return errors
    .slice(0, 10)
    .map((item) => {
      return `  - [${item.type}] ${item.text}`;
    })
    .join("\n");
}

function renderSeoBlock(seo) {
  if (!seo) {
    return [
      "### SEO",
      "Нет SEO-данных",
      "",
    ].join("\n");
  }

  const h1 = seo.headings?.h1 || [];
  const h2 = seo.headings?.h2 || [];
  const h3 = seo.headings?.h3 || [];

  return [
    "### SEO",
    `- Title: ${valueOrDash(seo.title)}`,
    `- Title length: ${valueOrDash(seo.titleLength)}`,
    `- Description: ${valueOrDash(seo.description)}`,
    `- Description length: ${valueOrDash(seo.descriptionLength)}`,
    `- Canonical: ${valueOrDash(seo.canonical)}`,
    `- Canonical raw: ${valueOrDash(seo.canonicalRaw)}`,
    `- Meta robots: ${valueOrDash(seo.robotsMeta)}`,
    `- X-Robots-Tag: ${valueOrDash(seo.xRobotsTag)}`,
    `- Charset: ${valueOrDash(seo.charset)}`,
    `- Viewport: ${valueOrDash(seo.viewport)}`,
    `- HTML lang: ${valueOrDash(seo.htmlLang)}`,
    `- Content-Language: ${valueOrDash(seo.contentLanguage)}`,
    `- H1 count: ${h1.length}`,
    renderList(h1),
    `- H2 count: ${h2.length}`,
    renderList(h2),
    `- H3 count: ${h3.length}`,
    renderList(h3),
    `- Open Graph tags: ${renderObjectKeys(seo.og)}`,
    `- Twitter tags: ${renderObjectKeys(seo.twitter)}`,
    "",
  ].join("\n");
}

function renderFetchBlock(result) {
  const fetch = result.fetch;

  if (!fetch) {
    return [
      "### Fetch",
      "Нет данных fetch",
      "",
    ].join("\n");
  }

  if (fetch.error) {
    return [
      "### Fetch",
      `Ошибка: ${fetch.error}`,
      "",
    ].join("\n");
  }

  if (fetch.skipped) {
    return [
      "### Fetch",
      `Пропущено: ${fetch.reason}`,
      "",
    ].join("\n");
  }

  return [
    "### Fetch",
    `- Status: ${valueOrDash(fetch.status)}`,
    `- Final URL: ${valueOrDash(fetch.finalUrl)}`,
    `- Content-Type: ${valueOrDash(fetch.contentType)}`,
    `- HTTP retry: ${boolText(fetch.retriedHttp)}`,
    `- Render time: ${
      fetch.elapsedMs == null ? "—" : `${fetch.elapsedMs} ms`
    }`,
    `- Render error: ${valueOrDash(fetch.renderError)}`,
    "",
    "### Navigation chain",
    renderNavigation(fetch.navChain),
    "",
  ].join("\n");
}

function renderLogsBlock(logs) {
  if (!logs) {
    return [
      "### Logs",
      "Нет логов",
      "",
    ].join("\n");
  }

  return [
    "### Logs",
    `- Slow load: ${boolText(logs.slow)}`,
    `- Fake 500 at 200: ${boolText(logs.fake500At200)}`,
    "",
    "#### Non-200 navigation",
    renderNon200(logs.non200Nav),
    "",
    "#### i18n console errors",
    renderI18nErrors(logs.i18nErrors),
    "",
  ].join("\n");
}

function buildSeoReport({ checkName, results, summary }) {
  const md = [
    `# ${checkName || "SEO"} — сводка`,
    "",
    summary || "",
    "",
  ];

  for (const result of results) {
    md.push(`## ${result.url}`);
    md.push("");
    md.push(`- Bot: ${valueOrDash(result.bot)}`);
    md.push(`- Robots allowed: ${boolText(result.robotsAllowed)}`);
    md.push(`- Crawl delay: ${valueOrDash(result.crawlDelaySec)}`);
    md.push("");

    if (result.error) {
      md.push("### Ошибка");
      md.push(result.error);
      md.push("");
      md.push("---");
      md.push("");
      continue;
    }

    md.push(renderFetchBlock(result).trimEnd());
    md.push("");
    md.push(renderSeoBlock(result.seo).trimEnd());
    md.push("");
    md.push(renderLogsBlock(result.logs).trimEnd());
    md.push("");
    md.push("---");
    md.push("");
  }

  return md.join("\n");
}

module.exports = {
  buildSeoReport,
};