from pathlib import Path

ROOT = Path(__file__).resolve().parent
TEMPLATE = ROOT / "index.template.html"
SOURCE = ROOT / "source"
OUTPUT = ROOT / "index.html"

html = TEMPLATE.read_text(encoding="utf-8")
css = (SOURCE / "styles.css").read_text(encoding="utf-8").strip("\n")
bootstrap = (SOURCE / "app-bootstrap.js").read_text(encoding="utf-8")
i18n = (SOURCE / "i18n.js").read_text(encoding="utf-8")
drive = (SOURCE / "google-drive.js").read_text(encoding="utf-8")
app = (SOURCE / "app.js").read_text(encoding="utf-8")
calculations = (SOURCE / "calculations.js").read_text(encoding="utf-8")

if calculations.count("// MONTH CALCULATIONS") != 1:
    raise SystemExit("Calculation source sections are missing or duplicated")
day_calculations, month_calculations = calculations.split("// MONTH CALCULATIONS", 1)
app = app.replace("/*__DAY_CALCULATIONS__*/", day_calculations.strip("\n"), 1)
app = app.replace("/*__MONTH_CALCULATIONS__*/", month_calculations.strip("\n"), 1)
if "/*__DAY_CALCULATIONS__*/" in app or "/*__MONTH_CALCULATIONS__*/" in app:
    raise SystemExit("Calculation placeholders were not fully replaced")
if html.count("/*__APP_CSS__*/") != 1 or html.count("/*__APP_JS__*/") != 1:
    raise SystemExit("HTML template placeholders are missing or duplicated")

html = html.replace("/*__APP_CSS__*/", css, 1)
html = html.replace("/*__APP_JS__*/", bootstrap + i18n + drive + app, 1)
OUTPUT.write_text(html, encoding="utf-8")
print(f"Built {OUTPUT.name} ({OUTPUT.stat().st_size:,} bytes)")
