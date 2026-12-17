// Serveur Jellyfin simulé pour le smoke test JellyH Windows.
// Reprend les fixtures de jellyh-macos/tests/smoke.cjs (sémantique TV 0.4.3)
// et ajoute des points de contrôle /__state, /__forbid, /__episode.
const http = require('node:http');
const os = require('node:os');
const fs = require('node:fs');

const userId = 'c0d3d5ac52914241b3eeacf46e38e262';
const serverId = '95e2633f1fa7491883ef3811271bf357';
const item = { Id:'3295a2c3dd65402384d78f7c28bcbd01', Type:'Movie', MediaType:'Video', ServerId:serverId, Name:'Film de validation', Overview:'Résumé de validation.', ImageTags:{Primary:'poster'}, BackdropImageTags:['hero'], UserData:{PlaybackPositionTicks:0,Played:false}, People:[
    { Name:'Ada Actrice', Id:'person-1', ItemId:'person-1', PrimaryImageTag:'face', Role:'L’héroïne', Type:'Actor' },
    { Name:'Ben SansPhoto', Id:'person-2', Role:'Le vilain', Type:'Actor' }
] };
const library = {Id:'lib-test', Name:'Films de test', CollectionType:'movies', Type:'CollectionFolder', ServerId:serverId};
const tvLibrary = {Id:'lib-tv', Name:'Séries de test', CollectionType:'tvshows', Type:'CollectionFolder', ServerId:serverId};
const fixtures = new Map([
    [item.Id,item],
    ['series-test',{...item,Id:'series-test',Type:'Series',Name:'Série de test'}],
    ['season-test',{...item,Id:'season-test',Type:'Season',Name:'Saison de test',SeriesId:'series-test',SeriesName:'Série de test',IndexNumber:1}],
    ['episode-test',{...item,Id:'episode-test',Type:'Episode',Name:'Épisode de test',SeriesId:'series-test',SeriesName:'Série de test',ParentIndexNumber:1,IndexNumber:1}]
]);
let newFilm = null;
let forbidScan = false;
const scans = [];
const requests = [];
const user = { Id:userId, Name:'Test JellyH', ServerId:serverId, Policy:{IsAdministrator:false}, Configuration:{GroupedFolders:[],LatestItemsExcludes:[],MyMediaExcludes:[]} };
let logins = 0;
const serverInfo = { Id:serverId, ServerName:'JellyH Test', ProductName:'Jellyfin Server', Version:'12.4.0', StartupWizardCompleted:true };

const api = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://fixture.invalid');
    const p = url.pathname.toLowerCase();
    requests.push([req.method,p,url.searchParams.get('SortBy')||url.searchParams.get('sortBy')||'']);
    res.setHeader('Access-Control-Allow-Origin','*');
    res.setHeader('Access-Control-Allow-Methods','GET,POST,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || '*');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    if (p === '/__state') { res.writeHead(200, {'Content-Type':'application/json'}); return res.end(JSON.stringify({scans, requests, logins})); }
    if (p === '/__forbid') { forbidScan = true; res.writeHead(204); return res.end(); }
    if (p === '/__episode') { fixtures.get('episode-test').Overview = 'Résumé relu sans autorisation de scan.'; res.writeHead(204); return res.end(); }
    if (p.includes('/images/')) {
        res.writeHead(200, {'Content-Type':'image/png'});
        return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR2QAAAAASUVORK5CYII=', 'base64'));
    }
    let data = {};
    if (p.endsWith('/system/info') || p.endsWith('/system/info/public')) data = serverInfo;
    else if (p.endsWith('/users/public')) data = [];
    else if (p.endsWith('/users/authenticatebyname')) { logins++; data = {User:user,AccessToken:'FIXTURE_ONLY',ServerId:serverId,SessionInfo:{Id:'fixture'}}; }
    else if (p.endsWith('/users/me') || p.endsWith(`/users/${userId}`)) data = user;
    else if (p.endsWith('/items/latest')) data = (newFilm ? [item,newFilm] : [item]).concat([{Id:'artless-series', Type:'Series', Name:'Série sans affiche', ServerId:serverId, ImageTags:{}, BackdropImageTags:['bkg'], UserData:{}},{Id:'dexter-ep', Type:'Episode', MediaType:'Video', Name:'Épisode 3 Dexter', SeriesName:'Dexter Resurrection', SeriesId:'dexter-series', SeriesPrimaryImageTag:'dexterposter', ServerId:serverId, ImageTags:{}, UserData:{PlaybackPositionTicks:0}},{Id:'screenshot-ep', Type:'Episode', MediaType:'Video', Name:'Columbo S11E01', SeriesName:'Columbo', SeriesId:'columbo-series', ParentPrimaryImageItemId:'columbo-s11', ParentPrimaryImageTag:'saisonposter', ServerId:serverId, ImageTags:{Primary:'capture-16-9'}, UserData:{PlaybackPositionTicks:0}}]);
    else if (p.endsWith('/views') || p.endsWith('/userviews')) data = {Items:[library,tvLibrary],TotalRecordCount:2};
    else if (p.endsWith(`/items/${library.Id}`)) data = library;
    else if (p.endsWith(`/items/${tvLibrary.Id}`)) data = tvLibrary;
    else if (/\/items\/[^/]+$/.test(p) && fixtures.has(p.split('/').at(-1))) data = fixtures.get(p.split('/').at(-1));
    else if (req.method==='POST' && p.endsWith('/refresh')) {
        scans.push({path:p, metadata:url.searchParams.get('metadataRefreshMode'), images:url.searchParams.get('imageRefreshMode'), recursive:url.searchParams.get('Recursive')});
        if (forbidScan) { res.writeHead(403); return res.end(); }
        if (p.endsWith('/library/refresh')) newFilm = {...item, Id:'new-film', Name:'Film détecté après analyse'};
        else if (p.endsWith(`/items/${library.Id}/refresh`)) newFilm.Name = 'Film modifié dans la médiathèque';
        else if (fixtures.has(p.split('/').at(-2))) fixtures.get(p.split('/').at(-2)).Overview = 'Résumé réindexé par le serveur.';
        else { res.writeHead(404); return res.end(); }
        res.writeHead(204); return res.end();
    }
    else if (p.endsWith(`/playeditems/${item.Id}`)) { item.UserData.Played = req.method === 'POST'; data = item; }
    else if (p.endsWith('/thememedia')) data = { ThemeSongsResult:{OwnerId:item.Id,Items:[]},ThemeVideosResult:{OwnerId:item.Id,Items:[]},SoundtrackSongsResult:{OwnerId:item.Id,Items:[]} };
    else if (p.endsWith('/items') && url.searchParams.get('parentId')===library.Id) data = {Items:newFilm ? [item,newFilm] : [item],TotalRecordCount:newFilm ? 2 : 1};
    else if (p.endsWith('/items') && url.searchParams.get('parentId')===tvLibrary.Id) data = {Items:[fixtures.get('series-test')],TotalRecordCount:1};
    else if (p.endsWith('/shows/nextup')) data = {Items:[{Id:'ep-next', Type:'Episode', MediaType:'Video', Name:'Épisode pilote', SeriesName:'Série de test', ServerId:serverId, ParentPrimaryImageItemId:'series-test', ParentPrimaryImageTag:'serieposter', ImageTags:{}, UserData:{PlaybackPositionTicks:0}}],TotalRecordCount:1};
    else if (p.endsWith('/useritems/resume') || p.endsWith('/items') || p.endsWith('/similar') || p.endsWith('/collections')) data = {Items:[],TotalRecordCount:0};
    else if (p.includes('displaypreferences')) data = {Id:'usersettings',CustomPrefs:{}};
    res.writeHead(200, {'Content-Type':'application/json'});
    res.end(JSON.stringify(data));
});

const lan = process.env.FIXTURE_HOST || Object.values(os.networkInterfaces()).flat().find(x => x && x.family === 'IPv4' && !x.internal)?.address || '127.0.0.1';
api.listen(Number(process.env.FIXTURE_PORT) || 0, lan, () => {
    const base = `http://${lan}:${api.address().port}`;
    if (process.argv[2]) fs.writeFileSync(process.argv[2], base);
    console.log(base);
});
process.on('SIGTERM', () => process.exit(0));
