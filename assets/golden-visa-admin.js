const GV_LL={ top: "Top division", second: "Second division", third_lower: "Third division or lower", amateur: "Amateur", none: "No current club" }, GV_CS={ professional: "Professional contract", semi_pro: "Semi-professional", free_agent: "Free agent", retired: "Retired", none: "No contract" }, GV_NT={ senior: "Senior national team", youth: "Youth national team (U17–U23)", none: "Never selected" };
// Knowledge Hub › Golden Visa — staff view of UAE Golden Visa applications (bov_gv_applications).
const FN = 'bov-golden-visa';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = d => d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const STATUS = [['received', 'Received'], ['eligibility_checked', 'Eligibility checked'], ['sent_to_partner', 'Sent to partner'], ['pre_approval', 'Pre-approval'], ['nomination_letter', 'Nomination letter'], ['travel', 'Travel to UAE'], ['medical_biometrics', 'Medical & biometrics'], ['visa_issued', 'Visa issued'], ['on_hold', 'On hold'], ['declined', 'Declined'], ['withdrawn', 'Withdrawn']];
const SL = Object.fromEntries(STATUS);
const RES = { strong: ['ok', 'Strong candidate'], review: ['warn', 'Needs review'], unlikely: ['bad', 'Unlikely for now'] };
const CSS = `
#gvRoot .gv-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:10px 0}
#gvRoot select,#gvRoot input,#gvRoot textarea{font:inherit;padding:9px;border:1px solid #ccd8e7;border-radius:7px}
#gvRoot .gv-list{border:1px solid #dce6f0;border-radius:10px;background:#fff;max-height:520px;overflow:auto}
#gvRoot .gv-item{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #dce6f0;background:#fff;padding:11px 13px;cursor:pointer;font:inherit;color:#14304f}
#gvRoot .gv-item:hover{background:#f4f8fd}#gvRoot .gv-item small{display:block;color:#5b6b7f;margin-top:2px}
#gvRoot .tag{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:#e8f0fa;color:#17365c;margin-left:6px}
#gvRoot .tag.ok{background:#e3f4ea;color:#155c32}#gvRoot .tag.warn{background:#fff3dc;color:#7a4b00}#gvRoot .tag.bad{background:#fde8e8;color:#8a1c1c}
#gvRoot .gv-card{border:1px solid #dce6f0;border-radius:12px;padding:18px;margin:14px 0;background:#fff}
#gvRoot dl{display:grid;grid-template-columns:200px 1fr;gap:6px 14px;margin:10px 0;font-size:14px}#gvRoot dt{color:#5b6b7f}#gvRoot dd{margin:0}
#gvRoot .gv-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
#gvRoot .gv-ev{font-size:13px;color:#5b6b7f;margin:4px 0}
@media(max-width:700px){#gvRoot dl{grid-template-columns:1fr}}
`;

export function mount(el, opts) {
  if (el.dataset.mounted) { el._gvRefresh?.(); return; }
  el.dataset.mounted = '1';
  const db = () => { let c = null; try { c = opts.db(); } catch {} if (!c) throw Error('Connecting…'); return c; };
  if (!document.getElementById('gvStyle')) { const s = document.createElement('style'); s.id = 'gvStyle'; s.textContent = CSS; document.head.appendChild(s); }
  el.innerHTML = `<div id="gvRoot">
   <p class="muted">Applications from <a href="/golden-visa.html" target="_blank" rel="noopener">blueoceanventures.co/golden-visa</a>. Every application comes to you first. Nothing is sent to the partner until you open it and click <strong>Send to partner</strong>.</p>
   <div class="gv-bar"><select id="gvStatus"><option value="">All statuses</option>${STATUS.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <select id="gvRes"><option value="">All eligibility results</option><option value="strong">Strong candidate</option><option value="review">Needs review</option><option value="unlikely">Unlikely for now</option></select>
    <input id="gvQ" type="search" placeholder="Search name, club, reference">
    <a class="btn" href="/golden-visa.html?by=staff" target="_blank" rel="noopener">+ New application for a player</a></div>
   <p class="muted" id="gvMeta">Loading…</p><div id="gvList"></div><div id="gvDetail"></div></div>`;
  const $ = id => el.querySelector('#' + id);
  let rows = [];

  async function fn(body) {
    const { data: { session } } = await db().auth.getSession();
    const r = await fetch(opts.url + '/functions/v1/' + FN, { method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token, apikey: opts.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw Error(j.error || 'Service error ' + r.status);
    return j;
  }
  async function load() {
    const { data, error } = await db().from('bov_gv_applications').select('*').order('created_at', { ascending: false }).limit(1000);
    if (error) { $('gvMeta').textContent = /relation|does not exist/.test(error.message) ? 'Run the Golden Visa SQL first.' : 'Cannot load applications: ' + error.message; return; }
    rows = data || []; list();
  }
  function list() {
    const st = $('gvStatus').value, rs = $('gvRes').value, q = $('gvQ').value.trim().toLowerCase();
    const f = rows.filter(r => (!st || r.status === st) && (!rs || r.eligibility_result === rs) && (!q || [r.full_name, r.current_club, r.reference, r.nationality, r.email].join(' ').toLowerCase().includes(q)));
    $('gvMeta').textContent = `${f.length} of ${rows.length} applications`;
    $('gvList').innerHTML = f.length ? '<div class="gv-list">' + f.map(r => `<button type="button" class="gv-item" data-id="${r.id}">${esc(r.full_name)}<span class="tag ${RES[r.eligibility_result][0]}">${RES[r.eligibility_result][1]} · ${r.eligibility_score}</span><span class="tag">${esc(SL[r.status] || r.status)}</span><small>${esc(r.reference)} · ${esc([r.nationality, r.current_club, r.league].filter(Boolean).join(' · '))} · ${esc(day(r.created_at))}</small></button>`).join('') + '</div>' : '';
  }
  async function open(id) {
    const a = rows.find(r => r.id === id); if (!a) return;
    const { data: ev } = await db().from('bov_gv_events').select('*').eq('application_id', id).order('created_at', { ascending: false });
    const f = (k, v) => v === null || v === undefined || v === '' ? '' : `<dt>${k}</dt><dd>${esc(v)}</dd>`;
    $('gvDetail').innerHTML = `<div class="gv-card"><h3 style="margin:0">${esc(a.full_name)} <span class="tag ${RES[a.eligibility_result][0]}">${RES[a.eligibility_result][1]} · ${a.eligibility_score}/100</span></h3>
     <p class="muted" style="margin:4px 0">${esc(a.reference)} · received ${esc(day(a.created_at))}${a.partner_sent_at ? ' · sent to partner ' + esc(day(a.partner_sent_at)) : ''}</p>
     <p style="margin:8px 0">${(a.eligibility_reasons || []).map(esc).join(' · ')}</p>
     <div class="gv-actions"><label>Status <select id="gvSet">${STATUS.map(([k, v]) => `<option value="${k}" ${k === a.status ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <button type="button" id="gvSend">${a.partner_sent_at ? 'Send to partner again' : 'Send to partner'}</button><button type="button" id="gvDocs" class="btn alt">Open documents</button></div>
     <div id="gvDocList"></div>
     <dl>${f('Email', a.email)}${f('Phone', a.phone)}${f('Nationality', a.nationality)}${f('Date of birth', a.date_of_birth)}${f('Residence', a.country_of_residence)}
      ${f('Sport / position', [a.sport, a.position].filter(Boolean).join(' · '))}${f('Club / league', [a.current_club, a.league].filter(Boolean).join(' · '))}${f('League level', GV_LL[a.league_level] || a.league_level)}${f('Contract', GV_CS[a.contract_status] || a.contract_status)}
      ${f('National team', [GV_NT[a.national_team] || a.national_team, a.national_team_caps ? a.national_team_caps + ' caps' : ''].filter(Boolean).join(' · '))}${f('International competitions', a.international_competitions ? (a.competitions_detail || 'Yes') : 'No')}
      ${f('Titles / awards', a.titles_awards)}${f('Years professional', a.years_professional)}${f('Profile link', a.profile_url)}${f('Family to include', a.family_members ? a.family_members + ' — ' + (a.family_detail || '') : '')}
      ${f('Submitted by', a.submitted_by + (a.agent_name ? ' — ' + [a.agent_name, a.agent_email, a.agent_phone].filter(Boolean).join(', ') : ''))}${f('Applicant notes', a.notes)}${f('Language', a.language)}</dl>
     <label style="display:grid;gap:6px">Staff notes<textarea id="gvNotes" rows="3">${esc(a.staff_notes || '')}</textarea></label>
     <div class="gv-actions"><button type="button" id="gvSaveNotes">Save notes</button></div>
     <h4 style="margin:14px 0 4px">History</h4>${(ev || []).map(e => `<p class="gv-ev">${esc(day(e.created_at))} · ${esc(e.kind)} · ${esc(e.detail || '')}</p>`).join('') || '<p class="gv-ev">No events yet.</p>'}</div>`;
    $('gvDetail').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('gvSet').onchange = async e => { const { error } = await db().from('bov_gv_applications').update({ status: e.target.value }).eq('id', id); if (error) return alert('Not saved: ' + error.message); a.status = e.target.value; list(); open(id); };
    $('gvSaveNotes').onclick = async () => { const v = $('gvNotes').value.trim() || null; const { error } = await db().from('bov_gv_applications').update({ staff_notes: v }).eq('id', id); if (error) return alert('Not saved: ' + error.message); a.staff_notes = v; $('gvSaveNotes').textContent = 'Saved ✓'; };
    $('gvSend').onclick = async () => { if (!confirm('Email this application and secure document links to the partner?')) return; const b = $('gvSend'); b.disabled = true; try { await fn({ action: 'send_partner', id }); await load(); open(id); } catch (err) { alert('Not sent: ' + err.message); b.disabled = false; } };
    $('gvDocs').onclick = async () => { try { const j = await fn({ action: 'doc_links', id }); $('gvDocList').innerHTML = (j.links || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener" style="margin-right:14px">${esc(l.label)} ↗</a>`).join('') + '<p class="muted" style="font-size:12px">Links valid 10 minutes.</p>'; } catch (err) { alert(err.message); } };
  }
  ['gvStatus', 'gvRes'].forEach(k => $(k).onchange = list); $('gvQ').oninput = list;
  el.addEventListener('click', e => { const b = e.target.closest('.gv-item'); if (b) open(b.dataset.id); });
  el._gvRefresh = () => load().catch(() => {});
  (async () => { for (let i = 0; i < 60; i++) { try { if (opts.db()) break; } catch {} await new Promise(r => setTimeout(r, 500)); } load().catch(e => { $('gvMeta').textContent = 'Cannot load: ' + e.message; }); })();
}
