// Chromium + vrai bundle JellyH + fixture : une seule connexion sur deux lancements.
// cargo build --example persistence_probe; node tests/restart-session.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs/promises');
const path = require('node:path');
const readline = require('node:readline');
const os = require('node:os');

async function start(command, args, env = process.env) {
    const child = spawn(command, args, { env, stdio: ['pipe', 'pipe', 'inherit'] });
    const exited = once(child, 'close');
    const out = readline.createInterface({ input: child.stdout });
    let url;
    try {
        url = await Promise.race([
            once(out, 'line').then(([line]) => new URL(line)),
            exited.then(([code]) => { throw new Error(`${command} a quitté avant d’annoncer son URL (${code})`); }),
        ]);
    } catch (error) {
        child.kill();
        throw error;
    } finally { out.close(); }
    return { url, async stop(graceful = false) {
        if (graceful) child.stdin.end('\n');
        else child.kill();
        await exited;
    } };
}

(async () => {
    const root = path.resolve(__dirname, '..');
    const binary = path.join(root, 'target', 'debug', 'examples', process.platform === 'win32' ? 'persistence_probe.exe' : 'persistence_probe');
    const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'jellyh-restart-'));
    let fixture, server, browser, originalOrigin;
    try {
        fixture = await start(process.execPath, [path.join(__dirname, 'fixture.cjs')], { ...process.env, FIXTURE_HOST: '127.0.0.1', FIXTURE_PORT: '0' });
        for (const attempt of [1, 2]) {
            server = await start(binary, []);
            browser = await chromium.launchPersistentContext(profile, { headless: true, viewport: { width: 1280, height: 800 } });
            const page = browser.pages()[0];
            await page.goto(server.url.href);
            const movie = page.locator('.jhtv-home button').filter({ hasText: 'Film de validation' }).first();
            if (attempt === 1) {
                originalOrigin = server.url.origin;
                await page.locator('a[href="#/addserver"]').first().click();
                const host = page.locator('#txtServerHost');
                await host.fill(fixture.url.origin);
                await host.evaluate(el => el.closest('form').requestSubmit());
                const name = page.locator('#txtManualName, input[autocomplete=username]').first();
                await name.fill('Test JellyH');
                await page.locator('#txtManualPassword, input[type=password]').first().fill('fixture');
                const remember = page.locator('.chkRememberLogin');
                if (await remember.count()) await remember.check();
                await name.evaluate(el => el.closest('form').requestSubmit());
            }
            const home = page.locator('.jhtv-home').filter({ hasText: 'Film de validation' }).first();
            try {
                await movie.or(home).first().waitFor({ state: 'visible', timeout: attempt === 1 ? 25000 : 5000 });
            } catch (error) {
                if (attempt === 2) throw new Error(`Session perdue au second lancement : ${originalOrigin} → ${server.url.origin}, page ${new URL(page.url()).hash}`, { cause: error });
                throw error;
            }
            const { logins } = await fetch(new URL('/__state', fixture.url)).then(r => r.json());
            assert.equal(logins, 1, 'Une seule authentification, y compris après relance');
            assert.equal(server.url.origin, originalOrigin, 'Même origine Web après relance');
            console.log(`Lancement ${attempt} : accueil authentifié sur ${server.url.origin}, ${logins} connexion`);
            await browser.close(); browser = null;
            await server.stop(true); server = null;
        }
        console.log('PASS : serveur et session retrouvés sans ressaisie.');
    } finally {
        try { if (browser) await browser.close(); }
        finally {
            if (server) await server.stop(true);
            if (fixture) await fixture.stop();
            await fs.rm(profile, { recursive: true, force: true });
        }
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
