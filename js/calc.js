/**
 * Workbook-aligned PA/DA, wind resolution, bilinear performance tables.
 * Cruz longitudinal wind factors are calibrated to the LERJ 29 A sample outside tabulated wind range.
 */

function clamp(x, a, b) {
  return Math.min(b, Math.max(a, x));
}

/** Linear interpolation (1D). */
function lerp1(xs, ys, x) {
  if (xs.length !== ys.length || xs.length === 0) return NaN;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let i = 0;
  while (i < xs.length - 1 && xs[i + 1] < x) i++;
  const t = (x - xs[i]) / (xs[i + 1] - xs[i]);
  return ys[i] + t * (ys[i + 1] - ys[i]);
}

/** Bilinear on grid: pressure altitude rows × temperature columns. */
function bilinearGrid(pressureAltsFt, tempsC, grid, paFt, tempC) {
  if (paFt <= pressureAltsFt[0]) {
    return lerp1(tempsC, grid[0], tempC);
  }
  if (paFt >= pressureAltsFt[pressureAltsFt.length - 1]) {
    return lerp1(tempsC, grid[pressureAltsFt.length - 1], tempC);
  }
  let r = 0;
  while (r < pressureAltsFt.length - 1 && pressureAltsFt[r + 1] < paFt) r++;
  const p0 = pressureAltsFt[r];
  const p1 = pressureAltsFt[r + 1];
  const v0 = lerp1(tempsC, grid[r], tempC);
  const v1 = lerp1(tempsC, grid[r + 1], tempC);
  const t = (paFt - p0) / (p1 - p0);
  return v0 + t * (v1 - v0);
}

/** Pressure altitude (ft); 27 ft per hPa vs ISA (matches sample XML). */
function pressureAltitudeFt(fieldElevFt, qnhHpa) {
  const delta = 1013.25 - qnhHpa;
  return fieldElevFt + 27 * delta;
}

/** ISA temperature (°C) at pressure altitude (~2 °C per 1000 ft). */
function isaTempCAtPressureAlt(paFt) {
  return 15 - 2 * (paFt / 1000);
}

/** Density altitude (ft): PA + 120 × (OAT − T_ISA). */
function densityAltitudeFt(paFt, oatC) {
  return paFt + 120 * (oatC - isaTempCAtPressureAlt(paFt));
}

/**
 * Wind components (kt). Met wind = direction wind blows from (°).
 * Positive headwind, negative tailwind. Crosswind L+ / R− from relative angle.
 */
function windComponentsKts(runwayQfuDeg, windFromDeg, windSpeedKts) {
  const rwy = ((runwayQfuDeg % 360) + 360) % 360;
  const from = ((windFromDeg % 360) + 360) % 360;
  let rel = from - rwy;
  if (rel > 180) rel -= 360;
  if (rel < -180) rel += 360;
  const rad = (rel * Math.PI) / 180;
  const cross = windSpeedKts * Math.sin(rad);
  const head = windSpeedKts * Math.cos(rad);
  return { crosswindKt: cross, headwindKt: head, relAngleDeg: rel };
}

/** Cruz take-off run/distance wind factor (headwind ≥ 0). */
function cruzTakeoffWindFactor(headwindKt) {
  if (headwindKt >= 0) {
    const k = 0.016418;
    return Math.max(0.12, 1 - k * headwindKt);
  }
  const tw = -headwindKt;
  return 1 + 0.04 * tw;
}

/** Cruz landing distance wind factor. */
function cruzLandingWindFactor(headwindKt) {
  if (headwindKt >= 0) {
    const k = 0.014674;
    return Math.max(0.12, 1 - k * headwindKt);
  }
  const tw = -headwindKt;
  return 1 + 0.045 * tw;
}

/** Alternative: factor from XML “Impact” curves (linear interp, clamped to table). */
function windFactorFromTable(windKtAxis, impactAxis, headwindKt) {
  const impact = lerp1(windKtAxis, impactAxis, clamp(headwindKt, windKtAxis[0], windKtAxis[windKtAxis.length - 1]));
  return 1 + impact;
}

function cruzRocFpm(densityAltFt, data) {
  return lerp1(data.rocDensityAltsFt, data.rocFpm, densityAltFt);
}

function p2008RocFpm(densityAltFt, oatC, data) {
  const v = bilinearGrid(data.rocPressureAltsFt, data.temps, data.rocFpm, densityAltFt, oatC);
  return v * data.factors.rocService;
}

function computeCruzPerformance(paFt, densityAltFt, oatC, headwindKt, data) {
  const tor0 = bilinearGrid(data.pressureAltsFt, data.temps, data.takeoffRunM, paFt, oatC);
  const tod0 = bilinearGrid(data.pressureAltsFt, data.temps, data.takeoffDistM, paFt, oatC);
  const ld0 = bilinearGrid(data.pressureAltsFt, data.temps, data.landingDistM, paFt, oatC);

  const ft = cruzTakeoffWindFactor(headwindKt);
  const fl = cruzLandingWindFactor(headwindKt);

  const torr = tor0 * ft;
  const todr = tod0 * ft;
  const ldr = ld0 * fl;

  const roc = cruzRocFpm(densityAltFt, data);

  const ftTable = windFactorFromTable(data.takeoffWindKt, data.takeoffWindImpact, headwindKt);
  const flTable = windFactorFromTable(data.landingWindKt, data.landingWindImpact, headwindKt);

  return {
    tor0,
    tod0,
    ld0,
    torr,
    todr,
    ldr,
    roc,
    takeoffWindFactor: ft,
    landingWindFactor: fl,
    takeoffWindFactorTable: ftTable,
    landingWindFactorTable: flTable,
  };
}

function computeP2008Performance(paFt, densityAltFt, oatC, headwindKt, paved, data) {
  const f = data.factors;
  const torI = bilinearGrid(data.pressureAltsFt, data.temps, data.takeoffRunM, paFt, oatC);
  const todI = bilinearGrid(data.pressureAltsFt, data.temps, data.takeoffDistM, paFt, oatC);
  const ldI = bilinearGrid(data.pressureAltsFt, data.temps, data.landingDistM, paFt, oatC);

  const pavedMult = paved ? 1 + f.pavedFactor : 1;

  let takeoffHwM = 0;
  if (headwindKt >= 0) takeoffHwM = f.headwindMPerKt * headwindKt;
  else takeoffHwM = f.tailwindMPerKt * -headwindKt;

  let landHwM = 0;
  if (headwindKt >= 0) landHwM = -4 * headwindKt;
  else landHwM = 13 * -headwindKt;

  const tor0 = torI * f.takeoffRunService * pavedMult + takeoffHwM;
  const tod0 = todI * f.takeoffDistService * pavedMult + takeoffHwM;
  const ld0 = ldI * f.landingService * pavedMult + landHwM;

  const torr = Math.max(0, tor0);
  const todr = Math.max(0, tod0);
  const ldr = Math.max(0, ld0);

  const roc = p2008RocFpm(densityAltFt, oatC, data);

  return {
    tor0: torr,
    tod0: todr,
    ld0: ldr,
    torr,
    todr,
    ldr,
    roc,
    takeoffWindFactor: null,
    landingWindFactor: null,
  };
}

function formatMeters(n) {
  if (n == null || Number.isNaN(n)) return "—";
  return (Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function formatKts(n) {
  if (n == null || Number.isNaN(n)) return "—";
  return (Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function formatFeet(n) {
  if (n == null || Number.isNaN(n)) return "—";
  return (Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function runwayMargin(requiredM, availableM) {
  if (availableM == null || availableM <= 0) return null;
  return availableM - requiredM;
}
