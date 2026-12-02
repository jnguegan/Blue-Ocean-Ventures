// Knowledge Hub › UAE Services — staff view of "Invest & Set Up in the UAE" requests (bov_uae_requests).
const FN = 'bov-uae-services';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const day = d => d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
const SVC = { company_setup: 'Company formation', foundation: 'Foundation', bank_account: 'Bank account', real_estate: 'Real estate' };
const PARTNER_SVC = { company_setup: 'company_setup', foundation: 'company_setup', bank_account: 'company_setup', real_estate: 'real_estate' };
const PSERV = [['golden_visa', 'Golden Visa'], ['company_setup', 'Company setup & banking'], ['real_estate', 'Real estate']];
const STATUS = [['received', 'Received'], ['under_review', 'Under review'], ['documents_requested', 'Documents requested'], ['documents_received', 'Documents received'], ['sent_to_partner', 'Sent to partner'], ['in_progress', 'In progress'], ['completed', 'Completed'], ['on_hold', 'On hold'], ['declined', 'Declined'], ['withdrawn', 'Withdrawn']];
const SL = Object.fromEntries(STATUS);
const DOCS = ['Passport (colour scan)', 'Passport-size photo (white background)', 'Proof of address (less than 3 months old)', 'Bank reference letter', 'Bank statements (last 6 months)', 'Source of funds evidence', 'CV / professional profile', 'Business plan', 'Existing company documents (licence, articles)', 'Emirates ID / UAE visa (if any)'];
const DSTAT = { requested: ['', 'Waiting for client'], ready: ['', 'Client uploading · not sent yet'], uploaded: ['warn', 'Sent · to check'], accepted: ['ok', 'Accepted'], rejected: ['bad', 'Asked again'] };
const LB = {
  co_jurisdiction: { free_zone: 'Free zone', mainland: 'Mainland', offshore: 'Offshore', advise: 'Advise' },
  co_emirate: { dubai: 'Dubai', abu_dhabi: 'Abu Dhabi', sharjah: 'Sharjah', rak: 'Ras Al Khaimah', ajman: 'Ajman', other: 'Other', advise: 'Advise' },
  co_office: { flexi: 'Flexi-desk', office: 'Physical office', virtual: 'Virtual office', advise: 'Advise' },
  fd_purpose: { asset_protection: 'Asset protection', succession: 'Succession planning', charity: 'Charity / philanthropy', holding: 'Holding structure', other: 'Other' },
  bk_type: { personal: 'Personal', business: 'Business', both: 'Personal and business' },
  bk_turnover: { under_500k: 'Under AED 500k', '500k_2m': 'AED 500k–2M', '2m_10m': 'AED 2–10M', over_10m: 'Over AED 10M', na: 'Not applicable' },
  re_purpose: { own_use: 'To live in', rental: 'Rental income', resale: 'Resale', golden_visa: 'Investor Golden Visa' },
  re_budget: { under_1m: 'Under AED 1M', '1m_2m': 'AED 1–2M', '2m_5m': 'AED 2–5M', '5m_10m': 'AED 5–10M', over_10m: 'Over AED 10M' },
  re_type: { apartment: 'Apartment', villa: 'Villa', townhouse: 'Townhouse', office: 'Office / commercial', land: 'Land', other: 'Other' },
  re_status: { ready: 'Ready', off_plan: 'Off-plan', either: 'Either' },
  re_payment: { cash: 'Cash', mortgage: 'Mortgage', undecided: 'Undecided' },
  timeline: { asap: 'As soon as possible', '1_3m': 'Within 1–3 months', '3_6m': 'Within 3–6 months', '6m_plus': '6 months or more', exploring: 'Just exploring' },
};
const lb = (k, v) => v === null || v === undefined || v === '' ? '' : (LB[k]?.[v] ?? v);
const CSS = `
#uaeRoot .u-bar{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:10px 0}
#uaeRoot select,#uaeRoot input,#uaeRoot textarea{font:inherit;padding:9px;border:1px solid #ccd8e7;border-radius:7px}
#uaeRoot .u-list{border:1px solid #dce6f0;border-radius:10px;background:#fff;max-height:520px;overflow:auto}
#uaeRoot .u-item{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #dce6f0;background:#fff;padding:11px 13px;cursor:pointer;font:inherit;color:#14304f}
#uaeRoot .u-item:hover{background:#f4f8fd}#uaeRoot .u-item small{display:block;color:#5b6b7f;margin-top:2px}
#uaeRoot .tag{display:inline-block;font-size:11px;font-weight:700;padding:2px 8px;border-radius:999px;background:#e8f0fa;color:#17365c;margin-left:6px}
#uaeRoot .tag.ok{background:#e3f4ea;color:#155c32}#uaeRoot .tag.warn{background:#fff3dc;color:#7a4b00}#uaeRoot .tag.bad{background:#fde8e8;color:#8a1c1c}#uaeRoot .tag.gold{background:#fff3dc;color:#5a3f05}
#uaeRoot .u-card{border:1px solid #dce6f0;border-radius:12px;padding:18px;margin:14px 0;background:#fff}
#uaeRoot dl{display:grid;grid-template-columns:200px 1fr;gap:6px 14px;margin:10px 0;font-size:14px}#uaeRoot dt{color:#5b6b7f}#uaeRoot dd{margin:0;white-space:pre-wrap}
#uaeRoot .u-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0;align-items:center}
#uaeRoot .u-doc{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;border:1px solid #dce6f0;border-radius:9px;padding:9px 12px;margin:6px 0;font-size:14px}
#uaeRoot .u-doc small{color:#5b6b7f}
#uaeRoot .u-req{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:4px 14px;margin:8px 0;font-size:14px}
#uaeRoot .u-req label{display:flex;gap:8px;align-items:flex-start}#uaeRoot .u-req input{width:auto;padding:0;margin-top:4px}
#uaeRoot .u-pt{width:100%;border-collapse:collapse;font-size:14px;margin:8px 0}#uaeRoot .u-pt td,#uaeRoot .u-pt th{padding:7px 8px;border-bottom:1px solid #dce6f0;text-align:left;vertical-align:top}#uaeRoot .u-pt .off{color:#8a97a8}
#uaeRoot .u-pf{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin:8px 0}
#uaeRoot .u-ev{font-size:13px;color:#5b6b7f;margin:4px 0}
@media(max-width:700px){#uaeRoot dl{grid-template-columns:1fr}}
`;

export function mount(el, opts) {
  if (el.dataset.mounted) { el._uRefresh?.(); return; }
  el.dataset.mounted = '1';
  const db = () => { let c = null; try { c = opts.db(); } catch {} if (!c) throw Error('Connecting…'); return c; };
  const admin = () => { try { return !!opts.isAdmin?.(); } catch { return false; } };
  if (!document.getElementById('uaeStyle')) { const s = document.createElement('style'); s.id = 'uaeStyle'; s.textContent = CSS; document.head.appendChild(s); }
  el.innerHTML = `<div id="uaeRoot">
   <p class="muted">Requests from <a href="/uae-services.html" target="_blank" rel="noopener">blueoceanventures.co/uae-services</a>. Review each one, ask the client for documents (they upload them in their Client Dashboard), then choose the partner and click <strong>Send</strong>. Nothing goes to a partner automatically.</p>
   <div class="u-bar"><select id="uStatus"><option value="">All statuses</option>${STATUS.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <select id="uSvc"><option value="">All services</option>${Object.entries(SVC).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <select id="uPart"><option value="">All partners</option></select>
    <input id="uQ" type="search" placeholder="Search name, email, reference">
    <button type="button" id="uPartBtn" class="btn alt">Partners</button></div>
   <div id="uPartners" hidden></div><p class="muted" id="uMeta">Loading…</p><div id="uList"></div><div id="uDetail"></div></div>`;
  const $ = id => el.querySelector('#' + id);
  let rows = [], partners = [];

  async function fn(body) {
    const { data: { session } } = await db().auth.getSession();
    const r = await fetch(opts.url + '/functions/v1/' + FN, { method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token, apikey: opts.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.ok === false) throw Error(j.error || 'Service error ' + r.status);
    return j;
  }
  async function load() {
    const { data, error } = await db().from('bov_uae_requests').select('*').order('created_at', { ascending: false }).limit(1000);
    if (error) { $('uMeta').textContent = /relation|does not exist/.test(error.message) ? 'Run the UAE services SQL first.' : 'Cannot load requests: ' + error.message; return; }
    rows = data || [];
    const p = await db().from('bov_partners').select('*').order('name');
    partners = p.error ? [] : (p.data || []);
    const cur = $('uPart').value;
    $('uPart').innerHTML = '<option value="">All partners</option><option value="-">Not sent yet</option>' + partners.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
    $('uPart').value = cur; list(); if (!$('uPartners').hidden) partnerPanel();
  }
  function list() {
    const st = $('uStatus').value, sv = $('uSvc').value, pt = $('uPart').value, q = $('uQ').value.trim().toLowerCase();
    const f = rows.filter(r => (!st || r.status === st) && (!sv || (r.services || []).includes(sv)) && (!pt || (pt === '-' ? !r.partner_id && !r.partner_sent_at : r.partner_id === pt)) && (!q || [r.full_name, r.email, r.reference, r.company_name, r.nationality].join(' ').toLowerCase().includes(q)));
    $('uMeta').textContent = `${f.length} of ${rows.length} requests`;
    $('uList').innerHTML = f.length ? '<div class="u-list">' + f.map(r => `<button type="button" class="u-item" data-id="${r.id}">${esc(r.full_name)}${(r.services || []).map(k => `<span class="tag gold">${esc(SVC[k] || k)}</span>`).join('')}<span class="tag">${esc(SL[r.status] || r.status)}</span>${r.partner_name ? `<span class="tag">→ ${esc(r.partner_name)}</span>` : ''}<small>${esc(r.reference)} · ${esc(day(r.created_at))}${r.summary ? ' · ' + esc(r.summary) : ''}</small></button>`).join('') + '</div>' : '';
  }
  function partnerPanel(edit) {
    const box = $('uPartners'), ad = admin();
    const ed = edit ? partners.find(p => p.id === edit) : null, x = ed || {};
    box.innerHTML = `<div class="u-card"><h3 style="margin:0 0 4px">Partners</h3><p class="muted" style="margin:0">Private to staff. Tick the services each partner handles; only matching partners are offered when you send a request. The same list is used for Golden Visa.</p>
      ${partners.length ? `<table class="u-pt"><tr><th>Partner</th><th>Email</th><th>Services</th><th></th></tr>${partners.map(p => `<tr class="${p.active ? '' : 'off'}"><td><strong>${esc(p.name)}</strong>${p.active ? '' : ' (inactive)'}${p.contact_name ? '<br><small>' + esc(p.contact_name) + '</small>' : ''}${p.notes ? '<br><small>' + esc(p.notes) + '</small>' : ''}</td><td>${esc(p.email)}</td><td>${(p.services || []).map(k => esc((PSERV.find(s => s[0] === k) || [k, k])[1])).join(', ')}</td><td>${ad ? `<button type="button" class="btn alt pEdit" data-id="${p.id}">Edit</button> <button type="button" class="btn alt pTog" data-id="${p.id}">${p.active ? 'Deactivate' : 'Activate'}</button>` : ''}</td></tr>`).join('')}</table>` : '<p>No partners yet.</p>'}
      ${ad ? `<h4 style="margin:14px 0 4px">${ed ? 'Edit ' + esc(ed.name) : 'Add a partner'}</h4>
      <div class="u-pf"><input id="pfName" placeholder="Partner name" value="${esc(x.name || '')}"><input id="pfEmail" type="email" placeholder="Referral email" value="${esc(x.email || '')}"><input id="pfContact" placeholder="Contact person (optional)" value="${esc(x.contact_name || '')}"></div>
      <div class="u-actions">${PSERV.map(([k, v]) => `<label><input type="checkbox" class="pfServ" value="${k}" ${(x.services || []).includes(k) ? 'checked' : ''}> ${v}</label>`).join('')}</div>
      <input id="pfNotes" placeholder="Private notes (optional)" value="${esc(x.notes || '')}" style="width:100%;box-sizing:border-box">
      <div class="u-actions"><button type="button" id="pfSave" data-id="${x.id || ''}">${ed ? 'Save partner' : 'Add partner'}</button>${ed ? '<button type="button" id="pfCancel" class="btn alt">Cancel</button>' : ''}</div>` : '<p class="muted">Only admins can add or change partners.</p>'}</div>`;
    box.querySelectorAll('.pEdit').forEach(b => b.onclick = () => partnerPanel(b.dataset.id));
    box.querySelectorAll('.pTog').forEach(b => b.onclick = async () => { const p = partners.find(y => y.id === b.dataset.id); const { error } = await db().from('bov_partners').update({ active: !p.active }).eq('id', p.id); if (error) return alert('Not saved: ' + error.message); load(); });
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
  function pick(a) {
    const need = new Set((a.services || []).map(s => PARTNER_SVC[s]));
    const ok = partners.filter(p => p.active && (p.services || []).some(s => need.has(s)));
    if (!ok.length) return '<span class="muted">No partner for these services yet. Add one under <strong>Partners</strong>.</span>';
    return `<label>Send to <select id="uTo"><option value="">Choose partner…</option>${ok.map(p => `<option value="${p.id}" ${p.id === a.partner_id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label><button type="button" id="uSend">${a.partner_sent_at ? 'Send again' : 'Send'}</button>`;
  }
  async function open(id) {
    const a = rows.find(r => r.id === id); if (!a) return;
    const [{ data: ev }, { data: docs }] = await Promise.all([
      db().from('bov_uae_events').select('*').eq('request_id', id).order('created_at', { ascending: false }),
      db().from('bov_uae_documents').select('*').eq('request_id', id).order('created_at')]);
    const d = a.details || {}, s = a.services || [];
    const f = (k, v) => v === null || v === undefined || v === '' ? '' : `<dt>${k}</dt><dd>${esc(v)}</dd>`;
    $('uDetail').innerHTML = `<div class="u-card"><h3 style="margin:0">${esc(a.full_name)} ${s.map(k => `<span class="tag gold">${esc(SVC[k] || k)}</span>`).join('')}</h3>
     <p class="muted" style="margin:4px 0">${esc(a.reference)} · received ${esc(day(a.created_at))}${a.partner_sent_at ? ' · sent to ' + esc(a.partner_name || 'partner') + ' ' + esc(day(a.partner_sent_at)) : ''}</p>
     <p style="margin:8px 0"><strong>${esc(a.summary || '')}</strong></p>
     <div class="u-actions"><label>Status <select id="uSet">${STATUS.map(([k, v]) => `<option value="${k}" ${k === a.status ? 'selected' : ''}>${v}</option>`).join('')}</select></label>${pick(a)}</div>
     <dl>${f('Email', a.email)}${f('Phone', a.phone)}${f('Applying as', a.applicant_type === 'company' ? 'Company — ' + (a.company_name || '') : 'Individual')}${f('Nationality', a.nationality)}${f('Residence', a.country_of_residence)}
      ${f('Business activity', d.co_activity)}${f('Company type', lb('co_jurisdiction', d.co_jurisdiction))}${f('Emirate', lb('co_emirate', d.co_emirate))}${f('Shareholders', d.co_shareholders)}${f('Residence visas', d.co_visas)}${f('Office', lb('co_office', d.co_office))}${s.includes('company_setup') ? f('Company abroad', d.co_existing ? (d.co_existing_country || 'Yes') : 'No') : ''}
      ${f('Foundation purpose', lb('fd_purpose', d.fd_purpose))}${f('Assets to hold', d.fd_assets)}${f('Beneficiaries', d.fd_beneficiaries)}
      ${f('Bank account', lb('bk_type', d.bk_type))}${f('Expected turnover', lb('bk_turnover', d.bk_turnover))}
      ${f('Property purpose', lb('re_purpose', d.re_purpose))}${f('Budget', lb('re_budget', d.re_budget))}${f('Property type', lb('re_type', d.re_type))}${f('Bedrooms', d.re_bedrooms)}${f('Preferred areas', d.re_areas)}${f('Ready / off-plan', lb('re_status', d.re_status))}${f('Payment', lb('re_payment', d.re_payment))}
      ${f('Timeline', lb('timeline', a.timeline))}${f('Source of funds', a.source_of_funds)}${f('How they heard of us', a.how_heard)}${f('Client notes', a.notes)}${f('Language', a.language)}${f('Client account', a.user_id ? 'Signed in when applying' : 'Matched by email once they sign up')}</dl>
     <h4 style="margin:16px 0 4px">Documents</h4>
     ${(docs || []).map(x => `<div class="u-doc"><div><strong>${esc(x.label)}</strong><span class="tag ${DSTAT[x.status][0]}">${DSTAT[x.status][1]}</span>${x.note ? '<br><small>' + esc(x.note) + '</small>' : ''}${x.file_name ? `<br><small>${esc(x.file_name)} · ${esc(day(x.uploaded_at))}</small>` : ''}${x.review_note ? '<br><small>Note: ' + esc(x.review_note) + '</small>' : ''}</div>
       <div class="u-actions" style="margin:0">${x.storage_path && x.status !== 'ready' ? `<button type="button" class="btn alt dOpen" data-id="${x.id}">Open</button>` : ''}${x.status === 'uploaded' ? `<button type="button" class="dOk" data-id="${x.id}">Accept</button><button type="button" class="btn alt dNo" data-id="${x.id}">Ask again</button>` : ''}${x.status === 'accepted' ? `<button type="button" class="btn alt dNo" data-id="${x.id}">Ask again</button>` : ''}</div></div>`).join('') || '<p class="muted">No documents requested yet.</p>'}
     <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">Request documents from the client</summary>
      <div class="u-req">${DOCS.map((x, i) => `<label><input type="checkbox" class="dReq" value="${esc(x)}"> ${esc(x)}</label>`).join('')}</div>
      <div class="u-pf"><input id="dOther" placeholder="Other document (optional)"><input id="dNote" placeholder="Note to the client (optional)"></div>
      <div class="u-actions"><button type="button" id="dSend">Request and email the client</button></div></details>
     <label style="display:grid;gap:6px;margin-top:14px">Staff notes<textarea id="uNotes" rows="3">${esc(a.staff_notes || '')}</textarea></label>
     <div class="u-actions"><button type="button" id="uSaveNotes">Save notes</button></div>
     <h4 style="margin:14px 0 4px">History</h4>${(ev || []).map(e => `<p class="u-ev">${esc(day(e.created_at))} · ${esc(e.kind)} · ${esc(e.detail || '')}</p>`).join('') || '<p class="u-ev">No events yet.</p>'}</div>`;
    $('uDetail').scrollIntoView({ behavior: 'smooth', block: 'start' });
    const again = () => load().then(() => open(id));
    $('uSet').onchange = async e => { const { error } = await db().from('bov_uae_requests').update({ status: e.target.value }).eq('id', id); if (error) return alert('Not saved: ' + error.message); again(); };
    $('uSaveNotes').onclick = async () => { const v = $('uNotes').value.trim() || null; const { error } = await db().from('bov_uae_requests').update({ staff_notes: v }).eq('id', id); if (error) return alert('Not saved: ' + error.message); a.staff_notes = v; $('uSaveNotes').textContent = 'Saved ✓'; };
    if ($('uSend')) $('uSend').onclick = async () => { const pid = $('uTo').value; if (!pid) return alert('Choose a partner first.'); const p = partners.find(x => x.id === pid); if (!confirm(`Email this request${(docs || []).some(x => x.storage_path) ? ' and secure document links' : ''} to ${p.name} (${p.email})? You will get a copy.`)) return; const b = $('uSend'); b.disabled = true; try { await fn({ action: 'send_partner', id, partner_id: pid }); again(); } catch (err) { alert('Not sent: ' + err.message); b.disabled = false; } };
    $('dSend').onclick = async () => {
      const note = $('dNote').value.trim();
      const items = [...el.querySelectorAll('.dReq:checked')].map(c => ({ label: c.value, note })); const other = $('dOther').value.trim(); if (other) items.push({ label: other, note });
      if (!items.length) return alert('Tick at least one document.');
      if (!confirm(`Ask ${a.full_name} for ${items.length} document(s) by email?`)) return;
      const b = $('dSend'); b.disabled = true;
      try { const j = await fn({ action: 'request_docs', id, items }); if (j.emailed === false) alert('Saved, but the email could not be sent: ' + (j.error || '')); again(); } catch (err) { alert('Not sent: ' + err.message); b.disabled = false; }
    };
    el.querySelectorAll('.dOpen').forEach(b => b.onclick = async () => { try { const j = await fn({ action: 'doc_link', doc_id: b.dataset.id }); window.open(j.url, '_blank', 'noopener'); } catch (err) { alert(err.message); } });
    el.querySelectorAll('.dOk').forEach(b => b.onclick = async () => { try { await fn({ action: 'review_doc', doc_id: b.dataset.id, decision: 'accepted' }); again(); } catch (err) { alert(err.message); } });
    el.querySelectorAll('.dNo').forEach(b => b.onclick = async () => { const note = prompt('What should the client fix? (sent to them by email)'); if (note === null) return; try { await fn({ action: 'review_doc', doc_id: b.dataset.id, decision: 'rejected', note }); again(); } catch (err) { alert(err.message); } });
  }
  ['uStatus', 'uSvc', 'uPart'].forEach(k => $(k).onchange = list); $('uQ').oninput = list;
  $('uPartBtn').onclick = () => { const b = $('uPartners'); b.hidden = !b.hidden; if (!b.hidden) partnerPanel(); };
  el.addEventListener('click', e => { const b = e.target.closest('.u-item'); if (b) open(b.dataset.id); });
  el._uRefresh = () => load().catch(() => {});
  (async () => { for (let i = 0; i < 60; i++) { try { if (opts.db()) break; } catch {} await new Promise(r => setTimeout(r, 500)); } load().catch(e => { $('uMeta').textContent = 'Cannot load: ' + e.message; }); })();
}
