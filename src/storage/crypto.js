// @ts-check
/**
 * Local security & cryptography:
 * - SHA-256 PIN hashing (with FNV fallback for non-secure HTTP contexts)
 * - PBKDF2-SHA256 (100k iterations) + AES-256-GCM encrypted backup vault (.paisaflow)
 */

import { migrateState } from './schema.js';

/**
 * Hash a 4-digit PIN locally using SHA-256.
 * @param {string} pin
 * @returns {Promise<string>}
 */
export async function hashPin(pin) {
  const clean = String(pin || '').trim();
  const payload = `paisaflow_pin_v1::${clean}`;
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && cryptoApi.subtle) {
    const buf = new TextEncoder().encode(payload);
    const digest = await cryptoApi.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return 'fnv_' + (h >>> 0).toString(16);
}

const FREE_PIN_TRIES = 5;

/**
 * How long the keypad stays locked after a number of wrong PINs in a row: nothing at first,
 * 30 seconds on the 5th, then double each time, up to 15 minutes.
 * @param {number} wrongTries
 * @returns {number} milliseconds
 */
export function pinWaitMs(wrongTries) {
  if (wrongTries < FREE_PIN_TRIES) return 0;
  return Math.min(30 * 2 ** (wrongTries - FREE_PIN_TRIES), 15 * 60) * 1000;
}

/**
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function bytesToB64(bytes) {
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

/**
 * @param {string} b64
 * @returns {Uint8Array}
 */
function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * @param {string} passphrase
 * @param {Uint8Array} saltBytes
 */
async function deriveAesKey(passphrase, saltBytes) {
  const subtle = globalThis.crypto.subtle;
  const keyMat = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations: 100000, hash: 'SHA-256' },
    keyMat,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypt application state with PBKDF2-SHA256 + AES-256-GCM into a JSON envelope.
 * @param {any} state
 * @param {string} passphrase
 * @returns {Promise<string>}
 */
export async function encryptStateToBlob(state, passphrase) {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) throw new Error('Web Crypto API unavailable');
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const plain = new TextEncoder().encode(JSON.stringify(state));
  const cipher = new Uint8Array(
    await cryptoApi.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)
  );
  return JSON.stringify(
    {
      format: 'paisaflow-encrypted-v1',
      kdf: 'PBKDF2-SHA256-100k',
      alg: 'AES-256-GCM',
      salt: bytesToB64(salt),
      iv: bytesToB64(iv),
      data: bytesToB64(cipher),
    },
    null,
    2
  );
}

/**
 * Decrypt and migrate an AES-256-GCM `.paisaflow` backup file.
 * @param {string} jsonText
 * @param {string} passphrase
 * @returns {Promise<any>}
 */
export async function decryptBlobToState(jsonText, passphrase) {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) throw new Error('Web Crypto API unavailable');
  const env = JSON.parse(jsonText);
  if (!env || env.format !== 'paisaflow-encrypted-v1' || !env.salt || !env.iv || !env.data) {
    throw new Error('Not a valid encrypted PaisaFlow backup file.');
  }
  const key = await deriveAesKey(passphrase, b64ToBytes(env.salt));
  const plainBuf = await cryptoApi.subtle.decrypt(
    { name: 'AES-GCM', iv: b64ToBytes(env.iv) },
    key,
    b64ToBytes(env.data)
  );
  const parsed = JSON.parse(new TextDecoder().decode(plainBuf));
  if (!parsed || !Array.isArray(parsed.wallets)) throw new Error('Corrupted backup payload.');
  return migrateState(parsed);
}
