# დრო=ფული v2.0.0 source layout

The shipped app remains a single self-contained `index.html` so the PWA works offline without additional runtime requests.

Development source is separated into:
- `source/styles.css` — application styles
- `source/app-bootstrap.js` — early PWA bootstrap
- `source/i18n.js` — five-language translations
- `source/calculations.js` — day, entry and monthly financial calculations
- `source/app.js` — remaining application logic, with calculation insertion points
- `index.template.html` — HTML shell with build placeholders

Run `python build.py` from this folder to rebuild `index.html`. The build uses only Python's standard library.
