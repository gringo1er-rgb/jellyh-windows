/* Pilote de smoke test JellyH Windows — injecté à chaque chargement de page.
   L'adaptateur « tirer pour actualiser » recharge la page après chaque scan :
   le compteur d'étape est donc persisté en sessionStorage et le pilote reprend
   là où il s'était arrêté. Les assertions reprennent tests/smoke.cjs de jellyh-macos. */
(async () => {
    if (window.__jellyhSmokeRunning) return;
    window.__jellyhSmokeRunning = true;
    const FIXTURE = '__FIXTURE__';
    const KEY = 'jellyh-smoke-step';
    const post = obj => { try { window.ipc.postMessage(JSON.stringify(obj)); } catch (e) {} };
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const visible = els => [...els].filter(e => e.getClientRects().length);
    const label = e => (((e.getAttribute && e.getAttribute('aria-label')) || '') + ' ' + (e.textContent || ''));
    const one = (sel, text) => visible(document.querySelectorAll(sel)).find(e => label(e).includes(text));
    const all = (sel, text) => visible(document.querySelectorAll(sel)).filter(e => label(e).includes(text));
    const badgeIs = text => visible(document.querySelectorAll('.jhtv-details .jhtv-playstate')).find(e => (e.textContent || '').trim() === text);
    // Élément le plus profond d'un conteneur visible portant le texte (cible réelle de clic/geste).
    const leaf = (sel, text) => {
        const roots = visible(document.querySelectorAll(sel));
        const root = roots[roots.length - 1];
        if (!root) return null;
        const els = [root, ...root.querySelectorAll('*')].filter(e => (e.textContent || '').includes(text));
        return els.filter(e => !els.some(o => o !== e && e.contains(o))).pop() || null;
    };
    async function waitFor(fn, label, ms = 15000) {
        const t0 = Date.now();
        for (;;) {
            let v = null;
            try { v = await fn(); } catch (e) { v = null; }
            if (v) return v;
            if (Date.now() - t0 > ms) throw new Error('timeout: ' + label);
            await sleep(100);
        }
    }
    const click = el => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    function setNativeValue(input, value) {
        // Comme Playwright .fill() : affectation directe + événement input.
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const submit = form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const pointer = (type, el, x, y, buttons) => el.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, view: window, pointerId: 1, pointerType: 'mouse',
        isPrimary: true, button: 0, buttons, clientX: x, clientY: y
    }));
    async function drag(el) {
        const r = el.getBoundingClientRect();
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        pointer('pointerdown', el, x, y, 1);
        await sleep(50);
        for (let i = 1; i <= 8; i++) { pointer('pointermove', el, x, y + i * 14, 1); await sleep(20); }
        pointer('pointerup', el, x, y + 112, 0);
    }
    const wheel = (el, dx, dy) => {
        const r = el.getBoundingClientRect();
        el.dispatchEvent(new WheelEvent('wheel', {
            bubbles: true, cancelable: true, view: window, deltaMode: 0,
            deltaX: dx, deltaY: dy, clientX: r.x + 30, clientY: r.y + 30
        }));
    };
    const state = async () => (await (await fetch(FIXTURE + '/__state')).json());
    // Après une gesture qui déclenche un scan, refresh.js affiche ce badge puis recharge :
    // attendre le badge garantit que le rechargement tombera dans l'étape suivante.
    const scanStarted = () => waitFor(() => one('.jhtv-desktop-refresh', 'Demande d’analyse'), 'début d’analyse', 10000);
    const control = path => fetch(FIXTURE + path, { method: 'POST' });
    const ITEM = '3295a2c3dd65402384d78f7c28bcbd01';
    const homeButton = name => waitFor(() => one('.jhtv-home button', name), 'bouton accueil ' + name);

    const steps = [
        ['environnement', async () => {
            await waitFor(() => window.JellyHTvPreview === true && !window.tizen && typeof window.require === 'undefined', 'drapeaux desktop');
        }],
        ['requete reelle vers le fixture', async () => {
            const r = await fetch(FIXTURE + '/System/Info/Public');
            if (r.status !== 200) throw new Error('status ' + r.status);
        }],
        ['connexion manuelle LAN', async () => {
            const link = await waitFor(() => document.querySelector('a[href="#/addserver"]'), 'lien ajouter serveur');
            click(link);
            const host = await waitFor(() => document.querySelector('#txtServerHost'), 'champ serveur');
            setNativeValue(host, FIXTURE);
            submit(host.closest('form'));
            const name = await waitFor(() => document.querySelector('#txtManualName, input[autocomplete=username]'), 'formulaire de connexion', 20000);
            setNativeValue(name, 'Test JellyH');
            setNativeValue(document.querySelector('#txtManualPassword, input[type=password]'), 'fixture');
            submit(name.closest('form'));
            await homeButton('Film de validation');
            const s = await state();
            if (!(s.logins >= 1)) throw new Error('aucune connexion enregistrée');
        }],
        ['accueil compact', async () => {
            const home = await waitFor(() => one('.jhtv-home', ''), 'racine accueil');
            const hero = home.querySelector('.jhtv-hero');
            const ratio = hero.getBoundingClientRect().height / home.getBoundingClientRect().height;
            if (Math.abs(ratio - 0.35) >= 0.01) throw new Error('ratio héros ' + ratio);
        }],
        ['accueil tout en affiches', async () => {
            const home = await waitFor(() => one('.jhtv-home', ''), 'racine accueil');
            const s = await state();
            if (!s.requests.some(([, p]) => p.includes('/items/series-test/images/primary')))
                throw new Error('l’épisode « À suivre » n’a pas demandé l’affiche de sa série');
            if (!s.requests.some(([, p]) => p.includes('/items/dexter-series/images/primary')))
                throw new Error('l’épisode sans affiche de saison n’a pas demandé l’affiche de la série (SeriesPrimaryImageTag)');
            if (s.requests.some(([, p]) => p.includes('/items/screenshot-ep/images/primary')))
                throw new Error('la capture 16:9 d’un épisode a été demandée comme affiche');
            if (!s.requests.some(([, p]) => p.includes('/items/columbo-s11/images/primary')))
                throw new Error('l’épisode n’a pas demandé l’affiche de sa saison');
            if (s.requests.some(([, p]) => p.includes('/items/ep-next/images/')))
                throw new Error('l’épisode ne doit pas requérir sa propre image paysage');
            const cards = [...home.querySelectorAll('.jhtv-track .jhtv-card')];
            if (!cards.length) throw new Error('aucune vignette d’accueil');
            const version = await waitFor(() => one('.jhtv-menu .jhtv-version', 'v'), 'numéro de version sous le logo');
            if (!/^v\d+\.\d+/.test(version.textContent.trim())) throw new Error('version inattendue : ' + version.textContent);
            const horsAffiche = cards.filter(c => !c.classList.contains('jhtv-poster'));
            if (horsAffiche.length) throw new Error('vignettes non-affiche : ' + horsAffiche.map(c => c.getAttribute('aria-label')).join(', '));
            // Une série sans affiche ne doit JAMAIS voir son fond d'écran déguisé en affiche :
            if (s.requests.some(([, p]) => p.includes('/items/artless-series/images/')))
                throw new Error('le fond d’écran de la série sans affiche a été demandé');
            const sansArt = cards.filter(c => (c.getAttribute('aria-label') || '').includes('Série sans affiche'));
            if (!sansArt.length) throw new Error('carte « Série sans affiche » absente de l’accueil');
            if (!sansArt.some(c => c.querySelector('.jhtv-thumb.jhtv-noart')))
                throw new Error('placeholder attendu pour la carte sans affiche');
        }],
        ['fond desactivable', async () => {
            click(await waitFor(() => one('button', 'Personnaliser l’accueil'), 'bouton personnaliser'));
            click(await waitFor(() => one('button', 'Fond d’écran dynamique'), 'bascule fond'));
            click(await waitFor(() => one('button', 'Enregistrer'), 'bouton enregistrer'));
            await waitFor(() => one('.jhtv-home-solid .jhtv-shelf', ''), 'accueil sans fond');
        }],
        ['tirer accueil (scan global)', async () => {
            await drag(await homeButton('Ouvrir : Film de validation'));
        }, true],
        ['accueil recharge avec le nouveau film', async () => {
            await homeButton('Ouvrir : Film détecté après analyse');
            const s = await state();
            if (JSON.stringify(s.scans.map(x => x.path)) !== JSON.stringify(['/library/refresh']))
                throw new Error('scans ' + JSON.stringify(s.scans));
        }],
        ['fiche et distribution', async () => {
            click(await homeButton('Ouvrir : Film de validation'));
            await waitFor(() => one('.jhtv-details .jhtv-title', 'Film de validation'), 'titre de fiche');
            const actors = await waitFor(() => {
                const list = visible(document.querySelectorAll('.jhtv-details .jhtv-cast .jhtv-actor'));
                return list.length === 2 ? list : null;
            }, 'distribution à deux acteurs');
            if (!(actors[0].querySelector('.jhtv-face img') && /Ada Actrice/.test(actors[0].textContent) && /L’héroïne/.test(actors[0].textContent)))
                throw new Error('acteur avec photo incorrect');
            const ben = one('.jhtv-details .jhtv-cast .jhtv-actor', 'Ben SansPhoto');
            if (!ben || !ben.querySelector('.jhtv-face-initials')) throw new Error('initiales absentes');
        }],
        ['badge lu non lu', async () => {
            const badge = await waitFor(() => badgeIs('Non vu'), 'badge Non vu').catch(e => {
                const infos = visible(document.querySelectorAll('.jhtv-details')).map(d => ({
                    titre: d.querySelector('.jhtv-title')?.textContent?.slice(0, 40),
                    badge: d.querySelector('.jhtv-playstate')?.textContent ?? 'absent'
                }));
                throw new Error('diagnostic ' + JSON.stringify(infos) + ' hash=' + location.hash);
            });
            click(badge);
            await waitFor(() => badgeIs('Vu'), 'badge Vu');
            let s = await state();
            if (!s.requests.some(([m, p]) => m === 'POST' && p.endsWith('/playeditems/' + ITEM))) throw new Error('POST manquant');
            await sleep(500);
            click(badgeIs('Vu'));
            await waitFor(() => badgeIs('Non vu'), 'retour Non vu');
            s = await state();
            if (!s.requests.some(([m, p]) => m === 'DELETE' && p.endsWith('/playeditems/' + ITEM))) throw new Error('DELETE manquant');
        }],
        ['flèche retour fiche', async () => {
            const back = await waitFor(() => one('.jhtv-details .jhtv-back', ''), 'flèche retour fiche');
            click(back);
            await waitFor(() => one('.jhtv-home .jhtv-title', 'Film de validation'), 'retour à l’accueil');
            click(await homeButton('Ouvrir : Film de validation'));
            await waitFor(() => one('.jhtv-details .jhtv-title', 'Film de validation'), 'fiche rouverte');
        }],
        ['molette sur la fiche (scan ciblé)', async () => {
            const hero = await waitFor(() => one('.jhtv-details .jhtv-hero', ''), 'héros de fiche');
            for (let i = 0; i < 4; i++) wheel(hero, 0, -24);
        }, true],
        ['fiche recharge le résumé réindexé', async () => {
            await waitFor(() => one('.jhtv-details', 'Résumé réindexé par le serveur.'), 'résumé réindexé');
            const s = await state();
            const want = { path: '/items/' + ITEM + '/refresh', metadata: 'Default', images: 'Default', recursive: 'false' };
            if (JSON.stringify(s.scans[1]) !== JSON.stringify(want)) throw new Error('scan ' + JSON.stringify(s.scans[1]));
            if (!location.hash.includes('details?id=' + ITEM)) throw new Error('route ' + location.hash);
        }],
        ['mediatheque, geste horizontal ignore', async () => {
            await waitFor(() => one('.jhtv-details .jhtv-menu', 'Films de test'), 'menu médiathèque');
            click(leaf('.jhtv-details .jhtv-menu', 'Films de test'));
            const grid = await waitFor(() => one('.jhtv-library .jhtv-gridwrap', 'Film détecté après analyse'), 'grille médiathèque');
            if (!one('.jhtv-library .jhtv-back', '')) throw new Error('flèche retour absente de la médiathèque');
            wheel(grid, 160, -96);
            await sleep(400);
            const s = await state();
            if (s.scans.length !== 2) throw new Error('le geste horizontal a déclenché un scan');
            await drag(await waitFor(() => leaf('.jhtv-library .jhtv-gridwrap', 'Film de validation'), 'affiche dans la grille'));
        }, true],
        ['scan recursive depuis la mediathèque', async () => {
            await waitFor(() => one('.jhtv-library .jhtv-gridwrap', 'Film modifié dans la médiathèque'), 'film modifié');
            const s = await state();
            const want = { path: '/items/lib-test/refresh', metadata: 'Default', images: 'Default', recursive: 'true' };
            if (JSON.stringify(s.scans[2]) !== JSON.stringify(want)) throw new Error('scan ' + JSON.stringify(s.scans[2]));
            if (!/#\/movies/.test(location.hash)) throw new Error('route ' + location.hash);
        }],
        ['tri modifié puis rechargement', async () => {
            click(await waitFor(() => one('.jhtv-library .jhtv-sort', 'Trier'), 'bouton tri'));
            click(await waitFor(() => one('.jhtv-sortpanel button', 'Date d’ajout'), 'option date d’ajout'));
            await waitFor(() => one('.jhtv-library .jhtv-sort', 'Date d’ajout'), 'tri appliqué');
            location.reload(); // même rechargement que celui qui suit un scan
        }, 'reload'],
        ['tri conservé après rechargement', async () => {
            await waitFor(() => one('.jhtv-library .jhtv-sort', 'Date d’ajout'), 'tri conservé après reload', 20000);
        }],
        ['tri films par date de sortie', async () => {
            click(one('.jhtv-library .jhtv-sort', 'Trier'));
            await waitFor(() => one('.jhtv-sortpanel button', 'Date d’ajout'), 'panneau tri films');
            if (!one('.jhtv-sortpanel button', 'Date de sortie')) throw new Error('option « Date de sortie » absente des films');
            if (one('.jhtv-sortpanel button', 'Sortie du dernier épisode')) throw new Error('option séries visible dans les films');
            click(one('.jhtv-sortpanel button', 'Date de sortie'));
            await waitFor(() => one('.jhtv-library .jhtv-sort', 'Date de sortie'), 'tri date de sortie appliqué');
        }],
        ['tri séries par dernier épisode', async () => {
            click(leaf('.jhtv-menu', 'Séries de test'));
            await waitFor(() => one('.jhtv-library .jhtv-title', 'Série de test'), 'page séries active');
            click(one('.jhtv-library .jhtv-sort', 'Trier'));
            await waitFor(() => one('.jhtv-sortpanel button', 'Sortie du dernier épisode'), 'option dernier épisode');
            if (!one('.jhtv-sortpanel button', 'Date d’ajout du dernier épisode')) throw new Error('option « Date d’ajout du dernier épisode » absente des séries');
            if (!one('.jhtv-sortpanel button', 'Date d’ajout de la série')) throw new Error('option « Date d’ajout de la série » absente des séries');
            if (one('.jhtv-sortpanel button', 'Date de sortie')) throw new Error('option films visible dans les séries');
            click(one('.jhtv-sortpanel button', 'Date d’ajout du dernier épisode'));
            await waitFor(() => one('.jhtv-library .jhtv-sort', 'Date d’ajout du dernier épisode'), 'tri ajout épisode appliqué');
            const s = await state();
            if (!s.requests.some(([m, p, sb]) => m === 'GET' && p.endsWith('/items') && sb === 'DateLastContentAdded,SortName'))
                throw new Error('le serveur n’a pas reçu SortBy=DateLastContentAdded,SortName');
            click(one('.jhtv-library .jhtv-sort', 'Trier'));
            await waitFor(() => one('.jhtv-sortpanel button', 'Sortie du dernier épisode'), 'panneau rouvert');
            click(one('.jhtv-sortpanel button', 'Sortie du dernier épisode'));
            await waitFor(() => one('.jhtv-library .jhtv-sort', 'Sortie du dernier épisode'), 'tri dernier épisode appliqué');
        }],
        ['tirer serie', async () => {
            location.hash = '/details?id=series-test';
            await drag(await waitFor(() => leaf('.jhtv-details', 'Résumé de validation.'), 'fiche série'));
        }, true],
        ['tirer saison', async () => {
            await waitFor(() => one('.jhtv-details', 'Résumé réindexé par le serveur.'), 'saison réindexée');
            location.hash = '/details?id=season-test';
            await drag(await waitFor(() => leaf('.jhtv-details', 'Résumé de validation.'), 'fiche saison'));
        }, true],
        ['tirer episode', async () => {
            await waitFor(() => one('.jhtv-details', 'Résumé réindexé par le serveur.'), 'épisode réindexé');
            location.hash = '/details?id=episode-test';
            await drag(await waitFor(() => leaf('.jhtv-details', 'Résumé de validation.'), 'fiche épisode'));
        }, true],
        ['recursivite serie saison episode', async () => {
            await waitFor(() => one('.jhtv-details', 'Résumé réindexé par le serveur.'), 'épisode réindexé');
            const s = await state();
            const rec = s.scans.slice(3, 6).map(x => x.recursive);
            if (JSON.stringify(rec) !== JSON.stringify(['true', 'true', 'false'])) throw new Error('recursive ' + JSON.stringify(rec));
            if (s.scans.length !== 6) throw new Error('plus de 6 scans');
        }],
        ['scan refuse par le serveur', async () => {
            await control('/__forbid');
            await control('/__episode');
            await drag(leaf('.jhtv-details', 'Résumé réindexé par le serveur.'));
        }, true],
        ['rechargement malgre le refus', async () => {
            await waitFor(() => one('.jhtv-desktop-refresh', 'Analyse non autorisée pour ce compte.'), 'badge refus');
            const s = await state();
            if (s.scans.length !== 7) throw new Error('scans ' + s.scans.length);
        }],
    ];

    const AWAIT = 'jellyh-await-reload';
    let step = parseInt(sessionStorage.getItem(KEY) || '0', 10);
    let failed = 0;
    // Reprise après un rechargement déclenché par l'étape précédente : on la valide ici,
    // jamais par un sommeil à durée fixe (le rechargement pourrait arriver plus tard).
    if (step > 0 && sessionStorage.getItem(AWAIT) === String(step)) {
        sessionStorage.removeItem(AWAIT);
        post({ type: 'step', name: steps[step - 1][0] + ' (rechargement reçu)', ok: true });
    }
    while (step < steps.length) {
        const [name, run, reload] = steps[step];
        sessionStorage.setItem(KEY, String(step + 1));
        if (reload) sessionStorage.setItem(AWAIT, String(step + 1));
        try {
            await run();
            if (reload) {
                // Le rechargement doit venir : on gèle ici le pilote,
                // la reprise se fera à l'étape suivante dans le nouveau document.
                if (reload === true) await scanStarted();
                await new Promise(() => {});
            }
            post({ type: 'step', name, ok: true });
        } catch (e) {
            failed++;
            sessionStorage.removeItem(AWAIT);
            post({ type: 'step', name, ok: false, err: String(e && e.message || e) });
            break;
        }
        step++;
    }
    if (step >= steps.length) {
        sessionStorage.removeItem(KEY);
        post({ type: 'done', failed });
    } else if (failed) {
        post({ type: 'done', failed });
    }
})().catch(e => { try { window.ipc.postMessage(JSON.stringify({ type: 'done', failed: 1, err: String(e) })); } catch (_) {} });