function round2(n) {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : n;
}

function diffBlock(prevBlock, currBlock) {
  if (!prevBlock && !currBlock) return null;

  if (!prevBlock) {
    const out = {};
    for (const k of Object.keys(currBlock)) {
      out[k] = { prev: null, current: currBlock[k] };
    }
    return out;
  }

  if (!currBlock) {
    const out = {};
    for (const k of Object.keys(prevBlock)) {
      out[k] = { prev: prevBlock[k], current: null };
    }
    return out;
  }

  const keys = new Set([
    ...Object.keys(prevBlock),
    ...Object.keys(currBlock),
  ]);

  const out = {};

  for (const k of keys) {
    const p = prevBlock[k] ?? null;
    const c = currBlock[k] ?? null;

    out[k] = {
      prev: p,
      current: c,
      diff:
        p != null &&
        c != null &&
        !isNaN(+p) &&
        !isNaN(+c)
          ? round2(+c - +p)
          : null,
    };
  }

  return out;
}

function compareResult(prev, current, url) {
  const prevSafe = prev ?? {};
  const currentSafe = current ?? {};

  const p = prevSafe[url] || {};
  const c = currentSafe[url] || {};

  return {
    url,
    prevRunDate: p.runDate ?? null,
    currentRunDate: c.runDate ?? null,
    desktop: {
      scores: diffBlock(p.desktop?.scores, c.desktop?.scores),
      lab: diffBlock(p.desktop?.lab, c.desktop?.lab),
      extra: diffBlock(p.desktop?.extra, c.desktop?.extra),
    },
    mobile: {
      scores: diffBlock(p.mobile?.scores, c.mobile?.scores),
      lab: diffBlock(p.mobile?.lab, c.mobile?.lab),
      extra: diffBlock(p.mobile?.extra, c.mobile?.extra),
    },
  };
}

module.exports = {
  compareResult,
};