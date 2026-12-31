// Static and pure-function checks for the optional Drive backup module.
const fs = require("fs");
const vm = require("vm");
const source = fs.readFileSync(__dirname + "/source/google-drive.js", "utf8");
const testSource = source + `
;globalThis.__driveTests = {
  retention: getDriveBackupsToDelete,
  scope: DRIVE_SCOPE,
  limit: DRIVE_BACKUP_LIMIT,
  clientIdKey: DRIVE_CLIENT_ID_KEY
};`;
const sandbox = { localStorage: { getItem(){ return null; } }, Date, URLSearchParams, console };
vm.createContext(sandbox);
vm.runInContext(testSource, sandbox);
const { retention, scope, limit, clientIdKey } = sandbox.__driveTests;
const sample = Array.from({length: 14}, (_, i) => ({id: String(i)}));
const remove = retention(sample);
if (limit !== 10 || remove.length !== 4 || remove[0].id !== "10" || remove[3].id !== "13") throw new Error("Drive backup retention test failed");
if (retention([]).length !== 0 || retention(sample.slice(0, 10)).length !== 0) throw new Error("Drive backup retention boundary test failed");
if (scope !== "https://www.googleapis.com/auth/drive.file") throw new Error("Drive scope is not least-privilege drive.file");
if (clientIdKey !== "wc_google_drive_client_id_v1") throw new Error("Drive client ID local key changed unexpectedly");
if (!source.includes("driveTokenClient = google.accounts.oauth2.initTokenClient({")) throw new Error("Drive token client is not initialized per request");
if (!source.includes("skipConfirm: true")) throw new Error("Drive restore confirmation handoff is missing");
console.log("GOOGLE DRIVE RETENTION / SCOPE / AUTH REFRESH / RESTORE TESTS: 6/6 PASS");
