import {
  decryptVaultPayload,
  decryptVaultWithSessionKey,
  parseVaultHeader,
} from "./pqc-crypto.mjs";

const SESSION_PREFIX = "pqc-vault-sk:";

const form = document.getElementById("unlock-form");
const passphraseInput = document.getElementById("passphrase-input");
const toggleBtn = document.getElementById("toggle-visibility-btn");
const rememberCheckbox = document.getElementById("remember-tab-checkbox");
const unlockBtn = document.getElementById("unlock-btn");
const statusEl = document.getElementById("unlock-status");

let cachedVaultBytes = null;
let cachedDigest = null;
let isBusy = false;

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

  document.title = payload.title || "Private Archive";
  document.body.innerHTML = payload.bodyHtml || "";

  const headerActions = document.querySelector(".header-actions");
  if (headerActions) {
    const lockBtn = document.createElement("button");
    lockBtn.type = "button";
    lockBtn.id = "vault-lock-btn";
    lockBtn.className = "header-tool-btn";
    lockBtn.setAttribute("aria-label", "Lock archive and clear tab session");
    lockBtn.textContent = "Lock";
    lockBtn.addEventListener("click", () => {
      try {
        sessionStorage.removeItem(SESSION_PREFIX + vaultDigest);
      } catch (_) {}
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
      const exportSessionKey = Boolean(rememberCheckbox?.checked);
      const { payload, sessionKeyB64, vaultDigest } = await decryptVaultPayload(
        vaultBytes,
        passphrase,
        { exportSessionKey }
      );

      if (passphraseInput) {
        passphraseInput.value = "";
      }

      if (exportSessionKey && sessionKeyB64) {
        try {
          sessionStorage.setItem(SESSION_PREFIX + vaultDigest, sessionKeyB64);
        } catch (_) {}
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
    let storedKey = null;
    try {
      storedKey = sessionStorage.getItem(SESSION_PREFIX + vaultDigest);
    } catch (_) {}

    if (storedKey) {
      setBusy(true, "Restoring unlocked tab session…");
      try {
        const { payload } = await decryptVaultWithSessionKey(vaultBytes, storedKey);
        mountArchive(payload, vaultDigest);
        return;
      } catch (_) {
        try {
          sessionStorage.removeItem(SESSION_PREFIX + vaultDigest);
        } catch (_) {}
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
