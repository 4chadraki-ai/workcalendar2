  // PWA: manifest is a real file and the service worker has its own URL.
  // Service workers cannot be reliably installed from Blob URLs.
  (function setupPWA() {
    let deferredPrompt = null;
    const banner = document.getElementById("pwaInstallBanner");
    const installBtn = document.getElementById("pwaInstallActionBtn");
    const closeBtn = document.getElementById("pwaInstallCloseBtn");
    const textEl = document.getElementById("pwaInstallText");

    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);

    if (!isStandalone && banner && installBtn && textEl) {
      banner.style.display = "flex";
      installBtn.style.display = "inline-block";
      installBtn.textContent = isIos ? "ინსტრუქცია" : "ინსტალაცია";
      textEl.textContent = isIos
        ? "აპის დასაყენებლად გამოიყენეთ Share (↑) → Add to Home Screen."
        : "დააინსტალირეთ აპი; თუ შეთავაზება არ გამოჩნდა, გახსენით ბრაუზერის მენიუ.";
    }

    window.addEventListener("beforeinstallprompt", e => {
      if (isStandalone) return;
      e.preventDefault();
      deferredPrompt = e;
      if (banner && installBtn && !isIos) {
        installBtn.style.display = "inline-block";
        if (textEl) textEl.textContent = "დააინსტალირეთ აპი ტელეფონში ან პლანშეტზე:";
        banner.style.display = "flex";
      }
    });

    if (installBtn) {
      installBtn.addEventListener("click", async () => {
        if (!deferredPrompt) {
          alert(isIos
            ? "Safari-ში დააჭირეთ Share (↑) და აირჩიეთ Add to Home Screen."
            : "ბრაუზერის მენიუში აირჩიეთ Install app ან Add to Home screen. თუ ეს არჩევანი არ ჩანს, გახსენით აპი HTTPS მისამართიდან და სცადეთ Chrome-ით." );
          return;
        }
        const promptEvent = deferredPrompt;
        deferredPrompt = null;
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === "accepted" && banner) banner.style.display = "none";
      });
    }

    if (closeBtn && banner) {
      closeBtn.addEventListener("click", () => {
        banner.style.display = "none";
      });
    }

    window.addEventListener("appinstalled", () => {
      deferredPrompt = null;
      if (banner) banner.style.display = "none";
    });

    if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./sw.js", { scope: "./", updateViaCache: "none" }).then(reg => {
          window.__appServiceWorkerRegistration = reg;
          reg.update().catch(err => console.info("PWA update check deferred:", err));
        }).catch(err => {
          console.warn("PWA service worker registration failed:", err);
        });
      }, { once: true });
    }
  })();

  // Version/update layer only. Core calendar, calculations, storage schema and branding remain unchanged.
  const APP_VERSION = "2.0.0";
  const VERSION_DEFER_KEY = "wc_update_defer_v1";
  let latestAvailableVersion = null;
  let versionCheckBusy = false;

  // Release notes are intentionally local: the app remains fully usable offline.
  const RELEASE_NOTES = {
    ka: {
      title: "რა არის ახალი",
      ok: "გასაგებია",
      history: "ვერსიების ისტორია",
      versions: [
        ["2.0.0", ["Gross-ის მთავარ მაჩვენებელში ხარჯების ჩამოკლების რეჟიმი აისახება.", "Gross-ის დეტალური გაშლა თავიდან დამალულია.", "კალენდრის ხარჯისა და ტიფის აიქონები გამარტივდა; ჩანაწერის მდებარეობა ოდნავ აიწია.", "განახლდა სტატუსისა და განახლების ფანჯრის ტექსტები."]],
        ["1.5.23", ["პარამეტრების მენიუს სათაურებს დაემატა ფერადი აიქონები.", "თვიური მიზანი ვიზუალურად გამოიყო ცალკე ჩარჩოში, მთავარ გვერდზე გამოყენებული სამიზნის აიქონით.", "ინფო და განახლების გვერდს დაემატა განვითარების ადრეული ეტაპების ფუნქციების მიმოხილვა.", "ცვლილებები შემოიფარგლა ვიზუალური გაფორმებითა და ვერსიების ისტორიით; გამოთვლებისა და ბიზნეს-ლოგიკის კოდი არ შეცვლილა."]],
        ["1.5.22", ["დაემატა განახლების შემდეგ ცვლილებების შეჯამება.", "გამოტოვებული ვერსიების ჩანაწერები ერთ ფანჯარაში გაერთიანდება.", "პარამეტრებში დაემატა ვერსიების ისტორია.", "ახალი მომხმარებლებისთვის ცვლილებების ფანჯარა არ გამოჩნდება."]],
        ["1.0–1.4 | განვითარების ადრეული ეტაპები", ["განვითარდა სამუშაო დღეებისა და საათების კალენდარული აღრიცხვა.", "დაემატა თვიური შეჯამებები, შემოსავლის დათვლა და დასვენების დღეების მართვა.", "შემდგომ ეტაპებზე დაემატა ტარიფების, კოეფიციენტების, ვალუტებისა და მიზნის პარამეტრები.", "გაფართოვდა ხარჯების, დამსაქმებლებისა და პირადი პარამეტრების მართვა.", "დაემატა მონაცემების ექსპორტის, სარეზერვო ასლისა და აღდგენის შესაძლებლობები.", "შენიშვნა: ეს არის ფუნქციების მიხედვით შედგენილი ისტორიული მიმოხილვა და არა თითოეული ფუნქციის ზუსტი ვერსიის დადასტურებული სია."]],
        ["1.5.21", ["დაემატა Google Drive-ზე ხელით სრული სარეზერვო ასლის ატვირთვა და ბოლო ასლის აღდგენა.", "Drive-ის ავტორიზაცია ირთვება მხოლოდ მომხმარებლის მოთხოვნით; აპი ოფლაინ რეჟიმშიც მუშაობს."]],
        ["1.5.20", ["განახლებისას შენარჩუნებულია ტარიფები, კოეფიციენტები, მიზნები, გადასახადები და ხარჯების კატეგორიები.", "IndexedDB-ის მონაცემებს ენიჭება უპირატესობა მოძველებულ localStorage ასლთან შედარებით."]],
        ["1.5.19", ["გაძლიერდა მონაცემთა აღდგენის დაცვა და მხოლოდ წაკითხვის რეჟიმი.", "შენახვის შეცდომისას ცვლილებები უქმდება, რათა მონაცემები არ დაზიანდეს."]]
      ]
    },
    en: {
      title: "What's new", ok: "Got it", history: "Version history",
      versions: [
        ["2.0.0", ["The main Gross figure reflects the expense deduction setting.", "Gross details are collapsed by default.", "Simpler expense and tip icons in the calendar.", "Updated status and update-window texts."]],
        ["1.5.23", ["Colored icons in Settings headings.", "The monthly goal has its own frame."]],
        ["1.5.22", ["Added a post-update summary of changes.", "Release notes from skipped versions are combined in one window.", "Added version history to Settings.", "The release-notes window is skipped for new users."]],
        ["1.5.21", ["Added optional manual full backups to Google Drive and restore of the latest backup.", "Drive authorization starts only when requested; the app remains usable offline."]],
        ["1.5.20", ["Updates preserve rates, multipliers, goals, tax settings and expense categories.", "IndexedDB takes priority over an outdated localStorage copy."]],
        ["1.5.19", ["Improved data recovery protection and read-only recovery mode.", "Failed saves roll back changes to protect stored data."]]
      ]
    },
    ru: {
      title: "Что нового", ok: "Понятно", history: "История версий",
      versions: [
        ["2.0.0", ["Основной Gross учитывает вычет расходов, если он включён.", "Подробности Gross по умолчанию свёрнуты.", "Упрощены значки расходов и чаевых в календаре.", "Обновлены тексты статуса и окна обновления."]],
        ["1.5.23", ["В меню настроек добавлены цветные значки.", "Месячная цель вынесена в отдельную рамку."]],
        ["1.5.22", ["Добавлена сводка изменений после обновления.", "Заметки пропущенных версий объединяются в одном окне.", "В настройках появилась история версий.", "Новые пользователи не видят окно изменений."]],
        ["1.5.21", ["Добавлены ручные резервные копии в Google Drive и восстановление последней копии.", "Авторизация Drive запускается только по запросу; приложение работает офлайн."]],
        ["1.5.20", ["Обновления сохраняют ставки, коэффициенты, цели, налоги и категории расходов.", "Данные IndexedDB имеют приоритет над устаревшей копией localStorage."]],
        ["1.5.19", ["Улучшены защита восстановления данных и режим только для чтения.", "При ошибке сохранения изменения отменяются."]]
      ]
    },
    de: {
      title: "Was ist neu?", ok: "Verstanden", history: "Versionsverlauf",
      versions: [
        ["2.0.0", ["Der Brutto-Wert berücksichtigt die Einstellung zum Ausgabenabzug.", "Brutto-Details sind standardmäßig eingeklappt.", "Einfachere Symbole für Ausgaben und Trinkgeld im Kalender.", "Status- und Update-Texte aktualisiert."]],
        ["1.5.23", ["Farbige Symbole in den Einstellungen.", "Das Monatsziel hat einen eigenen Rahmen."]],
        ["1.5.22", ["Eine Zusammenfassung der Änderungen nach Updates wurde hinzugefügt.", "Versionshinweise übersprungener Versionen werden in einem Fenster zusammengefasst.", "Der Versionsverlauf ist jetzt in den Einstellungen verfügbar.", "Neue Nutzer sehen das Änderungsfenster nicht."]],
        ["1.5.21", ["Optionale manuelle vollständige Backups auf Google Drive und Wiederherstellung des letzten Backups hinzugefügt.", "Die Drive-Autorisierung startet nur auf Anfrage; die App bleibt offline nutzbar."]],
        ["1.5.20", ["Updates bewahren Tarife, Multiplikatoren, Ziele, Steuereinstellungen und Ausgabenkategorien.", "IndexedDB hat Vorrang vor veralteten localStorage-Kopien."]],
        ["1.5.19", ["Datenschutz bei der Wiederherstellung und der schreibgeschützte Modus wurden verbessert.", "Fehlgeschlagene Speicherungen machen Änderungen rückgängig."]]
      ]
    },
    el: {
      title: "Τι νέο υπάρχει", ok: "Εντάξει", history: "Ιστορικό εκδόσεων",
      versions: [
        ["2.0.0", ["Το κύριο Gross λαμβάνει υπόψη τη ρύθμιση αφαίρεσης εξόδων.", "Οι λεπτομέρειες Gross είναι αρχικά κλειστές.", "Απλούστερα εικονίδια εξόδων και φιλοδωρημάτων στο ημερολόγιο.", "Ενημερώθηκαν τα κείμενα κατάστασης και ενημέρωσης."]],
        ["1.5.23", ["Χρωματιστά εικονίδια στις Ρυθμίσεις.", "Ο μηνιαίος στόχος έχει δικό του πλαίσιο."]],
        ["1.5.22", ["Προστέθηκε σύνοψη αλλαγών μετά την ενημέρωση.", "Οι σημειώσεις εκδόσεων που παραλείφθηκαν εμφανίζονται μαζί σε ένα παράθυρο.", "Προστέθηκε ιστορικό εκδόσεων στις Ρυθμίσεις.", "Οι νέοι χρήστες δεν βλέπουν το παράθυρο αλλαγών."]],
        ["1.5.21", ["Προστέθηκαν προαιρετικά χειροκίνητα πλήρη αντίγραφα ασφαλείας στο Google Drive και επαναφορά του τελευταίου αντιγράφου.", "Η εξουσιοδότηση Drive ξεκινά μόνο κατόπιν αιτήματος· η εφαρμογή λειτουργεί και εκτός σύνδεσης."]],
        ["1.5.20", ["Οι ενημερώσεις διατηρούν τιμές, συντελεστές, στόχους, φόρους και κατηγορίες εξόδων.", "Το IndexedDB έχει προτεραιότητα έναντι παλιού αντιγράφου localStorage."]],
        ["1.5.19", ["Βελτιώθηκε η προστασία ανάκτησης δεδομένων και η λειτουργία μόνο για ανάγνωση.", "Οι αποτυχημένες αποθηκεύσεις αναιρούν τις αλλαγές για προστασία των δεδομένων."]]
      ]
    }
  };

  function releaseNotesLanguage() {
    const lang = (typeof getActiveLang === "function" ? getActiveLang() : "en") || "en";
    return RELEASE_NOTES[lang] || RELEASE_NOTES.en;
  }

  function renderReleaseNotes(seenVersion = null) {
    const data = releaseNotesLanguage();
    const title = document.getElementById("releaseNotesTitle");
    const body = document.getElementById("releaseNotesBody");
    const ok = document.getElementById("releaseNotesOkBtn");
    if (title) title.textContent = data.title;
    if (ok) ok.textContent = data.ok;
    const versions = seenVersion === null ? data.versions : data.versions.filter(([version]) => compareAppVersions(version, seenVersion) > 0);
    if (body) body.innerHTML = versions.map(([version, items]) =>
      `<section class="release-notes-version"><h3>v${version}</h3><ul>${items.map(item => `<li>${item}</li>`).join("")}</ul></section>`
    ).join("") || `<p>${data.ok}</p>`;
  }

  function openVersionHistory() {
    renderReleaseNotes();
    const modal = document.getElementById("releaseNotesModal");
    if (modal) modal.style.display = "flex";
  }

  async function acknowledgeReleaseNotes() {
    try {
      await dbSet("wc_seen_version", APP_VERSION);
      const verified = await dbGet("wc_seen_version");
      if (verified !== APP_VERSION) throw new Error("Version acknowledgement verification failed");
      const modal = document.getElementById("releaseNotesModal");
      if (modal) modal.style.display = "none";
    } catch (err) {
      console.warn("Could not save seen version marker", err);
      const status = document.getElementById("versionCheckStatus");
      if (status) status.textContent = "ვერსიის დადასტურება ვერ შეინახა. სცადეთ ხელახლა.";
    }
  }

  async function showReleaseNotesAfterInit(hadStoredData) {
    if (!hadStoredData) return;
    try {
      const seen = await dbGet("wc_seen_version");
      if (compareAppVersions(APP_VERSION, seen || "0") > 0) {
        renderReleaseNotes(seen || "0");
        const modal = document.getElementById("releaseNotesModal");
        if (modal) modal.style.display = "flex";
      }
    } catch (err) {
      console.warn("Could not check release-notes marker", err);
    }
  }

  function compareAppVersions(a, b) {
    const aa = String(a || "0").split(".").map(x => parseInt(x, 10) || 0);
    const bb = String(b || "0").split(".").map(x => parseInt(x, 10) || 0);
    for (let i = 0; i < Math.max(aa.length, bb.length); i++) {
      const d = (aa[i] || 0) - (bb[i] || 0);
      if (d) return d > 0 ? 1 : -1;
    }
    return 0;
  }

  function updateDeferredFor(version) {
    try {
      const saved = JSON.parse(localStorage.getItem(VERSION_DEFER_KEY) || "null");
      if (!saved) return false;
      if (compareAppVersions(version, saved.version) > 0) {
        localStorage.removeItem(VERSION_DEFER_KEY);
        return false;
      }
      return saved.version === version && Date.now() < Number(saved.until || 0);
    } catch (_) { return false; }
  }

  function showVersionUpdate(version) {
    latestAvailableVersion = version;
    const available = document.getElementById("availableVersionValue");
    if (available) available.textContent = version;
    const msg = document.getElementById("versionUpdateMessage");
    if (msg) msg.textContent = `შენდა ბედად გამოვიდა ახალი პროგრამა (${version}). განახლებამდე შეიქმნება მონაცემების სარეზერვო ასლი.`;
    const modal = document.getElementById("versionUpdateModal");
    if (modal) modal.style.display = "flex";
  }

  async function checkAppVersion(manual = false) {
    if (versionCheckBusy) return;
    versionCheckBusy = true;
    const status = document.getElementById("versionCheckStatus");
    const btn = document.getElementById("manualVersionCheckBtn");
    if (manual && status) status.textContent = "მოწმდება…";
    if (btn) btn.disabled = true;
    try {
      const url = new URL("./version.json", location.href);
      url.searchParams.set("_", String(Date.now()));
      const response = await fetch(url.href, { cache: "no-store", headers: { "Cache-Control": "no-cache" } });
      if (!response.ok) throw new Error(`version.json HTTP ${response.status}`);
      const data = await response.json();
      const remote = String(data.version || "").trim();
      if (!/^\d+(?:\.\d+){1,3}$/.test(remote)) throw new Error("Invalid version.json version");
      const available = document.getElementById("availableVersionValue");
      if (available) available.textContent = remote;
      if (compareAppVersions(remote, APP_VERSION) > 0) {
        if (!updateDeferredFor(remote)) showVersionUpdate(remote);
        if (status) status.textContent = `ხელმისაწვდომია ვერსია ${remote}.`;
      } else {
        if (status) status.textContent = manual ? "უკვე ბოლო ვერსია გაქვთ." : "აპლიკაცია განახლებულია.";
        const modal = document.getElementById("versionUpdateModal");
        if (modal) modal.style.display = "none";
      }
    } catch (err) {
      console.warn("Version check failed:", err);
      if (status) status.textContent = "ვერსიის შემოწმება ვერ მოხერხდა. შეამოწმეთ ინტერნეტი და სცადეთ თავიდან.";
    } finally {
      versionCheckBusy = false;
      if (btn) btn.disabled = false;
    }
  }

  async function restorePreUpdateBackup() {
    if (!confirm("განახლებამდე შექმნილი სარეზერვო ასლიდან აღდგენა ჩაანაცვლებს მიმდინარე მონაცემებს. გაგრძელება?")) return;
    try {
      const backup = await dbGet("wc_pre_update_backup");
      if (!backup || !backup.settings || !backup.entries || !backup.monthExtras) {
        showToast("განახლების სარეზერვო ასლი ვერ მოიძებნა ან არასრულია.");
        return;
      }
      settings = { ...DEFAULT_SETTINGS, ...backup.settings, schemaVersion: DATA_SCHEMA_VERSION };
      entries = backup.entries || {};
      dailyExpenses = backup.dailyExpenses || {};
      monthExtras = backup.monthExtras || {};
      fxRatesInGel = backup.fxRates || fxRatesInGel;
      fxLastSync = backup.fxSyncTime || fxLastSync;
      await Promise.all([
        persistAppData("wc_settings_v6", settings),
        persistAppData("wc_entries_v6", entries),
        persistAppData("wc_expenses_v1", dailyExpenses),
        persistAppData("wc_extras_v6", monthExtras),
        persistAppData("wc_fx_rates_v2", fxRatesInGel),
        persistAppData("wc_fx_sync_time", fxLastSync)
      ]);
      showToast("სარეზერვო ასლი აღდგა. აპი გადაიტვირთება.");
      setTimeout(() => location.reload(), 500);
    } catch (err) {
      console.error("Pre-update backup restore failed:", err);
      showToast("სარეზერვო ასლის აღდგენა ვერ მოხერხდა.");
    }
  }

  async function applyAppUpdate() {
    const btn = document.getElementById("versionUpdateNowBtn");
    if (btn) { btn.disabled = true; btn.textContent = "ინახება…"; }
    try {
      // Snapshot current in-memory data and verify it in the existing IndexedDB store.
      const backup = {
        createdAt: new Date().toISOString(),
        appVersion: APP_VERSION,
        settings,
        entries,
        dailyExpenses,
        monthExtras,
        fxRates: fxRatesInGel,
        fxSyncTime: fxLastSync
      };
      if (!backup.settings || !backup.entries || !backup.monthExtras) throw new Error("Backup data is incomplete");
      // First persist the current in-memory values to their existing keys; do not change the DB schema.
      await dbSet("wc_settings_v6", settings);
      await dbSet("wc_entries_v6", entries);
      await dbSet("wc_expenses_v1", dailyExpenses);
      await dbSet("wc_extras_v6", monthExtras);
      await dbSet("wc_fx_rates_v2", fxRatesInGel);
      await dbSet("wc_fx_sync_time", fxLastSync);
      await dbSet("wc_pre_update_backup", backup);
      const verified = await dbGet("wc_pre_update_backup");
      if (!verified || verified.createdAt !== backup.createdAt || !verified.entries || !verified.dailyExpenses) throw new Error("Backup verification failed");

      const reg = window.__appServiceWorkerRegistration || ("serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration("./") : null);
      if (reg) {
        await reg.update().catch(() => {});
        if (reg.waiting) {
          if ("serviceWorker" in navigator) {
            navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
          }
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
          return;
        }
      }
      // SW navigation is network-first; this fetches the deployed HTML after the verified backup.
      location.reload();
    } catch (err) {
      console.error("Update cancelled; backup was not verified:", err);
      if (btn) { btn.disabled = false; btn.textContent = "განახლება"; }
      const status = document.getElementById("versionCheckStatus");
      if (status) status.textContent = "განახლება შეჩერდა: სარეზერვო ასლის შექმნა ვერ დადასტურდა. მონაცემები უცვლელია.";
    }
  }

  function deferAppUpdate() {
    if (latestAvailableVersion) {
      try { localStorage.setItem(VERSION_DEFER_KEY, JSON.stringify({ version: latestAvailableVersion, until: Date.now() + 4 * 60 * 60 * 1000 })); } catch (_) {}
    }
    const modal = document.getElementById("versionUpdateModal");
    if (modal) modal.style.display = "none";
  }

  document.getElementById("versionUpdateNowBtn")?.addEventListener("click", applyAppUpdate);
  document.getElementById("versionUpdateLaterBtn")?.addEventListener("click", deferAppUpdate);
  window.addEventListener("focus", () => {
    checkAppVersion(false);
    fetchLiveFxRates(false);
  });
  window.addEventListener("online", () => {
    checkAppVersion(false);
    fetchLiveFxRates(false);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      checkAppVersion(false);
      fetchLiveFxRates(false);
    }
  });
  // Recheck while the installed app remains open; avoid background polling.
  setInterval(() => {
    if (document.visibilityState === "visible" && navigator.onLine) {
      checkAppVersion(false);
      fetchLiveFxRates(false);
    }
  }, 6 * 60 * 60 * 1000);

  function parseNum(val, fallback = 0) {
    if (val === null || val === undefined) return fallback;
    let raw = String(val).trim().replace(/[\s\u00A0\u202F]/g, "");
    if (!raw) return fallback;
    // Accept 1,000.50 / 1.000,50 / 1 000,50 / 15,50.
    const comma = raw.lastIndexOf(","), dot = raw.lastIndexOf(".");
    if (comma >= 0 && dot >= 0) {
      if (comma > dot) raw = raw.replace(/\./g, "").replace(",", ".");
      else raw = raw.replace(/,/g, "");
    } else if (comma >= 0) {
      const parts = raw.split(",");
      raw = (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length > 0))
        ? parts.join("") : raw.replace(",", ".");
    } else if ((raw.match(/\./g) || []).length > 1) {
      const parts = raw.split(".");
      raw = parts.slice(0, -1).join("") + "." + parts.at(-1);
    }
    const num = Number(raw);
    return Number.isFinite(num) ? num : fallback;
  }
  function moneyToCents(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 100) : 0;
  }
  function centsToMoney(cents) { return (Math.trunc(Number(cents) || 0)) / 100; }
  function roundMoney(value) { return centsToMoney(moneyToCents(value)); }

