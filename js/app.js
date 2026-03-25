(function () {
  const STORAGE_KEY = "flyby_session_v1";
  const WX_STORAGE_KEY = "flyby_last_wx_v1";

  const screens = {
    login: document.getElementById("screen-login"),
    plane: document.getElementById("screen-plane"),
    dashboard: document.getElementById("screen-dashboard"),
  };

  const els = {
    studentCode: document.getElementById("student-code"),
    loginError: document.getElementById("login-error"),
    btnLogin: document.getElementById("btn-login"),
    planeCruz: document.getElementById("plane-cruz"),
    planeP2008: document.getElementById("plane-p2008"),
    btnPlaneNext: document.getElementById("btn-plane-next"),
    btnLogout: document.getElementById("btn-logout"),
    headerPlane: document.getElementById("header-plane"),
    brandHome: document.getElementById("brand-home"),
    stepper: document.getElementById("stepper"),
    panel1: document.getElementById("panel-step-1"),
    panel2: document.getElementById("panel-step-2"),
    panel3: document.getElementById("panel-step-3"),
    btnWiz1Next: document.getElementById("btn-wiz-1-next"),
    btnWiz2Back: document.getElementById("btn-wiz-2-back"),
    btnWiz2Next: document.getElementById("btn-wiz-2-next"),
    btnWiz3Back: document.getElementById("btn-wiz-3-back"),
    airport: document.getElementById("airport"),
    runwayPreview: document.getElementById("runway-preview"),
    qnh: document.getElementById("qnh"),
    oat: document.getElementById("oat"),
    windDir: document.getElementById("wind-dir"),
    windVel: document.getElementById("wind-vel"),
    paved: document.getElementById("paved"),
    pavedRow: document.getElementById("paved-row"),
    btnCalc: document.getElementById("btn-calc"),
    wizError1: document.getElementById("wiz-error-1"),
    wizError2: document.getElementById("wiz-error-2"),
    wizError3: document.getElementById("wiz-error-3"),
    resultsShell: document.getElementById("results-shell"),
    resultsContext: document.getElementById("results-context"),
    resultsKpis: document.getElementById("results-kpis"),
    resultsTableWrap: document.getElementById("results-table-wrap"),
    resultsExtra: document.getElementById("results-extra"),
    resultsEmpty: document.getElementById("results-empty"),
    btnNewCalc: document.getElementById("btn-new-calc"),
    btnCalcAgain: document.getElementById("btn-calc-again"),
    runwayDiagram: document.getElementById("runway-diagram"),
    windRose: document.getElementById("wind-rose"),
    btnRestoreWx: document.getElementById("btn-restore-wx"),
    btnCopySummary: document.getElementById("btn-copy-summary"),
    btnDownloadJson: document.getElementById("btn-download-json"),
    btnPrintReport: document.getElementById("btn-print-report"),
    copyToast: document.getElementById("copy-toast"),
  };

  const panels = [els.panel1, els.panel2, els.panel3];

  let state = {
    studentCode: "",
    plane: null,
  };

  let wizardStep = 1;
  let maxUnlocked = 1;
  let resultsVisible = false;
  let lastSummaryText = "";
  let lastExportPayload = null;

  function getStepperButtons() {
    return els.stepper ? Array.from(els.stepper.querySelectorAll(".stepper-item[data-step]")) : [];
  }

  function setPanelVisible(step) {
    panels.forEach((p, i) => {
      const n = i + 1;
      const show = n === step;
      p.hidden = !show;
      p.classList.toggle("is-visible", show);
    });
  }

  function syncStepper() {
    const buttons = getStepperButtons();
    buttons.forEach((btn) => {
      const n = Number(btn.dataset.step, 10);
      btn.classList.remove("is-active", "is-done");
      const unlocked = n === 4 ? resultsVisible : n <= maxUnlocked;
      btn.disabled = !unlocked;

      if (resultsVisible && n === 4) {
        btn.classList.add("is-active");
      } else if (!resultsVisible && n === wizardStep) {
        btn.classList.add("is-active");
      }

      if (resultsVisible) {
        btn.classList.add("is-done");
      } else if (n < wizardStep) {
        btn.classList.add("is-done");
      }
    });
  }

  function resetWizard() {
    wizardStep = 1;
    maxUnlocked = 1;
    resultsVisible = false;
    els.resultsShell.hidden = true;
    els.resultsTableWrap.innerHTML = "";
    els.resultsKpis.innerHTML = "";
    els.resultsExtra.innerHTML = "";
    els.resultsContext.textContent = "";
    lastSummaryText = "";
    lastExportPayload = null;
    if (els.runwayPreview) {
      els.runwayPreview.hidden = true;
      els.runwayPreview.innerHTML = "";
    }
    if (els.runwayDiagram) els.runwayDiagram.innerHTML = "";
    if (els.windRose) els.windRose.innerHTML = "";
    if (els.copyToast) els.copyToast.hidden = true;
    if (els.resultsEmpty) {
      els.resultsEmpty.hidden = false;
      els.resultsEmpty.textContent = "Complete the steps above, then run the calculation.";
    }
    clearWizErrors();
    setPanelVisible(1);
    syncStepper();
  }

  function clearWizErrors() {
    if (els.wizError1) els.wizError1.textContent = "";
    if (els.wizError2) els.wizError2.textContent = "";
    if (els.wizError3) els.wizError3.textContent = "";
  }

  function goToStep(n) {
    if (n < 1 || n > 3) return;
    if (n > maxUnlocked) return;
    wizardStep = n;
    setPanelVisible(n);
    syncStepper();
    clearWizErrors();
    els.panel1.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function showScreen(name) {
    Object.values(screens).forEach((s) => s.classList.remove("active"));
    screens[name].classList.add("active");
    const loggedIn = name === "plane" || name === "dashboard";
    els.btnLogout.style.display = loggedIn ? "inline-flex" : "none";
    if (name === "dashboard") {
      if (els.pavedRow) {
        els.pavedRow.style.display = state.plane === "p2008" ? "flex" : "none";
      }
    }
  }

  function loadSession() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function saveSession() {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ studentCode: state.studentCode, plane: state.plane })
    );
  }

  function clearSession() {
    localStorage.removeItem(STORAGE_KEY);
    state = { studentCode: "", plane: null };
  }

  function validateStudentCode(code) {
    const c = (code || "").trim().toUpperCase();
    if (!c) return false;
    const list = FLYBY_DATA.studentCodes.map((x) => x.toUpperCase());
    return list.includes(c);
  }

  function planeLabel(id) {
    if (id === "cruz") return "PS-28 Cruiser (CRUZ)";
    if (id === "p2008") return "Tecnam P2008";
    return "";
  }

  function updateRunwayPreview() {
    if (!els.runwayPreview) return;
    const id = els.airport.value;
    const ap = FLYBY_DATA.airports.find((a) => a.id === id);
    if (!ap) {
      els.runwayPreview.hidden = true;
      els.runwayPreview.innerHTML = "";
      return;
    }
    const lda = ap.lda == null ? "—" : `${ap.lda} m`;
    els.runwayPreview.hidden = false;
    els.runwayPreview.innerHTML = `
      <dl class="runway-preview-dl">
        <div><dt>ICAO / runway</dt><dd>${ap.name}</dd></div>
        <div><dt>QFU</dt><dd>${ap.qfu}°</dd></div>
        <div><dt>Field elev.</dt><dd>${ap.elevFt.toLocaleString("en-US")} ft</dd></div>
        <div><dt>TORA / TODA</dt><dd>${ap.tora} m / ${ap.toda} m</dd></div>
        <div><dt>LDA / ASDA</dt><dd>${lda} / ${ap.asda} m</dd></div>
      </dl>`;
  }

  function filterAirports(planeId) {
    const key = planeId === "cruz" ? "CRUZ" : "P2008";
    return FLYBY_DATA.airports.filter((a) => {
      if (!a.planes || a.planes.length === 0) return true;
      return a.planes.includes(key);
    });
  }

  function fillAirports() {
    const list = filterAirports(state.plane).slice().sort((a, b) => a.name.localeCompare(b.name, "en"));
    els.airport.innerHTML = "";
    const opt0 = document.createElement("option");
    opt0.value = "";
    opt0.textContent = "Select runway…";
    els.airport.appendChild(opt0);
    list.forEach((a) => {
      const o = document.createElement("option");
      o.value = a.id;
      o.textContent = a.name;
      els.airport.appendChild(o);
    });
    updateRunwayPreview();
  }

  if (els.airport) {
    els.airport.addEventListener("change", updateRunwayPreview);
  }

  function statusForLimit(value, limit, lowerIsBetter) {
    if (limit == null || limit === "") return { text: "—", cls: "" };
    if (lowerIsBetter) {
      if (value <= limit) return { text: "OK", cls: "status-ok" };
      if (value <= limit * 1.05) return { text: "Marginal", cls: "status-warn" };
      return { text: "Exceeded", cls: "status-bad" };
    }
    if (value >= limit) return { text: "OK", cls: "status-ok" };
    if (value >= limit * 0.95) return { text: "Marginal", cls: "status-warn" };
    return { text: "Below", cls: "status-bad" };
  }

  function kpiCard(label, value, unit) {
    return `<div class="kpi-card"><div class="kpi-label">${label}</div><div class="kpi-value num">${value}</div><div class="kpi-unit">${unit}</div></div>`;
  }

  function renderResults(ap, meteo, perf, limits) {
    if (els.resultsEmpty) els.resultsEmpty.hidden = true;
    const { crosswindKt, headwindKt } = meteo.wind;

    els.resultsContext.textContent = `${ap.name} · QFU ${ap.qfu}° · ${planeLabel(state.plane)}`;

    els.resultsKpis.innerHTML = [
      kpiCard("TORR", formatMeters(perf.torr), "metres"),
      kpiCard("TODR", formatMeters(perf.todr), "metres"),
      kpiCard("LDR", formatMeters(perf.ldr), "metres"),
      kpiCard("ROC", formatFeet(perf.roc), "ft/min"),
    ].join("");

    const rows = [
      ["Airport / runway", ap.name],
      ["QFU (°)", String(ap.qfu)],
      ["QNH (hPa) / OAT (°C)", `${meteo.qnh} / ${meteo.oat}`],
      ["Pressure altitude (ft)", formatFeet(meteo.pressureAltFt)],
      ["Density altitude (ft)", formatFeet(meteo.densityAltFt)],
      ["Wind from (°) / speed (kt)", `${meteo.windFromDeg} / ${formatKts(meteo.windKts)}`],
      ["Crosswind (kt)", formatKts(crosswindKt) + " (L+ / R−)"],
      ["Headwind (+) / tailwind (−) (kt)", formatKts(headwindKt)],
      ["TORR — take-off run required (m)", formatMeters(perf.torr)],
      ["TODR — take-off distance required (m)", formatMeters(perf.todr)],
      ["LDR — landing distance required (m)", formatMeters(perf.ldr)],
      ["Rate of climb (ft/min)", formatFeet(perf.roc)],
    ];

    const torMargin = runwayMargin(perf.torr, ap.tora);
    const todMargin = runwayMargin(perf.todr, ap.toda);
    const ldMargin = perf.ldr != null && ap.lda != null ? runwayMargin(perf.ldr, ap.lda) : null;

    rows.push(["TORA margin (m)", torMargin == null ? "—" : formatMeters(torMargin)]);
    rows.push(["TODA margin (m)", todMargin == null ? "—" : formatMeters(todMargin)]);
    rows.push(["LDA margin (m)", ldMargin == null ? "—" : formatMeters(ldMargin)]);

    let tableHtml = '<table class="results-table"><tbody>';
    rows.forEach(([k, v]) => {
      tableHtml += `<tr><th>${k}</th><td class="num">${v}</td></tr>`;
    });

    if (limits.crosswindLimitKt != null) {
      const st = statusForLimit(Math.abs(crosswindKt), limits.crosswindLimitKt, true);
      tableHtml += `<tr><th>Crosswind limit (kt)</th><td class="num">${limits.crosswindLimitKt} <span class="status-pill ${st.cls}">${st.text}</span></td></tr>`;
    }
    if (limits.headwindLimitKt != null && headwindKt > 0) {
      const st = statusForLimit(headwindKt, limits.headwindLimitKt, true);
      tableHtml += `<tr><th>Headwind limit (kt)</th><td class="num">${limits.headwindLimitKt} <span class="status-pill ${st.cls}">${st.text}</span></td></tr>`;
    }

    tableHtml += "</tbody></table>";
    els.resultsTableWrap.innerHTML = tableHtml;

    if (state.plane === "cruz" && perf.takeoffWindFactor != null) {
      els.resultsExtra.innerHTML = `<strong>Wind factors (Cruz workbook):</strong> take-off ×${formatMeters(
        perf.takeoffWindFactor
      )}, landing ×${formatMeters(perf.landingWindFactor)}. Table “Impact” variant (clamped): ×${formatMeters(
        perf.takeoffWindFactorTable
      )} / ×${formatMeters(perf.landingWindFactorTable)}.`;
    } else {
      els.resultsExtra.innerHTML =
        "<strong>P2008:</strong> Distances include POH service factors and paved / headwind–tailwind metre adjustments from the exported sheet.";
    }

    const copyLines = [
      `FlyBy performance — ${ap.name} · ${planeLabel(state.plane)}`,
      "",
    ];
    rows.forEach(([k, v]) => copyLines.push(`${k}: ${v}`));
    if (limits.crosswindLimitKt != null) {
      const st = statusForLimit(Math.abs(crosswindKt), limits.crosswindLimitKt, true);
      copyLines.push(`Crosswind limit (kt): ${limits.crosswindLimitKt} (${st.text})`);
    }
    if (limits.headwindLimitKt != null && headwindKt > 0) {
      const st = statusForLimit(headwindKt, limits.headwindLimitKt, true);
      copyLines.push(`Headwind limit (kt): ${limits.headwindLimitKt} (${st.text})`);
    }
    copyLines.push("");
    if (state.plane === "cruz" && perf.takeoffWindFactor != null) {
      copyLines.push(
        `Wind factors (Cruz): TO ×${formatMeters(perf.takeoffWindFactor)}, LD ×${formatMeters(perf.landingWindFactor)}`
      );
    } else {
      copyLines.push("P2008: POH service factors and paved / wind m·kt adjustments applied.");
    }
    lastSummaryText = copyLines.join("\n");

    lastExportPayload = {
      generatedAt: new Date().toISOString(),
      aircraft: state.plane,
      runway: {
        id: ap.id,
        name: ap.name,
        qfu: ap.qfu,
        elevationFt: ap.elevFt,
        toraM: ap.tora,
        todaM: ap.toda,
        ldaM: ap.lda,
        asdaM: ap.asda,
      },
      weather: {
        qnhHpa: meteo.qnh,
        oatC: meteo.oat,
        windFromDeg: meteo.windFromDeg,
        windSpeedKt: meteo.windKts,
      },
      derived: {
        pressureAltitudeFt: meteo.pressureAltFt,
        densityAltitudeFt: meteo.densityAltFt,
        crosswindKt,
        headwindKt,
      },
      performance: {
        torrM: perf.torr,
        todrM: perf.todr,
        ldrM: perf.ldr,
        rateOfClimbFpm: perf.roc,
      },
      limits: {
        crosswindLimitKt: limits.crosswindLimitKt,
        headwindLimitKt: limits.headwindLimitKt,
      },
    };

    if (typeof renderRunwayDiagram === "function" && els.runwayDiagram) {
      renderRunwayDiagram(els.runwayDiagram, ap, perf);
    }
    if (typeof renderWindRose === "function" && els.windRose) {
      renderWindRose(els.windRose, ap.qfu, meteo.windFromDeg, meteo.windKts);
    }

    els.resultsShell.hidden = false;
    resultsVisible = true;
    maxUnlocked = 4;
    syncStepper();
    requestAnimationFrame(() => {
      els.resultsShell.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function runCalculation() {
    clearWizErrors();
    const apId = els.airport.value;
    const ap = FLYBY_DATA.airports.find((x) => x.id === apId);
    if (!ap) {
      if (els.wizError1) els.wizError1.textContent = "Select a runway before calculating.";
      if (els.wizError3) els.wizError3.textContent = "Go back to step 1 and choose a runway.";
      goToStep(1);
      return;
    }

    const qnh = parseFloat(els.qnh.value, 10);
    const oat = parseFloat(els.oat.value, 10);
    const windDir = parseFloat(els.windDir.value, 10);
    const windVel = parseFloat(els.windVel.value, 10);

    if ([qnh, oat, windDir, windVel].some((n) => Number.isNaN(n))) {
      if (els.wizError3) {
        els.wizError3.textContent = "Enter valid numbers for QNH, OAT, wind direction, and wind speed.";
      }
      if ([qnh, oat].some((n) => Number.isNaN(n))) goToStep(2);
      return;
    }

    const paFt = pressureAltitudeFt(ap.elevFt, qnh);
    const daFt = densityAltitudeFt(paFt, oat);
    const wind = windComponentsKts(ap.qfu, windDir, windVel);

    const data = state.plane === "cruz" ? FLYBY_DATA.cruz : FLYBY_DATA.p2008;
    const paved = els.paved.checked;

    let perf;
    if (state.plane === "cruz") {
      perf = computeCruzPerformance(paFt, daFt, oat, wind.headwindKt, data);
    } else {
      perf = computeP2008Performance(paFt, daFt, oat, wind.headwindKt, paved, data);
    }

    const limits = {
      crosswindLimitKt: ap.crosswindLimitKt ?? data.limits.crosswindLimitKt,
      headwindLimitKt: ap.headwindLimitKt ?? data.limits.headwindLimitKt,
    };

    renderResults(
      ap,
      {
        pressureAltFt: paFt,
        densityAltFt: daFt,
        wind,
        windFromDeg: windDir,
        windKts: windVel,
        qnh,
        oat,
      },
      perf,
      limits
    );

    try {
      localStorage.setItem(
        WX_STORAGE_KEY,
        JSON.stringify({
          qnh: els.qnh.value,
          oat: els.oat.value,
          windDir: els.windDir.value,
          windVel: els.windVel.value,
        })
      );
    } catch {
      /* ignore quota */
    }
  }

  function restoreLastWeatherFields() {
    try {
      const raw = localStorage.getItem(WX_STORAGE_KEY);
      if (!raw) return false;
      const w = JSON.parse(raw);
      if (w.qnh != null) els.qnh.value = String(w.qnh);
      if (w.oat != null) els.oat.value = String(w.oat);
      if (w.windDir != null) els.windDir.value = String(w.windDir);
      if (w.windVel != null) els.windVel.value = String(w.windVel);
      return true;
    } catch {
      return false;
    }
  }

  function validateStep1() {
    if (!els.airport.value) {
      if (els.wizError1) els.wizError1.textContent = "Please select a runway.";
      return false;
    }
    return true;
  }

  function validateStep2() {
    const qnh = parseFloat(els.qnh.value, 10);
    const oat = parseFloat(els.oat.value, 10);
    if (Number.isNaN(qnh) || Number.isNaN(oat)) {
      els.wizError2.textContent = "Enter QNH and outside air temperature.";
      return false;
    }
    return true;
  }

  function validateStep3() {
    const windDir = parseFloat(els.windDir.value, 10);
    const windVel = parseFloat(els.windVel.value, 10);
    if (Number.isNaN(windDir) || Number.isNaN(windVel)) {
      els.wizError3.textContent = "Enter wind direction and speed.";
      return false;
    }
    return true;
  }

  function selectPlane(id) {
    state.plane = id;
    document.querySelectorAll(".plane-option").forEach((el) => {
      el.classList.remove("selected");
      el.setAttribute("aria-pressed", "false");
    });
    const el = document.getElementById("plane-" + id);
    if (el) {
      el.classList.add("selected");
      el.setAttribute("aria-pressed", "true");
    }
    els.btnPlaneNext.disabled = false;
  }

  function planeCardActivate(id) {
    selectPlane(id);
  }

  ["cruz", "p2008"].forEach((id) => {
    const el = document.getElementById("plane-" + id);
    if (!el) return;
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        planeCardActivate(id);
      }
    });
  });

  getStepperButtons().forEach((btn) => {
    btn.addEventListener("click", () => {
      const n = Number(btn.dataset.step, 10);
      if (n === 4 && resultsVisible) {
        els.resultsShell.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      if (n >= 1 && n <= 3) {
        goToStep(n);
      }
    });
  });

  els.btnWiz1Next.addEventListener("click", () => {
    clearWizErrors();
    if (!validateStep1()) return;
    wizardStep = 2;
    maxUnlocked = Math.max(maxUnlocked, 2);
    setPanelVisible(2);
    syncStepper();
  });

  els.btnWiz2Back.addEventListener("click", () => goToStep(1));

  els.btnWiz2Next.addEventListener("click", () => {
    clearWizErrors();
    if (!validateStep2()) return;
    wizardStep = 3;
    maxUnlocked = Math.max(maxUnlocked, 3);
    setPanelVisible(3);
    syncStepper();
  });

  els.btnWiz3Back.addEventListener("click", () => goToStep(2));

  els.btnCalc.addEventListener("click", () => {
    clearWizErrors();
    if (!validateStep1()) {
      goToStep(1);
      return;
    }
    if (!validateStep2()) {
      goToStep(2);
      return;
    }
    if (!validateStep3()) return;
    runCalculation();
  });

  els.btnNewCalc.addEventListener("click", () => {
    resetWizard();
    const top = screens.dashboard.getBoundingClientRect().top + window.scrollY - 72;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  });

  els.btnCalcAgain.addEventListener("click", () => {
    clearWizErrors();
    if (!validateStep1() || !validateStep2() || !validateStep3()) {
      goToStep(1);
      return;
    }
    runCalculation();
  });

  if (els.btnRestoreWx) {
    els.btnRestoreWx.addEventListener("click", () => {
      clearWizErrors();
      if (restoreLastWeatherFields()) {
        if (els.wizError2) {
          els.wizError2.textContent = "Restored your last saved weather.";
          els.wizError2.style.color = "var(--ok)";
          setTimeout(() => {
            if (els.wizError2.textContent === "Restored your last saved weather.") {
              els.wizError2.textContent = "";
              els.wizError2.style.color = "";
            }
          }, 2800);
        }
      } else if (els.wizError2) {
        els.wizError2.textContent = "No saved weather yet — run a calculation first.";
        els.wizError2.style.color = "";
      }
    });
  }

  if (els.btnDownloadJson) {
    els.btnDownloadJson.addEventListener("click", () => {
      if (!lastExportPayload) return;
      const blob = new Blob([JSON.stringify(lastExportPayload, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      a.href = URL.createObjectURL(blob);
      a.download = `flyby-performance-${stamp}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    });
  }

  if (els.btnPrintReport) {
    els.btnPrintReport.addEventListener("click", () => {
      if (!resultsVisible) return;
      window.print();
    });
  }

  if (els.btnCopySummary) {
    els.btnCopySummary.addEventListener("click", async () => {
      if (!lastSummaryText) return;
      try {
        await navigator.clipboard.writeText(lastSummaryText);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = lastSummaryText;
        ta.style.position = "fixed";
        ta.style.left = "-9999px";
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand("copy");
        } catch {
          /* ignore */
        }
        document.body.removeChild(ta);
      }
      if (els.copyToast) {
        els.copyToast.hidden = false;
        clearTimeout(els.copyToast._t);
        els.copyToast._t = setTimeout(() => {
          els.copyToast.hidden = true;
        }, 2000);
      }
    });
  }

  els.btnLogin.addEventListener("click", () => {
    els.loginError.textContent = "";
    const code = els.studentCode.value;
    if (!validateStudentCode(code)) {
      els.loginError.textContent = "Unknown student code. Use the code issued by the school.";
      return;
    }
    state.studentCode = code.trim().toUpperCase();
    saveSession();
    showScreen("plane");
  });

  els.planeCruz.addEventListener("click", () => planeCardActivate("cruz"));
  els.planeP2008.addEventListener("click", () => planeCardActivate("p2008"));

  els.btnPlaneNext.addEventListener("click", () => {
    if (!state.plane) return;
    saveSession();
    els.headerPlane.textContent = planeLabel(state.plane);
    fillAirports();
    resetWizard();
    showScreen("dashboard");
  });

  els.btnLogout.addEventListener("click", () => {
    clearSession();
    els.studentCode.value = "";
    els.headerPlane.textContent = "";
    resetWizard();
    showScreen("login");
  });

  if (els.brandHome) {
    els.brandHome.addEventListener("click", (e) => {
      if (state.studentCode) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  const sess = loadSession();
  if (sess && sess.studentCode && validateStudentCode(sess.studentCode)) {
    state.studentCode = sess.studentCode;
    state.plane = sess.plane;
    els.studentCode.value = sess.studentCode;
    if (sess.plane) {
      els.headerPlane.textContent = planeLabel(sess.plane);
      selectPlane(sess.plane);
      fillAirports();
      resetWizard();
      showScreen("dashboard");
    } else {
      showScreen("plane");
    }
  } else {
    showScreen("login");
  }

  syncStepper();
})();
