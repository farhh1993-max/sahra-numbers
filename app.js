const app = document.getElementById('app');
const sub = document.getElementById('sub');
const stamp = document.getElementById('stamp');
const btn = document.getElementById('refresh');

const nf = n => (n === null || n === undefined) ? '—' : Number(n).toLocaleString('en-US');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const when = iso => iso ? new Date(iso).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

function kpi(n, label, opts = {}) {
  const cls = ['kpi', opts.hero ? 'hero' : '', opts.empty ? 'empty' : ''].filter(Boolean).join(' ');
  const val = opts.empty ? esc(n === null || n === undefined ? '—' : n) : nf(n);
  return `<div class="${cls}"><div class="n ${opts.sm ? 'sm' : ''}">${val}</div><div class="l">${esc(label)}</div></div>`;
}

function head(title, source) {
  return `<div class="sec-head"><h2>${esc(title)}</h2><span>${esc(source)}</span></div>`;
}

function bars(items) {
  const max = Math.max(...items.map(i => i.views), 1);
  return `<div class="bars">${items.map(i => `
    <div class="bar"><div class="nm">${esc(i.label)}</div>
      <div class="track"><div class="fill" style="width:${i.views ? Math.max(3, Math.round(i.views / max * 100)) : 0}%"></div></div>
      <div class="vv">${nf(i.views)}</div></div>`).join('')}</div>`;
}

function downloadBlock(s) {
  if (!s || !s.available) {
    return `<section>${head('حمّل', '/api/stats')}<div class="card"><div class="err">إحصائيات سهرة مش جاهزة: ${esc(s && s.reason || 'خطأ غير معروف')}</div></div></section>`;
  }
  const d = s.downloads;
  const otherToday = (d.otherAppsToday || []).map(a => `${esc(a.app)} ${nf(a.n)}`).join(' · ');
  const other7 = (d.otherApps7 || []).map(a => `${esc(a.app)} ${nf(a.n)}`).join(' · ');
  return `
  <section>
    ${head('حمّل', 'من /api/stats · downloadsByApp')}
    <div class="grid">
      ${kpi(d.todaySahra, 'تحميلات سهرة النهاردة', { hero: true })}
      ${kpi(d.last7Sahra, 'آخر ٧ أيام')}
    </div>
    <div class="grid" style="margin-top:10px">
      ${kpi(d.allTimeSahra, 'الإجمالي', { empty: d.allTimeSahra === null, sm: true })}
      ${kpi(d.todayAll, 'كل التطبيقات النهاردة', { sm: true })}
    </div>
    <div class="card" style="margin-top:10px">
      <div class="mini">تطبيقات تانية النهاردة: ${otherToday || 'مفيش'}</div>
      <div class="mini">تطبيقات تانية آخر ٧ أيام: ${other7 || 'مفيش'}</div>
      ${d.allTimeSahra === null ? '<div class="mini" style="color:#7f8aa3;margin-top:6px">الإجمالي مش متاح: /api/stats بيرجّع النهاردة وآخر ٧ أيام بس.</div>' : ''}
    </div>
  </section>`;
}

function signupBlock(s) {
  if (!s || !s.available) return '';
  const a = s.accounts;
  return `
  <section>
    ${head('سجّل', 'من /api/stats · accounts')}
    <div class="grid">
      ${kpi(a.total, 'مسجلين (الإجمالي)', { hero: true })}
      ${kpi(a.today, 'سجّلوا النهاردة')}
    </div>
    <div class="grid" style="margin-top:10px">
      ${kpi(a.last7Days, 'آخر ٧ أيام', { sm: true })}
      ${kpi(a.activeToday, 'نشطين النهاردة', { sm: true })}
    </div>
    <div class="note">منهم حسابات تجريبية إحنا عملناها — الرقم الحقيقي أقل.</div>
  </section>`;
}

function sourceBlock(s) {
  if (!s || !s.available) return '';
  const named = s.sources.named || [];
  const other = s.sources.other || [];
  const otherRows = other.length
    ? `<div class="card" style="margin-top:10px">
         <div class="mini" style="margin-bottom:6px">مصادر تانية (زي ما هي من /api/stats):</div>
         ${other.map(o => `<div class="row" style="padding:6px 0"><div class="t mini" style="font-size:12px">${esc(o.key)}</div><div class="v" style="font-size:13px">${nf(o.views)}</div></div>`).join('')}
       </div>`
    : '';
  return `
  <section>
    ${head('جاي منين', 'من /api/stats · pages[].sources')}
    <div class="card">
      ${bars(named)}
      <div class="mini" style="margin-top:10px">إجمالي الزيارات المسجّلة: ${nf(s.sources.total)} · مشاهدات الصفحات النهاردة ${nf(s.pageViews.today)} وآخر ٧ أيام ${nf(s.pageViews.last7Days)}</div>
    </div>
    ${otherRows}
  </section>`;
}

function youtubeSection(yt) {
  if (!yt || !yt.available) {
    return `<section>${head('يوتيوب', 'YouTube Data API')}<div class="card"><div class="err">يوتيوب مش جاهز: ${esc(yt && yt.reason || 'خطأ غير معروف')}</div></div></section>`;
  }
  const c = yt.channel;
  const shorts = yt.shorts || [];
  const all = shorts.concat(yt.otherVideos || []);
  const shortsViews = shorts.reduce((a, s) => a + s.views, 0);
  const shortsLikes = shorts.reduce((a, s) => a + s.likes, 0);
  const shortsComments = shorts.reduce((a, s) => a + s.comments, 0);
  const w = yt.windowViews || {};
  const rows = all.map(v => `
    <div class="row">
      <div class="t"><a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.title)}</a>
        <div class="mini">${nf(v.views)} مشاهدة · ${nf(v.likes)} لايك · ${nf(v.comments)} تعليق · ${when(v.publishedAt)}</div></div>
    </div>`).join('');
  return `
  <section>
    ${head('يوتيوب', 'YouTube Data API · ' + (c.handle || c.title))}
    <div class="grid">
      ${kpi(c.subscribersHidden ? 'مخفي' : c.subscribers, 'مشتركين', { hero: true })}
      ${kpi(c.totalViews, 'إجمالي المشاهدات')}
    </div>
    <div class="grid" style="margin-top:10px">
      ${kpi(w.last7Days, 'مشاهدات آخر ٧ أيام', { empty: w.last7Days === null })}
      ${kpi(w.last30Days, 'مشاهدات آخر ٣٠ يوم', { empty: w.last30Days === null })}
    </div>
    <div class="note">${esc(w.note || '')}</div>
    <div class="card" style="margin-top:10px">
      <div class="mini" style="margin-bottom:6px">إجمالي مشاهدات الشورتس ${nf(shortsViews)} · لايكات ${nf(shortsLikes)} · تعليقات ${nf(shortsComments)}</div>
      ${rows || '<div class="mini">مفيش فيديوهات عامة على القناة.</div>'}
      <div class="mini" style="margin-top:8px">يوتيوب بيقول إن على القناة ${nf(c.videoCount)} فيديو، والـAPI بيرجّع ${nf(all.length)} عام بس. المجدول وغير المُدرج مش بيظهروا في الـAPI الرسمي.</div>
    </div>
  </section>`;
}

function unavailableSection(list) {
  const cards = (list || []).map(u => `
    <div class="card" style="margin-bottom:10px">
      <div class="na">
        <div>
          <div class="name">${esc(u.label)}</div>
          <div class="det">${esc(u.detail || '')}</div>
          <div class="fut">${esc(u.future || '')}</div>
        </div>
        <div class="tag">${esc(u.note)}</div>
      </div>
    </div>`).join('');
  return `<section>${head('تيك توك · إنستجرام · فيسبوك', 'مصادر رسمية')}${cards}</section>`;
}

async function load(fresh) {
  btn.disabled = true;
  if (!app.dataset.ready) {
    app.innerHTML = `<div class="grid"><div class="skel"></div><div class="skel"></div></div><div style="height:10px"></div><div class="grid"><div class="skel"></div><div class="skel"></div></div>`;
  }
  try {
    const r = await fetch('/api/numbers' + (fresh ? '?refresh=1' : ''), { cache: 'no-store' });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || ('HTTP ' + r.status));
    app.dataset.ready = '1';
    app.innerHTML = downloadBlock(d.sahra) + signupBlock(d.sahra) + sourceBlock(d.sahra) + youtubeSection(d.youtube) + unavailableSection(d.unavailable);
    const yt = d.youtube && d.youtube.available ? d.youtube.channel : null;
    sub.textContent = (yt ? yt.title : 'لوحة الأرقام') + ' · آخر تحديث ' + when(d.generatedAt);
    stamp.textContent = 'آخر تحديث: ' + when(d.generatedAt);
  } catch (e) {
    app.innerHTML = `<div class="card"><div class="err">تعذّر تحميل الأرقام: ${esc(e.message)}</div></div>`;
    sub.textContent = 'خطأ في التحميل';
  } finally {
    btn.disabled = false;
  }
}

btn.addEventListener('click', () => load(true));
load(false);
