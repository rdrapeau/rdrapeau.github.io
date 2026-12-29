import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getAllAttributes, ROOT_DIR, UNLISTED_ROUTES } from './helpers.mjs';
import {
    generateKemKeypair,
    wrapSecretKeySlot,
    encryptVaultPayload,
    decryptVaultPayload,
    decryptVaultWithCryptoKey,
    parseVaultHeader
} from '../genealogy/pqc-crypto.mjs';

const VAULT_DIR = path.join(ROOT_DIR, 'genealogy');

const FORBIDDEN_PLAINTEXT_TERMS = [
    'Haleo',
    'Clissold',
    'Balmoral',
    'Mischendorf',
    'Dikopp',
    'Dickof',
    'Zeigler',
    'Brickman',
    'Shackleton',
    'Dinwoodey',
    'Serge',
    'Dorothy',
    'Michelle',
    'Rachel',
    'Dylan',
    'P-RYAN-DRAPEAU',
    'TREE_DATA'
];

describe('Unlisted Post-Quantum Genealogy Vault (/genealogy/)', () => {
    it('classifies genealogy as an unlisted route omitted from public landing files', () => {
        assert.ok(UNLISTED_ROUTES.has('genealogy'), 'UNLISTED_ROUTES must include genealogy');

        const publicFiles = [
            'index.html',
            '404.html',
            'llms.txt',
            'llms-full.txt',
            'manifest.webmanifest'
        ];

        for (const relPath of publicFiles) {
            const fullPath = path.join(ROOT_DIR, relPath);
            assert.ok(fs.existsSync(fullPath), `${relPath} must exist`);
            const content = fs.readFileSync(fullPath, 'utf8');
            assert.doesNotMatch(
                content,
                /genealogy/i,
                `${relPath} must contain zero references to the unlisted /genealogy route`
            );
        }
    });

    it('contains all 10 required static vault and brand files in genealogy/', () => {
        const expectedFiles = [
            'index.html',
            'frameguard.js',
            'unlock.css',
            'pqc-crypto.mjs',
            'unlock.js',
            'vault.bin',
            'og-image.png',
            'apple-touch-icon.png',
            'favicon.svg',
            'favicon-32.png'
        ];

        for (const name of expectedFiles) {
            const filePath = path.join(VAULT_DIR, name);
            assert.ok(fs.existsSync(filePath), `Expected genealogy/${name} to exist`);
            assert.ok(fs.statSync(filePath).size > 0, `genealogy/${name} must be non-empty`);
        }
    });

    it('enforces strict CSP, noindex, favicons, OpenGraph rich preview, relative paths, and zero inline scripts in genealogy/index.html', () => {
        const html = fs.readFileSync(path.join(VAULT_DIR, 'index.html'), 'utf8');

        assert.match(html, /<title>Drapeau &amp; Jallits · Family Archive<\/title>/);
        assert.match(html, /<meta\s+name=["']robots["']\s+content=["']noindex,\s*nofollow,\s*noarchive,\s*nosnippet["']/i);
        assert.match(html, /<meta\s+name=["']referrer["']\s+content=["']no-referrer["']/i);
        assert.match(html, /<meta\s+http-equiv=["']Permissions-Policy["'][^>]*camera=\(\)/i);
        assert.match(html, /<link\s+rel=["']icon["']\s+type=["']image\/svg\+xml["']\s+href=["']\.\/favicon\.svg["']/i);
        assert.match(html, /<link\s+rel=["']icon["']\s+type=["']image\/png["']\s+sizes=["']32x32["']\s+href=["']\.\/favicon-32\.png["']/i);
        assert.match(html, /<link\s+rel=["']apple-touch-icon["']\s+sizes=["']180x180["']\s+href=["']\.\/apple-touch-icon\.png["']/i);
        assert.match(html, /<meta\s+property=["']og:image["']\s+content=["']https:\/\/drapeau\.dev\/genealogy\/og-image\.png["']/i);
        assert.match(html, /<meta\s+property=["']og:image:width["']\s+content=["']1200["']/i);
        assert.match(html, /<meta\s+property=["']og:image:height["']\s+content=["']630["']/i);
        assert.match(html, /<meta\s+name=["']twitter:card["']\s+content=["']summary_large_image["']/i);

        const ogBuf = fs.readFileSync(path.join(VAULT_DIR, 'og-image.png'));
        assert.equal(ogBuf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
        assert.equal(ogBuf.readUInt32BE(16), 1200);
        assert.equal(ogBuf.readUInt32BE(20), 630);
        assert.ok(ogBuf.byteLength < 1500000, 'og-image.png should stay under 1.5 MB for fast iMessage unfurling');

        const touchBuf = fs.readFileSync(path.join(VAULT_DIR, 'apple-touch-icon.png'));
        assert.equal(touchBuf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
        assert.equal(touchBuf.readUInt32BE(16), 180);
        assert.equal(touchBuf.readUInt32BE(20), 180);

        const cspMatch = /<meta\s+http-equiv=["']Content-Security-Policy["']\s+content="([^"]+)"/i.exec(html);
        assert.ok(cspMatch, 'genealogy/index.html must define Content-Security-Policy');
        const csp = cspMatch[1];
        assert.match(csp, /default-src\s+'self'/);
        assert.match(csp, /script-src\s+'self'\s+blob:\s+'wasm-unsafe-eval'/);
        assert.doesNotMatch(csp, /'unsafe-eval'/);
        assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/);
        assert.match(csp, /connect-src\s+'self'/);
        assert.match(csp, /object-src\s+'none'/);

        // No inline <script> blocks
        const scriptTags = html.match(/<script\b[^>]*>([\s\S]*?)<\/script>/gi) || [];
        assert.ok(scriptTags.length >= 2, 'Expected external frameguard and unlock module scripts');
        for (const tag of scriptTags) {
            assert.match(tag, /\bsrc=["']\.\/[^"']+["']/i, `Script tag must load external relative ./ file: ${tag}`);
            const inner = tag.replace(/^<script\b[^>]*>/i, '').replace(/<\/script>$/i, '').trim();
            assert.equal(inner, '', `Inline script content is forbidden: ${tag}`);
        }

        // All local src/href attributes must use relative ./ paths
        for (const { value } of [...getAllAttributes(html, 'src'), ...getAllAttributes(html, 'href')]) {
            if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:') || value.startsWith('#')) {
                continue;
            }
            assert.ok(value.startsWith('./'), `genealogy/index.html asset must use relative ./ path: ${value}`);
        }
    });

    it('leaks zero sensitive family names, places, or identifiers anywhere in genealogy/', () => {
        const files = fs.readdirSync(VAULT_DIR).filter((f) => !f.endsWith('.png'));
        for (const file of files) {
            const buf = fs.readFileSync(path.join(VAULT_DIR, file));
            const text = buf.toString('utf8');
            const latin1 = buf.toString('latin1');
            for (const term of FORBIDDEN_PLAINTEXT_TERMS) {
                const re = new RegExp(term, 'i');
                assert.doesNotMatch(text, re, `Plaintext term "${term}" leaked in genealogy/${file}`);
                assert.doesNotMatch(latin1, re, `Plaintext term "${term}" leaked (latin1) in genealogy/${file}`);
            }
        }
    });

    it('ships a valid PQCVLT01 ML-KEM-1024 + Argon2id + AES-256-GCM vault.bin that rejects wrong passphrases', async () => {
        const vaultBytes = new Uint8Array(fs.readFileSync(path.join(VAULT_DIR, 'vault.bin')));
        const { magic, header } = parseVaultHeader(vaultBytes);

        assert.equal(magic, 'PQCVLT01');
        assert.equal(header.v, 1);
        assert.equal(header.kem, 'ML-KEM-1024');
        assert.equal(header.kdf, 'Argon2id');
        assert.equal(header.aead, 'AES-256-GCM');
        assert.equal(Buffer.from(header.pkB64, 'base64').length, 1568);
        assert.equal(Buffer.from(header.kemCtB64, 'base64').length, 1568);
        assert.ok(Array.isArray(header.keyslots) && header.keyslots.length >= 1);
        assert.ok(header.keyslots[0].kdf.memorySize >= 131072, 'Argon2id memorySize must be >= 128 MiB');
        assert.ok(header.keyslots[0].kdf.iterations >= 4, 'Argon2id iterations must be >= 4');

        await assert.rejects(
            () => decryptVaultPayload(vaultBytes, 'wrong-passphrase-for-ci-check'),
            /invalid passphrase|corrupted|decryption/i
        );
    });

    it('performs full ML-KEM-1024 + Argon2id + AES-256-GCM roundtrip and rejects tampered headers', async () => {
        const pass = 'synthetic-ci-test-passphrase-99';
        const { publicKey, secretKey } = generateKemKeypair();
        const slot = await wrapSecretKeySlot(publicKey, secretKey, pass, 'primary', {
            memorySize: 1024,
            iterations: 1,
            parallelism: 1
        });
        secretKey.fill(0);

        const samplePayload = {
            title: 'Synthetic Test Register',
            css: 'body { color: #14392f; }',
            bodyHtml: '<main id="test-root">Unlocked</main>',
            js: 'window.__VAULT_OK = true;'
        };

        const encrypted = await encryptVaultPayload(publicKey, [slot], samplePayload);
        const decrypted = await decryptVaultPayload(encrypted, pass);

        assert.deepEqual(decrypted.payload, samplePayload);
        assert.ok(decrypted.payloadCryptoKey, 'Expected non-extractable CryptoKey');
        assert.equal(decrypted.payloadCryptoKey.extractable, false, 'CryptoKey must be non-extractable');
        assert.deepEqual(decrypted.payloadCryptoKey.usages, ['decrypt']);

        await assert.rejects(
            () => globalThis.crypto.subtle.exportKey('raw', decrypted.payloadCryptoKey),
            /extractable|InvalidAccessError/i
        );

        const persistedDecrypted = await decryptVaultWithCryptoKey(encrypted, decrypted.payloadCryptoKey);
        assert.deepEqual(persistedDecrypted.payload, samplePayload);

        // Tamper 1 byte inside the JSON header (AAD check must fail)
        const tampered = new Uint8Array(encrypted);
        tampered[20] ^= 0xff;
        await assert.rejects(() => decryptVaultPayload(tampered, pass));
    });
});
