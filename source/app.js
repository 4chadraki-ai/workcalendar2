

  function getActiveLang() {
    if (settings.lang && settings.lang !== "system") return settings.lang;
    const sys = (navigator.language || "ka").slice(0, 2).toLowerCase();
    return I18N[sys] ? sys : "en";
  }

  function t(key) {
    const lang = getActiveLang();
    return (I18N[lang] && I18N[lang][key]) || I18N.ka[key] || key;
  }

  function applyTranslations() {
    document.querySelectorAll("[data-i18n]").forEach(el => {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    document.querySelectorAll("[data-i18n-ph]").forEach(el => {
      el.setAttribute("placeholder", t(el.getAttribute("data-i18n-ph")));
    });
    const wRow = document.getElementById("weekdaysRow");
    const days = t("weekdays");
    wRow.innerHTML = days.map((d, idx) => `<div class="${idx >= 5 ? 'weekend' : ''}">${d}</div>`).join("");
    updateLogoMotto();
    renderFxPanel();
  }

  function updateCurrencyBadges() {
    document.querySelectorAll("[data-curr-badge]").forEach(el => {
      el.textContent = settings.currency;
    });
  }

  async function init() {
    const hadStoredData = await hydrateAppData();
    ensureEmployerRegistry();
    if (storageReadOnly) {
      console.error("App entered read-only recovery mode:", storageReadOnlyReason);
      document.getElementById("storageReadOnlyBanner")?.classList.add("visible");
      showToast(t("storageReadOnlyWarning"));
    }
    try {
      if (!storageReadOnly) {
        await persistAppData("wc_settings_v6", settings);
        await persistAppData("wc_entries_v6", entries);
      }
    } catch (migrationError) {
      console.warn("Employer migration persistence failed; in-memory data remains available", migrationError);
    }
    populateTimeSelectors();
    applyTheme();
    applyAllScales();
    applyGridAlign();
    applyTranslations();
    updateCurrencyBadges();
    syncSettingsUI();
    renderCalendar();
    renderFxPanel();
    fetchLiveFxRates(false);
    await showReleaseNotesAfterInit(hadStoredData);
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    setTimeout(() => el.classList.remove("show"), 2400);
  }

  function stepPayField(inputId, delta, minVal) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const raw = inp.value.trim();
    const cur = raw === "" ? 0 : parseNum(raw, 0);
    const next = Math.max(minVal, +(cur + delta).toFixed(2));
    inp.value = next;
    saveSettings(inputId === "tplRate" ? "tplRate" : inputId === "payBaseRate" ? "baseRate" : undefined);
  }

  function clearPayField(inputId, emptyVal) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    inp.value = emptyVal;
    saveSettings(inputId === "tplRate" ? "tplRate" : inputId === "payBaseRate" ? "baseRate" : undefined);
  }

  function stepTaxField(inputId, delta, minVal) {
    const inp = document.getElementById(inputId);
    const raw = inp.value.trim();
    if (inputId === "normOverCustomRate" && raw === "" && delta < 0) return;
    const fallback = inputId === "taxIncomeRate" ? (settings.tax20Pct ?? 0)
      : inputId === "taxPensionRate" ? (settings.tax2Pct ?? 0)
      : (settings.baseRate || 0);
    const cur = raw === "" ? fallback : parseNum(raw, fallback);
    const next = Math.max(minVal, +(cur + delta).toFixed(2));
    inp.value = next;
    saveSettings();
  }

  function changeScale(target, delta) {
    const map = {
      title: "scaleTitle",
      ui: "scaleUi",
      gridNum: "scaleGridNum",
      gridTime: "scaleGridTime",
      gridEarn: "scaleGridEarn"
    };
    const key = map[target];
    if (!key) return;
    settings[key] = Math.min(1.55, Math.max(0.75, +((settings[key] || 1) + delta).toFixed(2)));
    saveSettings();
    applyAllScales();
  }

  function applyAllScales() {
    const sTitle = settings.scaleTitle || 1;
    const sUi = settings.scaleUi || 1;
    const sNum = settings.scaleGridNum || 1;
    const sTime = settings.scaleGridTime || 1;
    const sEarn = settings.scaleGridEarn || 1;

    document.documentElement.style.setProperty("--scale-title", sTitle);
    document.documentElement.style.setProperty("--scale-ui", sUi);
    document.documentElement.style.setProperty("--scale-grid-num", sNum);
    document.documentElement.style.setProperty("--scale-grid-time", sTime);
    document.documentElement.style.setProperty("--scale-grid-earn", sEarn);

    document.getElementById("valScaleTitle").textContent = `${Math.round(sTitle * 100)}%`;
    document.getElementById("valScaleUi").textContent = `${Math.round(sUi * 100)}%`;
    document.getElementById("valScaleGridNum").textContent = `${Math.round(sNum * 100)}%`;
    document.getElementById("valScaleGridTime").textContent = `${Math.round(sTime * 100)}%`;
    document.getElementById("valScaleGridEarn").textContent = `${Math.round(sEarn * 100)}%`;
  }

  function setGridAlign(alignVal) {
    settings.gridAlign = alignVal;
    saveSettings();
    applyGridAlign();
  }

  function applyGridAlign() {
    const al = settings.gridAlign || "flex-start";
    document.documentElement.style.setProperty("--grid-info-align", al);
    document.getElementById("alignLeftBtn").classList.toggle("selected", al === "flex-start");
    document.getElementById("alignRightBtn").classList.toggle("selected", al === "flex-end");
  }

  function setLanguage(val) {
    settings.lang = val;
    saveSettings();
    applyTranslations();
    syncSettingsUI();
    renderCalendar();
  }

  function setTimeFormat(val) {
    settings.timeFormat = val;
    saveSettings();
    const tS = getTimeFromSelects("tplStart");
    const tE = getTimeFromSelects("tplEnd");
    populateTimeSelectors();
    setTimeSelects("tplStart", tS);
    setTimeSelects("tplEnd", tE);
  }

  function setThemeMode(mode) {
    settings.theme = mode;
    saveSettings();
    applyTheme();
  }

  function applyTheme() {
    let activeTheme = settings.theme;
    if (activeTheme === "system") {
      activeTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    document.documentElement.setAttribute("data-theme", activeTheme);
    document.querySelectorAll("[data-theme-val]").forEach(el => {
      el.classList.toggle("selected", el.dataset.themeVal === settings.theme);
    });
  }

  function setCurrency(curr) {
    settings.currency = curr;
    saveSettings();
    updateCurrencyBadges();
    renderCalendar();
  }


  function switchMainView(view) {
    const calView = document.getElementById("calendarView");
    const setView = document.getElementById("settingsView");
    const navCal = document.getElementById("navCalBtn");
    const navSet = document.getElementById("navSetBtn");

    if (view === "calendar") {
      calView.classList.remove("hidden");
      setView.classList.remove("active");
      navCal.classList.add("active");
      navSet.classList.remove("active");
      renderCalendar();
    } else {
      calView.classList.add("hidden");
      setView.classList.add("active");
      navCal.classList.remove("active");
      navSet.classList.add("active");
      closeSettingsSubpage();
    }
  }

  function openSettingsSubpage(idx) {
    activeSubpageIdx = idx;
    document.getElementById("settingsMenuList").style.display = "none";
    document.querySelectorAll(".settings-subpage").forEach((el, i) => {
      el.classList.toggle("active", i === idx);
    });
  }

  function closeSettingsSubpage() {
    activeSubpageIdx = null;
    document.querySelectorAll(".settings-subpage").forEach(el => el.classList.remove("active"));
    document.getElementById("settingsMenuList").style.display = "flex";
  }

  function syncSettingsUI() {
    document.getElementById("langSelect").value = settings.lang || "system";
    document.getElementById("timeFormatSelect").value = settings.timeFormat || "24h";

    document.getElementById("tplRate").value = settings.tplRate;
    setTimeSelects("tplStart", settings.tplStart);
    setTimeSelects("tplEnd", settings.tplEnd);
    document.getElementById("tplBreak").value = settings.tplBreak;
    document.getElementById("tplNote").value = settings.tplNote || "";
    if (settings.tplManualMode && settings.tplHours !== undefined) {
      document.getElementById("tplHours").value = formatHhMm(settings.tplHours);
    } else {
      calcTemplateHours();
    }

    document.getElementById("profName").value = settings.name;
    document.getElementById("profSurname").value = settings.surname;
    document.getElementById("profPosition").value = settings.position;
    document.getElementById("profAddress").value = settings.address;
    renderEmployerControls();

    document.getElementById("payBaseRate").value = settings.baseRate;
    document.getElementById("payOverMult").value = settings.overMultConfigured === false ? "" : settings.overMult;
    document.getElementById("payNightMult").value = settings.nightMultConfigured === false ? "" : settings.nightMult;
    document.getElementById("payMonthlyGoal").value = settings.monthlyGoal;
    document.getElementById("normDailyHours").value = settings.dailyNorm;
    document.getElementById("normOverCustomRate").value = settings.customOverRate;
    const qNames = getQuickExpenseNames();
    document.getElementById("expNameSlot0").value = settings.expNameSlot0 || qNames[0];
    document.getElementById("expNameSlot1").value = settings.expNameSlot1 || qNames[1];
    document.getElementById("expNameSlot2").value = settings.expNameSlot2 || qNames[2];

    document.getElementById("taxIncome20").checked = settings.tax20;
    document.getElementById("taxIncomeRate").value = settings.tax20Pct ?? 0;
    document.getElementById("taxPension2").checked = settings.tax2;
    document.getElementById("taxPensionRate").value = settings.tax2Pct ?? 0;
    document.getElementById("deductExpensesFromPay").checked = settings.deductExpensesFromPay !== false;

    document.querySelectorAll("[data-curr]").forEach(el => {
      el.classList.toggle("selected", el.dataset.curr === settings.currency);
    });

    const firstNameVal = (settings.name || "").trim();
    const lang = getActiveLang();
    let headerText = "";
    if (firstNameVal) {
      if (lang === "ka") headerText = `${firstNameVal} -ს კალენდარი`;
      else if (lang === "en") headerText = `${firstNameVal}'s Calendar`;
      else if (lang === "de") headerText = `${firstNameVal}s Kalender`;
      else if (lang === "el") headerText = `Ημερολόγιο — ${firstNameVal}`;
      else headerText = `${firstNameVal} — Календарь`;
    } else {
      headerText = t("calOwnerDefault");
    }
    document.getElementById("topUserInfo").textContent = headerText;
  }

  function onTplTimeChange() {
    calcTemplateHours();
    saveSettings();
  }

  function syncOwnerHeader() {
    const firstNameVal = (settings.name || "").trim();
    const lang = getActiveLang();
    let headerText = "";
    if (firstNameVal) {
      if (lang === "ka") headerText = `${firstNameVal} -ს კალენდარი`;
      else if (lang === "en") headerText = `${firstNameVal}'s Calendar`;
      else if (lang === "de") headerText = `${firstNameVal}s Kalender`;
      else if (lang === "el") headerText = `Ημερολόγιο — ${firstNameVal}`;
      else headerText = `${firstNameVal} — Календарь`;
    } else headerText = t("calOwnerDefault");
    const target = document.getElementById("topUserInfo");
    if (target) target.textContent = headerText;
  }

  function saveSettings(rateSource) {
    const tplRateInput = document.getElementById("tplRate");
    const baseRateInput = document.getElementById("payBaseRate");
    if (rateSource === "tplRate") {
      settings.tplRate = Math.max(0, parseNum(tplRateInput.value, 0));
      settings.baseRate = settings.tplRate;
      baseRateInput.value = settings.baseRate;
    } else if (rateSource === "baseRate") {
      settings.baseRate = Math.max(0, parseNum(baseRateInput.value, 0));
      settings.tplRate = settings.baseRate;
      tplRateInput.value = settings.tplRate;
    } else {
      settings.tplRate = Math.max(0, parseNum(tplRateInput.value, settings.tplRate || 0));
      settings.baseRate = Math.max(0, parseNum(baseRateInput.value, settings.baseRate || 0));
    }
    settings.tplStart = getTimeFromSelects("tplStart");
    settings.tplEnd = getTimeFromSelects("tplEnd");
    settings.tplBreak = Math.min(1440, Math.max(0, Math.round(parseNum(document.getElementById("tplBreak").value, 0))));
    settings.tplNote = document.getElementById("tplNote").value || "";

    settings.name = document.getElementById("profName").value;
    settings.surname = document.getElementById("profSurname").value;
    settings.position = document.getElementById("profPosition").value;
    settings.employer = getActiveEmployer()?.name || settings.employer || "";
    settings.address = document.getElementById("profAddress").value;

    const rawOverM = document.getElementById("payOverMult").value.trim();
    const rawNightM = document.getElementById("payNightMult").value.trim();
    settings.overMultConfigured = rawOverM !== "";
    settings.nightMultConfigured = rawNightM !== "";
    settings.overMult = rawOverM === "" ? 0 : Math.max(0, parseNum(rawOverM, 0));
    settings.nightMult = rawNightM === "" ? 0 : Math.max(0, parseNum(rawNightM, 0));
    settings.monthlyGoal = Math.max(0, parseNum(document.getElementById("payMonthlyGoal").value, 0));
    const rawNorm = document.getElementById("normDailyHours").value.trim();
    settings.dailyNorm = rawNorm === "" ? 0 : Math.min(24, Math.max(0, parseNum(rawNorm, 0)));
    settings.customOverRate = document.getElementById("normOverCustomRate").value;
    const previousExpenseSlots = [settings.expNameSlot0 || t("quickFood"), settings.expNameSlot1 || t("quickCoffee"), settings.expNameSlot2 || t("quickTicket")];
    const nextExpenseSlots = [0, 1, 2].map(i => document.getElementById(`expNameSlot${i}`).value.trim());
    nextExpenseSlots.forEach((name, i) => renameExpenseCategoryEverywhere(previousExpenseSlots[i], name));
    settings.expNameSlot0 = nextExpenseSlots[0];
    settings.expNameSlot1 = nextExpenseSlots[1];
    settings.expNameSlot2 = nextExpenseSlots[2];

    settings.tax20 = document.getElementById("taxIncome20").checked;
    settings.tax20Pct = Math.min(100, Math.max(0, parseNum(document.getElementById("taxIncomeRate").value, 0)));
    settings.tax2 = document.getElementById("taxPension2").checked;
    settings.tax2Pct = Math.min(100, Math.max(0, parseNum(document.getElementById("taxPensionRate").value, 0)));
    settings.taxBase = "beforeExpenses"; // Personal expenses are not deductible from the taxable earnings base.
    settings.deductExpensesFromPay = document.getElementById("deductExpensesFromPay").checked;
    syncActiveEmployerFromSettings();
    renderEmployerControls();

    persistAppData("wc_settings_v6", settings);
    // Do not re-populate inputs on every keystroke: this preserves decimal separators,
    // partial values such as "1.", and the caret position while editing.
    syncOwnerHeader();
    updateSummary();
  }

  function minutesToHhMmNum(totalMins) {
    const mins = Math.max(0, Math.round(totalMins || 0));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return +(h + m / 100).toFixed(2);
  }

  function hhMmNumToMinutes(val) {
    // HH.MM is a clock-style format, not decimal hours. New manual input is
    // validated separately; legacy values are normalized without clipping minutes.
    const num = Math.max(0, parseNum(val, 0));
    const h = Math.floor(num + 1e-9);
    const m = Math.round((num - h) * 100);
    if (!Number.isFinite(num) || m < 0) return 0;
    return h * 60 + m;
  }

  function formatHhMm(val) {
    const mins = hhMmNumToMinutes(val);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}.${String(m).padStart(2, "0")}`;
  }
  // Share/report totals are already integer minutes; do not pass them through
  // the legacy HH.MM parser (which would interpret 600 as 600 hours).
  function formatMinutesDuration(totalMinutes) {
    const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}.${String(m).padStart(2, "0")}`;
  }

  function calcNetHours(startStr, endStr, breakMin) {
    const [sh, sm] = startStr.split(":").map(Number);
    const [eh, em] = endStr.split(":").map(Number);
    let diff = (eh * 60 + em) - (sh * 60 + sm);
    if (diff < 0) diff += 24 * 60;
    diff = Math.max(0, diff - (breakMin || 0));
    return minutesToHhMmNum(diff);
  }

  function getStickyWorkMinutes() {
    // Template hours are gross shift duration in manual mode; subtract the
    // configured break exactly once, just as the start/end calculation does.
    const breakMinutes = Math.max(0, Math.min(1440, Math.round(parseNum(settings.tplBreak ?? 0, 0))));
    if (settings.tplManualMode && settings.tplHours !== undefined && settings.tplHours !== null) {
      return Math.max(0, hhMmNumToMinutes(settings.tplHours) - breakMinutes);
    }
    return hhMmNumToMinutes(calcNetHours(settings.tplStart || "09:00", settings.tplEnd || "18:00", breakMinutes));
  }

  function calcTemplateHours() {
    const start = getTimeFromSelects("tplStart");
    const end = getTimeFromSelects("tplEnd");
    const brk = Math.round(parseNum(document.getElementById("tplBreak").value, 0));
    const hrs = calcNetHours(start, end, brk);
    settings.tplHours = hrs;
    settings.tplManualMode = false;
    document.getElementById("tplHours").value = formatHhMm(hrs);
  }

  function onTplManualHoursInput() {
    const raw = document.getElementById("tplHours").value.trim();
    if (!raw) return;
    const parsed = parseNum(raw, NaN);
    const minutePart = Math.round((parsed - Math.floor(parsed)) * 100);
    if (!Number.isFinite(parsed) || minutePart < 0 || minutePart > 59) {
      showToast("დრო შეიყვანე H.MM ფორმატით — წუთები უნდა იყოს 00-59.");
      return;
    }
    const mins = hhMmNumToMinutes(raw);
    const hhmm = minutesToHhMmNum(mins);
    settings.tplHours = hhmm;
    settings.tplManualMode = true;
    persistAppData("wc_settings_v6", settings);
  }

  function currencyRateToGel(currency = settings.currency) {
    const code = currency === "€" ? "EUR" : currency === "$" ? "USD" : currency === "zł" ? "PLN" : null;
    return code ? (fxRatesInGel[code] || 1) : 1;
  }
  function currentCurrencyRateToGel() { return currencyRateToGel(settings.currency); }
  function updateModalCurrency() {
    const currency = document.getElementById("mCurrency")?.value || settings.currency;
    document.querySelectorAll("#dayModal [data-curr-badge]").forEach(el => el.textContent = currency);
    updateModalPreview();
  }

/*__DAY_CALCULATIONS__*/
  function quickFillToday() {
    const now = new Date();
    viewYear = now.getFullYear();
    viewMonth = now.getMonth();
    const key = formatDateKey(viewYear, viewMonth, now.getDate());
    if (entries[key] && !confirm(t("overwriteTodayConfirm"))) return;
    const mins = getStickyWorkMinutes();
    const hrs = minutesToHhMmNum(mins);
    entries[key] = {
      type: "day",
      employerId: settings.activeEmployerId,
      calcRules: employerRules(getActiveEmployer()),
      start: settings.tplStart,
      end: settings.tplEnd,
      breakMin: settings.tplBreak,
      rate: settings.tplRate,
      tip: 0,
      expense: 0,
      note: settings.tplNote || "",
      manualHours: !!settings.tplManualMode,
      hours: hrs,
      workMinutes: mins,
      currency: settings.currency,
      fxRateToGel: currentCurrencyRateToGel()
    };
    persistAppData("wc_entries_v6", entries);
    renderCalendar();
    showToast(t("todaySavedToast"));
  }

  async function toggleMonthPaidStatus() {
    const ymKey = getMonthKey(viewYear, viewMonth);
    const previous = monthExtras[ymKey] ? { ...monthExtras[ymKey] } : null;
    const cur = { advance: 0, bonus: 0, paid: false, ...(previous || {}) };
    if (cur.paid) {
      if (!confirm(t("confirmUnmarkPaid"))) return;
      cur.paid = false;
      delete cur.paidAt;
      delete cur.paidAmount;
    } else {
      const totals = calculateMonthTotals(viewYear, viewMonth);
      cur.paid = true;
      cur.paidAt = new Date().toISOString();
      // Freeze the amount at the moment of marking; later record edits must not
      // rewrite the amount that was already received.
      cur.paidAmount = roundMoney(totals.netPay);
    }
    monthExtras[ymKey] = cur;
    try {
      await persistAppData("wc_extras_v6", monthExtras);
      updateSummary();
    } catch (err) {
      if (previous) monthExtras[ymKey] = previous;
      else delete monthExtras[ymKey];
      updateSummary();
      showToast("გადახდის სტატუსი ვერ შეინახა. ცვლილება გაუქმებულია.");
    }
  }

  function getWeeksOfMonth(year, month) {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const weeks = [];
    let currentWeek = { start: 1, end: 1 };
    for (let d = 1; d <= daysInMonth; d++) {
      const dow = new Date(year, month, d).getDay();
      if (d === 1) {
        currentWeek.start = 1;
      } else if (dow === 1) {
        weeks.push({ ...currentWeek });
        currentWeek = { start: d, end: d };
      }
      currentWeek.end = d;
    }
    weeks.push(currentWeek);
    return weeks;
  }

  function populateWeekOptions(selectId) {
    const sel = document.getElementById(selectId);
    const weeks = getWeeksOfMonth(viewYear, viewMonth);
    const mName = t("months")[viewMonth];
    sel.innerHTML = weeks.map((w, idx) =>
      `<option value="${idx}">${idx + 1} ${t("weekWord")} (${w.start} – ${w.end} ${mName})</option>`
    ).join("");
  }

  function setDefaultRangeInputs(fromId, toId) {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    document.getElementById(fromId).value = formatDateKey(viewYear, viewMonth, 1);
    document.getElementById(toId).value = formatDateKey(viewYear, viewMonth, daysInMonth);
  }

  function setQuickTplAction(action) {
    quickTplAction = action;
    document.querySelectorAll("[data-action]").forEach(btn => {
      btn.classList.toggle("selected", btn.dataset.action === action);
    });
    const submitBtn = document.getElementById("confirmTplSubmitBtn");
    document.getElementById("tplFillModeBox").style.display = action === "fill" ? "block" : "none";
    if (action === "delete") {
      submitBtn.classList.add("danger");
      submitBtn.style.background = "#ef4444";
      submitBtn.style.color = "#ffffff";
      submitBtn.textContent = t("confirmDeleteBtn");
    } else {
      submitBtn.classList.remove("danger");
      submitBtn.style.background = "";
      submitBtn.style.color = "";
      submitBtn.textContent = t("confirmYes");
    }
  }

  function setQuickTplMode(mode) {
    quickTplMode = mode;
    document.querySelectorAll("[data-qtpl-mode]").forEach(btn => {
      btn.classList.toggle("selected", btn.dataset.qtplMode === mode);
    });
    document.getElementById("qTplWeekBox").style.display = mode === "week" ? "block" : "none";
    document.getElementById("qTplRangeBox").style.display = mode === "range" ? "block" : "none";
  }

  function openQuickTplModal() {
    populateWeekOptions("qTplWeekSelect");
    setDefaultRangeInputs("qTplDateFrom", "qTplDateTo");
    setQuickTplMode("month");
    setQuickTplAction("fill");
    document.getElementById("confirmTplModal").classList.add("open");
  }

  function closeConfirmTpl() {
    document.getElementById("confirmTplModal").classList.remove("open");
  }

  function confirmQuickTemplate() {
    const args = {
      action: quickTplAction,
      mode: quickTplMode,
      weekIdx: parseInt(document.getElementById("qTplWeekSelect").value) || 0,
      fromStr: document.getElementById("qTplDateFrom").value,
      toStr: document.getElementById("qTplDateTo").value,
      onlyWeekdays: document.getElementById("qTplOnlyWeekdays").checked,
      fillMode: document.getElementById("tplFillModeSelect").value
    };
    if (args.action === "delete") {
      pendingTplDeleteArgs = args;
      const range = getTemplatePeriodRange(args.mode, args.weekIdx, args.fromStr, args.toStr);
      if (!range) return;
      let eligible = 0, existing = 0;
      for (let dt = new Date(range.startDate); dt <= range.endDate; dt.setDate(dt.getDate() + 1)) {
        const dow = dt.getDay();
        if (args.onlyWeekdays && (dow === 0 || dow === 6)) continue;
        eligible++;
        if (entries[formatDateKey(dt.getFullYear(), dt.getMonth(), dt.getDate())]) existing++;
      }
      const startLabel = range.startDate.toLocaleDateString();
      const endLabel = range.endDate.toLocaleDateString();
      document.getElementById("tplDeleteConfirmText").textContent = `${t("confirmDeletePeriod")} ${startLabel} – ${endLabel}. ${existing} / ${eligible} ${t("tplDeleteCountLabel")}.`;
      closeConfirmTpl();
      document.getElementById("tplDeleteConfirmModal").classList.add("open");
      return;
    }
    closeConfirmTpl();
    applyTemplatePeriodAction(args.action, args.mode, args.weekIdx, args.fromStr, args.toStr, args.onlyWeekdays, args.fillMode);
  }

  function cancelTplDelete() {
    pendingTplDeleteArgs = null;
    document.getElementById("tplDeleteConfirmModal").classList.remove("open");
  }

  function executeTplDelete() {
    if (!pendingTplDeleteArgs) return;
    const a = pendingTplDeleteArgs;
    pendingTplDeleteArgs = null;
    document.getElementById("tplDeleteConfirmModal").classList.remove("open");
    applyTemplatePeriodAction(a.action, a.mode, a.weekIdx, a.fromStr, a.toStr, a.onlyWeekdays, a.fillMode, true);
  }

  function getTemplatePeriodRange(mode, weekIdx, fromStr, toStr) {
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    let startDate, endDate;
    if (mode === "month") {
      startDate = new Date(viewYear, viewMonth, 1);
      endDate = new Date(viewYear, viewMonth, daysInMonth);
    } else if (mode === "week") {
      const weeks = getWeeksOfMonth(viewYear, viewMonth);
      const w = weeks[weekIdx] || weeks[0];
      startDate = new Date(viewYear, viewMonth, w.start);
      endDate = new Date(viewYear, viewMonth, w.end);
    } else {
      if (!fromStr || !toStr) return null;
      const [fy, fm, fd] = fromStr.split("-").map(Number);
      const [ty, tm, td] = toStr.split("-").map(Number);
      startDate = new Date(fy, fm - 1, fd);
      endDate = new Date(ty, tm - 1, td);
      if (endDate < startDate) [startDate, endDate] = [endDate, startDate];
    }
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) return null;
    return { startDate, endDate };
  }

  function applyTemplatePeriodAction(action, mode, weekIdx, fromStr, toStr, onlyWeekdays, fillMode = "empty", deleteConfirmed = false) {
    const range = getTemplatePeriodRange(mode, weekIdx, fromStr, toStr);
    if (!range) return;
    const { startDate, endDate } = range;

    if (action === "delete" && !deleteConfirmed && !confirm(t("confirmDeletePeriod"))) return;
    if (action === "fill" && fillMode === "replace" && !confirm(t("confirmReplacePeriod"))) return;
    const mins = getStickyWorkMinutes();
    const hrs = minutesToHhMmNum(mins);
    for (let dt = new Date(startDate); dt <= endDate; dt.setDate(dt.getDate() + 1)) {
      const dow = dt.getDay();
      if (onlyWeekdays && (dow === 0 || dow === 6)) continue;

      const key = formatDateKey(dt.getFullYear(), dt.getMonth(), dt.getDate());
      if (action === "delete") {
        delete entries[key];
      } else {
        if (fillMode === "empty" && entries[key]) continue;
        entries[key] = {
          type: "day",
          employerId: settings.activeEmployerId,
          calcRules: employerRules(getActiveEmployer()),
          start: settings.tplStart,
          end: settings.tplEnd,
          breakMin: settings.tplBreak,
          rate: settings.tplRate,
          tip: 0,
          expense: 0,
          note: settings.tplNote || "",
          manualHours: !!settings.tplManualMode,
          hours: hrs,
          workMinutes: mins,
          currency: settings.currency,
          fxRateToGel: currentCurrencyRateToGel()
        };
      }
    }

    persistAppData("wc_entries_v6", entries);
    renderCalendar();
    showToast(action === "delete" ? t("tplDeletedToast") : t("tplAppliedToast"));
  }

  function getMonthKey(year, month) {
    return `${year}-${String(month + 1).padStart(2, "0")}`;
  }
  function getMonthPrefix(year, month) {
    return `${getMonthKey(year, month)}-`;
  }
  function formatDateKey(y, m, d) {
    return `${getMonthKey(y, m)}-${String(d).padStart(2, "0")}`;
  }

  function changeMonth(delta) {
    viewMonth += delta;
    if (viewMonth < 0) {
      viewMonth = 11;
      viewYear--;
    } else if (viewMonth > 11) {
      viewMonth = 0;
      viewYear++;
    }
    renderCalendar();
  }

  function updateCalendarMultiToolbar() {
    const toolbar = document.getElementById("calendarMultiToolbar");
    const count = document.getElementById("calendarMultiCount");
    if (toolbar) toolbar.hidden = !calendarMultiMode;
    if (count) count.textContent = `${selectedCalendarKeys.size} ${t("selectedDaysSuffix")}`;
  }
  function clearCalendarSelection() {
    calendarMultiMode = false;
    selectedCalendarKeys.clear();
    if (calendarLongPressTimer) clearTimeout(calendarLongPressTimer);
    calendarLongPressTimer = null;
    renderCalendar();
  }
  function toggleCalendarDateSelection(key) {
    if (!calendarMultiMode) calendarMultiMode = true;
    if (selectedCalendarKeys.has(key)) selectedCalendarKeys.delete(key);
    else selectedCalendarKeys.add(key);
    if (!selectedCalendarKeys.size) calendarMultiMode = false;
    renderCalendar();
  }
  function selectCalendarDateByLongPress(key) {
    if (!calendarMultiMode) calendarMultiMode = true;
    selectedCalendarKeys.add(key);
    suppressCalendarClickUntil = Date.now() + 350;
    renderCalendar();
  }
  function attachCalendarSelectionHandlers(cell, key) {
    let didLongPress = false;
    cell.addEventListener("pointerdown", () => {
      didLongPress = false;
      if (calendarMultiMode) return;
      if (calendarLongPressTimer) clearTimeout(calendarLongPressTimer);
      calendarLongPressTimer = setTimeout(() => {
        didLongPress = true;
        selectCalendarDateByLongPress(key);
      }, 520);
    });
    const cancel = () => { if (calendarLongPressTimer) clearTimeout(calendarLongPressTimer); calendarLongPressTimer = null; };
    cell.addEventListener("pointerup", cancel);
    cell.addEventListener("contextmenu", event => event.preventDefault());
    cell.addEventListener("pointerleave", cancel);
    cell.addEventListener("pointercancel", cancel);
    cell.onclick = () => {
      if (Date.now() < suppressCalendarClickUntil) return;
      if (calendarMultiMode) toggleCalendarDateSelection(key);
      else openDayModal(key, Number(key.slice(-2)));
    };
  }
  function openMultiDayEntryModal() {
    const keys = [...selectedCalendarKeys].sort();
    if (!keys.length) return;
    if (keys.some(key => entries[key]) && !confirm(`არჩეულ დღეებში არსებული ჩანაწერები შეიცვლება. გაგრძელდეს? (${keys.length})`)) return;
    const first = keys[0];
    const parts = first.split("-").map(Number);
    selectedDateKey = first;
    openDayModal(first, parts[2]);
    const title = document.getElementById("modalDateTitle");
    if (title) title.textContent = `${keys.length} ${t("selectedDaysSuffix")}`;
    if (keys.length > 1) {
      const employer = getActiveEmployer();
      selectShiftType("day");
      setTimeSelects("mStart", settings.tplStart || "09:00");
      setTimeSelects("mEnd", settings.tplEnd || "18:00");
      document.getElementById("mBreak").value = settings.tplBreak ?? 0;
      document.getElementById("mManualHours").value = settings.tplManualMode ? formatHhMm(settings.tplHours || 0) : "";
      document.getElementById("mCustomRate").value = employer?.baseRate ?? settings.baseRate;
      document.getElementById("mCurrency").value = settings.currency;
      document.getElementById("mDayTip").value = "";
      document.getElementById("mNote").value = settings.tplNote || "";
      if (document.getElementById("mEmployer")) document.getElementById("mEmployer").value = employer?.id || settings.activeEmployerId;
      renderDayExpenses([]);
      document.getElementById("newExpenseName").value = "";
      document.getElementById("newExpenseAmount").value = "";
      document.getElementById("newExpenseEmployer").value = "";
      updateModalPreview();
    }
  }
  async function setSelectedDaysOff() {
    const keys = [...selectedCalendarKeys].sort();
    if (!keys.length) return;
    if (keys.some(key => entries[key]) && !confirm("არჩეულ დღეებში არსებული ჩანაწერები შეიცვლება დასვენების დღეებით. გაგრძელდეს?")) return;
    const fallbackEmployer = getActiveEmployer();
    for (const key of keys) {
      const previous = entries[key] || null;
      // Keep the employer and calculation snapshot already attached to this day.
      // Only a previously empty day receives the currently active employer.
      const employer = getEmployerById(previous?.employerId) || fallbackEmployer;
      const dayExpenses = getExpensesForDate(key, previous);
      const expenseTotal = centsToMoney(dayExpenses.reduce((sum, item) => sum + moneyToCents(item.amount), 0));
      entries[key] = { type: "off", employerId: employer?.id || settings.activeEmployerId, calcRules: previous?.calcRules || employerRules(employer), start: previous?.start || settings.tplStart, end: previous?.end || settings.tplEnd, breakMin: 0, rate: Number.isFinite(Number(previous?.rate)) ? Number(previous.rate) : (employer?.baseRate || 0), tip: 0, expense: expenseTotal, expenseName: dayExpenses.length === 1 ? dayExpenses[0].name : "", expenses: dayExpenses.map(item => ({ ...item })), note: previous?.note || "", manualHours: false, hours: 0, workMinutes: 0, currency: previous?.currency || settings.currency, fxRateToGel: previous?.fxRateToGel || currentCurrencyRateToGel() };
      dailyExpenses[key] = dayExpenses.map(item => ({ ...item }));
    }
    try {
      await persistAppData("wc_entries_v6", entries);
      await persistAppData("wc_expenses_v1", dailyExpenses);
      clearCalendarSelection();
      showToast("არჩეული დღეები დასვენების დღედ მოინიშნა.");
    } catch (err) { console.error(err); showToast("შენახვა ვერ მოხერხდა."); }
  }
  async function deleteSelectedDays() {
    const keys = [...selectedCalendarKeys];
    if (!keys.length || !confirm(`წაიშალოს არჩეული ${keys.length} დღის ჩანაწერები და ხარჯები?`)) return;
    keys.forEach(key => { delete entries[key]; delete dailyExpenses[key]; });
    try {
      await persistAppData("wc_entries_v6", entries);
      await persistAppData("wc_expenses_v1", dailyExpenses);
      clearCalendarSelection();
      showToast(t("deletedToast"));
    } catch (err) { console.error(err); showToast("შენახვა ვერ მოხერხდა."); }
  }

  function renderCalendar() {
    document.getElementById("topYear").textContent = viewYear;
    document.getElementById("monthTitle").textContent = t("months")[viewMonth];

    const grid = document.getElementById("daysGrid");
    grid.innerHTML = "";

    const firstDayIndex = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    const todayKey = formatDateKey(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
    const totalCells = Math.ceil((firstDayIndex + daysInMonth) / 7) * 7;

    for (let i = 0; i < totalCells; i++) {
      const cell = document.createElement("div");
      cell.className = "day-cell";

      if (i < firstDayIndex) {
        const d = prevMonthDays - firstDayIndex + i + 1;
        cell.classList.add("other-month");
        cell.innerHTML = `<div class="day-top"><span class="day-num">${d}</span></div>`;
      } else if (i >= firstDayIndex + daysInMonth) {
        const d = i - (firstDayIndex + daysInMonth) + 1;
        cell.classList.add("other-month");
        cell.innerHTML = `<div class="day-top"><span class="day-num">${d}</span></div>`;
      } else {
        const d = i - firstDayIndex + 1;
        const key = formatDateKey(viewYear, viewMonth, d);
        if (key === todayKey) cell.classList.add("today");
        if (selectedCalendarKeys.has(key)) cell.classList.add("multi-selected");

        const entry = entries[key];
        if (entry) {
          cell.classList.add(`cell-${entry.type}`);
          const infoHtml = entry.type === "off"
            ? `<div class="day-info"><span class="day-hours">${t("shiftOffShort")}</span></div>`
            : `<div class="day-info"><span class="day-hours">${formatHhMm(Number.isInteger(entry.workMinutes) ? minutesToHhMmNum(entry.workMinutes) : entry.hours)}${t("hoursUnit")}</span><span class="day-earn">${Math.round(getEntryCalculatedEarn(entry))}${entry.currency || settings.currency}</span></div>`;
          // Tip always appears in the lower corner opposite the time/earnings alignment.
          const hasTip = Number(entry.tip || 0) > 0;
          const tipSideClass = (settings.gridAlign || "flex-start") === "flex-end" ? "tip-indicator-left" : "tip-indicator-right";
          const tipIndicatorHtml = hasTip
            ? `<span class="tip-day-indicator ${tipSideClass}" title="Tip" aria-label="Tip">💸</span>`
            : "";

          cell.innerHTML = `
            <div class="day-top">
              <span class="shift-dot"></span>
              <span class="day-num">${d}</span>
              ${(getEntryExpenseTotal(entry) > 0 ? '<span class="expense-day-indicator" title="ხარჯი" aria-label="ხარჯი">🪙</span>' : '')}
            </div>
            ${infoHtml}
            ${tipIndicatorHtml}
          `;
        } else {
          const hasExpenses = getExpensesForDate(key).length > 0;
          cell.innerHTML = `<div class="day-top"><span class="day-num">${d}</span>${hasExpenses ? '<span class="expense-day-indicator" title="ხარჯი" aria-label="ხარჯი">🪙</span>' : ''}</div>`;
        }

        attachCalendarSelectionHandlers(cell, key);
      }

      grid.appendChild(cell);
    }

    updateCalendarMultiToolbar();
    updateSummary();
  }

/*__MONTH_CALCULATIONS__*/
  function toggleExpensesDeduction() {
    settings.deductExpensesFromPay = settings.deductExpensesFromPay === false;
    const checkbox = document.getElementById("deductExpensesFromPay");
    if (checkbox) checkbox.checked = settings.deductExpensesFromPay;
    saveSettings();
    renderCalendar();
    updateSummary();
  }

  const BACKUP_REMINDER_KEY = "wc_last_full_backup_at";
  const BACKUP_REMINDER_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
  function renderBackupReminder() {
    const wrap = document.getElementById("backupReminder");
    const text = document.getElementById("backupReminderText");
    if (!wrap || !text) return;
    const raw = safeReadLocalStorage(BACKUP_REMINDER_KEY, "", true);
    const lastBackupAt = Date.parse(raw || "");
    const overdue = !Number.isFinite(lastBackupAt) || Date.now() - lastBackupAt >= BACKUP_REMINDER_INTERVAL_MS;
    wrap.hidden = !overdue;
    if (overdue) text.textContent = t("backupReminder");
  }

  const PAYMENT_REMINDER_START_KEY = "wc_payment_reminder_start_month";
  function getPaymentReminderStartMonth() {
    let value = settings.paymentReminderStartMonth || safeReadLocalStorage(PAYMENT_REMINDER_START_KEY, "", true);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(value || ""))) {
      const now = new Date();
      value = getMonthKey(now.getFullYear(), now.getMonth());
    }
    if (settings.paymentReminderStartMonth !== value) {
      settings.paymentReminderStartMonth = value;
      persistAppData("wc_settings_v6", settings);
    }
    try { localStorage.setItem(PAYMENT_REMINDER_START_KEY, value); } catch (_) {}
    return value;
  }
  function getUnpaidCompletedMonths(now = new Date()) {
    const startKey = getPaymentReminderStartMonth();
    const [startYear, startMonth] = startKey.split("-").map(Number);
    const start = new Date(startYear, startMonth - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 1);
    end.setMonth(end.getMonth() - 1);
    const result = [];
    for (const cursor = new Date(start); cursor <= end; cursor.setMonth(cursor.getMonth() + 1)) {
      const year = cursor.getFullYear();
      const month = cursor.getMonth();
      const key = getMonthKey(year, month);
      const extra = monthExtras[key] || {};
      if (extra.paid) continue;
      const totals = calculateMonthTotals(year, month);
      if (totals.totalWithBonus <= 0 || totals.netPay <= 0) continue;
      result.push({ year, month, key, amount: totals.netPay });
    }
    return result;
  }
  function renderUnpaidMonthsReminder() {
    const el = document.getElementById("unpaidMonthsReminder");
    if (!el) return;
    const unpaid = getUnpaidCompletedMonths();
    el.hidden = unpaid.length === 0;
    if (!unpaid.length) { el.textContent = ""; return; }
    const names = t("months");
    const monthLabels = unpaid.map(x => `${names[x.month]} ${x.year}`);
    const total = unpaid.reduce((sum, x) => sum + x.amount, 0);
    el.textContent = String(t("unpaidMonthsReminder"))
      .replace("{months}", monthLabels.join(", "))
      .replace("{amount}", `${total.toFixed(2)} ${settings.currency}`);
  }
  function formatPaymentDate(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}`;
  }

  function updateSummary() {
    const res = calculateMonthTotals(viewYear, viewMonth);
    renderBackupReminder();

    if (document.activeElement !== document.getElementById("inputAdvance")) {
      document.getElementById("inputAdvance").value = res.ex.advance || 0;
    }
    if (document.activeElement !== document.getElementById("inputBonus")) {
      document.getElementById("inputBonus").value = res.ex.bonus || 0;
    }

    const paidBtn = document.getElementById("paidStatusBtn");
    if (paidBtn) {
      const hasSnapshot = res.ex.paid && res.ex.paidAt && Number.isFinite(Number(res.ex.paidAmount));
      paidBtn.textContent = hasSnapshot
        ? `${t("statusPaid")} ${formatPaymentDate(res.ex.paidAt)} • ${Number(res.ex.paidAmount).toFixed(2)} ${settings.currency}`
        : (res.ex.paid ? t("statusPaid") : t("markAsReceived"));
      paidBtn.classList.toggle("is-paid", !!res.ex.paid);
    }
    renderUnpaidMonthsReminder();

    const c = settings.currency;
    document.getElementById("lblAdvance").textContent = `${t("advance")} (${c})`;
    document.getElementById("lblBonus").textContent = `${t("bonus")} (${c})`;

    currentNetPay = res.netPay;

    document.getElementById("statNet").textContent = `${res.netPay.toFixed(2)} ${c}`;
    document.getElementById("statDaysHours").textContent = `${res.workedDays} ${t("daysUnit")} • ${formatHhMm(res.totalHours)} ${t("hoursUnit")}`;
    const restEl = document.getElementById("statRestDays");
    if (restEl) restEl.textContent = `${res.restDays} ${t("daysUnit")}`;
    const hintEl = document.getElementById("dataCompletionHint");
    if (hintEl) {
      hintEl.style.display = res.incompleteDays > 0 ? "block" : "none";
      hintEl.innerHTML = res.incompleteDays > 0
        ? `<strong>⚠️ ${t("missingDaysTitle")}: ${res.incompleteDays} ${t("daysUnit")}</strong>${t("missingDaysHint")}`
        : "";
    }
    document.getElementById("statOvertime").textContent = `${formatHhMm(res.totalOvertime)} ${t("hoursUnit")}`;
    const expensesAreDeducted = settings.deductExpensesFromPay !== false;
    const grossAfterExpenses = calculateDisplayedGross(res.totalWithBonus, res.totalExpenses, expensesAreDeducted);
    document.getElementById("statGross").textContent = `${grossAfterExpenses.toFixed(2)} ${c}`;
    const grossBreakdownEl = document.getElementById("grossBreakdown");
    if (grossBreakdownEl) {
      const labels = t("grossBreakdownLabels") || {};
      const b = res.grossBreakdown;
      grossBreakdownEl.innerHTML = [
        [labels.base, b.regular], [labels.night, b.night], [labels.overtime, b.overtime], [labels.tips, b.tips], [labels.bonus, b.bonus]
      ].map(([label, amount]) => `<span>${escapeHtmlCell(label || "")} <strong>${Number(amount || 0).toFixed(2)} ${c}</strong></span>`).join("");
    }
    const grossDetailsSummary = document.getElementById("grossDetailsSummary");
    if (grossDetailsSummary) grossDetailsSummary.textContent = t("grossDetailsLabel");
    const grossFinalBreakdown = document.getElementById("grossFinalBreakdown");
    if (grossFinalBreakdown) {
      grossFinalBreakdown.innerHTML = [
        `<div class="gross-final-row"><span>${escapeHtmlCell(t("grossOriginalLabel"))}</span><strong>${res.totalWithBonus.toFixed(2)} ${c}</strong></div>`,
        `<div class="gross-final-row"><span>${escapeHtmlCell(t("grossExpenseDeductionLabel"))}</span><strong>${expensesAreDeducted ? "−" : ""}${(expensesAreDeducted ? res.totalExpenses : 0).toFixed(2)} ${c}</strong></div>`,
        `<div class="gross-final-row gross-final-total"><span>${escapeHtmlCell(t("grossFinalLabel"))}</span><strong>${grossAfterExpenses.toFixed(2)} ${c}</strong></div>`
      ].join("");
    }
    document.getElementById("statExpenses").textContent = `-${res.totalExpenses.toFixed(2)} ${c}`;
    const monthlyExpensesRow = document.getElementById("rowMonthlyExpenses");
    if (monthlyExpensesRow) monthlyExpensesRow.classList.toggle("deduct", expensesAreDeducted);
    const expenseDeductionStatus = document.getElementById("expensesDeductionStatus");
    const expenseDeductionButton = document.getElementById("toggleExpensesDeductionBtn");
    if (expenseDeductionStatus) {
      expenseDeductionStatus.textContent = expensesAreDeducted ? t("expensesDeductedStatus") : t("expensesNotDeductedStatus");
      expenseDeductionStatus.style.fontWeight = "800";
      expenseDeductionStatus.style.fontStyle = "normal";
      expenseDeductionStatus.style.color = "var(--text)";
    }
    if (expenseDeductionButton) expenseDeductionButton.textContent = t("changeLabel");

    const p1 = settings.tax20Pct ?? 0;
    const p2 = settings.tax2Pct ?? 0;
    document.getElementById("lblStatTax1").textContent = `${t("incomeTaxShort")} (${p1}%):`;
    document.getElementById("lblStatTax2").textContent = `${t("pensionTaxShort")} (${p2}%):`;

    document.getElementById("rowTax20").style.display = settings.tax20 ? "flex" : "none";
    document.getElementById("rowTax2").style.display = settings.tax2 ? "flex" : "none";
    document.getElementById("statTax20").textContent = `-${res.tax20Val.toFixed(2)} ${c}`;
    document.getElementById("statTax2").textContent = `-${res.tax2Val.toFixed(2)} ${c}`;

    const goal = settings.monthlyGoal || 0;
    // Goal follows the expense-deduction switch independently of Gross.
    // Advances remain excluded from the goal calculation, as before.
    const goalExpenseDeduction = expensesAreDeducted ? res.totalExpenses : 0;
    const goalEarned = roundMoney(res.totalWithBonus - res.tax20Val - res.tax2Val - goalExpenseDeduction);
    const pct = goal > 0 ? Math.min(100, Math.max(0, Math.round((goalEarned / goal) * 100))) : 0;
    document.getElementById("goalLabel").textContent = `${t("goal")}: ${pct}%`;
    document.getElementById("goalNumbers").textContent = `${Math.round(goalEarned)} / ${goal} ${c}`;
    document.getElementById("goalBar").style.width = `${pct}%`;
    const faces = ["😠", "😣", "😟", "😕", "😐", "🙂", "😊", "😄", "😁", "🤩", "🥳"];
    const face = faces[Math.min(faces.length - 1, Math.floor(pct / 10))];
    const remaining = Math.max(0, roundMoney(goal - goalEarned));
    const overGoal = Math.max(0, roundMoney(goalEarned - goal));
    const remainingEl = document.getElementById("goalRemaining");
    if (remainingEl) {
      if (goal > 0 && overGoal > 0) {
        const exceededText = String(t("goalExceeded")).replace("{amount}", `${overGoal.toFixed(2)} ${c}`);
        remainingEl.innerHTML = `🥳 <span>${exceededText}</span>`;
      } else if (goal > 0 && remaining <= 0) {
        remainingEl.innerHTML = `🎯 <span>${t("goalReached")}</span>`;
      } else if (goal > 0) {
        remainingEl.innerHTML = `${face} <span>${t("goalRemaining")}</span> <strong>${remaining.toFixed(2)} ${c}</strong>`;
      } else {
        remainingEl.innerHTML = `🎯 <span>${t("goal")}</span> <strong>—</strong>`;
      }
    }

    renderFxPanel();
  }

  async function saveMonthExtras() {
    const ymKey = getMonthKey(viewYear, viewMonth);
    const previous = monthExtras[ymKey] ? { ...monthExtras[ymKey] } : null;
    const prev = previous || { paid: false };
    monthExtras[ymKey] = {
      advance: parseNum(document.getElementById("inputAdvance").value, 0),
      bonus: parseNum(document.getElementById("inputBonus").value, 0),
      paid: !!prev.paid,
      ...(prev.paidAt ? { paidAt: prev.paidAt } : {}),
      ...(Number.isFinite(Number(prev.paidAmount)) ? { paidAmount: roundMoney(prev.paidAmount) } : {})
    };
    try {
      await persistAppData("wc_extras_v6", monthExtras);
      updateSummary();
    } catch (err) {
      if (previous) monthExtras[ymKey] = previous;
      else delete monthExtras[ymKey];
      const advance = document.getElementById("inputAdvance");
      const bonus = document.getElementById("inputBonus");
      if (advance) advance.value = previous?.advance ?? 0;
      if (bonus) bonus.value = previous?.bonus ?? 0;
      updateSummary();
      showToast("დამატებითი თანხა ვერ შეინახა. ცვლილება გაუქმებულია.");
    }
  }

  let statsPeriodMode = "month";

  function setStatsPeriod(mode) {
    statsPeriodMode = mode;
    document.getElementById("statsTabMonth").classList.toggle("active", mode === "month");
    document.getElementById("statsTabYear").classList.toggle("active", mode === "year");
    renderStatsModalContent();
  }

  function normalizeExpenseItems(items) {
    return (Array.isArray(items) ? items : []).map(x => ({
      name: String(x?.name || "").trim(),
      amount: roundMoney(Math.max(0, parseNum(x?.amount, 0))),
      // Missing employerId means a personal expense for backward compatibility.
      employerId: x?.employerId && getEmployerById(x.employerId) ? String(x.employerId) : null
    })).filter(x => x.amount > 0);
  }
  function getExpensesForDate(dateKey, legacyEntry = null) {
    const saved = dailyExpenses?.[dateKey];
    if (Array.isArray(saved)) return normalizeExpenseItems(saved);
    // One-time compatibility path for expenses stored inside older day entries.
    if (Array.isArray(legacyEntry?.expenses)) return normalizeExpenseItems(legacyEntry.expenses);
    const amount = Math.max(0, parseNum(legacyEntry?.expense, 0));
    return amount > 0 ? [{ name: String(legacyEntry?.expenseName || "").trim(), amount: roundMoney(amount) }] : [];
  }
  function getEntryExpenses(entry) {
    const dateKey = Object.keys(entries).find(key => entries[key] === entry);
    if (dateKey) return getExpensesForDate(dateKey, entry);
    if (Array.isArray(entry?.expenses)) return normalizeExpenseItems(entry.expenses);
    const amount = Math.max(0, parseNum(entry?.expense, 0));
    return amount > 0 ? [{ name: String(entry?.expenseName || "").trim(), amount: roundMoney(amount) }] : [];
  }
  function getEntryExpenseTotal(entry) {
    return centsToMoney(getEntryExpenses(entry).reduce((sum, x) => sum + moneyToCents(x.amount), 0));
  }
  function getDayExpensesList(prefix) {
    const groupedCents = new Map();
    let totalCents = 0;
    const allKeys = new Set([...Object.keys(dailyExpenses || {}), ...Object.keys(entries || {})]);
    [...allKeys].sort().forEach(key => {
      if (!key.startsWith(prefix)) return;
      getExpensesForDate(key, entries[key]).forEach(item => {
        const label = item.name || t("unnamedExpense");
        const amountCents = moneyToCents(item.amount); // Expenses are never currency-converted.
        groupedCents.set(label, (groupedCents.get(label) || 0) + amountCents);
        totalCents += amountCents;
      });
    });
    const items = [...groupedCents.entries()].map(([label, cents]) => ({ label, amount: centsToMoney(cents) })).sort((a,b) => b.amount-a.amount);
    return { items, total: centsToMoney(totalCents) };
  }

  function renderEmployerBreakdown(startKey, endKey) {
    const totals = (settings.employers || []).map(emp => ({
      employer: emp, workDays: 0, restDays: 0, minutes: 0, earnedCents: 0, expenseCents: 0
    }));
    const byId = new Map(totals.map(x => [x.employer.id, x]));
    let sharedExpenseCents = 0;
    const keys = new Set([...Object.keys(entries || {}), ...Object.keys(dailyExpenses || {})]);
    [...keys].sort().forEach(key => {
      if (key < startKey || key > endKey) return;
      const entry = entries[key];
      const employerId = entry?.employerId || settings.activeEmployerId;
      const target = byId.get(employerId);
      if (entry && target) {
        const calc = getEntryCalculation(entry);
        if (entry.type === "off") {
          target.restDays++;
          target.earnedCents += moneyToCents(convertEntryAmountToCurrentCurrency(calc.tip ?? parseNum(entry.tip, 0), entry));
        } else {
          target.workDays++;
          target.minutes += Number.isInteger(entry.workMinutes) ? entry.workMinutes : calc.workMinutes;
          target.earnedCents += moneyToCents(convertEntryAmountToCurrentCurrency(calc.earn, entry));
        }
      }
      getExpensesForDate(key, entry || null).forEach(item => {
        const cents = moneyToCents(item.amount);
        if (item.employerId) {
          const owner = byId.get(item.employerId);
          if (owner) owner.expenseCents += cents;
        } else sharedExpenseCents += cents;
      });
    });
    const rows = totals.filter(x => x.workDays || x.restDays || x.expenseCents);
    const html = rows.map(x => `
      <div class="ym-row">
        <span><strong>${escapeHtmlCell(x.employer.name)}</strong><br><small>${x.workDays} ${t("daysUnit")} • ${x.restDays} ${t("restDaysLabel")} • ${formatMinutesDuration(x.minutes)} ${t("hoursUnit")} • ${t("employerGrossLabel")}: ${centsToMoney(x.earnedCents).toFixed(2)} ${settings.currency}${x.expenseCents ? ` • -${centsToMoney(x.expenseCents).toFixed(2)} ${settings.currency}` : ""}</small></span>
        <strong>${centsToMoney(x.earnedCents).toFixed(2)} ${settings.currency}</strong>
      </div>`).join("");
    const sharedHtml = sharedExpenseCents ? `<div class="ym-row"><span>${t("sharedExpensesLabel")}</span><strong>-${centsToMoney(sharedExpenseCents).toFixed(2)} ${settings.currency}</strong></div>` : "";
    const list = document.getElementById("statsEmployersList");
    const header = document.getElementById("statsEmployersHeader");
    if (header) header.style.display = rows.length || sharedExpenseCents ? "block" : "none";
    if (list) list.innerHTML = html + sharedHtml;
  }

  function renderStatsModalContent() {
    const c = settings.currency;
    const mNames = t("months");
    const isMonth = statsPeriodMode === "month";

    if (isMonth) {
      document.getElementById("yearStatsTitle").textContent = `${mNames[viewMonth]} ${viewYear} — ${t("yearStatsTitleSuffix")}`;
      const mRes = calculateMonthTotals(viewYear, viewMonth);
      const monthPrefix = getMonthPrefix(viewYear, viewMonth);
      const expData = getDayExpensesList(monthPrefix);
      renderEmployerBreakdown(`${monthPrefix}01`, `${monthPrefix}31`);

      document.getElementById("yearSummaryTiles").innerHTML = `
        <div class="ys-tile"><span>${t("yearTotalNet")}</span><strong>${mRes.netPay.toFixed(2)} ${c}</strong></div>
        <div class="ys-tile"><span>${t("grossPay")}</span><strong>${mRes.totalWithBonus.toFixed(2)} ${c}</strong></div>
        <div class="ys-tile expense-tile"><span>${t("monthlyExpensesLabel")}</span><strong>-${expData.total.toFixed(2)} ${c}</strong></div>
        <div class="ys-tile"><span>${t("yearTotalDays")}</span><strong>${mRes.workedDays} ${t("daysUnit")}</strong></div>
        <div class="ys-tile"><span>${t("restDaysLabel")}</span><strong>${mRes.restDays} ${t("daysUnit")}</strong></div>
        <div class="ys-tile"><span>${t("yearTotalHours")}</span><strong>${formatHhMm(mRes.totalHours)} ${t("hoursUnit")}</strong></div>
      `;

      document.getElementById("statsExpensesList").innerHTML = expData.items.length
        ? expData.items.map(it => `
            <div class="exp-group-row">
              <span><strong>${escapeHtmlCell(it.label)}</strong></span>
              <strong>-${it.amount.toFixed(2)} ${c}</strong>
            </div>
          `).join("")
        : `<div class="ym-row"><span>${t("noExpensesText")}</span><span>0.00 ${c}</span></div>`;

      document.getElementById("statsMonthsHeader").style.display = "none";
      document.getElementById("yearMonthsList").style.display = "none";
    } else {
      document.getElementById("yearStatsTitle").textContent = `${viewYear} — ${t("yearStatsTitleSuffix")}`;
      let yNet = 0, yGross = 0, yReceived = 0, yReceivable = 0, yPaidAmountUnknown = 0, yDays = 0, yRestDays = 0, yMins = 0, yOverMins = 0;
      const unpaidYearMonths = new Set(getUnpaidCompletedMonths().filter(x => x.year === viewYear).map(x => x.month));
      let rowsHtml = "";

      for (let m = 0; m < 12; m++) {
        const mRes = calculateMonthTotals(viewYear, m);
        yNet += mRes.netPay;
        yGross += mRes.totalWithBonus;
        if (mRes.ex.paid && mRes.ex.paidAt && Number.isFinite(Number(mRes.ex.paidAmount))) yReceived += Number(mRes.ex.paidAmount);
        else if (mRes.ex.paid) yPaidAmountUnknown++;
        else if (unpaidYearMonths.has(m)) yReceivable += mRes.netPay;
        yDays += mRes.workedDays;
        yRestDays += mRes.restDays;
        yMins += hhMmNumToMinutes(mRes.totalHours);
        yOverMins += hhMmNumToMinutes(mRes.totalOvertime);

        if (mRes.workedDays > 0 || mRes.restDays > 0 || mRes.netPay > 0 || mRes.totalExpenses > 0) {
          const badge = mRes.ex.paid ? "✅" : "⏳";
          const expPart = mRes.totalExpenses > 0 ? ` • -${mRes.totalExpenses.toFixed(0)}${c}` : "";
          rowsHtml += `
            <div class="ym-row">
              <span><strong>${mNames[m]}</strong> (${mRes.workedDays} ${t("daysUnit")} • ${t("restDaysLabel")}: ${mRes.restDays} • ${formatHhMm(mRes.totalHours)}${t("hoursUnit")}${expPart})</span>
              <strong>${mRes.netPay.toFixed(0)} ${c} ${badge}</strong>
            </div>
          `;
        }
      }

      const yearPrefix = `${viewYear}-`;
      const expData = getDayExpensesList(yearPrefix);
      renderEmployerBreakdown(`${viewYear}-01-01`, `${viewYear}-12-31`);
      const yHours = minutesToHhMmNum(yMins);

      document.getElementById("yearSummaryTiles").innerHTML = `
        <div class="ys-tile"><span>${t("yearTotalNet")}</span><strong>${yNet.toFixed(2)} ${c}</strong></div>
        <div class="ys-tile"><span>${t("yearGrossLabel")}</span><strong>${yGross.toFixed(2)} ${c}</strong></div>
        <div class="ys-tile"><span>${t("receivedLabel")}</span><strong>${yReceived.toFixed(2)} ${c}</strong></div>
        <div class="ys-tile"><span>${t("toReceiveLabel")}</span><strong>${yReceivable.toFixed(2)} ${c}</strong></div>
        <div class="ys-tile expense-tile"><span>${t("monthlyExpensesLabel")}</span><strong>-${expData.total.toFixed(2)} ${c}</strong></div>
        <div class="ys-tile"><span>${t("yearTotalDays")}</span><strong>${yDays} ${t("daysUnit")}</strong></div>
        <div class="ys-tile"><span>${t("restDaysLabel")}</span><strong>${yRestDays} ${t("daysUnit")}</strong></div>
        <div class="ys-tile"><span>${t("yearTotalHours")}</span><strong>${formatHhMm(yHours)} ${t("hoursUnit")}</strong></div>
        ${yPaidAmountUnknown ? `<div class="ys-note">${String(t("paymentHistoryNote")).replace("{count}", yPaidAmountUnknown)}</div>` : ""}
      `;

      document.getElementById("statsExpensesList").innerHTML = expData.items.length
        ? expData.items.map(it => `
            <div class="exp-group-row">
              <span><strong>${escapeHtmlCell(it.label)}</strong></span>
              <strong>-${it.amount.toFixed(2)} ${c}</strong>
            </div>
          `).join("")
        : `<div class="ym-row"><span>${t("noExpensesText")}</span><span>0.00 ${c}</span></div>`;

      document.getElementById("statsMonthsHeader").style.display = "block";
      document.getElementById("yearMonthsList").style.display = "flex";
      document.getElementById("yearMonthsList").innerHTML = rowsHtml || `<div class="ym-row"><span>—</span><span>0 ${c}</span></div>`;
    }
  }

  function openYearStatsModal() {
    statsPeriodMode = "month";
    document.getElementById("statsTabMonth").classList.add("active");
    document.getElementById("statsTabYear").classList.remove("active");
    renderStatsModalContent();
    document.getElementById("yearStatsModal").classList.add("open");
  }

  function closeYearStatsModal() {
    document.getElementById("yearStatsModal").classList.remove("open");
  }

  function openDayModal(key, dayNum) {
    selectedDateKey = key;
    document.getElementById("modalDateTitle").textContent = `${dayNum} ${t("months")[viewMonth]}, ${viewYear}`;
    updateCurrencyBadges();
    document.getElementById("newExpenseName").value = "";
    document.getElementById("newExpenseAmount").value = "";
    renderEmployerControls();
    document.getElementById("newExpenseEmployer").value = "";

    const existing = entries[key];
    document.getElementById("deleteEntryBtn").style.display = existing ? "flex" : "none";

    if (existing) {
      document.getElementById("mEmployer").value = getEmployerById(existing.employerId) ? existing.employerId : settings.activeEmployerId;
      document.getElementById("mCurrency").value = existing.currency || settings.currency;
      selectShiftType(existing.type);
      setTimeSelects("mStart", existing.start || "09:00");
      setTimeSelects("mEnd", existing.end || "18:00");
      document.getElementById("mBreak").value = existing.breakMin ?? 30;
      // Saved manualHours entries store net paid time. Re-add the break for
      // editing so reopening and saving the entry does not subtract it twice.
      const existingBreak = Math.max(0, Math.round(parseNum(existing.breakMin ?? 30, 30)));
      const existingGrossMinutes = getEntryMinutes(existing) + existingBreak;
      document.getElementById("mManualHours").value = existing.manualHours ? formatHhMm(minutesToHhMmNum(existingGrossMinutes)) : "";
      document.getElementById("mCustomRate").value = existing.rate ?? settings.baseRate;
      document.getElementById("mDayTip").value = Number(existing.tip || 0) > 0 ? existing.tip : "";
      renderDayExpenses(getExpensesForDate(key, existing));
      document.getElementById("mNote").value = existing.note || "";
    } else {
      document.getElementById("mEmployer").value = settings.activeEmployerId;
      document.getElementById("mCurrency").value = settings.currency;
      selectShiftType("day");
      setTimeSelects("mStart", settings.tplStart || "09:00");
      setTimeSelects("mEnd", settings.tplEnd || "18:00");
      document.getElementById("mBreak").value = settings.tplBreak ?? 0;
      document.getElementById("mManualHours").value = "";
      document.getElementById("mCustomRate").value = settings.baseRate;
      document.getElementById("mDayTip").value = "";
      renderDayExpenses(getExpensesForDate(key));
      document.getElementById("mNote").value = "";
    }

    updateModalCurrency();
    updateModalPreview();
    document.getElementById("dayModal").classList.add("open");
  }

  function closeDayModal() {
    document.getElementById("dayModal").classList.remove("open");
  }

  function deleteDayEntry() {
    if (!selectedDateKey) return;
    delete entries[selectedDateKey];
    persistAppData("wc_entries_v6", entries);
    closeDayModal();
    renderCalendar();
    showToast(t("deletedToast"));
  }

  function getPrimaryExpenseNames() {
    return [settings.expNameSlot0 || t("quickFood"), settings.expNameSlot1 || t("quickCoffee"), settings.expNameSlot2 || t("quickTicket")].map(x => String(x || "").trim()).filter(Boolean);
  }
  function getQuickExpenseNames() {
    const base = getPrimaryExpenseNames();
    const saved = Array.isArray(settings.expenseCategories) ? settings.expenseCategories : [];
    return [...new Set([...base, ...saved].map(x => String(x || "").trim()).filter(Boolean))];
  }

  // Rename the existing category everywhere instead of creating a fourth category.
  function renameExpenseCategoryEverywhere(oldName, newName) {
    const oldKey = String(oldName || "").trim();
    const nextName = String(newName || "").trim();
    if (!oldKey || !nextName || oldKey.toLocaleLowerCase() === nextName.toLocaleLowerCase()) return;
    const replace = value => String(value || "").trim().toLocaleLowerCase() === oldKey.toLocaleLowerCase() ? nextName : value;
    if (Array.isArray(settings.expenseCategories)) {
      settings.expenseCategories = [...new Set(settings.expenseCategories.map(x => replace(x)).filter(Boolean))];
    }
    Object.values(entries || {}).forEach(entry => {
      if (Array.isArray(entry?.expenses)) entry.expenses.forEach(item => { item.name = replace(item.name); });
      if (entry && entry.expenseName) entry.expenseName = replace(entry.expenseName);
    });
    Object.keys(dailyExpenses || {}).forEach(key => {
      dailyExpenses[key] = normalizeExpenseItems(dailyExpenses[key]).map(item => ({ ...item, name: replace(item.name) }));
    });
    if (Array.isArray(modalExpenses)) modalExpenses.forEach(item => { item.name = replace(item.name); });
    // Persist renamed categories in the independent expense store too.
    persistAppData("wc_entries_v6", entries);
    persistAppData("wc_expenses_v1", dailyExpenses);
    persistAppData("wc_settings_v6", settings);
  }

  function refreshExpenseLabels() {
    const modal = document.getElementById("dayModal");
    if (modal?.classList.contains("open")) renderDayExpenses(modalExpenses);
  }

  function clearZeroPlaceholder(input) {
    if (!input) return;
    const normalized = String(input.value || "").trim().replace(",", ".");
    if (normalized === "0" || normalized === "0.0" || normalized === "0.00") input.value = "";
  }
  function clearModalManualHours() { const el = document.getElementById("mManualHours"); if (el) el.value = ""; }

  let modalExpenses = [];
  function renderDayExpenses(items) {
    modalExpenses = (items || []).map(x => ({ name: String(x.name || ""), amount: parseNum(x.amount, 0), employerId: x?.employerId && getEmployerById(x.employerId) ? String(x.employerId) : null }));
    const editor = document.getElementById("dayExpensesEditor");
    const dl = document.getElementById("expenseCategoriesList");
    if (!editor) return;
    const names = getQuickExpenseNames();
    if (dl) dl.innerHTML = names.map(n => `<option value="${escapeHtmlCell(n)}"></option>`).join("");
    const quick = document.getElementById("expenseQuickCategories");
    if (quick) {
      const primaryNames = getPrimaryExpenseNames();
      quick.innerHTML = primaryNames.map(n => `<button type="button" class="quick-pill expense-pill" data-exp-category="${escapeHtmlCell(n)}">${escapeHtmlCell(n)}</button>`).join("");
      quick.querySelectorAll("[data-exp-category]").forEach(btn => btn.addEventListener("click", () => selectExpenseCategory(btn.dataset.expCategory)));
    }
    editor.innerHTML = modalExpenses.map((x, i) => `
      <div class="day-expense-row">
        <input type="text" value="${escapeHtmlCell(x.name)}" aria-label="Expense name" onchange="updateDayExpense(${i},'name',this.value)">
        <div class="currency-input-wrap"><input type="text" inputmode="decimal" value="${x.amount > 0 ? x.amount : ""}" placeholder="0.00" onfocus="clearZeroPlaceholder(this)" aria-label="Expense amount" onchange="updateDayExpense(${i},'amount',this.value)"><span class="currency-tag" data-curr-badge>${document.getElementById("mCurrency")?.value || settings.currency}</span></div>
        <select aria-label="Expense scope" onchange="updateDayExpense(${i},'employerId',this.value)">${employerSelectOptions(x.employerId || "", true)}</select>
        <button type="button" class="expense-remove-btn" onclick="removeDayExpense(${i})" aria-label="Remove expense">✕</button>
      </div>`).join("");
    updateCurrencyBadges();
  }
  function selectExpenseCategory(name) {
    const input = document.getElementById("newExpenseName");
    if (input) { input.value = name; document.getElementById("newExpenseAmount")?.focus(); }
  }
  function addDayExpense() {
    const nameEl = document.getElementById("newExpenseName");
    const amountEl = document.getElementById("newExpenseAmount");
    const name = nameEl.value.trim(); const amount = parseNum(amountEl.value, 0);
    if (!Number.isFinite(amount) || amount <= 0) { showToast("შეიყვანე დადებითი თანხა."); amountEl.focus(); return; }
    modalExpenses.push({ name, amount: roundMoney(amount), employerId: document.getElementById("newExpenseEmployer")?.value || null });
    if (name) {
      const cats = getQuickExpenseNames();
      if (!cats.some(x => x.toLowerCase() === name.toLowerCase())) settings.expenseCategories = [...cats, name];
      persistAppData("wc_settings_v6", settings);
    }
    nameEl.value = ""; amountEl.value = ""; renderDayExpenses(modalExpenses); updateModalPreview();
  }
  function updateDayExpense(index, field, value) {
    if (!modalExpenses[index]) return;
    if (field === "amount") modalExpenses[index].amount = Math.max(0, parseNum(value, 0));
    else if (field === "employerId") modalExpenses[index].employerId = value || null;
    else modalExpenses[index].name = String(value || "").trim();
    updateModalPreview();
  }
  function removeDayExpense(index) { modalExpenses.splice(index, 1); renderDayExpenses(modalExpenses); updateModalPreview(); }
  function getPendingExpenseDraft() {
    const name = String(document.getElementById("newExpenseName")?.value || "").trim();
    const amountInput = document.getElementById("newExpenseAmount");
    const rawAmount = String(amountInput?.value || "").trim();
    if (!rawAmount) return null;
    const amount = parseNum(rawAmount, NaN);
    if (!Number.isFinite(amount) || amount <= 0) return { name, amount: NaN, invalid: true };
    return { name, amount: roundMoney(amount), employerId: document.getElementById("newExpenseEmployer")?.value || null };
  }
  function getModalExpenseTotal() {
    const draft = getPendingExpenseDraft();
    const cents = modalExpenses.reduce((sum, x) => sum + moneyToCents(Math.max(0, parseNum(x.amount, 0))), 0);
    return centsToMoney(cents + (draft && !draft.invalid ? moneyToCents(draft.amount) : 0));
  }
  function selectShiftType(type) {
    modalShiftType = type;
    document.querySelectorAll(".shift-option").forEach(btn => btn.classList.toggle("selected", btn.dataset.type === type));
    const isOff = type === "off";
    document.getElementById("timeFieldsRow").style.opacity = isOff ? "0.4" : "1";
    document.getElementById("breakAndManualWrapper").style.opacity = isOff ? "0.4" : "1";
    updateModalPreview();
  }
  function toggleQuickBreak(mins) {
    const breakInput = document.getElementById("mBreak");
    const pill = document.querySelector(`.break-pill[data-break-val="${mins}"]`);
    breakInput.value = pill && pill.classList.contains("active") ? 0 : mins;
    updateModalPreview();
  }
  function toggleQuickHours(hrsVal) {
    const manualInput = document.getElementById("mManualHours");
    const pill = document.querySelector(`.hours-pill[data-hours-val="${hrsVal}"]`);
    manualInput.value = pill && pill.classList.contains("active") ? "" : String(hrsVal);
    updateModalPreview();
  }

  function getModalEffectiveHours() {
    const manualRaw = document.getElementById("mManualHours").value.trim();
    const brk = Math.max(0, Math.round(parseNum(document.getElementById("mBreak").value, 0)));
    if (manualRaw !== "") {
      // Manually entered time is the gross shift duration; paid time excludes break.
      return minutesToHhMmNum(Math.max(0, hhMmNumToMinutes(manualRaw) - brk));
    }
    const start = getTimeFromSelects("mStart");
    const end = getTimeFromSelects("mEnd");
    return calcNetHours(start, end, brk);
  }

  function updateModalPreview() {
    const brkRaw = document.getElementById("mBreak").value.trim();
    const brk = brkRaw === "" ? null : Math.round(parseNum(brkRaw, 0));
    document.querySelectorAll(".break-pill").forEach(p => {
      const pillVal = parseInt(p.getAttribute("data-break-val"), 10);
      p.classList.toggle("active", brk !== null && pillVal === brk);
    });

    const manualRaw = document.getElementById("mManualHours").value.trim();
    const manualNum = manualRaw === "" ? null : parseNum(manualRaw, NaN);
    document.querySelectorAll(".hours-pill").forEach(p => {
      const pillVal = parseFloat(p.getAttribute("data-hours-val"));
      p.classList.toggle("active", manualNum !== null && !isNaN(manualNum) && manualNum === pillVal);
    });

    const tip = parseNum(document.getElementById("mDayTip").value, 0);
    const expense = getModalExpenseTotal();

    if (modalShiftType === "off") {
      const finOff = calculateDayFinancials("off", 0, 0, tip, expense);
      document.getElementById("mPreviewHours").textContent = `0.00 ${t("hoursUnit")}`;
      const previewCurrency = document.getElementById("mCurrency")?.value || settings.currency;
      document.getElementById("mPreviewEarn").textContent = `${finOff.earn.toFixed(2)} ${previewCurrency}`;
      return;
    }

    const rate = parseNum(document.getElementById("mCustomRate").value, 0);
    const hrs = getModalEffectiveHours();
    const selectedEmployer = getEmployerById(document.getElementById("mEmployer")?.value) || getActiveEmployer();
    const previewRules = selectedEmployer ? employerRules(selectedEmployer) : {};
    const fin = calculateDayFinancials(modalShiftType, hhMmNumToMinutes(hrs), rate, tip, expense, previewRules, true);

    document.getElementById("mPreviewHours").textContent = `${formatHhMm(hrs)} ${t("hoursUnit")}`;
    const previewCurrency = document.getElementById("mCurrency")?.value || settings.currency;
    document.getElementById("mPreviewEarn").textContent = `${fin.earn.toFixed(2)} ${previewCurrency}`;
  }

  async function saveDayEntry() {
    if (!selectedDateKey) return;
    const start = getTimeFromSelects("mStart");
    const end = getTimeFromSelects("mEnd");
    const brk = Math.round(parseNum(document.getElementById("mBreak").value, 0));
    const rate = parseNum(document.getElementById("mCustomRate").value, 0);
    const dayCurrency = document.getElementById("mCurrency")?.value || settings.currency;
    const tip = parseNum(document.getElementById("mDayTip").value, 0);
    if (!Number.isFinite(rate) || rate < 0 || !Number.isFinite(tip) || tip < 0) {
      showToast("ტარიფი და ჩაი უნდა იყოს 0 ან მეტი.");
      return;
    }
    // Save the currently typed expense row too; the user must not have to press "+ დამატება" first.
    const pendingExpense = getPendingExpenseDraft();
    if (pendingExpense?.invalid) {
      showToast("შეიყვანე ხარჯის სწორი დადებითი თანხა.");
      document.getElementById("newExpenseAmount")?.focus();
      return;
    }
    const expenses = normalizeExpenseItems(pendingExpense ? [...modalExpenses, pendingExpense] : modalExpenses);
    const knownCategories = getQuickExpenseNames();
    expenses.forEach(x => { if (!knownCategories.some(n => n.toLowerCase() === x.name.toLowerCase())) knownCategories.push(x.name); });
    settings.expenseCategories = knownCategories;
    const expense = centsToMoney(expenses.reduce((sum, x) => sum + moneyToCents(x.amount), 0));
    const expenseName = expenses.length === 1 ? expenses[0].name : "";
    const note = document.getElementById("mNote").value.trim();
    const manualRaw = document.getElementById("mManualHours").value.trim();
    if (manualRaw) {
      const n = parseNum(manualRaw, NaN);
      const minutePart = Math.round((n - Math.floor(n)) * 100);
      if (!Number.isFinite(n) || n < 0 || n > 24 || minutePart < 0 || minutePart > 59) {
        showToast("დრო შეიყვანე H.MM ფორმატით — წუთები უნდა იყოს 00-59 და დრო 24 საათს არ უნდა აჭარბებდეს.");
        document.getElementById("mManualHours").focus();
        return;
      }
    }

    if (!Number.isFinite(brk) || brk < 0 || brk > 1440) {
      showToast("შესვენება მიუთითე 0-1440 წუთის ფარგლებში.");
      document.getElementById("mBreak").focus();
      return;
    }
    if (modalShiftType !== "off") {
      let shiftMins;
      if (manualRaw) {
        shiftMins = hhMmNumToMinutes(manualRaw);
      } else {
        const [sh, sm] = start.split(":").map(Number);
        const [eh, em] = end.split(":").map(Number);
        shiftMins = (eh * 60 + em) - (sh * 60 + sm);
        if (shiftMins < 0) shiftMins += 1440;
      }
      if (brk > shiftMins) {
        showToast("შესვენება სამუშაო დროის ხანგრძლივობაზე მეტი ვერ იქნება.");
        document.getElementById("mBreak").focus();
        return;
      }
    }
    const hrs = modalShiftType === "off" ? 0 : getModalEffectiveHours();
    // The last explicitly used shift settings become the defaults for future days.
    // Existing saved days remain snapshots; merely reopening/saving an unchanged day
    // does not roll the shared defaults backwards.
    const previousEntry = entries[selectedDateKey];
    const currentGrossMinutes = manualRaw ? hhMmNumToMinutes(manualRaw) : (() => {
      const [sh, sm] = start.split(":").map(Number);
      const [eh, em] = end.split(":").map(Number);
      let n = eh * 60 + em - (sh * 60 + sm);
      if (n < 0) n += 1440;
      return n;
    })();
    const previousGrossMinutes = previousEntry
      ? getEntryMinutes(previousEntry) + Math.max(0, Math.round(parseNum(previousEntry.breakMin ?? 0, 0)))
      : null;
    const shiftDefaultsChanged = modalShiftType !== "off" && (!previousEntry ||
      previousEntry.start !== start || previousEntry.end !== end ||
      Math.max(0, Math.round(parseNum(previousEntry.breakMin ?? 0, 0))) !== brk ||
      !!previousEntry.manualHours !== (manualRaw !== "") ||
      (manualRaw !== "" && previousGrossMinutes !== currentGrossMinutes));
    const selectedEmployerId = document.getElementById("mEmployer")?.value || settings.activeEmployerId;
    const selectedEmployer = getEmployerById(selectedEmployerId) || getActiveEmployer();
    const selectedRules = employerRules(selectedEmployer);
    if (modalShiftType !== "off") {
      const shiftMinutes = hhMmNumToMinutes(hrs);
      const normMinutes = Math.round(Math.max(0, parseNum(selectedRules.dailyNorm, 0)) * 60);
      const needsOver = shiftMinutes > 0 && (modalShiftType === "over" || (normMinutes > 0 && shiftMinutes > normMinutes));
      const missing = [];
      if (modalShiftType === "night" && selectedRules.nightMultConfigured === false) missing.push(t("nightMultLabel"));
      if (needsOver && selectedRules.customOverRate === "" && selectedRules.overMultConfigured === false) missing.push(t("overMultLabel"));
      if (missing.length) {
        const warning = String(t("multiplierMissingWarning")).replace("{items}", missing.join(", "));
        if (!confirm(warning)) return;
      }
    }
    const rateDefaultChanged = modalShiftType !== "off" && (!previousEntry || previousEntry.employerId !== selectedEmployer?.id || Math.abs(parseNum(previousEntry.rate, 0) - rate) > 0.000001);
    if (shiftDefaultsChanged) {
      settings.tplStart = start;
      settings.tplEnd = end;
      settings.tplBreak = brk;
      settings.tplManualMode = manualRaw !== "";
      settings.tplHours = manualRaw ? minutesToHhMmNum(currentGrossMinutes) : calcNetHours(start, end, brk);
    }
    if (rateDefaultChanged && selectedEmployer) {
      selectedEmployer.baseRate = rate;
      if (selectedEmployer.id === settings.activeEmployerId) {
        settings.tplRate = rate;
        settings.baseRate = rate;
      }
    }
    const targetDateKeys = calendarMultiMode && selectedCalendarKeys.size ? [...selectedCalendarKeys].sort() : [selectedDateKey];
    const savedEntry = {
      type: modalShiftType,
      employerId: selectedEmployer?.id || settings.activeEmployerId,
      calcRules: employerRules(selectedEmployer),
      start,
      end,
      breakMin: brk,
      rate,
      tip,
      expense,
      expenseName,
      expenses,
      note,
      manualHours: manualRaw !== "",
      hours: hrs,
      workMinutes: hhMmNumToMinutes(hrs),
      currency: dayCurrency,
      fxRateToGel: currencyRateToGel(dayCurrency)
    };

    try {
      targetDateKeys.forEach(key => {
        // In bulk mode, preserve each selected day's existing expenses and append
        // the expenses explicitly entered in the bulk form. A normal single-day
        // edit continues to replace that day's expense list as before.
        const dayExpenses = targetDateKeys.length > 1
          ? normalizeExpenseItems([...getExpensesForDate(key, entries[key]), ...expenses])
          : expenses.map(item => ({ ...item }));
        const dayExpenseTotal = centsToMoney(dayExpenses.reduce((sum, item) => sum + moneyToCents(item.amount), 0));
        entries[key] = { ...savedEntry, expense: dayExpenseTotal, expenseName: dayExpenses.length === 1 ? dayExpenses[0].name : "", expenses: dayExpenses.map(item => ({ ...item })) };
        dailyExpenses[key] = dayExpenses.map(item => ({ ...item }));
      });
      await persistAppData("wc_settings_v6", settings);
      await persistAppData("wc_entries_v6", entries);
      await persistAppData("wc_expenses_v1", dailyExpenses);
      closeDayModal();
      if (calendarMultiMode) { calendarMultiMode = false; selectedCalendarKeys.clear(); }
      renderCalendar();
      showToast(targetDateKeys.length > 1 ? `${targetDateKeys.length} ${t("selectedDaysSuffix")}: ${t("savedToast")}` : t("savedToast"));
    } catch (err) {
      console.error("Day entry save failed", err);
      showToast("შენახვა ვერ მოხერხდა. მონაცემები არ წაიშალა — სცადეთ ხელახლა.");
    }
  }

  function getLocalizedShiftName(type) {
    const map = {
      day: t("shiftDay"),
      night: t("shiftNight"),
      over: t("shiftOver"),
      off: t("shiftOff")
    };
    return map[type] || type;
  }

  function parseShiftTypeFromAnyLang(rawType) {
    const val = (rawType || "").trim();
    if (["day", "night", "over", "off"].includes(val)) return val;
    for (const langKey of Object.keys(I18N)) {
      const L = I18N[langKey];
      if (val === L.shiftDay) return "day";
      if (val === L.shiftNight) return "night";
      if (val === L.shiftOver) return "over";
      if (val === L.shiftOff) return "off";
    }
    return "day";
  }

  function escapeHtmlCell(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function generateExcelContent() {
    const headers = t("excelHeaders");
    const headerRow = "<tr>" + headers.map(h =>
      `<th style="background:#4f46e5;color:#ffffff;font-weight:bold;padding:8px;border:1px solid #cbd5e1;">${escapeHtmlCell(h)}</th>`
    ).join("") + "</tr>";

    const bodyRows = Object.keys(entries).sort().map(dateKey => {
      const e = entries[dateKey];
      const cells = [
        dateKey,
        getLocalizedShiftName(e.type),
        e.start || "",
        e.end || "",
        e.breakMin || 0,
        e.rate || 0,
        e.tip || 0,
        e.expense || 0,
        e.hours || 0,
        e.overtime || 0,
        getEntryCalculatedEarn(e),
        e.currency || settings.currency,
        e.note || "",
        e.expenseName || "",
        JSON.stringify(getEntryExpenses(e)),
        (getEmployerById(e.employerId)?.name || settings.employer || "")
      ];
      return "<tr>" + cells.map((val, idx) => {
        const isText = idx === 0 || idx === 1 || idx === 2 || idx === 3 || idx === 11 || idx === 12 || idx === 13 || idx === 15;
        const numStyle = isText ? "mso-number-format:'\\@';" : "";
        return `<td style="padding:6px;border:1px solid #cbd5e1;${numStyle}">${escapeHtmlCell(val)}</td>`;
      }).join("") + "</tr>";
    }).join("");

    return `\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
<!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Calendar</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
</head>
<body><table><thead>${headerRow}</thead><tbody>${bodyRows}</tbody></table></body>
</html>`;
  }

  function exportToCSV() {
    const xls = generateExcelContent();
    const blob = new Blob([xls], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `work-calendar-${viewYear}-${String(viewMonth + 1).padStart(2, "0")}.xls`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t("csvSavedToast"));
  }

  function shareCSVToDrive() {
    const xls = generateExcelContent();
    const fileName = `work-calendar-${viewYear}-${String(viewMonth + 1).padStart(2, "0")}.xls`;
    const file = new File([xls], fileName, { type: "application/vnd.ms-excel" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: fileName }).catch(() => {});
    } else {
      exportToCSV();
    }
  }

  function importFromCSV(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async e => {
      const imported = {};
      const num = v => (v === undefined || String(v).trim() === "") ? 0 : Number(v);
      try {
        const content = e.target.result.replace(/^\uFEFF/, "").trim();
        if (content.startsWith("<")) {
          const doc = new DOMParser().parseFromString(content, "text/html");
          const trs = Array.from(doc.querySelectorAll("tbody tr"));
          trs.forEach(tr => {
            const tds = Array.from(tr.querySelectorAll("td")).map(td => td.textContent.trim());
            if (tds.length < 11) return;
            const dateKey = tds[0];
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
            imported[dateKey] = {
              type: parseShiftTypeFromAnyLang(tds[1]),
              start: tds[2],
              end: tds[3],
              breakMin: num(tds[4]),
              rate: num(tds[5]),
              tip: num(tds[6]),
              expense: num(tds[7]),
              hours: num(tds[8]),
              overtime: num(tds[9]),
              earn: num(tds[10]),
              note: tds[12] || "",
              expenseName: tds[13] || "",
              currency: tds[11] || settings.currency,
              expenses: (() => { try { return tds[14] ? JSON.parse(tds[14]) : undefined; } catch (_) { return undefined; } })(),
              employerId: (settings.employers || []).find(emp => emp.name === tds[15])?.id || settings.activeEmployerId
            };
          });
        } else {
          const parseCsvLine = (line) => {
            const out = [];
            let cur = "";
            let inQuotes = false;
            for (let j = 0; j < line.length; j++) {
              const ch = line[j];
              if (ch === '"') {
                if (inQuotes && line[j + 1] === '"') {
                  cur += '"';
                  j++;
                } else {
                  inQuotes = !inQuotes;
                }
              } else if (ch === "," && !inQuotes) {
                out.push(cur.trim());
                cur = "";
              } else {
                cur += ch;
              }
            }
            out.push(cur.trim());
            return out;
          };

          const lines = content.split(/\r?\n/).filter(l => l.trim());
          for (let i = 1; i < lines.length; i++) {
            const parts = parseCsvLine(lines[i]);
            if (!parts || parts.length < 9) continue;
            const dateKey = parts[0];
            const type = parseShiftTypeFromAnyLang(parts[1]);
            const start = parts[2];
            const end = parts[3];
            const breakMin = num(parts[4]);
            const rate = num(parts[5]);
            const tip = parts.length >= 13 ? (num(parts[6])) : 0;
            const expense = parts.length >= 13 ? (num(parts[7])) : 0;
            const hours = num(parts[parts.length >= 13 ? 8 : 6]);
            const overtime = num(parts[parts.length >= 13 ? 9 : 7]);
            const earn = num(parts[parts.length >= 13 ? 10 : 8]);
            const noteIdx = parts.length >= 13 ? 12 : 10;
            const note = parts[noteIdx] || "";
            const expenseName = parts.length >= 14 ? (parts[13] || "") : "";

            if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
              imported[dateKey] = { type, start, end, breakMin, rate, tip, expense, expenseName, hours, overtime, earn, note, employerId: settings.activeEmployerId, calcRules: employerRules(getActiveEmployer()) };
            }
          }
        }
        const rows = Object.entries(imported);
        const valid = rows.length && rows.every(([key, x]) => {
          const [y, m, d] = key.split("-").map(Number);
          const date = new Date(y, m - 1, d);
          return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
            && [x.breakMin, x.rate, x.tip, x.expense, x.hours].every(n => Number.isFinite(n) && n >= 0)
            && x.breakMin <= 1440 && x.hours <= 24 && Math.round((x.hours % 1) * 100) <= 59
            && [x.overtime, x.earn].every(Number.isFinite)
            && (x.currency === undefined || ["€", "$", "zł", "₾"].includes(x.currency));
        });
        if (!valid) throw new Error("Invalid CSV data");
        const replaced = rows.filter(([key]) => entries[key]).length;
        const question = {
          ka: "არსებული დღეები შეიცვლება", en: "Existing days to be replaced",
          ru: "Будут заменены существующие дни", de: "Vorhandene Tage werden ersetzt",
          el: "Υπάρχουσες ημέρες που θα αντικατασταθούν"
        };
        if (replaced && !confirm(`${question[getActiveLang()] || question.en}: ${replaced}. OK?`)) return;
        const previous = entries;
        const next = { ...entries, ...imported };
        try {
          await persistAppData("wc_entries_v6", next);
        } catch (err) {
          entries = previous;
          console.warn("CSV restore was not saved", err);
          showToast("Save Error");
          return;
        }
        entries = next;
        renderCalendar();
        showToast(t("csvRestoredToast"));
      } catch {
        showToast("File Error");
      } finally {
        event.target.value = "";
      }
    };
    reader.readAsText(file, "UTF-8");
  }

  function exportFullBackupJSON() {
    const payload = {
      version: "2.0.0",
      schemaVersion: DATA_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      settings,
      entries,
      dailyExpenses,
      monthExtras
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `time-money-backup-${formatDateKey(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate())}.json`;
    a.click();
    URL.revokeObjectURL(url);
    try { localStorage.setItem(BACKUP_REMINDER_KEY, new Date().toISOString()); } catch (err) { console.warn("Could not save backup reminder timestamp", err); }
    renderBackupReminder();
    showToast(t("jsonSavedToast"));
  }

  function importFullBackupJSON(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async e => {
      try {
        const data = JSON.parse(e.target.result);
        if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid backup object");
        if (Number(data.schemaVersion || 0) > DATA_SCHEMA_VERSION) throw new Error("Backup belongs to a newer app version");
        if (data.entries !== undefined) {
          if (!data.entries || typeof data.entries !== "object" || Array.isArray(data.entries)) throw new Error("Invalid entries");
          const allowedTypes = new Set(["day", "night", "over", "off"]);
          for (const [dateKey, entry] of Object.entries(data.entries)) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !entry || typeof entry !== "object" || Array.isArray(entry)) throw new Error("Invalid day entry");
            const [yy, mm, dd] = dateKey.split("-").map(Number);
            const date = new Date(yy, mm - 1, dd);
            if (date.getFullYear() !== yy || date.getMonth() !== mm - 1 || date.getDate() !== dd) throw new Error("Invalid date");
            if (!allowedTypes.has(entry.type || "day")) throw new Error("Invalid shift type");
            for (const field of ["rate", "tip", "expense", "hours", "workMinutes", "breakMin"]) {
              if (entry[field] !== undefined && !Number.isFinite(Number(entry[field]))) throw new Error(`Invalid ${field}`);
            }
            if (entry.workMinutes !== undefined && (!Number.isInteger(Number(entry.workMinutes)) || Number(entry.workMinutes) < 0 || Number(entry.workMinutes) > 1440)) throw new Error("Invalid workMinutes");
            if (entry.currency !== undefined && !["€", "$", "zł", "₾"].includes(entry.currency)) throw new Error("Invalid currency");
            for (const field of ["rate", "tip", "expense", "breakMin"]) if (entry[field] !== undefined && Number(entry[field]) < 0) throw new Error(`Invalid ${field}`);
            if (entry.breakMin !== undefined && Number(entry.breakMin) > 1440) throw new Error("Invalid breakMin");
            for (const field of ["start", "end"]) if (entry[field] !== undefined && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(entry[field]))) throw new Error(`Invalid ${field}`);
            if (entry.hours !== undefined) {
              const h = Number(entry.hours), minutePart = Math.round((h - Math.floor(h)) * 100);
              if (!Number.isFinite(h) || h < 0 || h > 24 || minutePart < 0 || minutePart > 59) throw new Error("Invalid hours");
            }
            if (entry.expenses !== undefined && (!Array.isArray(entry.expenses) || entry.expenses.some(x => !x || typeof x.name !== "string" || !Number.isFinite(Number(x.amount)) || Number(x.amount) < 0))) throw new Error("Invalid expenses");
          }
        }
        if (data.dailyExpenses !== undefined) {
          if (!data.dailyExpenses || typeof data.dailyExpenses !== "object" || Array.isArray(data.dailyExpenses)) throw new Error("Invalid daily expenses");
          for (const [dateKey, items] of Object.entries(data.dailyExpenses)) {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Array.isArray(items)) throw new Error("Invalid daily expense date");
            for (const item of items) {
              if (!item || typeof item !== "object" || !Number.isFinite(Number(item.amount)) || Number(item.amount) <= 0 || (item.name !== undefined && typeof item.name !== "string")) throw new Error("Invalid daily expense item");
            }
          }
        }
        if (data.settings !== undefined && (!data.settings || typeof data.settings !== "object" || Array.isArray(data.settings))) throw new Error("Invalid settings");
        if (data.settings) {
          const allowedCurrencies = ["€", "$", "zł", "₾"];
          const allowedLanguages = ["system", "ka", "de", "en", "ru", "el"];
          const allowedThemes = ["system", "light", "dark"];
          if (data.settings.currency !== undefined && !allowedCurrencies.includes(data.settings.currency)) throw new Error("Invalid settings currency");
          if (data.settings.lang !== undefined && !allowedLanguages.includes(data.settings.lang)) throw new Error("Invalid settings language");
          if (data.settings.theme !== undefined && !allowedThemes.includes(data.settings.theme)) throw new Error("Invalid settings theme");
          for (const field of ["baseRate", "tplRate", "monthlyGoal", "dailyNorm", "overMult", "nightMult", "tax20Pct", "tax2Pct", "tplBreak", "tplHours"]) {
            if (data.settings[field] !== undefined && !Number.isFinite(Number(data.settings[field]))) throw new Error(`Invalid settings ${field}`);
          }
          for (const field of ["baseRate", "tplRate", "monthlyGoal", "dailyNorm", "tplBreak", "tplHours"]) {
            if (data.settings[field] !== undefined && Number(data.settings[field]) < 0) throw new Error(`Invalid settings ${field}`);
          }
          if (data.settings.dailyNorm !== undefined && Number(data.settings.dailyNorm) > 24) throw new Error("Invalid dailyNorm");
          if (data.settings.tplHours !== undefined && Number(data.settings.tplHours) > 24) throw new Error("Invalid tplHours");
          if (data.settings.tplBreak !== undefined && Number(data.settings.tplBreak) > 1440) throw new Error("Invalid tplBreak");
          for (const field of ["overMult", "nightMult"]) {
            if (data.settings[field] !== undefined && Number(data.settings[field]) < 0) throw new Error(`Invalid settings ${field}`);
          }
          for (const field of ["tax20Pct", "tax2Pct"]) {
            if (data.settings[field] !== undefined && (Number(data.settings[field]) < 0 || Number(data.settings[field]) > 100)) throw new Error(`Invalid settings ${field}`);
          }
        }
        if (data.monthExtras !== undefined && (!data.monthExtras || typeof data.monthExtras !== "object" || Array.isArray(data.monthExtras))) throw new Error("Invalid month extras");
        if (data.monthExtras) {
          for (const [monthKey, extra] of Object.entries(data.monthExtras)) {
            if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthKey) || !extra || typeof extra !== "object" || Array.isArray(extra)) throw new Error("Invalid month extra");
            for (const field of ["advance", "bonus"]) if (extra[field] !== undefined && (!Number.isFinite(Number(extra[field])) || Number(extra[field]) < 0)) throw new Error(`Invalid month extra ${field}`);
            if (extra.paidAt !== undefined && (typeof extra.paidAt !== "string" || !Number.isFinite(Date.parse(extra.paidAt)))) throw new Error("Invalid payment date");
            if (extra.paidAmount !== undefined && !Number.isFinite(Number(extra.paidAmount))) throw new Error("Invalid payment amount");
          }
        }
        const entryCount = Object.keys(data.entries || {}).length;
        if (!event.skipConfirm && !confirm(`სარეზერვო ასლიდან აღდგენა ჩაანაცვლებს მიმდინარე მონაცემებს.\nჩანაწერები: ${entryCount}\nგაგრძელება?`)) return;
        const previousState = {
          settings: JSON.parse(JSON.stringify(settings)),
          entries: JSON.parse(JSON.stringify(entries)),
          dailyExpenses: JSON.parse(JSON.stringify(dailyExpenses)),
          monthExtras: JSON.parse(JSON.stringify(monthExtras))
        };
        if (data.settings) settings = { ...DEFAULT_SETTINGS, ...data.settings, schemaVersion: DATA_SCHEMA_VERSION };
        if (data.entries) {
          entries = Object.fromEntries(Object.entries(data.entries).map(([key, entry]) => {
            const copy = { ...entry };
            if (!Number.isInteger(copy.workMinutes) && copy.hours !== undefined) copy.workMinutes = getEntryMinutes(copy);
            if (Object.prototype.hasOwnProperty.call(copy, "rate")) { delete copy.earn; delete copy.overtime; }
            return [key, copy];
          }));
        }
        if (data.dailyExpenses) {
          dailyExpenses = Object.fromEntries(Object.entries(data.dailyExpenses).map(([key, items]) => [key, normalizeExpenseItems(items)]));
        } else if (data.entries) {
          // Backward compatibility: reconstruct the independent expense store from older backups.
          dailyExpenses = Object.fromEntries(Object.entries(entries).map(([key, entry]) => {
            const items = Array.isArray(entry.expenses) ? normalizeExpenseItems(entry.expenses)
              : (Number(entry.expense) > 0 ? normalizeExpenseItems([{ name: entry.expenseName || "", amount: entry.expense }]) : []);
            return [key, items];
          }).filter(([, items]) => items.length));
        }
        if (data.monthExtras) monthExtras = data.monthExtras;
        ensureEmployerRegistry();
        try {
          await Promise.all([
            persistAppData("wc_settings_v6", settings),
            persistAppData("wc_entries_v6", entries),
            persistAppData("wc_expenses_v1", dailyExpenses),
            persistAppData("wc_extras_v6", monthExtras)
          ]);
        } catch (storageError) {
          settings = previousState.settings;
          entries = previousState.entries;
          dailyExpenses = previousState.dailyExpenses;
          monthExtras = previousState.monthExtras;
          // Best-effort rollback of any keys that may already have been written.
          await Promise.allSettled([
            persistAppData("wc_settings_v6", settings),
            persistAppData("wc_entries_v6", entries),
            persistAppData("wc_expenses_v1", dailyExpenses),
            persistAppData("wc_extras_v6", monthExtras)
          ]);
          throw new Error("Backup restore could not be saved safely: " + storageError.message);
        }
        populateTimeSelectors();
        applyTheme();
        applyAllScales();
        applyGridAlign();
        applyTranslations();
        updateCurrencyBadges();
        syncSettingsUI();
        renderCalendar();
        updateSummary();
        showToast(t("jsonRestoredToast"));
        if (event.fromDrive) setDriveStatus("Google Drive-ის სარეზერვო ასლი წარმატებით აღდგა.", "success");
      } catch (err) {
        console.error("Backup import failed:", err);
        if (event.fromDrive) setDriveStatus("Drive-ის ასლის აღდგენა ვერ მოხერხდა: " + (err?.message || "შეუთავსებელი ფაილი"), "error");
        showToast(String(err?.message || "").includes("could not be saved safely")
          ? "აღდგენა ვერ ჩაიწერა უსაფრთხოდ. მიმდინარე მონაცემები აღდგენილია მეხსიერებაში."
          : "JSON Error — ფაილი დაზიანებულია ან შეუთავსებელია.");
      } finally {
        event.target.value = "";
      }
    };
    reader.readAsText(file);
  }

  function getSharePeriod() {
    const mode = document.getElementById("sharePeriodSelect")?.value || "current";
    const now = new Date();
    let year = now.getFullYear(), month = now.getMonth();
    if (mode === "previous") { month--; if (month < 0) { month = 11; year--; } }
    if (mode === "year") return { mode, year, start: `${year}-01-01`, end: `${year}-12-31`, label: `${year}` };
    const monthPrefix = getMonthPrefix(year, month);
    const start = `${monthPrefix}01`;
    const endDay = new Date(year, month + 1, 0).getDate();
    const end = `${monthPrefix}${String(endDay).padStart(2, "0")}`;
    return { mode, year, month, start, end, label: `${t("months")[month]} ${year}` };
  }

  function collectShareReport(includeExpenses, recipientName = "") {
    const period = getSharePeriod();
    const keys = [...new Set([
      ...Object.keys(entries || {}),
      ...(includeExpenses ? Object.keys(dailyExpenses || {}) : [])
    ])].filter(key => key >= period.start && key <= period.end && (includeExpenses || !entries[key] || entries[key].employerId === settings.activeEmployerId)).sort();
    let workDays = 0, restDays = 0, totalMinutes = 0, earnedCents = 0, expenseTotalCents = 0;
    const currency = settings.currency || "€";
    const fullName = `${settings.name || ""} ${settings.surname || ""}`.trim();
    const activeEmployerName = getActiveEmployer()?.name || settings.employer || "";
    const title = includeExpenses ? t("friendShareTitle") : `${t("employerShareTitle")}${activeEmployerName ? ` — ${activeEmployerName}` : ""}`;

    keys.forEach(key => {
      const entry = entries[key];
      if (entry && typeof entry === "object") {
        if (entry.type === "off") {
          restDays++;
          const offTip = Number(getEntryCalculation(entry).tip ?? parseNum(entry.tip, 0)) || 0;
          earnedCents += moneyToCents(convertEntryAmountToCurrentCurrency(offTip, entry));
        } else {
          workDays++;
          const minutes = getEntryMinutes(entry, { allowTimeFallback: true });
          totalMinutes += Math.max(0, minutes);
          const earned = Number(getEntryCalculatedEarn(entry)) || 0;
          earnedCents += moneyToCents(convertEntryAmountToCurrentCurrency(earned, entry));
        }
      }
      // Employer reports include only expenses assigned to the active employer.
      // Personal expenses belong in the combined/friend report, never in a company report.
      const expenses = getExpensesForDate(key, entry || null);
      expenses.forEach(item => {
        if (includeExpenses || item.employerId === settings.activeEmployerId) {
          expenseTotalCents += moneyToCents(item.amount);
        }
      });
    });

    if (!workDays && !restDays && !expenseTotalCents) return null;
    const lines = [`📅 ${period.label}`, `📋 ${title}`];
    if (recipientName) lines.push(`👤 ${t("recipientLabel")}: ${recipientName}`);
    if (includeExpenses && fullName) lines.push(`🧾 ${fullName}`);
    lines.push(
      "",
      `🟩 ${t("workDaysLabel")}: ${workDays}`,
      `🟦 ${t("restDaysLabel")}: ${restDays}`,
      `⏱️ სულ ნამუშევარი: ${formatMinutesDuration(totalMinutes)}`,
      `💰 ${t("earnedAmountLabel") || "გამომუშავებული თანხა"}: ${centsToMoney(earnedCents).toFixed(2)} ${currency}`
    );
    if (expenseTotalCents) lines.push(`💸 ${t("expensesLabel")}: ${centsToMoney(expenseTotalCents).toFixed(2)} ${currency}`);
    lines.push("", `— ${t("appTitle")}`);
    return { text: lines.join("\n"), period, rows: [], workDays, restDays, totalMinutes, earnedCents, expenseTotalCents, currency, includeExpenses, title, fullName, recipientName };
  }

  function exportRecordsPDF(includeExpenses) {
    const promptText = includeExpenses ? t("recipientFriendPrompt") : t("recipientEmployerPrompt");
    const recipientName = (window.prompt(promptText) || "").trim();
    const report = collectShareReport(includeExpenses, recipientName);
    if (!report) { showToast(t("noRecordsToShare")); return; }
    const escapeHtml = value => String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
    const summary = `<p>${escapeHtml(t("workDaysLabel"))}: ${report.workDays}</p><p>${escapeHtml(t("restDaysLabel"))}: ${report.restDays}</p><p>${escapeHtml(t("totalWorkedLabel") || "სულ ნამუშევარი")}: ${formatMinutesDuration(report.totalMinutes)}</p><p><strong>${escapeHtml(t("earnedAmountLabel") || "გამომუშავებული თანხა")}: ${centsToMoney(report.earnedCents).toFixed(2)} ${escapeHtml(report.currency)}</strong></p>${report.expenseTotalCents ? `<p>${escapeHtml(t("expensesLabel"))}: ${centsToMoney(report.expenseTotalCents).toFixed(2)} ${escapeHtml(report.currency)}</p>` : ""}`;
    const sender = includeExpenses && report.fullName ? `<p>${escapeHtml(report.fullName)}</p>` : "";
    const recipient = recipientName ? `<p>${escapeHtml(t("recipientLabel"))}: ${escapeHtml(recipientName)}</p>` : "";
    const html = `<!doctype html><html lang="ka"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(report.title)}</title><style>body{font:14px Arial,sans-serif;color:#222;margin:28px}h1{font-size:20px}p{margin:10px 0}@media print{button{display:none}body{margin:12mm}}</style></head><body><button onclick="window.print()">PDF-ად შენახვა / ბეჭდვა</button><h1>${escapeHtml(report.title)}</h1><p>${escapeHtml(report.period.label)}</p>${recipient}${sender}${summary}<script>window.onload=()=>setTimeout(()=>window.print(),250)<\/script></body></html>`;
    const win = window.open("", "_blank");
    if (!win) { showToast("PDF-ის ფანჯარა დაიბლოკა. დაუშვით ამომხტარი ფანჯარა."); return; }
    win.document.open(); win.document.write(html); win.document.close();
  }

  async function shareRecordsText(text, title) {
    if (!text) {
      showToast(t("noRecordsToShare"));
      return;
    }
    if (navigator.share) {
      try { await navigator.share({ title, text }); }
      catch (err) { if (err?.name !== "AbortError") console.warn("Share failed", err); }
    } else if (navigator.clipboard?.writeText) {
      try { await navigator.clipboard.writeText(text); showToast(t("copiedToast")); }
      catch { showToast(t("shareUnavailable")); }
    } else {
      showToast(t("shareUnavailable"));
    }
  }

  function toggleShareOptions() {
    const panel = document.getElementById("shareOptionsPanel");
    const button = document.getElementById("shareOptionsToggle");
    if (!panel) return;
    panel.hidden = !panel.hidden;
    if (button) button.setAttribute("aria-expanded", panel.hidden ? "false" : "true");
  }
  function closeShareOptions() {
    const panel = document.getElementById("shareOptionsPanel");
    const button = document.getElementById("shareOptionsToggle");
    if (panel) panel.hidden = true;
    if (button) button.setAttribute("aria-expanded", "false");
  }

  function shareRecordsForEmployer() {
    const recipientName = (window.prompt(t("recipientEmployerPrompt")) || "").trim();
    const report = collectShareReport(false, recipientName);
    shareRecordsText(report?.text || "", t("employerShareTitle"));
  }

  function shareRecordsForFriend() {
    const recipientName = (window.prompt(t("recipientFriendPrompt")) || "").trim();
    const report = collectShareReport(true, recipientName);
    shareRecordsText(report?.text || "", t("friendShareTitle"));
  }

  // მოდალების დახურვა ცარიელ ფონზე (backdrop) დაწკაპებისას
  [
    ["dayModal", closeDayModal],
    ["confirmTplModal", closeConfirmTpl],
    ["yearStatsModal", closeYearStatsModal]
  ].forEach(([overlayId, closeFn]) => {
    const overlay = document.getElementById(overlayId);
    if (overlay) {
      overlay.addEventListener("click", e => {
        if (e.target === overlay) closeFn();
      });
    }
  });

  init().then(() => {
    initializeDriveSettingsUI();
    const installed = document.getElementById("installedVersionValue");
    if (installed) installed.textContent = APP_VERSION;
    checkAppVersion(false);
  }).catch(err => console.error("App initialization failed:", err));