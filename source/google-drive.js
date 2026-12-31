// Optional Google Drive backup. No runtime dependency until the user connects.
// Client ID is public OAuth configuration, never a client secret.
const DRIVE_OAUTH_CLIENT_ID_DEFAULT = "1002453426441-e5qur5cq068pfm5rolb7186uqv5jjeep.apps.googleusercontent.com"; // Public OAuth client ID configured by the app owner.
const DRIVE_CLIENT_ID_KEY = "wc_google_drive_client_id_v1"; // Legacy key retained for compatibility; it is no longer read or written.
const DRIVE_FOLDER_NAME = "დრო=ფული სარეზერვო ასლები";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const DRIVE_BACKUP_LIMIT = 10;
let driveAccessToken = null;
let driveTokenClient = null;
let driveTokenExpiresAt = 0;
let driveGisPromise = null;

function getDriveClientId() {
  // Shared app configuration is authoritative. Never allow a per-device
  // localStorage value to override the owner's OAuth client ID.
  return DRIVE_OAUTH_CLIENT_ID_DEFAULT.trim();
}
function setDriveStatus(message, state = "info") {
  const el = document.getElementById("driveBackupStatus");
  if (!el) return;
  el.textContent = message;
  el.dataset.state = state;
}
function updateDriveButtons(connected) {
  const backup = document.getElementById("driveBackupBtn");
  const restore = document.getElementById("driveRestoreBtn");
  const disconnect = document.getElementById("driveDisconnectBtn");
  if (backup) backup.disabled = !connected;
  if (restore) restore.disabled = !connected;
  if (disconnect) disconnect.hidden = !connected;
}
function initializeDriveSettingsUI() {
  updateDriveButtons(!!driveAccessToken && driveTokenExpiresAt > Date.now());
  if (!getDriveClientId()) setDriveStatus(t("driveNotConnected"));
}
function loadGoogleIdentityServices() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (driveGisPromise) return driveGisPromise;
  driveGisPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => window.google?.accounts?.oauth2 ? resolve() : reject(new Error("Google Identity Services ვერ ჩაიტვირთა"));
    script.onerror = () => reject(new Error("Google ავტორიზაციის ბიბლიოთეკა ვერ ჩაიტვირთა. შეამოწმეთ ინტერნეტი."));
    document.head.appendChild(script);
  }).catch(err => { driveGisPromise = null; throw err; });
  return driveGisPromise;
}
async function requestGoogleDriveToken(promptMode = "consent") {
  const clientId = getDriveClientId();
  if (!clientId) throw new Error("აპის Google OAuth კონფიგურაცია არ არის დაყენებული.");
  if (driveAccessToken && driveTokenExpiresAt > Date.now() + 60000) return driveAccessToken;
  await loadGoogleIdentityServices();
  return new Promise((resolve, reject) => {
    try {
      // GIS token-client callbacks are fixed at creation time. Create a fresh
      // client per request so a later token refresh cannot call an old Promise.
      driveTokenClient = google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: DRIVE_SCOPE,
        callback: response => {
          if (response?.error || !response?.access_token) {
            driveAccessToken = null;
            driveTokenExpiresAt = 0;
            reject(new Error(response?.error_description || response?.error || "Google ავტორიზაცია ვერ შესრულდა."));
            return;
          }
          driveAccessToken = response.access_token;
          driveTokenExpiresAt = Date.now() + Math.max(60, Number(response.expires_in || 3600)) * 1000;
          updateDriveButtons(true);
          resolve(driveAccessToken);
        },
        error_callback: error => reject(new Error(error?.message || "Google ავტორიზაციის ფანჯარა ვერ გაიხსნა."))
      });
      driveTokenClient.requestAccessToken({ prompt: promptMode });
    } catch (err) { reject(err); }
  });
}
async function connectGoogleDrive() {
  const button = document.getElementById("driveConnectBtn");
  if (button) button.disabled = true;
  setDriveStatus("Google ანგარიშთან კავშირი…");
  try {
    await requestGoogleDriveToken("consent");
    setDriveStatus("Google Drive დაკავშირებულია. მონაცემები ინახება მხოლოდ თქვენს ანგარიშში.", "success");
  } catch (err) {
    setDriveStatus(err.message || "Drive-თან დაკავშირება ვერ მოხერხდა.", "error");
  } finally { if (button) button.disabled = false; }
}
async function driveApiFetch(url, options = {}) {
  const token = await requestGoogleDriveToken("");
  const response = await fetch(url, { ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` } });
  if (response.status === 401) {
    driveAccessToken = null;
    driveTokenExpiresAt = 0;
    throw new Error("Google ავტორიზაციას ვადა გაუვიდა. ხელახლა დააკავშირეთ ანგარიში.");
  }
  if (!response.ok) {
    let detail = "";
    try { detail = (await response.json())?.error?.message || ""; } catch (_) {}
    throw new Error(detail || `Google Drive შეცდომა (${response.status})`);
  }
  return response;
}
async function getDriveBackupFolder() {
  const q = `mimeType='application/vnd.google-apps.folder' and name='${DRIVE_FOLDER_NAME.replace(/'/g, "\\'")}' and trashed=false`;
  const url = "https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({ q, pageSize: "100", orderBy: "createdTime", fields: "files(id,name,mimeType)" });
  const response = await driveApiFetch(url);
  const data = await response.json();
  if (data.files?.length) return data.files[0].id;
  const created = await driveApiFetch("https://www.googleapis.com/drive/v3/files?fields=id,name", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: DRIVE_FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" })
  });
  return (await created.json()).id;
}
async function listDriveBackups(folderId) {
  const q = `'${folderId}' in parents and trashed=false and mimeType='application/json'`;
  const url = "https://www.googleapis.com/drive/v3/files?" + new URLSearchParams({ q, pageSize: "100", orderBy: "createdTime desc", fields: "files(id,name,createdTime,size,mimeType)" });
  const response = await driveApiFetch(url);
  const data = await response.json();
  return Array.isArray(data.files) ? data.files : [];
}
function getDriveBackupsToDelete(backups) {
  return (Array.isArray(backups) ? backups : []).slice(DRIVE_BACKUP_LIMIT);
}
function buildDriveBackupPayload() {
  return {
    version: "2.0.0",
    schemaVersion: DATA_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    settings, entries, dailyExpenses, monthExtras
  };
}
async function createGoogleDriveBackup() {
  const button = document.getElementById("driveBackupBtn");
  if (button) button.disabled = true;
  setDriveStatus("სარეზერვო ასლი მზადდება…");
  try {
    const payload = buildDriveBackupPayload();
    const json = JSON.stringify(payload, null, 2);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fileName = `time-money-backup-${stamp}.json`;
    const folderId = await getDriveBackupFolder();
    const boundary = "-------timeMoneyDriveBackupBoundary" + Math.random().toString(36).slice(2);
    const metadata = { name: fileName, mimeType: "application/json", parents: [folderId], description: `დრო=ფული backup ${payload.version}; ${payload.exportedAt}` };
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${json}\r\n--${boundary}--`;
    const uploaded = await driveApiFetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,createdTime,size", {
      method: "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body
    });
    const file = await uploaded.json();
    if (!file?.id) throw new Error("Drive-მა ატვირთული ფაილის ID არ დააბრუნა.");
    // Read the uploaded JSON back before pruning older versions.
    const verifyResponse = await driveApiFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`);
    const verifiedPayload = await verifyResponse.json();
    if (verifiedPayload?.exportedAt !== payload.exportedAt ||
        !verifiedPayload?.settings || !verifiedPayload?.entries ||
        !verifiedPayload?.monthExtras) {
      throw new Error("ატვირთული ასლის შემოწმება ვერ დადასტურდა. ძველი ასლები შენარჩუნებულია.");
    }
    const backups = await listDriveBackups(folderId);
    const excess = getDriveBackupsToDelete(backups);
    for (const old of excess) {
      await driveApiFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(old.id)}`, { method: "DELETE" });
    }
    try { localStorage.setItem("wc_last_full_backup_at", payload.exportedAt); } catch (_) {}
    if (typeof renderBackupReminder === "function") renderBackupReminder();
    setDriveStatus(`ასლი აიტვირთა და შემოწმდა: ${file.name}. Drive-ში დარჩა მაქსიმუმ ${DRIVE_BACKUP_LIMIT} ბოლო ასლი.`, "success");
  } catch (err) {
    setDriveStatus(err.message || "სარეზერვო ასლის ატვირთვა ვერ მოხერხდა.", "error");
  } finally { if (button) button.disabled = !(driveAccessToken && driveTokenExpiresAt > Date.now()); }
}
async function restoreLatestGoogleDriveBackup() {
  const button = document.getElementById("driveRestoreBtn");
  if (button) button.disabled = true;
  setDriveStatus("Drive-ში სარეზერვო ასლების ძებნა…");
  try {
    const folderId = await getDriveBackupFolder();
    const backups = await listDriveBackups(folderId);
    if (!backups.length) throw new Error("Google Drive-ის სარეზერვო საქაღალდეში ასლები ჯერ არ არის.");
    const latest = backups[0];
    const confirmText = `აღდგენა ჩაანაცვლებს ამ მოწყობილობის მიმდინარე მონაცემებს.\n\nფაილი: ${latest.name}\nშექმნილია: ${new Date(latest.createdTime).toLocaleString()}\n\nგაგრძელდეს?`;
    if (!confirm(confirmText)) return;
    const response = await driveApiFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(latest.id)}?alt=media`);
    const payload = await response.json();
    const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
    const file = new File([blob], latest.name || "time-money-drive-backup.json", { type: "application/json" });
    importFullBackupJSON({ target: { files: [file], value: "" }, fromDrive: true, skipConfirm: true });
    setDriveStatus(`მიმდინარეობს ასლის აღდგენა: ${latest.name}…`);
  } catch (err) {
    setDriveStatus(err.message || "Drive-იდან აღდგენა ვერ მოხერხდა.", "error");
  } finally { if (button) button.disabled = !(driveAccessToken && driveTokenExpiresAt > Date.now()); }
}
function disconnectGoogleDrive() {
  if (driveAccessToken && window.google?.accounts?.oauth2?.revoke) {
    try { google.accounts.oauth2.revoke(driveAccessToken, () => {}); } catch (_) {}
  }
  driveAccessToken = null;
  driveTokenExpiresAt = 0;
  driveTokenClient = null;
  updateDriveButtons(false);
  setDriveStatus("Drive-იდან გათიშულია. ადგილობრივი მონაცემები უცვლელია.", "success");
}
