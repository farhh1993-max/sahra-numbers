const app = document.getElementById('app');
const sub = document.getElementById('sub');
const stamp = document.getElementById('stamp');
const btn = document.getElementById('refresh');

const nf = n => (n === null || n === undefined) ? '—' : Number(n).toLocaleString('en-US');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const when = iso => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleString('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

function kpi(n, label, opts = {}) {
  const cls = ['kpi', opts.hero ? 'hero' : '', opts.empty ? 'empty' : ''].filter(Boolean).join(' ');
  const val = opts.empty ? esc(n === null || n === undefined ? '—' : n) : nf(n);
  return `<div class="${cls}"><div class="n ${opts.sm ? 'sm' : ''}">${val}</div><div class="l">${esc(label)}</div></div>`;
}

function bars(items, max) {
  if (!items || !items.length) return '';
  const m = max || Math.max(...items.map(i => i.views)) || 1;
  return `<div class="bars">${items.map(i => `
    <div class="bar"><div class="nm">${esc(i.label || i.name || i.path || i.code)}</div>
      <div class="track"><div class="fill" style="width:${Math.max(3, Math.round(i.views / m * 100))}%"></div></div>
      <div class="vv">${nf(i.views)}</div></div>`).join('')}</div>`;
}

function youtubeSection(yt) {
  if (!yt || !yt.available) {
    return `<section><div class="sec-head"><h2>يوتيوب</h2><span>YouTube Data API</span></div>
      <div class="card"><div class="err">يوتيوب مش جاهز: ${esc(yt && yt.reason || 'خطأ غير معروف')}</div></div></section>`;
  }
  const c = yt.channel;
  const shorts = yt.shorts || [];
  const shortsViews = shorts.reduce((a, s) => a + s.views, 0);
  const shortsLikes = shorts.reduce((a, s) => a + s.likes, 0);
  const shortsComments = shorts.reduce((a, s) => a + s.comments, 0);
  const w = yt.windowViews || {};
  const rows = shorts.map(v => `
    <div class="row">
      <div class="t"><a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.title)}</a>
        <div class="mini">${nf(v.views)} مشاهدة · ${nf(v.likes)} لايك · ${nf(v.comments)} تعليق · ${when(v.publishedAt)}</div></div>
      <div class="v">${nf(v.views)}</div>
    </div>`).join('');
  return `
  <section>
    <div class="sec-head"><h2>يوتيوب</h2><span dir="ltr">${esc(c.handle || c.title)}</span></div>
    <div class="grid">
      ${kpi(c.subscribersHidden ? 'مخفي' : c.subscribers, 'مشتركين', { hero: true })}
      ${kpi(c.totalViews, 'إجمالي المشاهدات', {})}
    </div>
    <div class="grid" style="margin-top:10px">
      ${kpi(w.last7Days, 'مشاهدات آخر ٧ أيام', { empty: w.last7Days === null })}
      ${kpi(w.last30Days, 'مشاهدات آخر ٣٠ يوم', { empty: w.last30Days === null })}
    </div>
    <div class="note">${esc(w.note || '')}</div>
    <div class="card" style="margin-top:10px">
      <div class="row" style="border-bottom:1px solid var(--line);padding-bottom:8px">
        <div class="t" style="font-weight:600">الشورتس: ${nf(shorts.length)}</div>
        <div class="v">${nf(shortsViews)}</div>
      </div>
      <div class="mini" style="margin:6px 0 4px">إجمالي مشاهدات الشورتس ${nf(shortsViews)} · لايكات ${nf(shortsLikes)} · تعليقات ${nf(shortsComments)}</div>
      ${rows || '<div class="mini">مفيش شورتس منشورة على القناة.</div>'}
      <div class="mini" style="margin-top:8px">يوتيوب بيقول إن على القناة ${nf(c.videoCount)} فيديو، والـAPI بيرجّع ${nf(shorts.length + (yt.otherVideos || []).length)} عام بس. المجدول وغير المُدرج مش بيظهروا في الـAPI الرسمي.</div>
    </div>
  </section>`;
}

function sahraSection(s) {
  if (!s || !s.available) {
    return `<section><div class="sec-head"><h2>سهرة</h2><span>/api/stats</span></div>
      <div class="card"><div class="err">إحصائيات سهرة مش جاهزة: ${esc(s && s.reason || 'خطأ غير معروف')}</div></div></section>`;
  }
  const d = s.downloads, a = s.accounts;
  const srcs = (s.topSources || []).slice(0, 8).map(x => ({ label: x.name, views: x.views }));
  return `
  <section>
    <div class="sec-head"><h2>سهرة</h2><span>sahra-live-staging · ${esc(when(s.generatedAt))}</span></div>
    <div class="grid">
      ${kpi(d.today, 'تحميلات النهاردة', { hero: true })}
      ${kpi(d.last7Days, 'تحميلات آخر ٧ أيام')}
    </div>
    <div class="grid three" style="margin-top:10px">
      ${kpi(a.total, 'مسجلين', { sm: true })}
      ${kpi(a.activeToday, 'نشطين النهاردة', { sm: true })}
      ${kpi(a.activeLast7Days, 'نشطين ٧ أيام', { sm: true })}
    </div>
    <div class="card" style="margin-top:10px">
      <div class="mini">مشاهدات الصفحات: النهاردة ${nf(s.pageViews.today)} · آخر ٧ أيام ${nf(s.pageViews.last7Days)}</div>
      <div class="mini">كل التحميلات (سهرة + VideoHub): النهاردة ${nf(d.todayAll)} · ٧ أيام ${nf(d.last7DaysAll)}</div>
    </div>
    <div class="card" style="margin-top:10px">
      <div class="t" style="font-weight:600;font-size:13px;margin-bottom:8px">مصادر الزيارات</div>
      ${bars(srcs) || '<div class="mini">مفيش مصادر مسجّلة.</div>'}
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
  return `<section><div class="sec-head"><h2>تيك توك · إنستجرام · فيسبوك</h2><span>مصادر رسمية</span></div>${cards}</section>`;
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
    app.innerHTML = youtubeSection(d.youtube) + sahraSection(d.sahra) + unavailableSection(d.unavailable);
    const yt = d.youtube && d.youtube.available ? d.youtube.channel : null;
    sub.textContent = (yt ? yt.title : 'لوحة الأرقام') + ' · اتحدّث ' + when(d.generatedAt);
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
