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
})();