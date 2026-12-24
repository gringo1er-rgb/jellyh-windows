'use strict';

(() => {
    const threshold = 72;
    const idle = 230;
    const surface = '.jhtv-home, .jhtv-library, .jhtv-details';
    const excluded = '.jhtv-menu, [role="dialog"], .jhtv-sortpanel, input, textarea, select, [contenteditable], .jhtv-actions';
    const statusKey = 'jellyh-refresh-status';
    let mouse, wheel, wheelTimer, swallowClick = false, busy = false;
    let pendingNotice;
    const badge = document.createElement('div');
    badge.className = 'jhtv-desktop-refresh';
    badge.setAttribute('role','status');
    badge.hidden = true;
    document.body.append(badge);

    const hide = () => { if (!busy) badge.hidden = true; };
    const show = text => { badge.textContent = text; badge.hidden = false; };
    const feedback = amount => show(amount >= threshold ? 'Relâcher pour actualiser' : 'Tirer pour actualiser');
    const restore = sessionStorage.getItem(statusKey);
    sessionStorage.removeItem(statusKey);
    if (restore) {
        try {
            const { hash, text } = JSON.parse(restore);
            if (hash === location.hash) {
                show(text);
                pendingNotice = setTimeout(hide, 4500);
            }
        } catch { /* ignore an invalid saved notice */ }
    }

    const areaFor = target => {
        if (!(target instanceof Element) || target.closest(excluded)
            || [...document.querySelectorAll('.jhtv-home-options, .jhtv-sortpanel, .mainDrawer.drawer-open')].some(e=>e.getClientRects().length)) return;
        const page = target.closest(surface);
        if (!page || !target.closest('.jhtv-content')) return;
        const primary = page.querySelector('.jhtv-shelf, .jhtv-gridwrap');
        if (!primary || primary.scrollTop > 1 || document.scrollingElement?.scrollTop > 1) return;
        for (let node = target; node && node !== page; node = node.parentElement) {
            if (node.scrollTop > 1 && /auto|scroll/.test(getComputedStyle(node).overflowY)) return;
        }
        return {page, hash:location.hash};
    };

    async function requestScan(hash, signal) {
        // Use the active authenticated Jellyfin Web client; no new native API or credentials.
        const api = window.ApiClient;
        const userId = api?.getCurrentUserId();
        if (!userId || !api.accessToken()) return '';
        const [route, query] = hash.replace(/^#!?/, '').split('?');
        const params = new URLSearchParams(query);
        const options = {metadataRefreshMode:'Default', imageRefreshMode:'Default', replaceAllMetadata:false, replaceAllImages:false};
        let url;
        if (route === '/home') {
            url = api.getUrl('Library/Refresh');
        } else if (['/movies','/tv','/list','/books','/music','/musicvideos','/photos','/livetv'].includes(route)) {
            let id = params.get('topParentId') || params.get('parentId');
            if (!id && params.has('collectionType')) {
                const views = await api.getUserViews({userId});
                id = views.Items?.find(view=>view.CollectionType===params.get('collectionType'))?.Id;
            }
            if (id) url = api.getUrl(`Items/${encodeURIComponent(id)}/Refresh`, {...options, Recursive:true});
        } else if (route === '/details' && params.has('id')) {
            const id = params.get('id');
            if (params.get('serverId') && params.get('serverId') !== api.serverId()) return '';
            const item = await api.getItem(userId,id);
            const recursive = ['Series','Season','BoxSet','CollectionFolder','UserView','Folder'].includes(item?.Type);
            url = api.getUrl(`Items/${encodeURIComponent(id)}/Refresh`, {...options, Recursive:recursive});
        }
        if (!url || signal.aborted || hash !== location.hash || api !== window.ApiClient || userId !== api.getCurrentUserId()) return '';
        await api.ajax({type:'POST',url});
        return 'Analyse demandée — les changements peuvent prendre un moment.';
    }

    async function refresh(start) {
        if (busy || !start.page.isConnected || start.hash !== location.hash) { hide(); return; }
        busy = true;
        clearTimeout(pendingNotice);
        show('Demande d’analyse à Jellyfin…');
        let text, timeout;
        const deadline = new AbortController();
        try {
            text = await Promise.race([requestScan(start.hash,deadline.signal),new Promise((_,reject)=>{
                timeout = setTimeout(()=>{ deadline.abort(); reject(new Error('timeout')); },10000);
            })]);
            if (text) {
                show(text);
                // As on Android, give short scans time to update the view; a 204 alone does not mean the scan is done.
                await new Promise(resolve=>setTimeout(resolve,1200));
            }
        } catch (error) {
            const status = Number(error?.status ?? error?.statusCode);
            text = [401,403].includes(status)
                ? 'Analyse non autorisée pour ce compte.'
                : 'Analyse non confirmée par le serveur.';
        } finally { clearTimeout(timeout); }
        if (start.hash !== location.hash) { busy = false; hide(); return; }
        if (text) sessionStorage.setItem(statusKey,JSON.stringify({hash:start.hash,text}));
        location.reload();
    }

    document.addEventListener('wheel', event => {
        if (busy || mouse || event.ctrlKey || event.metaKey || event.shiftKey) return;
        clearTimeout(wheelTimer);
        const area = areaFor(event.target);
        // Positive deltas scroll normally. Block momentum from a sequence begun below the top.
        if (!area || event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL || event.deltaY >= 0
            || Math.abs(event.deltaX) >= -event.deltaY || (wheel?.page && wheel.page !== area.page)) {
            wheel = {blocked:true};
            hide();
        } else if (!wheel?.blocked) {
            wheel ||= {...area, distance:0};
            if (event.cancelable) event.preventDefault();
            wheel.distance += -event.deltaY;
            if (wheel.distance > 10) feedback(wheel.distance);
        }
        wheelTimer = setTimeout(() => {
            const completed = wheel;
            wheel = undefined;
            if (completed?.distance >= threshold) void refresh(completed);
            else hide();
        },idle);
    }, {capture:true, passive:false});

    document.addEventListener('pointerdown', event => {
        swallowClick = false;
        if (busy || event.pointerType !== 'mouse' || event.button !== 0 || event.ctrlKey || event.metaKey) return;
        const area = areaFor(event.target);
        if (!area) return;
        wheel = undefined;
        clearTimeout(wheelTimer);
        hide();
        mouse = {...area, id:event.pointerId, x:event.clientX, y:event.clientY, distance:0, dragged:false};
    }, true);
    document.addEventListener('dragstart', event => { if (mouse) event.preventDefault(); },true);
    document.addEventListener('pointermove', event => {
        if (!mouse || event.pointerId !== mouse.id) return;
        const dy = event.clientY-mouse.y, dx = event.clientX-mouse.x;
        if (dy > 10 && dy > Math.abs(dx)) mouse.dragged = true;
        mouse.distance = dy > Math.abs(dx) ? dy : 0;
        if (!mouse.dragged) return;
        event.preventDefault();
        feedback(mouse.distance);
    },true);
    const stopMouse = event => {
        if (!mouse || event.pointerId !== mouse.id) return;
        const completed = mouse;
        mouse = undefined;
        swallowClick = completed.dragged;
        if (event.type === 'pointerup' && completed.distance >= threshold) void refresh(completed);
        else hide();
    };
    document.addEventListener('pointerup',stopMouse,true);
    document.addEventListener('pointercancel',stopMouse,true);
    window.addEventListener('blur', () => { mouse = undefined; wheel = undefined; clearTimeout(wheelTimer); hide(); });
    document.addEventListener('click', event => {
        if (swallowClick && event.detail > 0) {
            swallowClick = false;
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    },true);

    // Connexion rapide (Quick Connect) : autoriser un autre client (TV, mobile…) depuis le bureau.
    (() => {
        let overlay = null;
        let opener = null;
        const closeQc = () => {
            if (!overlay) return false;
            overlay.remove();
            overlay = null;
            if (opener && opener.isConnected) opener.focus();
            opener = null;
            return true;
        };
        window.jellyhQcClose = closeQc;

        const openQc = trigger => {
            if (overlay) return;
            const api = window.ApiClient;
            if (!api || !api.accessToken?.()) return;
            opener = trigger || document.activeElement;

            overlay = document.createElement('div');
            overlay.className = 'jhtv-qc-overlay';
            overlay.addEventListener('click', event => { if (event.target === overlay) closeQc(); });

            const dialog = document.createElement('section');
            dialog.className = 'jhtv-qc';
            dialog.setAttribute('role', 'dialog');
            dialog.setAttribute('aria-modal', 'true');
            dialog.setAttribute('aria-label', 'Connexion rapide');

            const head = document.createElement('div');
            head.className = 'jhtv-qc-head';
            const titleWrap = document.createElement('div');
            const kicker = document.createElement('div');
            kicker.className = 'jhtv-qc-kicker';
            kicker.textContent = 'APPAREIL DISTANT';
            const title = document.createElement('h2');
            title.textContent = 'Connexion rapide';
            titleWrap.append(kicker, title);
            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'jhtv-qc-close';
            closeBtn.setAttribute('aria-label', 'Fermer');
            closeBtn.textContent = '✕';
            closeBtn.onclick = closeQc;
            head.append(titleWrap, closeBtn);

            const desc = document.createElement('p');
            desc.className = 'jhtv-qc-desc';
            desc.textContent = 'Saisis le code à 6 chiffres affiché sur l’autre appareil (TV, téléphone, navigateur…) pour l’autoriser sur ce compte.';

            const warn = document.createElement('div');
            warn.className = 'jhtv-qc-status is-warn';
            warn.hidden = true;

            const form = document.createElement('form');
            form.className = 'jhtv-qc-form';
            form.noValidate = true;

            const userWrap = document.createElement('div');
            userWrap.className = 'jhtv-qc-field';
            userWrap.hidden = true;
            const userLabel = document.createElement('label');
            userLabel.textContent = 'Compte à autoriser';
            userLabel.htmlFor = 'jellyh-qc-user';
            const userSelect = document.createElement('select');
            userSelect.id = 'jellyh-qc-user';
            userSelect.className = 'jhtv-qc-select';
            userWrap.append(userLabel, userSelect);

            const codeWrap = document.createElement('div');
            codeWrap.className = 'jhtv-qc-field';
            const codeLabel = document.createElement('label');
            codeLabel.textContent = 'Code à 6 chiffres';
            codeLabel.htmlFor = 'jellyh-qc-code';
            const input = document.createElement('input');
            input.id = 'jellyh-qc-code';
            input.type = 'text';
            input.className = 'jhtv-qc-input';
            input.setAttribute('inputmode', 'numeric');
            input.setAttribute('autocomplete', 'one-time-code');
            input.placeholder = '123 456';
            input.maxLength = 12;
            input.required = true;
            codeWrap.append(codeLabel, input);

            const status = document.createElement('div');
            status.className = 'jhtv-qc-status';
            status.setAttribute('role', 'status');
            status.setAttribute('aria-live', 'polite');
            status.hidden = true;

            const setStatus = (kind, text) => {
                status.className = 'jhtv-qc-status' + (kind ? ' is-' + kind : '');
                status.textContent = text;
                status.hidden = !text;
            };
            input.addEventListener('input', () => {
                if (status.classList.contains('is-err')) setStatus('', '');
            });

            const actions = document.createElement('div');
            actions.className = 'jhtv-qc-actions';
            const cancelBtn = document.createElement('button');
            cancelBtn.type = 'button';
            cancelBtn.className = 'jhtv-qc-btn';
            cancelBtn.textContent = 'Fermer';
            cancelBtn.onclick = closeQc;
            const submitBtn = document.createElement('button');
            submitBtn.type = 'submit';
            submitBtn.className = 'jhtv-qc-btn jhtv-qc-submit';
            submitBtn.textContent = 'Autoriser';
            actions.append(cancelBtn, submitBtn);

            form.append(userWrap, codeWrap, status, actions);
            dialog.append(head, desc, warn, form);
            overlay.append(dialog);
            document.body.append(overlay);

            overlay.addEventListener('keydown', event => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    closeQc();
                }
            }, true);

            // Vérification non bloquante de l'activation côté serveur.
            Promise.resolve(api.ajax({
                type: 'GET',
                url: api.getUrl('QuickConnect/Enabled'),
                dataType: 'json'
            })).then(enabled => {
                if (!overlay) return;
                if (enabled === false) {
                    warn.textContent = 'La connexion rapide est désactivée sur ce serveur Jellyfin (Tableau de bord → Général → Connexion rapide).';
                    warn.hidden = false;
                }
            }).catch(() => {});

            // Si le compte est administrateur, proposer le choix du compte à autoriser.
            const uid = api.getCurrentUserId?.();
            const userProbe = api.getCurrentUser ? api.getCurrentUser() : (uid && api.getUser ? api.getUser(uid) : null);
            Promise.resolve(userProbe).then(u => {
                if (!overlay || !u?.Policy?.IsAdministrator || !api.getUsers) return;
                return Promise.resolve(api.getUsers()).then(users => {
                    if (!overlay || !Array.isArray(users)) return;
                    const active = users.filter(x => x && !x.Policy?.IsDisabled);
                    if (active.length <= 1) return;
                    userSelect.replaceChildren();
                    for (const account of active) {
                        const opt = document.createElement('option');
                        opt.value = account.Id;
                        opt.textContent = account.Name;
                        if (account.Id === uid) opt.selected = true;
                        userSelect.append(opt);
                    }
                    userWrap.hidden = false;
                });
            }).catch(() => {});

            let busyQc = false;
            form.addEventListener('submit', async event => {
                event.preventDefault();
                if (busyQc) return;
                const code = input.value.replace(/[\s-]+/g, '').trim();
                if (!/^\d{6,}$/.test(code)) {
                    setStatus('err', 'Saisis le code à 6 chiffres affiché sur l’autre appareil.');
                    input.focus();
                    return;
                }
                busyQc = true;
                submitBtn.disabled = true;
                submitBtn.textContent = 'Autorisation…';
                setStatus('', '');
                try {
                    const params = { code };
                    if (!userWrap.hidden && userSelect.value) params.userId = userSelect.value;
                    await api.ajax({
                        type: 'POST',
                        url: api.getUrl('QuickConnect/Authorize', params)
                    });
                    if (!overlay) return;
                    setStatus('ok', 'Appareil autorisé ! La connexion va se terminer automatiquement sur l’autre écran.');
                    input.value = '';
                } catch (err) {
                    if (!overlay) return;
                    const httpCode = err?.status || err?.response?.status || 0;
                    if (httpCode === 404 || httpCode === 400) {
                        setStatus('err', 'Code invalide ou expiré. Vérifie le code affiché sur l’appareil et réessaie.');
                    } else if (httpCode === 401 || httpCode === 403) {
                        setStatus('err', 'Autorisation refusée par le serveur pour ce compte.');
                    } else {
                        setStatus('err', 'Impossible d’autoriser ce code. Vérifie le serveur et que la connexion rapide est activée.');
                    }
                } finally {
                    busyQc = false;
                    if (overlay) {
                        submitBtn.disabled = false;
                        submitBtn.textContent = 'Autoriser';
                    }
                }
            });

            setTimeout(() => { if (overlay) input.focus(); }, 40);
        };
        window.jellyhOpenQuickConnect = openQc;

        const mountMenus = () => {
            if (!window.ApiClient?.accessToken?.()) return;
            document.querySelectorAll('.jhtv-menu').forEach(menu => {
                if (menu.querySelector('.jhtv-qc-trigger')) return;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'jhtv-qc-trigger';
                btn.setAttribute('aria-label', 'Connexion rapide');
                btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg><span>Connexion rapide</span>';
                btn.onclick = () => openQc(btn);
                menu.append(btn);
            });
        };
        new MutationObserver(mountMenus).observe(document.documentElement, { childList: true, subtree: true });
        window.addEventListener('hashchange', () => setTimeout(mountMenus, 0));
        mountMenus();
    })();
})();