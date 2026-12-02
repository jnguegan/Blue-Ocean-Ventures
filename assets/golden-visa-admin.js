const GV_LL={ top: "Top division", second: "Second division", third_lower: "Third division or lower", amateur: "Amateur", none: "No current club" }, GV_CS={ professional: "Professional contract", semi_pro: "Semi-professional", free_agent: "Free agent", retired: "Retired", none: "No contract" }, GV_NT={ senior: "Senior national team", youth: "Youth national team (U17–U23)", none: "Never selected" };
// Knowledge Hub › Golden Visa — staff view of UAE Golden Visa applications (bov_gv_applications).
const FN = 'bov-golden-visa';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = d => d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const STATUS = [['received', 'Received'], ['eligibility_checked', 'Eligibility checked'], ['sent_to_partner', 'Sent to partner'], ['pre_approval', 'Pre-approval'], ['nomination_letter', 'Nomination letter'], ['travel', 'Travel to UAE'], ['medical_biometrics', 'Medical & biometrics'], ['visa_issued', 'Visa issued'], ['on_hold', 'On hold'], ['declined', 'Declined'], ['withdrawn', 'Withdrawn']];
const SL = Object.fromEntries(STATUS);
const SERV = [['golden_visa', 'Golden Visa'], ['company_setup', 'Company setup & banking'], ['real_estate', 'Real estate']];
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
#gvRoot .gv-pt{width:100%;border-collapse:collapse;font-size:14px;margin:8px 0}#gvRoot .gv-pt td,#gvRoot .gv-pt th{padding:7px 8px;border-bottom:1px solid #dce6f0;text-align:left;vertical-align:top}#gvRoot .gv-pt .off{color:#8a97a8}
#gvRoot .gv-pf{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin:8px 0}
#gvRoot .gv-ev{font-size:13px;color:#5b6b7f;margin:4px 0}
@media(max-width:700px){#gvRoot dl{grid-template-columns:1fr}}
`;

export function mount(el, opts) {
  if (el.dataset.mounted) { el._gvRefresh?.(); return; }
  el.dataset.mounted = '1';
  const db = () => { let c = null; try { c = opts.db(); } catch {} if (!c) throw Error('Connecting…'); return c; };
  if (!document.getElementById('gvStyle')) { const s = document.createElement('style'); s.id = 'gvStyle'; s.textContent = CSS; document.head.appendChild(s); }
  el.innerHTML = `<div id="gvRoot">
   <p class="muted">Applications from <a href="/golden-visa.html" target="_blank" rel="noopener">blueoceanventures.co/golden-visa</a>. Every application comes to you first. Nothing goes to a partner until you open it, choose the partner and click <strong>Send</strong>. You get a copy of every referral.</p>
   <div class="gv-bar"><select id="gvStatus"><option value="">All statuses</option>${STATUS.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <select id="gvRes"><option value="">All eligibility results</option><option value="strong">Strong candidate</option><option value="review">Needs review</option><option value="unlikely">Unlikely for now</option></select>
    <select id="gvPart"><option value="">All partners</option><option value="-">Not sent yet</option></select>
    <input id="gvQ" type="search" placeholder="Search name, club, reference">
    <button type="button" id="gvPartBtn" class="btn alt">Partners</button>
    <a class="btn" href="/golden-visa.html?by=staff" target="_blank" rel="noopener">+ New application for a player</a></div>
   <div id="gvPartners" hidden></div><p class="muted" id="gvMeta">Loading…</p><div id="gvList"></div><div id="gvDetail"></div></div>`;
  const $ = id => el.querySelector('#' + id);
  let rows = [], partners = [];
  const admin = () => { try { return !!opts.isAdmin?.(); } catch { return false; } };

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
    rows = data || [];
    const p = await db().from('bov_partners').select('*').order('name');
    partners = p.error ? [] : (p.data || []);
    const cur = $('gvPart').value;
    $('gvPart').innerHTML = '<option value="">All partners</option><option value="-">Not sent yet</option>' + partners.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
    $('gvPart').value = cur; list(); if (!$('gvPartners').hidden) partnerPanel();
  }
  function partnerPanel(edit) {
    const box = $('gvPartners'), ad = admin();
    const form = (x = {}) => `<div class="gv-pf"><input id="pfName" placeholder="Partner name" value="${esc(x.name || '')}"><input id="pfEmail" type="email" placeholder="Referral email" value="${esc(x.email || '')}"><input id="pfContact" placeholder="Contact person (optional)" value="${esc(x.contact_name || '')}"></div>
      <div class="gv-actions">${SERV.map(([k, v]) => `<label><input type="checkbox" class="pfServ" value="${k}" ${(x.services || ['golden_visa']).includes(k) ? 'checked' : ''}> ${v}</label>`).join('')}</div>
      <input id="pfNotes" placeholder="Private notes (optional)" value="${esc(x.notes || '')}" style="width:100%;box-sizing:border-box">
      <div class="gv-actions"><button type="button" id="pfSave" data-id="${x.id || ''}">${x.id ? 'Save partner' : 'Add partner'}</button>${x.id ? '<button type="button" id="pfCancel" class="btn alt">Cancel</button>' : ''}</div>`;
    const ed = edit ? partners.find(p => p.id === edit) : null;
    box.innerHTML = `<div class="gv-card"><h3 style="margin:0 0 4px">Partners</h3><p class="muted" style="margin:0">Private to staff. Choose one of these when you send an application.</p>
      ${partners.length ? `<table class="gv-pt"><tr><th>Partner</th><th>Email</th><th>Services</th><th>Sent</th><th></th></tr>${partners.map(x => `<tr class="${x.active ? '' : 'off'}"><td><strong>${esc(x.name)}</strong>${x.active ? '' : ' (inactive)'}${x.contact_name ? '<br><small>' + esc(x.contact_name) + '</small>' : ''}${x.notes ? '<br><small>' + esc(x.notes) + '</small>' : ''}</td><td>${esc(x.email)}</td><td>${(x.services || []).map(k => esc((SERV.find(s => s[0] === k) || [k, k])[1])).join(', ')}</td><td>${rows.filter(r => r.partner_id === x.id).length}</td><td>${ad ? `<button type="button" class="btn alt pEdit" data-id="${x.id}">Edit</button> <button type="button" class="btn alt pTog" data-id="${x.id}">${x.active ? 'Deactivate' : 'Activate'}</button>` : ''}</td></tr>`).join('')}</table>` : '<p>No partners yet.</p>'}
      ${ad ? '<h4 style="margin:14px 0 4px">' + (ed ? 'Edit ' + esc(ed.name) : 'Add a partner') + '</h4>' + form(ed || {}) : '<p class="muted">Only admins can add or change partners.</p>'}</div>`;
    box.querySelectorAll('.pEdit').forEach(b => b.onclick = () => partnerPanel(b.dataset.id));
    box.querySelectorAll('.pTog').forEach(b => b.onclick = async () => { const x = partners.find(p => p.id === b.dataset.id); const { error } = await db().from('bov_partners').update({ active: !x.active }).eq('id', x.id); if (error) return alert('Not saved: ' + error.message); load(); });
    if (!ad) return;
    if (ed) box.querySelector('#pfCancel').onclick = () => partnerPanel();
    box.querySelector('#pfSave').onclick = async () => {
      const v = { name: box.querySelector('#pfName').value.trim(), email: box.querySelector('#pfEmail').value.trim().toLowerCase(), contact_name: box.querySelector('#pfContact').value.trim() || null, notes: box.querySelector('#pfNotes').value.trim() || null, services: [...box.querySelectorAll('.pfServ:checked')].map(c => c.value) };
      if (v.name.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) return alert('Enter a partner name and a valid email.');
      if (!v.services.length) return alert('Tick at least one service.');
      const id = box.querySelector('#pfSave').dataset.id;
      const { error } = id ? await db().from('bov_partners').update(v).eq('id', id) : await db().from('bov_partners').insert(v);
      if (error) return alert('Not saved: ' + error.message);
      partnerPanel(); load();
    };
  }
  function list() {
    const st = $('gvStatus').value, rs = $('gvRes').value, pt = $('gvPart').value, q = $('gvQ').value.trim().toLowerCase();
    const f = rows.filter(r => (!st || r.status === st) && (!rs || r.eligibility_result === rs) && (!pt || (pt === '-' ? !r.partner_id && !r.partner_sent_at : r.partner_id === pt)) && (!q || [r.full_name, r.current_club, r.reference, r.nationality, r.email].join(' ').toLowerCase().includes(q)));
    $('gvMeta').textContent = `${f.length} of ${rows.length} applications`;
    $('gvList').innerHTML = f.length ? '<div class="gv-list">' + f.map(r => `<button type="button" class="gv-item" data-id="${r.id}">${esc(r.full_name)}<span class="tag ${RES[r.eligibility_result][0]}">${RES[r.eligibility_result][1]} · ${r.eligibility_score}</span><span class="tag">${esc(SL[r.status] || r.status)}</span>${r.partner_name ? `<span class="tag">→ ${esc(r.partner_name)}</span>` : ''}<small>${esc(r.reference)} · ${esc([r.nationality, r.current_club, r.league].filter(Boolean).join(' · '))} · ${esc(day(r.created_at))}</small></button>`).join('') + '</div>' : '';
  }
  function gvPick(a) {
    const ok = partners.filter(p => p.active && (p.services || []).includes('golden_visa'));
    if (!ok.length) return '<span class="muted">No Golden Visa partner yet. Add one under <strong>Partners</strong>.</span>';
    return `<label>Send to <select id="gvTo"><option value="">Choose partner…</option>${ok.map(p => `<option value="${p.id}" ${p.id === a.partner_id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label><button type="button" id="gvSend">${a.partner_sent_at ? 'Send again' : 'Send'}</button>`;
  }
  async function open(id) {
    const a = rows.find(r => r.id === id); if (!a) return;
    const { data: ev } = await db().from('bov_gv_events').select('*').eq('application_id', id).order('created_at', { ascending: false });
    const f = (k, v) => v === null || v === undefined || v === '' ? '' : `<dt>${k}</dt><dd>${esc(v)}</dd>`;
    $('gvDetail').innerHTML = `<div class="gv-card"><h3 style="margin:0">${esc(a.full_name)} <span class="tag ${RES[a.eligibility_result][0]}">${RES[a.eligibility_result][1]} · ${a.eligibility_score}/100</span></h3>
     <p class="muted" style="margin:4px 0">${esc(a.reference)} · received ${esc(day(a.created_at))}${a.partner_sent_at ? ' · sent to ' + esc(a.partner_name || 'partner') + ' ' + esc(day(a.partner_sent_at)) : ''}</p>
     <p style="margin:8px 0">${(a.eligibility_reasons || []).map(esc).join(' · ')}</p>
     <div class="gv-actions"><label>Status <select id="gvSet">${STATUS.map(([k, v]) => `<option value="${k}" ${k === a.status ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      ${gvPick(a)}<button type="button" id="gvDocs" class="btn alt">Open documents</button></div>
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
    if ($('gvSend')) $('gvSend').onclick = async () => { const pid = $('gvTo').value; if (!pid) return alert('Choose a partner first.'); const p = partners.find(x => x.id === pid); if (!confirm(`Email this application and secure document links to ${p.name} (${p.email})? You will get a copy.`)) return; const b = $('gvSend'); b.disabled = true; try { await fn({ action: 'send_partner', id, partner_id: pid }); await load(); open(id); } catch (err) { alert('Not sent: ' + err.message); b.disabled = false; } };
    $('gvDocs').onclick = async () => { try { const j = await fn({ action: 'doc_links', id }); $('gvDocList').innerHTML = (j.links || []).map(l => `<a href="${esc(l.url)}" target="_blank" rel="noopener" style="margin-right:14px">${esc(l.label)} ↗</a>`).join('') + '<p class="muted" style="font-size:12px">Links valid 10 minutes.</p>'; } catch (err) { alert(err.message); } };
  }
  ['gvStatus', 'gvRes', 'gvPart'].forEach(k => $(k).onchange = list);
  $('gvPartBtn').onclick = () => { const b = $('gvPartners'); b.hidden = !b.hidden; if (!b.hidden) partnerPanel(); }; $('gvQ').oninput = list;
  el.addEventListener('click', e => { const b = e.target.closest('.gv-item'); if (b) open(b.dataset.id); });
  el._gvRefresh = () => load().catch(() => {});
  (async () => { for (let i = 0; i < 60; i++) { try { if (opts.db()) break; } catch {} await new Promise(r => setTimeout(r, 500)); } load().catch(e => { $('gvMeta').textContent = 'Cannot load: ' + e.message; }); })();
}
