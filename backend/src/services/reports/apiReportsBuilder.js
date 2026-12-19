function valueOrDash(value) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  return String(value);
}

function boolText(value) {
  return value ? "да" : "нет";
}

function statusIcon(passed) {
  return passed ? "✅" : "❌";
}

function renderCheck(name, check) {
  if (!check) {
    return `- ${name}: —`;
  }

  if (!check.enabled) {
    return `- ${name}: ⚪ не проверялось`;
  }

  return [
    `- ${name}: ${statusIcon(check.passed)}`,
    `  - Expected: ${valueOrDash(check.expected)}`,
    `  - Actual: ${valueOrDash(check.actual)}`,
    `  - Message: ${valueOrDash(check.message)}`,
  ].join("\n");
}

function buildApiReport({ checkName, results, summary }) {
  const md = [
    `# ${checkName || "API"} — сводка`,
    "",
    summary || "",
    "",
  ];

  for (const result of results) {
    md.push(`## ${result.url}`);
    md.push("");

    md.push(`- Method: ${valueOrDash(result.method)}`);
    md.push(`- Result: ${result.passed ? "PASSED ✅" : "FAILED ❌"}`);

    if (result.error) {
      md.push(`- Error: ${result.error}`);
      md.push("");
      md.push("---");
      md.push("");
      continue;
    }

    md.push(`- Status: ${valueOrDash(result.status)}`);
    md.push(`- OK: ${boolText(result.ok)}`);
    md.push(`- Final URL: ${valueOrDash(result.finalUrl)}`);
    md.push(`- Content-Type: ${valueOrDash(result.contentType)}`);
    md.push(`- Response size: ${valueOrDash(result.responseSize)} chars`);
    md.push(`- Time: ${valueOrDash(result.elapsedMs)} ms`);
    md.push("");
    md.push("### Response preview");
    md.push("```json");
    md.push(valueOrDash(result.responsePreview));
    md.push("```");
    md.push("");

    md.push("### Checks");
    md.push(renderCheck("Expected status", result.checks?.status));
    md.push(renderCheck("Expected text", result.checks?.text));
    md.push(renderCheck("Expected format", result.checks?.format));
    md.push("");
    md.push("---");
    md.push("");
  }

  return md.join("\n");
}

module.exports = {
  buildApiReport,
};