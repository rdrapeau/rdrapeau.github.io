import { test, expect } from '@playwright/test';
import {
    generateKemKeypair,
    wrapSecretKeySlot,
    encryptVaultPayload
} from '../genealogy/pqc-crypto.mjs';

test.describe('Unlisted /genealogy/ Post-Quantum Vault', () => {
    test('main landing page contains zero links or references to /genealogy', async ({ page }) => {
        await page.goto('/');
        const html = await page.content();
        expect(html.toLowerCase()).not.toContain('genealogy');
        await expect(page.locator('a[href*="genealogy"]')).toHaveCount(0);
    });

    test('renders lock screen cleanly in light and dark mode with zero external requests', async ({ page }) => {
        const externalRequests = [];
        page.on('request', (req) => {
            const url = req.url();
            if (!url.startsWith('http://localhost:3000/') && !url.startsWith('blob:') && !url.startsWith('data:')) {
                externalRequests.push(url);
            }
        });

        await page.emulateMedia({ colorScheme: 'light' });
        await page.goto('/genealogy/');
        await expect(page).toHaveTitle('Drapeau & Jallits · Family Archive');
        await expect(page.locator('#unlock-heading')).toHaveText('Private Archive');

        for (const asset of [
            { path: '/genealogy/og-image.png', mime: 'image/png' },
            { path: '/genealogy/apple-touch-icon.png', mime: 'image/png' },
            { path: '/genealogy/favicon-32.png', mime: 'image/png' },
            { path: '/genealogy/favicon.svg', mime: 'image/svg+xml' }
        ]) {
            const resp = await page.request.get(asset.path);
            expect(resp.status()).toBe(200);
            expect(resp.headers()['content-type']).toContain(asset.mime);
        }
        await expect(page.locator('#passphrase-input')).toHaveAttribute('type', 'password');

        // Toggle passphrase visibility
        await page.click('#toggle-visibility-btn');
        await expect(page.locator('#passphrase-input')).toHaveAttribute('type', 'text');
        await page.click('#toggle-visibility-btn');
        await expect(page.locator('#passphrase-input')).toHaveAttribute('type', 'password');

        // Dark mode renders dark background
        await page.emulateMedia({ colorScheme: 'dark' });
        const darkBg = await page.evaluate(() => window.getComputedStyle(document.body).backgroundColor);
        expect(darkBg).toMatch(/rgb\((11|12|13|14|15|16|17)/);

        expect(externalRequests).toEqual([]);
    });

    test('blocks sandboxed iframe embedding via frameguard.js', async ({ page }) => {
        await page.goto('/genealogy/');
        await page.setContent('<iframe id="test-frame" sandbox="allow-scripts" src="/genealogy/"></iframe>');
        const frame = page.frameLocator('#test-frame');
        await frame.locator('body').waitFor({ state: 'attached' });

        const concealed = await frame.locator('html').evaluate((el) => el.style.display === 'none');
        expect(concealed).toBe(true);
    });

    test('rejects an invalid passphrase and persists non-extractable CryptoKey in IndexedDB across tabs', async ({ context, page }) => {
        const testPass = 'synthetic-browser-e2e-passphrase-2026';
        const { publicKey, secretKey } = generateKemKeypair();
        const slot = await wrapSecretKeySlot(publicKey, secretKey, testPass, 'primary', {
            memorySize: 1024,
            iterations: 1,
            parallelism: 1
        });
        secretKey.fill(0);

        const syntheticPayload = {
            title: 'Synthetic Mounted Register',
            css: '.synthetic-banner { color: rgb(20, 57, 47); }',
            bodyHtml: [
                '<header class="site-header"><div class="header-actions"></div></header>',
                '<main id="main-content"><h1 class="synthetic-banner">Unlocked Register</h1><div id="mounted-flag">pending</div></main>'
            ].join(''),
            js: 'document.getElementById("mounted-flag").textContent = "js-executed";'
        };

        const vaultBytes = Buffer.from(await encryptVaultPayload(publicKey, [slot], syntheticPayload));

        await context.route('**/genealogy/vault.bin', async (route) => {
            await route.fulfill({
                status: 200,
                contentType: 'application/octet-stream',
                body: vaultBytes
            });
        });

        const consoleErrors = [];
        page.on('console', (msg) => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('pageerror', (err) => consoleErrors.push(err.message));

        await page.goto('/genealogy/');
        await expect(page.locator('#remember-device-checkbox')).toBeVisible();

        // Wrong passphrase must fail cleanly without unlocking
        await page.fill('#passphrase-input', 'definitely-wrong-passphrase');
        await page.click('#unlock-btn');
        await expect(page.locator('#unlock-status')).toHaveAttribute('data-state', 'error');
        await expect(page.locator('#unlock-form')).toBeVisible();

        // Correct passphrase with "Remember this browser for 30 days" checked
        await page.check('#remember-device-checkbox');
        await page.fill('#passphrase-input', testPass);
        await page.click('#unlock-btn');

        await expect(page.locator('#mounted-flag')).toHaveText('js-executed');
        await expect(page).toHaveTitle('Synthetic Mounted Register');
        await expect(page.locator('#vault-lock-btn')).toBeVisible();

        // Verify zero cookies, zero localStorage vault keys, and non-extractable CryptoKey in IndexedDB
        const storageAudit = await page.evaluate(async () => {
            const cookie = document.cookie;
            const localKeys = Object.keys(localStorage).filter((k) => k.includes('vault') || k.includes('pqc'));
            const db = await new Promise((resolve, reject) => {
                const req = indexedDB.open('pqc-vault-auth', 1);
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            });
            const record = await new Promise((resolve, reject) => {
                const tx = db.transaction('sessions', 'readonly');
                const getReq = tx.objectStore('sessions').get('active');
                getReq.onsuccess = () => resolve(getReq.result);
                getReq.onerror = () => reject(getReq.error);
            });
            db.close();
            return {
                cookie,
                localKeys,
                hasCryptoKey: Boolean(record?.cryptoKey),
                extractable: record?.cryptoKey?.extractable,
                expiresAt: record?.expiresAt,
            };
        });

        expect(storageAudit.cookie).toBe('');
        expect(storageAudit.localKeys).toEqual([]);
        expect(storageAudit.hasCryptoKey).toBe(true);
        expect(storageAudit.extractable).toBe(false);
        expect(storageAudit.expiresAt).toBeGreaterThan(Date.now());

        // Opening a brand-new tab in the same browser context must auto-unlock without a passphrase
        const page2 = await context.newPage();
        await page2.goto('/genealogy/');
        await expect(page2.locator('#mounted-flag')).toHaveText('js-executed');
        await page2.close();

        // Clicking Lock wipes IndexedDB and restores lock screen
        await page.click('#vault-lock-btn');
        await expect(page.locator('#unlock-form')).toBeVisible();
        await expect(page).toHaveTitle('Drapeau & Jallits · Family Archive');

        expect(consoleErrors).toEqual([]);
    });
});
