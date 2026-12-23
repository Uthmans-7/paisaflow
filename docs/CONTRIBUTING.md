# Contributing & Coding Standards

PaisaFlow follows strict engineering standards (the JavaScript equivalent of Python's PEP 8 + type hints + `pytest`) while keeping the runtime 100% zero-dependency and build-free.

---

## 1. Local Setup

No `npm install` is needed to run the app or unit tests — only **Node.js 22+** (and optionally global `eslint` & `prettier` for linting/formatting):

```bash
# Serve locally (required for native ES Modules & Service Worker)
python3 -m http.server 8080
```

---

## 2. Quality Commands

```bash
npm test          # Run all unit & integrity tests via Node's built-in test runner
npm run lint      # Run strict ESLint flat config (eslint.config.mjs)
npm run format    # Format src/, tests/, and sw.js with Prettier (.prettierrc)
npm run format:check  # Verify formatting matches Prettier rules
npm run check     # Run lint + unit tests together
```

---

## 3. Style & Architecture Rules

1. **Formatting (`.editorconfig` + `.prettierrc`):**
   - 2-space indentation, LF line endings, single quotes, semicolons, 100-char line width, ES5 trailing commas.
2. **Linting (`eslint.config.mjs`):**
   - `no-undef`, `no-unused-vars`, `no-var`, `prefer-const`, `eqeqeq`, `no-implicit-globals`, `no-duplicate-imports`.
3. **Type Safety (`jsconfig.json` + JSDoc):**
   - Add `// @ts-check` at the top of every module under `src/` and document public function parameters/returns with JSDoc `@param` / `@returns`.
4. **Strict Layer Boundaries:**
   - **Never import `src/ui/` or `src/state/` from `src/domain/`.** Keep all business logic pure and unit-testable in Node.
   - Always escape dynamic strings with `escapeHTML()` from `src/ui/dom.js`.
   - Whenever you add a new `.js` file under `src/` or `.css` file under `styles/`, add it to `CORE_ASSETS` in `sw.js` and bump `CACHE_NAME`.
   - Whenever you add a numeric `<input type="number">` in `index.html`, include `inputmode="decimal"` (or `"numeric"` for integers).

---

## 4. Automated CI Checks (`.github/workflows/ci.yml`)

Every push and pull request to `main` automatically runs:
- Full `npm test` suite (domain math, parsers, schema migrations, AES-256-GCM crypto).
- **DOM ID Integrity Check:** Verifies every `getElementById()` call in `src/` exists in `index.html`.
- **Service Worker Coverage Check:** Verifies every asset in `sw.js` exists on disk AND every `src/**/*.js` module is cached.
- **Mobile Keyboard Audit:** Verifies every numeric input in `index.html` sets `inputmode`.
- Syntax check on `sw.js` and JSON validation on `manifest.json`.
