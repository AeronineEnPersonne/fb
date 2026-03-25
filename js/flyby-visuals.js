/**
 * Runway strip diagram + wind vs runway orientation (SVG).
 * Runway name, section title, and bar are vertically separated.
 * Published vs required callouts use separate label bands to avoid overlap.
 */
function escapeSvgText(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Greedy row packing: min horizontal gap in px between label centres on the same row. */
function packLabelRows(items, getPx, minGapPx) {
  const sorted = items.filter((it) => getPx(it) != null).sort((a, b) => getPx(a) - getPx(b));
  const rows = [];
  for (const it of sorted) {
    const px = getPx(it);
    let placed = false;
    for (const row of rows) {
      const ok = row.every((o) => Math.abs(getPx(o) - px) >= minGapPx);
      if (ok) {
        row.push(it);
        placed = true;
        break;
      }
    }
    if (!placed) rows.push([it]);
  }
  return rows;
}

/**
 * @param {number} y0 — y position of section title (first text line)
 */
function drawDistanceStrip(y0, maxM, innerW, padL, sectionTitle, segments, markers, opts) {
  const barH = opts.barH ?? 36;
  const minGapPub = opts.minGapPub ?? 78;
  const minGapReq = opts.minGapReq ?? 108;
  const rowH = opts.rowH ?? 20;
  const titleToBar = opts.titleToBar ?? 26;
  const sx = (m) => padL + (Math.min(Math.max(0, m), maxM * 1.02) / maxM) * innerW;

  const yBar = y0 + titleToBar;
  const lineTop = yBar - 4;
  const lineBot = yBar + barH + 4;

  const parts = [];
  parts.push(
    `<text x="${padL}" y="${y0}" font-size="11" font-weight="600" fill="currentColor" opacity="0.75">${escapeSvgText(
      sectionTitle
    )}</text>`
  );
  parts.push(`<rect x="${padL}" y="${yBar}" width="${innerW}" height="${barH}" rx="6" fill="#0f172a" opacity="0.2"/>`);
  segments.forEach((seg) => {
    const x = sx(seg.from);
    const w = Math.max(0, ((seg.to - seg.from) / maxM) * innerW);
    parts.push(
      `<rect x="${x}" y="${yBar}" width="${w}" height="${barH}" fill="${seg.fill}" stroke="${seg.stroke || "none"}" stroke-width="1" ${seg.dash ? `stroke-dasharray="${seg.dash}"` : ""} rx="4"/>`
    );
  });

  const labelItems = markers
    .filter((m) => m.at > 0)
    .map((m) => ({
      at: m.at,
      text: m.text,
      ok: m.ok !== false,
      kind: m.kind === "pub" ? "pub" : "req",
    }));

  labelItems.forEach((m) => {
    const x = sx(m.at);
    const col = m.kind === "pub" ? "#64748b" : m.ok ? "#16a34a" : "#dc2626";
    const sw = m.kind === "pub" ? 2 : 2.5;
    parts.push(`<line x1="${x}" y1="${lineTop}" x2="${x}" y2="${lineBot}" stroke="${col}" stroke-width="${sw}"/>`);
  });

  const pubItems = labelItems.filter((m) => m.kind === "pub");
  const reqItems = labelItems.filter((m) => m.kind === "req");

  const pubRows = packLabelRows(pubItems, (it) => sx(it.at), minGapPub);
  const reqRows = packLabelRows(reqItems, (it) => sx(it.at), minGapReq);

  const yJoin = yBar + barH + 5;
  let yLab = yBar + barH + 16;

  function emitRowLabels(row, ri, baseY) {
    const yText = baseY + ri * rowH;
    row.forEach((m) => {
      const x = sx(m.at);
      const col = m.kind === "pub" ? "#475569" : m.ok ? "#15803d" : "#b91c1c";
      parts.push(
        `<line x1="${x}" y1="${yJoin}" x2="${x}" y2="${yText - 12}" stroke="${col}" stroke-width="1.2" stroke-dasharray="3 2" opacity="0.65"/>`
      );
      parts.push(
        `<text x="${x}" y="${yText}" text-anchor="middle" font-size="9" font-weight="700" fill="${col}">${escapeSvgText(
          m.text
        )}</text>`
      );
    });
  }

  pubRows.forEach((row, ri) => emitRowLabels(row, ri, yLab));
  yLab += pubRows.length * rowH;

  if (pubRows.length && reqRows.length) {
    yLab += 10;
    parts.push(
      `<text x="${padL}" y="${yLab - 2}" font-size="7" font-weight="700" fill="currentColor" opacity="0.35" letter-spacing="0.04em">REQUIRED</text>`
    );
    yLab += 12;
  }

  reqRows.forEach((row, ri) => emitRowLabels(row, ri, yLab));
  yLab += reqRows.length * rowH;

  const scaleY = yLab + 10;
  parts.push(
    `<line x1="${padL}" y1="${scaleY - 4}" x2="${padL + innerW}" y2="${scaleY - 4}" stroke="currentColor" stroke-width="0.75" opacity="0.2"/>`
  );
  parts.push(
    `<text x="${padL}" y="${scaleY + 5}" font-size="9" fill="currentColor" opacity="0.5" dominant-baseline="alphabetic">0 m</text>`
  );
  parts.push(
    `<text x="${padL + innerW}" y="${scaleY + 5}" text-anchor="end" font-size="9" fill="currentColor" opacity="0.5" dominant-baseline="alphabetic">${Math.round(
      maxM
    )} m</text>`
  );

  const bottomY = scaleY + 18;
  return { fragment: parts.join(""), bottomY };
}

function renderRunwayDiagram(el, ap, perf) {
  if (!el) return;

  const n = (v) => (v == null || Number.isNaN(v) ? 0 : Number(v));
  const tora = n(ap.tora);
  const toda = n(ap.toda);
  const asda = n(ap.asda);
  const lda = ap.lda == null || ap.lda === "" ? null : n(ap.lda);

  const torr = n(perf.torr);
  const todr = n(perf.todr);
  const ldr = n(perf.ldr);

  const W = 920;
  const padL = 52;
  const padR = 20;
  const innerW = W - padL - padR;

  const toMax = Math.max(toda, asda, torr, todr, 1) * 1.06;
  const toSegments = [];
  if (tora > 0) {
    toSegments.push({ from: 0, to: Math.min(tora, toMax), fill: "#334155", stroke: "#64748b" });
  }
  if (toda > tora) {
    toSegments.push({
      from: tora,
      to: Math.min(toda, toMax),
      fill: "rgba(148,163,184,0.22)",
      stroke: "#94a3b8",
      dash: "5 4",
    });
  }
  if (asda > toda) {
    toSegments.push({
      from: toda,
      to: Math.min(asda, toMax),
      fill: "rgba(56,189,248,0.1)",
      stroke: "#38bdf8",
      dash: "3 3",
    });
  }

  const toMarkers = [];
  if (tora > 0) {
    if (Math.abs(toda - tora) <= 3) {
      toMarkers.push({ at: tora, text: `Pub ${tora} m (TORA/TODA)`, ok: true, kind: "pub" });
    } else {
      toMarkers.push({ at: tora, text: `TORA ${tora} m`, ok: true, kind: "pub" });
      toMarkers.push({ at: toda, text: `TODA ${toda} m`, ok: true, kind: "pub" });
    }
  } else if (toda > 0) {
    toMarkers.push({ at: toda, text: `TODA ${toda} m`, ok: true, kind: "pub" });
  }
  if (asda > Math.max(tora, toda) + 5) {
    toMarkers.push({ at: asda, text: `ASDA ${asda} m`, ok: true, kind: "pub" });
  }
  toMarkers.push({ at: torr, text: `TORR ${Math.round(torr)} m`, ok: torr <= tora, kind: "req" });
  toMarkers.push({ at: todr, text: `TODR ${Math.round(todr)} m`, ok: todr <= toda, kind: "req" });

  const inner = [];
  inner.push(
    `<defs><pattern id="rw-stripes" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="8" fill="rgba(255,255,255,0.06)"/></pattern></defs>`
  );

  let cursorY = 20;
  inner.push(
    `<text x="${padL}" y="${cursorY}" font-size="17" font-weight="800" fill="currentColor" letter-spacing="-0.02em">${escapeSvgText(
      ap.name
    )}</text>`
  );
  cursorY += 32;

  const strip1 = drawDistanceStrip(
    cursorY,
    toMax,
    innerW,
    padL,
    "Take-off — from departure threshold",
    toSegments,
    toMarkers,
    { barH: 36, minGapPub: 78, minGapReq: 108, rowH: 20, titleToBar: 26 }
  );
  inner.push(strip1.fragment);
  cursorY = strip1.bottomY + 32;

  if (lda != null && lda > 0) {
    const ldMax = Math.max(lda, ldr, 1) * 1.06;
    const ldSegments = [{ from: 0, to: Math.min(lda, ldMax), fill: "#3b0764", stroke: "#7c3aed", dash: "4 3" }];
    const ldMarkers = [];
    if (Math.abs(lda - ldr) <= 3) {
      ldMarkers.push({ at: lda, text: `LDA / LDR ${Math.round(ldr)} m`, ok: ldr <= lda, kind: "req" });
    } else {
      ldMarkers.push({ at: lda, text: `LDA ${lda} m`, ok: true, kind: "pub" });
      ldMarkers.push({ at: ldr, text: `LDR ${Math.round(ldr)} m`, ok: ldr <= lda, kind: "req" });
    }
    const strip2 = drawDistanceStrip(
      cursorY,
      ldMax,
      innerW,
      padL,
      "Landing — available vs required",
      ldSegments,
      ldMarkers,
      { barH: 36, minGapPub: 78, minGapReq: 108, rowH: 20, titleToBar: 26 }
    );
    inner.push(strip2.fragment);
    cursorY = strip2.bottomY;
  } else {
    inner.push(
      `<text x="${padL}" y="${cursorY + 6}" font-size="10" fill="currentColor" opacity="0.55">No LDA for this direction — see LDR in the table.</text>`
    );
    cursorY += 32;
  }

  const svgH = Math.max(lda ? 300 : 200, cursorY + 20);
  const parts = [
    `<svg class="runway-svg" viewBox="0 0 ${W} ${svgH}" xmlns="http://www.w3.org/2000/svg" aria-label="Runway distance diagram">`,
    ...inner,
    `</svg>`,
  ];

  const legend = `<ul class="runway-legend">
    <li><span class="lg sw pub"></span> Published (slate)</li>
    <li><span class="lg ln ok"></span> Required — within limit</li>
    <li><span class="lg ln bad"></span> Required — exceeds published</li>
  </ul>`;

  el.innerHTML = parts.join("") + legend;
}

function renderWindRose(el, runwayQfu, windFromDeg, windKts) {
  if (!el) return;
  const q = ((Number(runwayQfu) % 360) + 360) % 360;
  const wf = ((Number(windFromDeg) % 360) + 360) % 360;
  const rel = (((wf - q + 540) % 360) - 180);

  const S = 160;
  const cx = S / 2;
  const cy = S / 2;
  const rwLen = 52;

  const parts = [];
  parts.push(`<svg class="wind-rose-svg" viewBox="0 0 ${S} ${S}" xmlns="http://www.w3.org/2000/svg" aria-label="Wind relative to runway">`);
  parts.push(`<circle cx="${cx}" cy="${cy}" r="${cx - 8}" fill="none" stroke="currentColor" stroke-width="1" opacity="0.2"/>`);
  parts.push(`<text x="${cx}" y="14" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor" opacity="0.5">N</text>`);

  parts.push(
    `<g transform="translate(${cx},${cy}) rotate(${q})">
      <line x1="0" y1="${rwLen / 2}" x2="0" y2="${-rwLen / 2}" stroke="currentColor" stroke-width="5" stroke-linecap="round" opacity="0.85"/>
      <polygon points="6,-${rwLen / 2 + 2} -6,-${rwLen / 2 + 2} 0,-${rwLen / 2 + 12}" fill="currentColor" opacity="0.85"/>
    </g>`
  );

  const windTo = (wf + 180) % 360;
  const rotArrow = windTo - q;
  const scale = Math.min(1, Math.max(0.35, windKts / 40));
  const alen = 38 * scale;

  parts.push(
    `<g transform="translate(${cx},${cy}) rotate(${rotArrow})">
      <line x1="0" y1="0" x2="0" y2="${-alen}" stroke="#f59e0b" stroke-width="3" stroke-linecap="round"/>
      <polygon points="0,${-alen - 2} -7,${-alen + 8} 7,${-alen + 8}" fill="#f59e0b"/>
    </g>`
  );

  parts.push(`</svg>`);
  const cap = `<div class="wind-rose-cap">
    <strong>Wind vs runway</strong>
    <span>QFU ${q}° · Wind from ${wf}° · <span class="num">${Number(windKts).toFixed(1)}</span> kt</span>
    <span class="wind-rose-rel">Relative (wind from − QFU): <span class="num">${rel.toFixed(0)}°</span></span>
  </div>`;

  el.innerHTML = cap + parts.join("");
}
