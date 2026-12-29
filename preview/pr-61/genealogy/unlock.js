import {
  decryptVaultPayload,
  decryptVaultWithCryptoKey,
  parseVaultHeader,
} from "./pqc-crypto.mjs";

const IDB_NAME = "pqc-vault-auth";
const IDB_STORE = "sessions";
const IDB_KEY = "active";
const REMEMBER_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const form = document.getElementById("unlock-form");
const passphraseInput = document.getElementById("passphrase-input");
const toggleBtn = document.getElementById("toggle-visibility-btn");
const rememberCheckbox = document.getElementById("remember-device-checkbox");
const unlockBtn = document.getElementById("unlock-btn");
const statusEl = document.getElementById("unlock-status");

let cachedVaultBytes = null;
let cachedDigest = null;
let isBusy = false;

function openAuthDb() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

async function loadRememberedKey(expectedDigest) {
  let db;
  try {
    db = await openAuthDb();
    const record = await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const getReq = tx.objectStore(IDB_STORE).get(IDB_KEY);
      getReq.onsuccess = () => resolve(getReq.result || null);
      getReq.onerror = () => reject(getReq.error);
    });
    if (
      !record ||
      !record.cryptoKey ||
      record.vaultDigest !== expectedDigest ||
      typeof record.expiresAt !== "number" ||
      Date.now() > record.expiresAt
    ) {
      if (record) await clearRememberedKey();
      return null;
    }
    return record.cryptoKey;
  } catch (_) {
    return null;
  } finally {
    if (db) db.close();
  }
}

async function saveRememberedKey(cryptoKey, vaultDigest) {
  let db;
  try {
    db = await openAuthDb();
    const now = Date.now();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(
        {
          cryptoKey,
          vaultDigest,
          createdAt: now,
          expiresAt: now + REMEMBER_TTL_MS,
        },
        IDB_KEY
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (_) {
    // Private browsing or storage quota error should not block unlock.
  } finally {
    if (db) db.close();
  }
}

async function clearRememberedKey() {
  let db;
  try {
    db = await openAuthDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (_) {
  } finally {
    if (db) db.close();
  }
}

function setStatus(message, isError = false) {
  if (!statusEl) return;
  statusEl.textContent = message;
  if (isError) {
    statusEl.dataset.state = "error";
  } else {
    delete statusEl.dataset.state;
  }
}

function setBusy(busy, message = "") {
  isBusy = busy;
  if (unlockBtn) unlockBtn.disabled = busy;
  if (passphraseInput) passphraseInput.readOnly = busy;
  if (toggleBtn) toggleBtn.disabled = busy;
  if (message) setStatus(message, false);
}

async function computeSha256Hex(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function loadVault() {
  if (cachedVaultBytes && cachedDigest) {
    return { vaultBytes: cachedVaultBytes, vaultDigest: cachedDigest };
  }
  const resp = await fetch("./vault.bin", { cache: "no-store" });
  if (!resp.ok) {
    throw new Error(`Unable to load encrypted vault (HTTP ${resp.status}).`);
  }
  const bytes = new Uint8Array(await resp.arrayBuffer());
  parseVaultHeader(bytes);
  const digest = await computeSha256Hex(bytes);
  cachedVaultBytes = bytes;
  cachedDigest = digest;
  return { vaultBytes: bytes, vaultDigest: digest };
}

function mountArchive(payload, vaultDigest) {
  const unlockLink = document.getElementById("unlock-stylesheet");
  if (unlockLink) {
    unlockLink.disabled = true;
    unlockLink.remove();
  }

  const prevStyle = document.getElementById("vault-app-style");
  if (prevStyle) prevStyle.remove();

  const styleEl = document.createElement("style");
  styleEl.id = "vault-app-style";
  styleEl.textContent = payload.css || "";
  document.head.appendChild(styleEl);

  document.title = payload.title || "Drapeau & Jallits · Family Archive";
  document.body.innerHTML = payload.bodyHtml || "";

  const headerActions = document.querySelector(".header-actions");
  if (headerActions) {
    const lockBtn = document.createElement("button");
    lockBtn.type = "button";
    lockBtn.id = "vault-lock-btn";
    lockBtn.className = "header-tool-btn";
    lockBtn.setAttribute("aria-label", "Lock archive and forget this browser");
    lockBtn.textContent = "Lock";
    lockBtn.addEventListener("click", async () => {
      await clearRememberedKey();
      window.location.reload();
    });
    headerActions.appendChild(lockBtn);
  }

  if (payload.js) {
    const blob = new Blob([payload.js], { type: "text/javascript" });
    const blobUrl = URL.createObjectURL(blob);
    const scriptEl = document.createElement("script");
    scriptEl.src = blobUrl;
    scriptEl.onload = () => URL.revokeObjectURL(blobUrl);
    scriptEl.onerror = () => URL.revokeObjectURL(blobUrl);
    document.body.appendChild(scriptEl);
  }
}

if (toggleBtn && passphraseInput) {
  toggleBtn.addEventListener("click", () => {
    const revealing = passphraseInput.type === "password";
    passphraseInput.type = revealing ? "text" : "password";
    toggleBtn.setAttribute("aria-pressed", String(revealing));
    toggleBtn.setAttribute("aria-label", revealing ? "Hide passphrase" : "Show passphrase");
    toggleBtn.textContent = revealing ? "Hide" : "Show";
  });
}

if (passphraseInput) {
  passphraseInput.addEventListener("input", () => {
    passphraseInput.removeAttribute("aria-invalid");
    if (statusEl?.dataset.state === "error") {
      setStatus("", false);
    }
  });
}

if (form) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isBusy) return;

    const passphrase = passphraseInput ? passphraseInput.value : "";
    if (!passphrase) {
      if (passphraseInput) {
        passphraseInput.setAttribute("aria-invalid", "true");
        passphraseInput.focus();
      }
      setStatus("Enter a passphrase to unlock this archive.", true);
      return;
    }

    setBusy(true, "Deriving key and verifying archive…");
    await new Promise((resolve) => setTimeout(resolve, 20));

    try {
      const { vaultBytes } = await loadVault();
      const rememberDevice = Boolean(rememberCheckbox?.checked);
      const { payload, payloadCryptoKey, vaultDigest } = await decryptVaultPayload(
        vaultBytes,
        passphrase
      );

      if (passphraseInput) {
        passphraseInput.value = "";
      }

      if (rememberDevice && payloadCryptoKey) {
        await saveRememberedKey(payloadCryptoKey, vaultDigest);
      }

      mountArchive(payload, vaultDigest);
    } catch (err) {
      setBusy(false);
      if (passphraseInput) {
        passphraseInput.setAttribute("aria-invalid", "true");
        passphraseInput.focus();
      }
      const isFetchErr = err instanceof Error && err.message.startsWith("Unable to load");
      setStatus(
        isFetchErr ? err.message : "Passphrase could not unlock this archive.",
        true
      );
    }
  });
}

(async function init() {
  try {
    const { vaultBytes, vaultDigest } = await loadVault();
    const rememberedKey = await loadRememberedKey(vaultDigest);

    if (rememberedKey) {
      setBusy(true, "Restoring remembered browser session…");
      try {
        const { payload } = await decryptVaultWithCryptoKey(vaultBytes, rememberedKey);
        mountArchive(payload, vaultDigest);
        return;
      } catch (_) {
        await clearRememberedKey();
        setBusy(false);
        setStatus("", false);
      }
    }
  } catch (err) {
    setStatus(
      err instanceof Error ? err.message : "Encrypted vault could not be loaded.",
      true
    );
  }
})();
