'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = process.env.PORT || 3000;
const CHANNEL_ID = (process.env.CHANNEL_ID || '').trim();
const YT_KEY = (process.env.YOUTUBE_API_KEY || '').trim();
const SAHRA_STATS_URL = process.env.SAHRA_STATS_URL || 'https://sahra-live-staging.onrender.com/api/stats';
const CACHE_MS = 3 * 60 * 1000;
const PUBLIC_DIR = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive', '.ico': 'image/x-icon'
};

let cache = { at: 0, body: null };

function isoToSec(d) {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(d || '');
  if (!m) return 0;
  return (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + Math.round(+m[4] || 0);
}

async function ytApi(resource, params) {
  const u = new URL('https://www.googleapis.com/youtube/v3/' + resource);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  u.searchParams.set('key', YT_KEY);
  const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) {
    const t = await r.text();
    const err = new Error('YouTube API ' + r.status + ': ' + t.slice(0, 300));
    err.status = r.status;
    throw err;
  }
  return r.json();
}

async function getYoutube() {
  if (!YT_KEY || !CHANNEL_ID) {
    return { available: false, reason: !YT_KEY ? 'مفتاح YouTube API غير مضبوط على السيرفر' : 'channel ID غير مضبوط على السيرفر' };
  }
  const ch = await ytApi('channels', { part: 'snippet,statistics,contentDetails', id: CHANNEL_ID });
  const item = ch.items && ch.items[0];
  if (!item) return { available: false, reason: 'القناة غير موجودة أو غير عامة' };

  const uploads = item.contentDetails?.relatedPlaylists?.uploads;
  const ids = [];
  let pageToken = '';
  for (let page = 0; page < 4; page++) {
    const pl = await ytApi('playlistItems', { part: 'contentDetails', playlistId: uploads, maxResults: '50', ...(pageToken ? { pageToken } : {}) });
    for (const it of pl.items || []) if (it.contentDetails?.videoId) ids.push(it.contentDetails.videoId);
    pageToken = pl.nextPageToken || '';
    if (!pageToken) break;
  }

  const videos = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const v = await ytApi('videos', { part: 'snippet,statistics,contentDetails', id: chunk.join(',') });
    for (const it of v.items || []) {
      const dur = isoToSec(it.contentDetails?.duration);
      videos.push({
        id: it.id,
        title: it.snippet?.title || '',
        publishedAt: it.snippet?.publishedAt || '',
        durationSec: dur,
        isShort: dur > 0 && dur <= 180,
        views: Number(it.statistics?.viewCount || 0),
        likes: Number(it.statistics?.likeCount || 0),
        comments: Number(it.statistics?.commentCount || 0),
        thumb: it.snippet?.thumbnails?.medium?.url || it.snippet?.thumbnails?.default?.url || '',
        url: 'https://www.youtube.com/watch?v=' + it.id
      });
    }
  }
  videos.sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : -1));

  return {
    available: true,
    channel: {
      id: item.id,
      title: item.snippet?.title || '',
      handle: item.snippet?.customUrl || '',
      subscribers: Number(item.statistics?.subscriberCount || 0),
      subscribersHidden: item.statistics?.hiddenSubscriberCount === true,
      totalViews: Number(item.statistics?.viewCount || 0),
      videoCount: Number(item.statistics?.videoCount || 0),
      thumb: item.snippet?.thumbnails?.medium?.url || ''
    },
    shorts: videos.filter(v => v.isShort),
    otherVideos: videos.filter(v => !v.isShort),
    windowViews: { last7Days: null, last30Days: null, note: 'مشاهدات آخر ٧/٣٠ يوم مش رقم رسمي جاهز في Data API؛ بتتحسب من YouTube Analytics API اللي بيحتاج ربط الحساب.' }
  };
}

function sumViews(obj) {
  return Object.values(obj || {}).reduce((a, b) => a + (Number(b) || 0), 0);
}

// مصادر الزيارات: تجميع المفاتيح الخام اللي جاية من /api/stats تحت أسماء مفهومة.
// مفيش أي رقم بيتحسب من عندنا: نفس الأرقام اللي في الرد، مجموعة ومسمّاة بس.
const SOURCE_GROUPS = [
  { label: 'يوتيوب', keys: ['youtube'] },
  { label: 'إنستجرام', keys: ['instagram', 'ig'] },
  { label: 'تيك توك', keys: ['tiktok', 'tik_tok'] },
  { label: 'فيسبوك', keys: ['facebook', 'lm_facebook_com', 'fb', 'm_facebook_com'] },
  { label: 'جوجل/بينج', keys: ['google', 'google_com', 'com_google', 'bing', 'bing_com'] },
  { label: 'مباشر', keys: ['direct', 'none', '(direct)'] }
];

async function getSahra() {
  const r = await fetch(SAHRA_STATS_URL, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'sahra-numbers/1.0' } });
  if (!r.ok) throw new Error('Sahra stats ' + r.status);
  const s = await r.json();
  const pages = Array.isArray(s.pages) ? s.pages : [];

  const rawSources = {};
  const countries = {};
  for (const p of pages) {
    for (const [k, v] of Object.entries(p.sources || {})) rawSources[k] = (rawSources[k] || 0) + (Number(v) || 0);
    for (const [k, v] of Object.entries(p.countries || {})) countries[k] = (countries[k] || 0) + (Number(v) || 0);
  }

  const used = new Set();
  const named = SOURCE_GROUPS.map(g => {
    const keys = g.keys.filter(k => Object.prototype.hasOwnProperty.call(rawSources, k));
    keys.forEach(k => used.add(k));
    return { label: g.label, views: keys.reduce((a, k) => a + rawSources[k], 0), raw: keys.map(k => ({ key: k, views: rawSources[k] })) };
  });
  const other = Object.entries(rawSources)
    .filter(([k]) => !used.has(k))
    .sort((a, b) => b[1] - a[1])
    .map(([key, views]) => ({ key, views }));
  const sourcesTotal = Object.values(rawSources).reduce((a, b) => a + b, 0);

  const byAppToday = s.downloadsByApp?.today || {};
  const byApp7 = s.downloadsByApp?.last7Days || {};
  const otherAppsToday = Object.entries(byAppToday).filter(([k]) => k !== 'sahra').map(([app, n]) => ({ app, n }));
  const otherApps7 = Object.entries(byApp7).filter(([k]) => k !== 'sahra').map(([app, n]) => ({ app, n }));

  return {
    available: true,
    generatedAt: s.generatedAt || null,
    downloads: {
      todaySahra: byAppToday.sahra ?? null,
      last7Sahra: byApp7.sahra ?? null,
      allTimeSahra: null,
      todayAll: s.today?.downloads ?? null,
      last7All: s.last7Days?.downloads ?? null,
      otherAppsToday,
      otherApps7
    },
    accounts: {
      total: s.accounts?.total ?? null,
      today: s.accounts?.today ?? null,
      last7Days: s.accounts?.last7Days ?? null,
      activeToday: s.accounts?.activeToday ?? null,
      activeLast7Days: s.accounts?.activeLast7Days ?? null
    },
    pageViews: { today: sumViews(s.today?.views), last7Days: sumViews(s.last7Days?.views) },
    sources: { named, other, total: sourcesTotal, raw: rawSources },
    topPages: pages.slice().sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 8).map(p => ({ path: p.path, views: p.views || 0 })),
    countries: Object.entries(countries).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([code, views]) => ({ code, views }))
  };
}

async function buildNumbers() {
  const [yt, sah] = await Promise.allSettled([getYoutube(), getSahra()]);
  return {
    generatedAt: new Date().toISOString(),
    youtube: yt.status === 'fulfilled' ? yt.value : { available: false, reason: String(yt.reason && yt.reason.message || yt.reason).slice(0, 200) },
    sahra: sah.status === 'fulfilled' ? sah.value : { available: false, reason: String(sah.reason && sah.reason.message || sah.reason).slice(0, 200) },
    unavailable: [
      { key: 'tiktok', label: 'تيك توك', note: 'مش متاح رسمي', detail: 'TikTok Display API بيحتاج تطبيق مطوّر وإذن من صاحب الحساب.', future: 'ممكن يتوصل لاحقاً بموافقة من حسابك' },
      { key: 'instagram', label: 'إنستجرام', note: 'مش متاح رسمي', detail: 'Instagram Graph API بيحتاج حساب Business مربوط بصفحة + تطبيق ميتا.', future: 'ممكن يتوصل لاحقاً بموافقة من حسابك' },
      { key: 'facebook', label: 'فيسبوك', note: 'مش متاح رسمي', detail: 'Facebook Page Insights بيحتاج تطبيق ميتا وصلاحية على الصفحة.', future: 'ممكن يتوصل لاحقاً بموافقة من حسابك' }
    ]
  };
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('not found'); }
    const ext = path.extname(filePath).toLowerCase();
    const headers = { 'content-type': MIME[ext] || 'application/octet-stream', 'cache-control': ext === '.apk' ? 'public, max-age=300' : 'public, max-age=60' };
    if (ext === '.apk') headers['content-disposition'] = 'attachment; filename="sahra-numbers.apk"';
    res.writeHead(200, headers);
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = decodeURIComponent(url.pathname);

  if (p === '/api/numbers') {
    const fresh = url.searchParams.get('refresh') === '1';
    if (!fresh && cache.body && Date.now() - cache.at < CACHE_MS) return sendJson(res, 200, cache.body);
    try {
      const body = await buildNumbers();
      cache = { at: Date.now(), body };
      return sendJson(res, 200, body);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e.message || e) });
    }
  }
  if (p === '/healthz') { res.writeHead(200); return res.end('ok'); }
  if (p === '/' || p === '/index.html') return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));
  if (p === '/app.apk') return serveFile(res, path.join(PUBLIC_DIR, 'app.apk'));
  if (p === '/version.json') return serveFile(res, path.join(PUBLIC_DIR, 'version.json'));

  const safe = path.normalize(p).replace(/^(\.\.[/\\])+/, '');
  const file = path.join(PUBLIC_DIR, safe);
  if (!file.startsWith(PUBLIC_DIR)) { res.writeHead(403); return res.end('forbidden'); }
  return serveFile(res, file);
});

server.listen(PORT, () => console.log('numbers dashboard on ' + PORT + ' channel=' + (CHANNEL_ID || 'unset') + ' key=' + (YT_KEY ? 'set' : 'MISSING')));
