# Security & Privacy Model

PaisaFlow is built **privacy-first and offline-first** — your financial records never leave your device unless you explicitly download a backup file.

---

## 1. Zero-Server Architecture
- **No backend server, no telemetry, no analytics trackers, no ads.**
- All transactions, balances, SMS parses, CSV imports, and receipt compressions execute 100% inside your local browser engine.
- Because no bank login credentials or open-banking tokens are ever requested, there is zero risk of third-party credential compromise.

---

## 2. Local 4-Digit PIN Lock (`src/storage/crypto.js`)
- Optional 4-digit PIN lock screen (`#pin-lock-overlay`) with both touch keypad and physical keyboard support.
- The PIN is **never stored in plaintext** — it is hashed locally with a domain-separated prefix (`paisaflow_pin_v1::`) using **Web Crypto `SHA-256`** and stored as `state.pinHash`.
- Unlock state is stored only in `sessionStorage` (`paisaflow_pin_unlocked`), so closing the app/tab automatically re-locks PaisaFlow on the next session.
- The 5th wrong PIN in a row locks the keypad for 30 seconds, and each one after that doubles the wait, up to 15 minutes. The count (`paisaflow_pin_tries` in `localStorage`) survives closing the app.
- Everything behind the lock screen is `inert`, so the keyboard and screen readers can't reach it.
- **Note on threat model:** Local PIN lock protects against casual shoulder-surfing or someone picking up your unlocked phone/laptop; because data resides in browser `localStorage`, anyone with DevTools access to the device can inspect storage unless you also use encrypted backups and device-level OS lock.

---

## 3. AES-256 Password-Encrypted Backups (`.paisaflow`)
- Inside **Backup / PIN**, you can export a password-locked `.paisaflow` file safe to store in Google Drive, iCloud, email, or WhatsApp Saved Messages.
- **Cryptography details (`src/storage/crypto.js`):**
  - **Key Derivation:** `PBKDF2` with `SHA-256`, **100,000 iterations**, and a fresh cryptographically random **16-byte salt** per export.
  - **Authenticated Encryption:** `AES-256-GCM` with a fresh cryptographically random **12-byte IV** per export.
  - **Tamper Detection:** Any wrong passphrase or modified ciphertext fails GCM authentication tag verification and is rejected cleanly on restore.
- **Important:** Passphrases are never stored or recoverable. Choose a memorable passphrase and keep it safe.

---

## 4. Privacy Blur Mode
- Press **`P`** on desktop or tap **`👁 Blur`** in the top bar to instantly blur all monetary amounts (`filter: blur(7px)`) while checking balances in public.
- Amounts inside sentences go through `moneyText()`, amounts in charts are hidden, and `privateTooltip()` leaves them out of tooltips.
- Clean Print / PDF export automatically disables blur during printing so statements remain readable.

---

## 5. XSS Prevention
- All user-supplied strings (`note`, `category`, `wallet.name`, `person`, `tags`, CSV cells, SMS merchants) are HTML-escaped via `escapeHTML()` in `src/ui/dom.js` before DOM template insertion.
- `migrateState()` turns text in number fields of a restored backup into numbers.
- A `Content-Security-Policy` in `index.html` lets only the app's own files run as code, and lets the page load nothing from other sites except its fonts. A new external service has to be added there.

---

## 6. Backup Hygiene
- PaisaFlow tracks `lastBackupAt` and `unsavedChanges` and shows a non-intrusive **Backup Safety Nudge** banner if you haven't backed up in 7+ days or after 15+ local edits.
- **Note on receipt photos:** Receipt images live in browser `IndexedDB` (`paisaflow_receipts_v1`) to keep JSON backups small and fast; clearing browser site data deletes local receipts, so keep critical tax/warranty invoices backed up separately if needed.
