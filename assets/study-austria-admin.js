// Knowledge Hub › Study in Austria — staff intelligence on every Austrian degree programme
// (bov_at_programmes, collected from studienwahl.at by the bov-study-austria function) and the
// admission rules by country (bov_at_country_rules).
const FN = 'bov-study-austria';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = d => d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const LEVEL = { bachelor: "Bachelor's", master: "Master's", phd: 'PhD / Doctorate', diploma: 'Diploma (e.g. Law, Medicine)', teacher_bachelor: 'Teacher training · Bachelor', teacher_master: 'Teacher training · Master', continuing: 'Continuing education', other: 'Other' };
const LANG = { german: 'German', english: 'English', mixed: 'German + English', other: 'Other' };
// Coordinates of Austrian higher-education locations (for the map)
const CITY = { 'wien': [48.2082, 16.3738], 'graz': [47.0707, 15.4395], 'linz': [48.3069, 14.2858], 'salzburg': [47.8095, 13.055], 'innsbruck': [47.2692, 11.4041], 'klagenfurt': [46.6247, 14.3053], 'leoben': [47.3765, 15.0914],
  'krems an der donau': [48.4102, 15.6142], 'krems': [48.4102, 15.6142], 'st. pölten': [48.2047, 15.6256], 'sankt pölten': [48.2047, 15.6256], 'wiener neustadt': [47.8151, 16.2465], 'dornbirn': [47.4125, 9.7417], 'feldkirch': [47.2381, 9.5981],
  'villach': [46.6111, 13.8558], 'spittal an der drau': [46.7972, 13.4953], 'feldkirchen': [46.7236, 14.0919], 'kuchl': [47.6264, 13.1453], 'puch': [47.7194, 13.0911], 'hagenberg': [48.3678, 14.5167], 'steyr': [48.0427, 14.4213], 'wels': [48.1575, 14.0289],
  'eisenstadt': [47.8456, 16.5233], 'pinkafeld': [47.3713, 16.1208], 'kufstein': [47.5833, 12.1667], 'hall in tirol': [47.2833, 11.5], 'klosterneuburg': [48.3053, 16.3256], 'baden': [48.0069, 16.2309], 'wieselburg': [48.1333, 15.1333], 'tulln': [48.3297, 16.0581],
  'schwarzach im pongau': [47.3197, 13.1531], 'bad gleichenberg': [46.8719, 15.9064], 'kapfenberg': [47.4447, 15.2933], 'bregenz': [47.5031, 9.7471], 'ried im innkreis': [48.2104, 13.4891], 'mödling': [48.0856, 16.2833], 'gmunden': [47.9183, 13.7994],
  'stams': [47.2747, 10.9833], 'telfs': [47.3069, 11.0722], 'lienz': [46.8297, 12.7697], 'wolfsberg': [46.8406, 14.8442], 'bruck an der mur': [47.4106, 15.2686], 'weiz': [47.2189, 15.6228], 'zwettl': [48.6036, 15.1686], 'amstetten': [48.1229, 14.8721] };
const CSS = `
#atRoot .at-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:10px 0}
#atRoot select,#atRoot input{font:inherit;padding:9px;border:1px solid #ccd8e7;border-radius:7px}
#atRoot .at-card{border:1px solid #dce6f0;border-radius:12px;padding:18px;margin:14px 0;background:#fff}
#atRoot .at-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:12px 0}
#atRoot .at-kpi{border:1px solid #dce6f0;border-radius:12px;padding:14px 16px;background:#fff}
#atRoot .at-kpi b{display:block;font-size:28px;color:#102d55;line-height:1.1}#atRoot .at-kpi span{font-size:13px;color:#5b6b7f}
#atRoot .at-grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
#atRoot .at-chart h4{margin:0 0 10px;color:#102d55}
#atRoot .at-row{display:grid;grid-template-columns:minmax(120px,38%) 1fr 54px;gap:8px;align-items:center;font-size:13px;margin:5px 0}
#atRoot .at-row .lbl{color:#26364a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#atRoot .at-row .trk{background:#eef3f8;border-radius:4px;height:14px;position:relative}
#atRoot .at-row .fill{background:#1767c9;height:14px;border-radius:0 4px 4px 0;min-width:2px}
#atRoot .at-row .val{text-align:right;color:#26364a;font-variant-numeric:tabular-nums}
#atRoot .at-row:hover .fill{background:#102d55}
#atRoot #atMap{height:420px;border-radius:10px;border:1px solid #dce6f0}
#atRoot table.at-t{width:100%;border-collapse:collapse;font-size:13.5px}
#atRoot .at-t th,#atRoot .at-t td{padding:7px 8px;border-bottom:1px solid #e3eaf3;text-align:left;vertical-align:top}
#atRoot .at-t tr.click{cursor:pointer}#atRoot .at-t tr.click:hover{background:#f4f8fd}
#atRoot .tag{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:#e8f0fa;color:#17365c;margin:0 4px 2px 0}
#atRoot .tag.warn{background:#fff3dc;color:#7a4b00}#atRoot .tag.ok{background:#e3f4ea;color:#155c32}#atRoot .tag.bad{background:#fde8e8;color:#8a1c1c}
#atRoot dl{display:grid;grid-template-columns:200px 1fr;gap:6px 14px;margin:10px 0;font-size:14px}#atRoot dt{color:#5b6b7f}#atRoot dd{margin:0}
#atRoot pre{white-space:pre-wrap;font-size:12px;background:#f5f8fc;border:1px solid #dce6f0;border-radius:8px;padding:10px;max-height:320px;overflow:auto}
#atRoot .at-tabs{display:flex;gap:6px;border-bottom:1px solid #dce6f0;margin:6px 0 4px}
#atRoot .at-tabs button{background:none;border:0;border-bottom:3px solid transparent;padding:9px 12px;font:700 14px system-ui;color:#5b6b7f;cursor:pointer}
#atRoot .at-tabs button[aria-selected=true]{color:#102d55;border-bottom-color:#1767c9}
@media(max-width:800px){#atRoot .at-grid2{grid-template-columns:1fr}#atRoot dl{grid-template-columns:1fr}}
`;

export function mount(el, opts) {
  if (el.dataset.mounted) { el._atRefresh?.(); return; }
  el.dataset.mounted = '1';
  const db = () => { let c = null; try { c = opts.db(); } catch {} if (!c) throw Error('Connecting…'); return c; };
  const admin = () => { try { return !!opts.isAdmin?.(); } catch { return false; } };
  if (!document.getElementById('atStyle')) { const s = document.createElement('style'); s.id = 'atStyle'; s.textContent = CSS; document.head.appendChild(s); }
  el.innerHTML = `<div id="atRoot">
   <p class="muted">Every Austrian degree programme from the ministry database <a href="https://www.studienwahl.at/en" target="_blank" rel="noopener">studienwahl.at</a>, with the admission rules for students from Russia, Central Asia and the other CIS countries. Staff only — students only ever see their own tailored report.</p>
   <div class="at-tabs" role="tablist"><button type="button" data-t="overview" aria-selected="true">Overview</button><button type="button" data-t="programmes">Programmes</button><button type="button" data-t="students">Students</button><button type="button" data-t="rules">Country rules</button><button type="button" data-t="collector">Collector</button></div>
   <div id="atView"></div></div>`;
  const $ = id => el.querySelector('#' + id);
  let rows = [], rules = [], tab = 'overview', page = 0, map = null, collecting = false;

  async function fn(body) {
    const { data: { session } } = await db().auth.getSession();
    const r = await fetch(opts.url + '/functions/v1/' + FN, { method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token, apikey: opts.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw Error(j.error || 'Service error ' + r.status);
    return j;
  }
  async function load() {
    const all = [];
    for (let from = 0; from < 20000; from += 1000) {
      const { data, error } = await db().from('bov_at_programmes').select('id,source_url,title,programme,level,level_label,degree,field_group,field_sub,institution,institution_type,location,duration_semesters,ects,languages,language_group,entrance_exam,supplementary_exams,student_info_url,curriculum_url,summary,last_seen').eq('active', true).order('title').range(from, from + 999);
      if (error) { $('atView').innerHTML = `<p class="muted">${/relation|does not exist/.test(error.message) ? 'Run the Study in Austria SQL first.' : 'Cannot load programmes: ' + esc(error.message)}</p>`; return; }
      all.push(...(data || [])); if (!data || data.length < 1000) break;
    }
    rows = all;
    const r = await db().from('bov_at_country_rules').select('*').order('country');
    rules = r.data || [];
    render();
  }
  const groupCount = (list, key) => { const m = new Map(); for (const r of list) { const k = (typeof key === 'function' ? key(r) : r[key]) || '—'; m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };
  function bars(title, pairs, label = x => x) {
    const max = Math.max(1, ...pairs.map(p => p[1]));
    return `<div class="at-card at-chart"><h4>${esc(title)}</h4>${pairs.map(([k, n]) => `<div class="at-row" title="${esc(label(k))}: ${n}"><span class="lbl">${esc(label(k))}</span><span class="trk"><span class="fill" style="display:block;width:${(n / max * 100).toFixed(1)}%"></span></span><span class="val">${n.toLocaleString('en-GB')}</span></div>`).join('') || '<p class="muted">No data yet.</p>'}</div>`;
  }
  function render() {
    el.querySelectorAll('.at-tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.t === tab)));
    if (tab === 'overview') overview(); else if (tab === 'programmes') programmes(); else if (tab === 'students') students(); else if (tab === 'rules') rulesView(); else collector();
  }
  function overview() {
    if (map) { map.remove(); map = null; }
    const deg = rows.filter(r => r.level !== 'continuing');
    if (!deg.length) { $('atView').innerHTML = `<div class="at-card"><p>No programmes collected yet.</p><p class="muted">Open the <strong>Collector</strong> tab and click <strong>Start collection</strong>.</p></div>`; return; }
    const inst = new Set(deg.map(r => r.institution)).size;
    const en = deg.filter(r => r.language_group === 'english' || r.language_group === 'mixed').length;
    const exam = deg.filter(r => r.entrance_exam).length;
    const last = deg.reduce((m, r) => r.last_seen > m ? r.last_seen : m, '');
    $('atView').innerHTML = `<div class="at-kpis">
      <div class="at-kpi"><b>${deg.length.toLocaleString('en-GB')}</b><span>degree programmes</span></div>
      <div class="at-kpi"><b>${inst}</b><span>institutions</span></div>
      <div class="at-kpi"><b>${en.toLocaleString('en-GB')}</b><span>taught fully or partly in English</span></div>
      <div class="at-kpi"><b>${exam.toLocaleString('en-GB')}</b><span>with an entrance procedure</span></div></div>
     <p class="muted" style="margin:0">Updated ${esc(day(last))}. Continuing-education courses (${rows.length - deg.length}) are listed separately and not counted here.</p>
     <div class="at-grid2">${bars('Programmes by level', groupCount(deg, 'level'), k => LEVEL[k] || k)}${bars('Programmes by teaching language', groupCount(deg, 'language_group'), k => LANG[k] || k)}</div>
     ${bars('Programmes by field', groupCount(deg, 'field_group'))}
     <div class="at-grid2">${bars('Programmes by type of institution', groupCount(deg, 'institution_type'))}${bars('Top 15 institutions', groupCount(deg, 'institution').slice(0, 15))}</div>
     <div class="at-card"><h4 style="margin:0 0 10px;color:#102d55">Where the programmes are</h4><div id="atMap"></div><p class="muted" style="font-size:12px">Circle size = number of degree programmes in that town.</p></div>`;
    drawMap(deg);
  }
  async function drawMap(list) {
    if (!window.L) {
      await new Promise((res, rej) => { const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(c); const s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }).catch(() => {});
    }
    const box = $('atMap'); if (!box || !window.L) { if (box) box.textContent = 'Map could not load.'; return; }
    map = window.L.map(box, { scrollWheelZoom: false }).setView([47.6, 13.6], 7);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 12, attribution: '© OpenStreetMap' }).addTo(map);
    const byCity = new Map();
    for (const r of list) { const k = (r.location || '').toLowerCase().split(/[,(]/)[0].trim(); if (!CITY[k]) continue; const c = byCity.get(k) || { n: 0, inst: new Set(), name: r.location }; c.n++; c.inst.add(r.institution); byCity.set(k, c); }
    for (const [k, c] of byCity) window.L.circleMarker(CITY[k], { radius: Math.max(5, Math.sqrt(c.n) * 2.2), color: '#102d55', weight: 1, fillColor: '#1767c9', fillOpacity: .55 }).addTo(map)
      .bindPopup(`<strong>${esc(c.name)}</strong><br>${c.n} programmes · ${c.inst.size} institution(s)`);
  }
  function filtered() {
    const g = id => $(id)?.value || '';
    const lv = g('fLevel'), fd = g('fField'), lg = g('fLang'), ty = g('fType'), ins = g('fInst'), ex = g('fExam'), q = g('fQ').trim().toLowerCase();
    return rows.filter(r => (!lv || r.level === lv) && (!fd || r.field_group === fd) && (!lg || r.language_group === lg) && (!ty || r.institution_type === ty) && (!ins || r.institution === ins)
      && (!ex || (ex === 'yes' ? !!r.entrance_exam : !r.entrance_exam)) && (!q || [r.title, r.programme, r.institution, r.location, r.field_sub].join(' ').toLowerCase().includes(q)));
  }
  function programmes() {
    const opt = (list, lab = x => x) => list.map(([k]) => `<option value="${esc(k)}">${esc(lab(k))}</option>`).join('');
    $('atView').innerHTML = `<div class="at-bar">
      <select id="fLevel"><option value="">All levels</option>${opt(groupCount(rows, 'level'), k => LEVEL[k] || k)}</select>
      <select id="fField"><option value="">All fields</option>${opt(groupCount(rows, 'field_group'))}</select>
      <select id="fLang"><option value="">All languages</option>${opt(groupCount(rows, 'language_group'), k => LANG[k] || k)}</select>
      <select id="fType"><option value="">All institution types</option>${opt(groupCount(rows, 'institution_type'))}</select>
      <select id="fInst"><option value="">All institutions</option>${opt([...groupCount(rows, 'institution')].sort((a, b) => a[0].localeCompare(b[0])))}</select>
      <select id="fExam"><option value="">Entrance procedure: any</option><option value="yes">With entrance procedure</option><option value="no">Without</option></select>
      <input id="fQ" type="search" placeholder="Search programme, institution, town"></div>
      <p class="muted" id="fMeta"></p><div id="fTable"></div><div id="fDetail"></div>`;
    el.querySelectorAll('#atView select, #fQ').forEach(i => i.addEventListener(i.tagName === 'INPUT' ? 'input' : 'change', () => { page = 0; table(); }));
    table();
  }
  function table() {
    const f = filtered(), per = 50, pages = Math.max(1, Math.ceil(f.length / per)); page = Math.min(page, pages - 1);
    $('fMeta').textContent = `${f.length.toLocaleString('en-GB')} of ${rows.length.toLocaleString('en-GB')} programmes`;
    $('fTable').innerHTML = `<div class="at-card" style="padding:0;overflow:auto"><table class="at-t"><tr><th>Programme</th><th>Level</th><th>Institution</th><th>Town</th><th>Language</th><th>Entrance</th></tr>
      ${f.slice(page * per, page * per + per).map(r => `<tr class="click" data-id="${r.id}"><td>${esc(r.programme || r.title)}</td><td>${esc(LEVEL[r.level] || r.level_label || '')}</td><td>${esc(r.institution)}</td><td>${esc(r.location || '')}</td><td>${esc((r.languages || []).join(', '))}</td><td>${r.entrance_exam ? '<span class="tag warn">Yes</span>' : ''}</td></tr>`).join('')}</table></div>
      <div class="at-bar"><button type="button" class="btn alt" id="pPrev" ${page ? '' : 'disabled'}>← Previous</button><span class="muted">Page ${page + 1} of ${pages}</span><button type="button" class="btn alt" id="pNext" ${page < pages - 1 ? '' : 'disabled'}>Next →</button></div>`;
    $('pPrev').onclick = () => { page--; table(); }; $('pNext').onclick = () => { page++; table(); };
    el.querySelectorAll('tr.click').forEach(tr => tr.onclick = () => detail(tr.dataset.id));
  }
  function detail(id) {
    const r = rows.find(x => x.id === id); if (!r) return;
    const f = (k, v) => v === null || v === undefined || v === '' ? '' : `<dt>${k}</dt><dd>${v}</dd>`;
    const link = u => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\//, '').slice(0, 70))} ↗</a>` : '';
    $('fDetail').innerHTML = `<div class="at-card"><h3 style="margin:0 0 4px">${esc(r.title)}</h3><p class="muted" style="margin:0">${esc(r.institution)} · ${esc(r.location || '')}</p>
      ${r.summary ? `<p>${esc(r.summary)}</p>` : ''}
      <dl>${f('Level', esc(r.level_label || LEVEL[r.level] || ''))}${f('Degree', esc(r.degree))}${f('Field', esc([r.field_group, r.field_sub].filter(Boolean).join(' › ')))}${f('Duration', esc([r.duration_semesters ? r.duration_semesters + ' semesters' : '', r.ects ? r.ects + ' ECTS' : ''].filter(Boolean).join(' / ')))}
      ${f('Teaching language', esc((r.languages || []).join(', ')))}${f('Institution type', esc(r.institution_type))}${f('Entrance procedure', esc(r.entrance_exam || 'None published'))}${f('Supplementary exams', esc(r.supplementary_exams))}
      ${f('Admission / student information', link(r.student_info_url))}${f('Curriculum', link(r.curriculum_url))}${f('Source', link(r.source_url))}${f('Last checked', esc(day(r.last_seen)))}</dl></div>`;
    $('fDetail').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  const SST = { draft: ['', 'Profile not finished'], submitted: ['', 'Profile saved'], payment_pending: ['warn', 'Report requested · payment to arrange'], paid: ['ok', 'Paid · release the report'], released: ['ok', 'Report released'], closed: ['', 'Closed'] };
  const DK = { certificate: 'School-leaving certificate', transcript: 'Transcript', national_exam: 'National exam results', degree: 'University degree', degree_transcript: 'University transcript', language_certificate: 'Language certificate', cv: 'CV', passport: 'Passport', other: 'Other' };
  async function students(openId) {
    $('atView').innerHTML = `<p class="muted">Students who created a Study in Austria profile in their Client Dashboard. When someone requests the €100 report, arrange the payment with them, then <strong>Mark as paid</strong> and <strong>Release report</strong>.</p>
      <div class="at-bar"><select id="sSt"><option value="">All statuses</option>${Object.entries(SST).map(([k, v]) => `<option value="${k}">${v[1]}</option>`).join('')}</select><input id="sQ" type="search" placeholder="Search name, email, reference"></div><div id="sList"></div><div id="sDetail"></div>`;
    const { data, error } = await db().from('bov_at_students').select('*').order('updated_at', { ascending: false }).limit(1000);
    if (error) { $('sList').innerHTML = `<p class="muted">${/relation|does not exist/.test(error.message) ? 'Run the Study in Austria students SQL first.' : esc(error.message)}</p>`; return; }
    const all = data || [];
    const list = () => {
      const st = $('sSt').value, q = $('sQ').value.trim().toLowerCase();
      const f = all.filter(x => (!st || x.status === st) && (!q || [x.full_name, x.email, x.reference, x.nationality].join(' ').toLowerCase().includes(q)));
      $('sList').innerHTML = `<p class="muted">${f.length} of ${all.length} students</p><div class="at-card" style="padding:0;overflow:auto"><table class="at-t"><tr><th>Student</th><th>Certificate</th><th>Wants</th><th>Status</th><th>Updated</th></tr>
        ${f.map(x => `<tr class="click" data-sid="${x.id}"><td><strong>${esc(x.full_name || x.email || '—')}</strong><br><small>${esc(x.reference)} · ${esc(x.email || '')}</small></td><td>${esc(x.certificate_country || '—')} · ${esc(x.school_years || '?')} yrs${Number(x.uni_years) ? ' · ' + esc(x.uni_years) + ' yr uni' : ''}</td><td>${esc(x.target_level || '—')}${(x.target_fields || []).length ? '<br><small>' + esc(x.target_fields.join(', ')) + '</small>' : ''}</td><td><span class="tag ${SST[x.status][0]}">${esc(SST[x.status][1])}</span></td><td>${esc(day(x.updated_at))}</td></tr>`).join('')}</table></div>`;
      el.querySelectorAll('tr[data-sid]').forEach(tr => tr.onclick = () => student(all.find(x => x.id === tr.dataset.sid)));
    };
    $('sSt').onchange = list; $('sQ').oninput = list; list();
    if (openId) { const o = all.find(x => x.id === openId); if (o) student(o); }
  }
  async function student(x) {
    const box = $('sDetail'); box.innerHTML = '<p class="muted">Loading…</p>';
    const [{ data: docs }, { data: m, error: me }, { data: note }] = await Promise.all([
      db().from('bov_at_student_docs').select('*').eq('student_id', x.id).order('created_at'),
      db().rpc('bov_at_match', { p_student: x.id }),
      db().from('bov_at_student_staff').select('*').eq('student_id', x.id).maybeSingle()]);
    const f = (k, v) => v === null || v === undefined || v === '' ? '' : `<dt>${k}</dt><dd>${esc(v)}</dd>`;
    const matches = m || [];
    const TIER = { strong: ['ok', 'Strong match'], conditional: ['warn', 'With conditions'], unlikely: ['bad', 'Unlikely'], not_possible: ['bad', 'Not possible'] };
    box.innerHTML = `<div class="at-card"><h3 style="margin:0">${esc(x.full_name || x.email)} <span class="tag ${SST[x.status][0]}">${esc(SST[x.status][1])}</span></h3>
      <p class="muted" style="margin:4px 0">${esc(x.reference)} · ${esc(x.email || '')} · ${esc(x.phone || '')} · language ${esc(x.language)}${x.requested_at ? ' · requested ' + esc(day(x.requested_at)) : ''}${x.paid_at ? ' · paid ' + esc(day(x.paid_at)) : ''}${x.released_at ? ' · released ' + esc(day(x.released_at)) : ''}</p>
      <div class="at-bar">${x.status !== 'paid' && x.status !== 'released' ? '<button type="button" id="sPaid">Mark as paid</button>' : ''}<button type="button" id="sRelease" class="btn ${x.status === 'paid' ? '' : 'alt'}">${x.status === 'released' ? 'Release again (update report)' : 'Release report'}</button></div>
      <h4 style="margin:14px 0 4px">Matching programmes (${matches.length}) — untick any you don't want in the report. "Not possible" ones are never included.</h4>
      ${me ? `<p class="muted">${esc(me.message)}</p>` : ''}
      <div style="overflow:auto;max-height:480px"><table class="at-t"><tr><th></th><th>Programme</th><th>Institution</th><th>Language</th><th>Result</th><th>Notes</th></tr>
      ${matches.map(p => `<tr><td><input type="checkbox" class="sInc" value="${p.programme_id}" checked></td><td>${esc(p.title)}${p.student_info_url ? `<br><a href="${esc(p.student_info_url)}" target="_blank" rel="noopener"><small>admission ↗</small></a>` : ''}</td><td>${esc(p.institution)}<br><small>${esc(p.location || '')}</small></td><td>${esc((p.languages || []).join(', '))}</td><td><span class="tag ${TIER[p.tier][0]}">${TIER[p.tier][1]}</span></td><td><small>${(p.notes || []).map(esc).join('<br>')}</small></td></tr>`).join('')}</table></div>
      <dl>${f('Nationality', x.nationality)}${f('Date of birth', x.date_of_birth)}${f('Certificate', [x.certificate_country, x.certificate_type, x.school_years ? x.school_years + ' years' : '', x.certificate_year].filter(Boolean).join(' · '))}${f('Average grade', x.grade_average)}${f('National exam', x.national_exam)}${f('Grades (scale ' + (x.grade_scale || 5) + ')', Object.entries(x.grades || {}).map(([k, v]) => k.replace('_', ' ') + ' ' + v).join(' · '))}
        ${f('University study', Number(x.uni_years) ? x.uni_years + ' year(s) · ' + (x.uni_field || '') : 'None')}${f('Degree', x.degree_level !== 'none' ? x.degree_level + ' · ' + (x.degree_field || '') : '')}${f('German / English', (x.german_level || 'none') + ' / ' + (x.english_level || 'none'))}${f('Language certificates', x.language_certificates)}
        ${f('Preparation programme OK', x.prep_ok ? 'Yes' : 'No')}${f('Wants', [x.target_level, (x.target_fields || []).join(', ')].filter(Boolean).join(' · '))}${f('Cities', (x.preferred_cities || []).join(', '))}${f('Start', x.start_semester)}${f('Interests', x.interests)}${f('Notes', x.notes)}</dl>
      <h4 style="margin:14px 0 4px">Documents (${(docs || []).length})</h4>${(docs || []).map(d => `<div style="font-size:14px;margin:4px 0">${esc(DK[d.kind] || d.kind)} · <a href="#" data-doc="${esc(d.storage_path)}">${esc(d.file_name || 'file')} ↗</a></div>`).join('') || '<p class="muted">No documents yet.</p>'}
      <label style="display:grid;gap:6px;margin-top:12px">Note to the student (shown at the top of the report)<textarea id="sNote" rows="2">${esc(x.report?.note || '')}</textarea></label>
      <label style="display:grid;gap:6px;margin-top:10px">Private staff notes (payment, contacts…)<textarea id="sStaff" rows="2">${esc(note?.staff_notes || '')}</textarea></label>
      <div class="at-bar"><button type="button" id="sSaveNote" class="btn alt">Save staff notes</button></div>
</div>`;
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    box.querySelectorAll('[data-doc]').forEach(a => a.onclick = async e => { e.preventDefault(); const { data, error } = await db().storage.from('study-austria').createSignedUrl(a.dataset.doc, 600); if (error) return alert(error.message); window.open(data.signedUrl, '_blank', 'noopener'); });
    $('sSaveNote').onclick = async () => { const { error } = await db().from('bov_at_student_staff').upsert({ student_id: x.id, staff_notes: $('sStaff').value.trim() || null, updated_at: new Date().toISOString() }); if (error) return alert(error.message); $('sSaveNote').textContent = 'Saved ✓'; };
    if ($('sPaid')) $('sPaid').onclick = async () => { if (!confirm('Mark this report as paid?')) return; const { error } = await db().from('bov_at_students').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', x.id); if (error) return alert(error.message); students(x.id); };
    $('sRelease').onclick = async () => {
      const excl = [...box.querySelectorAll('.sInc')].filter(c => !c.checked).map(c => c.value);
      const n = matches.length - excl.length;
      if (!confirm(`Release the report with ${n} programme(s) to ${x.email}? They will get an email.`)) return;
      const { error } = await db().rpc('bov_at_release_report', { p_student: x.id, p_note: $('sNote').value.trim() || null, p_exclude: excl });
      if (error) return alert('Not released: ' + error.message);
      try { await fn({ mode: 'notify_release', student_id: x.id }); } catch (e) { alert('Report released, but the email could not be sent: ' + e.message); }
      students(x.id);
    };
  }
  function rulesView() {
    $('atView').innerHTML = `<div class="at-card"><h4 style="margin:0 0 6px;color:#102d55">School certificates from Russia, Central Asia and the CIS — Bachelor's admission</h4>
      <p class="muted" style="margin:0 0 10px">From the Austrian ministry recommendation (ENIC NARIC Austria). Each university makes the final decision. Master's: a relevant Bachelor's degree. PhD: a relevant Master's or Diploma degree.</p>
      <div style="overflow:auto"><table class="at-t"><tr><th>Country</th><th>Certificate</th><th>National exam</th><th>Supplementary exams</th><th>Removed by</th><th>Legalisation</th></tr>
      ${rules.map(r => `<tr><td><strong>${esc(r.country)}</strong></td><td>${esc(r.certificate_names || '')}</td><td>${esc(r.entrance_test || '')}</td><td>${r.supplementary_exams_11y != null ? esc(r.supplementary_exams_11y) + ' after 11 years' : 'Individual check'}${r.supplementary_exams_10y != null ? '<br><small>' + esc(r.supplementary_exams_10y) + ' after 10 years</small>' : ''}</td><td>${r.study_years_waiver ? esc(r.study_years_waiver) + '–2 years of university study' : '—'}</td><td>${esc(r.legalisation || '')}</td></tr>
      <tr><td></td><td colspan="5" class="muted" style="font-size:12.5px">${esc(r.rule_summary || '')} ${r.source_url ? `<a href="${esc(r.source_url)}" target="_blank" rel="noopener">Source (${esc(r.source_date || '')}) ↗</a>` : ''}</td></tr>`).join('') || '<tr><td colspan="6">No rules yet. Run the Study in Austria SQL.</td></tr>'}</table></div></div>
      <div class="at-card"><h4 style="margin:0 0 6px;color:#102d55">Preparation programme (Vorstudienlehrgang)</h4>
      <p style="margin:0;font-size:14px">Students admitted with supplementary exams or without German C1 attend the University Preparation Programme (Vienna VWU, Graz VGUH run by the OeAD; Leoben runs its own) for up to <strong>4 semesters</strong>. German course entry needs at least <strong>A2</strong>. Once enrolled there, only its own German exam (EPD) counts as proof of German. Subjects: German, English, maths, physics, chemistry, biology, history, geography.</p></div>`;
  }
  async function collector() {
    $('atView').innerHTML = `<div class="at-card"><h4 style="margin:0 0 6px;color:#102d55">Programme collector</h4>
      <p class="muted" style="margin:0 0 8px">Reads studienwahl.at page by page (about 2,500 programmes; a few minutes per run of batches). Keep this tab open while it runs. Run a full refresh every few months.</p>
      <div id="cStatus" class="muted">Loading status…</div>
      <div class="at-bar"><button type="button" id="cStart">Start collection</button><button type="button" id="cRun" class="btn alt">Continue collecting</button><button type="button" id="cStop" class="btn alt" disabled>Stop</button>${admin() ? '<button type="button" id="cRefresh" class="btn alt">Full refresh</button>' : ''}</div>
      <div id="cLog" class="muted" style="font-size:13px"></div>
      <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">Test one page</summary><div class="at-bar"><input id="cUrl" style="flex:1;min-width:260px" value="https://www.studienwahl.at/studien/?page=1&per-page=10"><button type="button" id="cProbe" class="btn alt">Test</button></div><pre id="cOut" hidden></pre></details></div>`;
    const showStatus = s => { $('cStatus').innerHTML = `<strong>${(s.programmes || 0).toLocaleString('en-GB')}</strong> programmes stored · pages to read: <strong>${s.queue.todo}</strong> · read: ${s.queue.done} · errors: ${s.queue.error}`; };
    try { showStatus(await fn({ mode: 'status' })); } catch (e) { $('cStatus').textContent = e.message; }
    const log = t => { $('cLog').innerHTML = esc(t) + '<br>' + $('cLog').innerHTML.split('<br>').slice(0, 8).join('<br>'); };
    const run = async () => {
      collecting = true; $('cStop').disabled = false; $('cRun').disabled = true; $('cStart').disabled = true;
      try {
        while (collecting) {
          const j = await fn({ mode: 'batch', limit: 60 }); showStatus(j);
          log(`${new Date().toLocaleTimeString('en-GB')} · read ${j.read}, saved ${j.saved}, failed ${j.failed}`);
          if (!j.queue.todo) { log('Finished: no pages left to read.'); break; }
        }
      } catch (e) { log('Stopped: ' + e.message); }
      collecting = false; if ($('cStop')) { $('cStop').disabled = true; $('cRun').disabled = false; $('cStart').disabled = false; }
      load();
    };
    $('cStart').onclick = async () => { try { const j = await fn({ mode: 'seed' }); showStatus(j); log(`Started: ${j.seeded} starting links found.`); run(); } catch (e) { log(e.message); } };
    $('cRun').onclick = run;
    $('cStop').onclick = () => { collecting = false; log('Stopping after this batch…'); };
    if ($('cRefresh')) $('cRefresh').onclick = async () => { if (!confirm('Read every page again to update all programmes?')) return; try { const j = await fn({ mode: 'refresh' }); showStatus(j); run(); } catch (e) { log(e.message); } };
    $('cProbe').onclick = async () => { const o = $('cOut'); o.hidden = false; o.textContent = 'Reading…'; try { o.textContent = JSON.stringify(await fn({ mode: 'probe', url: $('cUrl').value.trim() }), null, 2); } catch (e) { o.textContent = e.message; } };
  }
  el.querySelectorAll('.at-tabs button').forEach(b => b.onclick = () => { if (map) { map.remove(); map = null; } tab = b.dataset.t; render(); });
  el._atRefresh = () => load().catch(() => {});
  (async () => { for (let i = 0; i < 60; i++) { try { if (opts.db()) break; } catch {} await new Promise(r => setTimeout(r, 500)); } load().catch(e => { $('atView').textContent = 'Cannot load: ' + e.message; }); })();
}
