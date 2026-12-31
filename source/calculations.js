  function convertEntryAmountToCurrentCurrency(amount, entry) {
    const amountValue = Number(amount) || 0;
    const entryCurrency = entry.currency || settings.currency;
    // Same-currency amounts must remain exact; do not revalue EUR as EUR (or any
    // other currency as itself) using historical/current FX snapshots.
    if (entryCurrency === settings.currency) return roundMoney(amountValue);
    const oldRate = Number(entry.fxRateToGel) || (entryCurrency === "€" ? fxRatesInGel.EUR : entryCurrency === "$" ? fxRatesInGel.USD : entryCurrency === "zł" ? fxRatesInGel.PLN : 1) || 1;
    const currentRate = currentCurrencyRateToGel() || 1;
    return roundMoney(amountValue * oldRate / currentRate);
  }

  function getEntryMinutes(entry, options = {}) {
    if (!entry || typeof entry !== "object") return 0;
    const { preferTimeFields = false, allowTimeFallback = false } = options;
    if (preferTimeFields && !entry.manualHours && entry.start && entry.end) {
      return hhMmNumToMinutes(calcNetHours(entry.start, entry.end, entry.breakMin ?? 0));
    }
    if (Number.isInteger(entry.workMinutes)) return Math.max(0, entry.workMinutes);
    if (entry.hours !== undefined && entry.hours !== null) {
      if (!(allowTimeFallback && !Number(entry.hours) && entry.start && entry.end)) {
        return hhMmNumToMinutes(entry.hours || 0);
      }
    }
    if (allowTimeFallback && entry.start && entry.end) {
      return hhMmNumToMinutes(calcNetHours(entry.start, entry.end, entry.breakMin ?? 0));
    }
    return 0;
  }

  function calculateDayFinancials(type, hoursHhMm, rate, tip = 0, expense = 0, rules = {}, minutesInput = false) {
    // All calculations use integer minutes and cents. Personal expenses are
    // collected separately; rest-day records contribute tips only to Gross.
    const totalMins = minutesInput ? Math.max(0, Math.round(Number(hoursHhMm) || 0)) : hhMmNumToMinutes(hoursHhMm);
    const dailyNorm = rules.dailyNorm ?? settings.dailyNorm;
    const nightMultRaw = rules.nightMult ?? settings.nightMult ?? 0;
    const overMultRaw = rules.overMult ?? settings.overMult ?? 0;
    const customOverRate = rules.customOverRate ?? settings.customOverRate;
    const normHours = (dailyNorm === "" || dailyNorm === null || dailyNorm === undefined) ? 0 : parseNum(dailyNorm, 0);
    const normMins = normHours > 0 ? Math.round(normHours * 60) : 0;
    const regularMins = normMins > 0 ? Math.min(totalMins, normMins) : totalMins;
    const overtimeMins = normMins > 0 ? Math.max(0, totalMins - normMins) : 0;
    const baseRate = Math.max(0, Number.isFinite(Number(rate)) ? Number(rate) : 0);
    const nightMult = Math.max(0, parseNum(nightMultRaw, 0));
    const overMult = Math.max(0, parseNum(overMultRaw, 0));
    const isNight = type === "night";
    const customRateIsSet = customOverRate !== "" && customOverRate !== null && customOverRate !== undefined;
    const customRate = customRateIsSet ? Math.max(0, parseNum(customOverRate, baseRate * overMult)) : null;
    const overtimeBaseRate = customRateIsSet ? customRate : baseRate * overMult;
    const isExplicitOvertimeShift = type === "over";
    const paidOvertimeMins = isExplicitOvertimeShift ? totalMins : overtimeMins;
    const baseRegularPay = isExplicitOvertimeShift ? 0 : (regularMins / 60) * baseRate;
    const nightPremiumPay = isNight ? baseRegularPay * Math.max(0, nightMult - 1) : 0;
    const overtimeBasePay = (paidOvertimeMins / 60) * overtimeBaseRate;
    const overtimeNightPremiumPay = isNight ? overtimeBasePay * Math.max(0, nightMult - 1) : 0;
    const regularPay = baseRegularPay + nightPremiumPay;
    const overtimePay = overtimeBasePay;
    const tipCents = moneyToCents(tip);
    const regularPayCents = moneyToCents(baseRegularPay);
    const nightPremiumCents = moneyToCents(nightPremiumPay + overtimeNightPremiumPay);
    const overtimePayCents = moneyToCents(overtimePay);
    const earnedCents = regularPayCents + nightPremiumCents + overtimePayCents + tipCents;
    return {
      earn: centsToMoney(earnedCents),
      regularPay: centsToMoney(regularPayCents),
      nightPremium: centsToMoney(nightPremiumCents),
      overtimePay: centsToMoney(overtimePayCents),
      tip: centsToMoney(tipCents),
      regularPayCents, nightPremiumCents, overtimePayCents, tipCents, earnedCents,
      overtime: minutesToHhMmNum(paidOvertimeMins),
      overtimeMinutes: paidOvertimeMins,
      workMinutes: totalMins,
      overMultiplierConfigured: rules.overMultConfigured ?? (overMultRaw !== "" && overMultRaw !== null && overMultRaw !== undefined),
      nightMultiplierConfigured: rules.nightMultConfigured ?? (nightMultRaw !== "" && nightMultRaw !== null && nightMultRaw !== undefined)
    };
  }

  function getEntryCalculation(entry) {
    if (!entry) return { earn: 0, regularPay: 0, nightPremium: 0, overtimePay: 0, tip: 0, overtime: 0, overtimeMinutes: 0, workMinutes: 0 };
    if (Object.prototype.hasOwnProperty.call(entry, "rate")) {
      const minutes = getEntryMinutes(entry);
      const rules = entry.calcRules || employerRules(getEmployerById(entry.employerId));
      return calculateDayFinancials(entry.type || "day", minutes, parseNum(entry.rate, 0), parseNum(entry.tip, 0), 0, rules, true);
    }
    const legacyOvertime = parseNum(entry.overtime, 0);
    return {
      earn: roundMoney(parseNum(entry.earn, 0)),
      regularPay: roundMoney(Math.max(0, parseNum(entry.earn, 0) - parseNum(entry.tip, 0))),
      nightPremium: 0,
      overtimePay: 0,
      tip: roundMoney(parseNum(entry.tip, 0)),
      overtime: legacyOvertime,
      overtimeMinutes: hhMmNumToMinutes(legacyOvertime),
      workMinutes: getEntryMinutes(entry)
    };
  }
  function getEntryCalculatedEarn(entry) { return getEntryCalculation(entry).earn; }

// MONTH CALCULATIONS
  function calculateDisplayedGross(totalGross, totalExpenses, deductExpenses) {
    const gross = Number(totalGross) || 0;
    const expenses = deductExpenses ? (Number(totalExpenses) || 0) : 0;
    return roundMoney(gross - expenses);
  }

  function calculateMonthTotals(year, month) {
    const monthPrefix = getMonthPrefix(year, month);
    const ymKey = getMonthKey(year, month);
    let workedDays = 0;
    let restDays = 0;
    let incompleteDays = 0;
    let totalMins = 0;
    let totalOverMins = 0;
    let grossEarnCents = 0;
    let grossRegularCents = 0, grossNightCents = 0, grossOvertimeCents = 0, grossTipsCents = 0;
    let totalExpensesCents = 0;

    Object.keys(entries).forEach(k => {
      if (!k.startsWith(monthPrefix)) return;
      const e = entries[k];
      if (e.type === "off") restDays++;
      const calc = getEntryCalculation(e);
      const minutes = getEntryMinutes(e);
      // Rest days contribute tips only. Never count their hours or hourly pay.
      // Currency conversion is applied to each included component exactly as before.
      if (e.type === "off") {
        const tipOnly = Number.isFinite(Number(calc.tip)) ? calc.tip : parseNum(e.tip, 0);
        const tipCents = moneyToCents(convertEntryAmountToCurrentCurrency(tipOnly, e));
        grossEarnCents += tipCents;
        grossTipsCents += tipCents;
      } else {
        if (minutes > 0) {
          workedDays++;
          totalMins += minutes;
          totalOverMins += Number.isInteger(calc.overtimeMinutes) ? calc.overtimeMinutes : hhMmNumToMinutes(calc.overtime || 0);
        }
        const convertComponent = amount => moneyToCents(convertEntryAmountToCurrentCurrency(centsToMoney(amount), e));
        const regularCents = convertComponent(calc.regularPayCents ?? moneyToCents(calc.regularPay || 0));
        const nightCents = convertComponent(calc.nightPremiumCents ?? moneyToCents(calc.nightPremium || 0));
        const overtimeCents = convertComponent(calc.overtimePayCents ?? moneyToCents(calc.overtimePay || 0));
        const tipCents = convertComponent(calc.tipCents ?? moneyToCents(calc.tip || 0));
        // Preserve the established per-entry currency conversion and rounding
        // exactly; assign any one-cent component-rounding remainder to regular pay.
        const convertedEntryEarnCents = moneyToCents(convertEntryAmountToCurrentCurrency(calc.earn, e));
        const componentRemainder = convertedEntryEarnCents - regularCents - nightCents - overtimeCents - tipCents;
        const reconciledRegularCents = regularCents + componentRemainder;
        grossRegularCents += reconciledRegularCents;
        grossNightCents += nightCents;
        grossOvertimeCents += overtimeCents;
        grossTipsCents += tipCents;
        grossEarnCents += convertedEntryEarnCents;
      }
    });

    const expenseKeys = new Set([...Object.keys(dailyExpenses || {}), ...Object.keys(entries || {})]);
    expenseKeys.forEach(k => {
      if (!k.startsWith(monthPrefix)) return;
      getExpensesForDate(k, entries[k]).forEach(item => { totalExpensesCents += moneyToCents(item.amount); });
    });

    const todayStart = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day++) {
      const dayDate = new Date(year, month, day);
      if (dayDate >= todayStart) continue;
      const key = formatDateKey(year, month, day);
      if (!entries[key]) incompleteDays++;
    }

    const ex = monthExtras[ymKey] || { advance: 0, bonus: 0, paid: false };
    const bonusCents = moneyToCents(ex.bonus || 0);
    const totalWithBonusCents = grossEarnCents + bonusCents;
    // Personal expenses are never tax-deductible in this app's general-purpose model.
    const taxBaseCents = Math.max(0, totalWithBonusCents);
    const tax20Cents = settings.tax20 ? Math.round(taxBaseCents * ((settings.tax20Pct ?? 0) / 100)) : 0;
    const tax2Cents = settings.tax2 ? Math.round(taxBaseCents * ((settings.tax2Pct ?? 0) / 100)) : 0;
    const advanceCents = moneyToCents(ex.advance || 0);
    const deductExpenses = settings.deductExpensesFromPay !== false;
    const netPayCents = totalWithBonusCents - tax20Cents - tax2Cents - advanceCents - (deductExpenses ? totalExpensesCents : 0);

    return {
      workedDays,
      restDays,
      incompleteDays,
      totalHours: minutesToHhMmNum(totalMins),
      totalOvertime: minutesToHhMmNum(totalOverMins),
      totalWithBonus: centsToMoney(totalWithBonusCents),
      grossBreakdown: {
        regular: centsToMoney(grossRegularCents),
        night: centsToMoney(grossNightCents),
        overtime: centsToMoney(grossOvertimeCents),
        tips: centsToMoney(grossTipsCents),
        bonus: centsToMoney(bonusCents)
      },
      totalExpenses: centsToMoney(totalExpensesCents),
      taxBase: centsToMoney(taxBaseCents),
      tax20Val: centsToMoney(tax20Cents),
      tax2Val: centsToMoney(tax2Cents),
      netPay: centsToMoney(netPayCents),
      ex
    };
  }