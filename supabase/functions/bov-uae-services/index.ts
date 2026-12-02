// Supabase Edge Function: bov-uae-services
// "Invest & Set Up in the UAE": company formation, foundations, bank accounts and real estate.
// Deploy with Verify JWT OFF (public form; staff and client actions verify the JWT in-function).
//
// Secrets: RESEND_API_KEY (required for emails), GV_NOTIFY_TO (Blue Ocean inbox, shared with Golden Visa),
//          GV_FROM (sender, shared). Nothing is ever sent to a partner automatically.
//
// POST JSON {action:"submit", ...form}                       public  → new request
// POST JSON {action:"send_partner", id, partner_id}           staff   → referral email to the chosen partner (copy to Blue Ocean)
// POST JSON {action:"request_docs", id, items:[{label,note}]} staff   → checklist in the client's dashboard + email
// POST JSON {action:"review_doc", doc_id, decision, note}     staff   → accept / ask again (client emailed when asked again)
// POST JSON {action:"doc_link", doc_id}                       staff   → 10-minute link to a document
// POST multipart {action:"upload", doc_id, file}              client  → upload a requested document; it waits as "ready" until sent
// POST JSON {action:"send", id}                               client  → send all "ready" documents of a request (one staff email)
// POST JSON {action:"remove", doc_id}                         client  → remove a "ready" file that has not been sent
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BUCKET = "uae-services";
const SITE = "https://blueoceanventures.co";
const MAX_FILE = 10 * 1024 * 1024;
const TYPES: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx", "application/msword": "doc",
};
const allowedOrigins = new Set(["https://blueoceanventures.co", "https://www.blueoceanventures.co"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function cors(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") || "";
  const ok = allowedOrigins.has(origin) || /^https:\/\/[a-z0-9-]+--[a-z0-9-]+\.netlify\.app$/.test(origin);
  return {
    ...(ok ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" } : {}),
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Max-Age": "3600",
  };
}
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const str = (v: unknown, max = 300) => typeof v === "string" ? v.trim().slice(0, max) : "";
const pick = (v: unknown, allowed: string[]) => { const s = str(v); return allowed.includes(s) ? s : null; };
const int = (v: unknown, max = 500) => { const n = parseInt(String(v ?? ""), 10); return Number.isFinite(n) && n >= 0 && n <= max ? n : null; };

// ---------- labels (staff summary and emails are in English) ----------
const SERVICES: Record<string, string> = { company_setup: "Company formation", foundation: "Foundation", bank_account: "Bank account", real_estate: "Real estate" };
// Which partner service covers each requested service
const PARTNER_SERVICE: Record<string, string> = { company_setup: "company_setup", foundation: "company_setup", bank_account: "company_setup", real_estate: "real_estate" };
const L: Record<string, Record<string, string>> = {
  co_jurisdiction: { free_zone: "Free zone", mainland: "Mainland", offshore: "Offshore", advise: "Jurisdiction: advise" },
  co_emirate: { dubai: "Dubai", abu_dhabi: "Abu Dhabi", sharjah: "Sharjah", rak: "Ras Al Khaimah", ajman: "Ajman", other: "Other emirate", advise: "Emirate: advise" },
  co_office: { flexi: "Flexi-desk", office: "Physical office", virtual: "Virtual office", advise: "Office: advise" },
  fd_purpose: { asset_protection: "Asset protection", succession: "Succession planning", charity: "Charity / philanthropy", holding: "Holding structure", other: "Other purpose" },
  bk_type: { personal: "Personal account", business: "Business account", both: "Personal and business accounts" },
  bk_turnover: { under_500k: "Turnover < AED 500k", "500k_2m": "Turnover AED 500k–2M", "2m_10m": "Turnover AED 2–10M", over_10m: "Turnover > AED 10M", na: "" },
  re_purpose: { own_use: "To live in", rental: "Rental income", resale: "Resale", golden_visa: "For an investor Golden Visa" },
  re_budget: { under_1m: "Under AED 1M", "1m_2m": "AED 1–2M", "2m_5m": "AED 2–5M", "5m_10m": "AED 5–10M", over_10m: "Over AED 10M" },
  re_type: { apartment: "Apartment", villa: "Villa", townhouse: "Townhouse", office: "Office / commercial", land: "Land", other: "Other property" },
  re_status: { ready: "Ready", off_plan: "Off-plan", either: "Ready or off-plan" },
  re_payment: { cash: "Cash", mortgage: "Mortgage", undecided: "Payment: undecided" },
  timeline: { asap: "As soon as possible", "1_3m": "Within 1–3 months", "3_6m": "Within 3–6 months", "6m_plus": "In 6 months or more", exploring: "Just exploring" },
};
const lab = (k: string, v: unknown) => (v === null || v === undefined || v === "") ? "" : (L[k]?.[String(v)] ?? String(v));

function buildDetails(b: any, services: string[]) {
  const d: any = {};
  if (services.includes("company_setup")) Object.assign(d, {
    co_jurisdiction: pick(b.co_jurisdiction, Object.keys(L.co_jurisdiction)), co_emirate: pick(b.co_emirate, Object.keys(L.co_emirate)),
    co_activity: str(b.co_activity, 400) || null, co_shareholders: int(b.co_shareholders, 50), co_visas: int(b.co_visas, 200),
    co_office: pick(b.co_office, Object.keys(L.co_office)), co_existing: str(b.co_existing) === "yes", co_existing_country: str(b.co_existing_country, 80) || null,
  });
  if (services.includes("foundation")) Object.assign(d, {
    fd_purpose: pick(b.fd_purpose, Object.keys(L.fd_purpose)), fd_assets: str(b.fd_assets, 400) || null, fd_beneficiaries: int(b.fd_beneficiaries, 100),
  });
  if (services.includes("bank_account")) Object.assign(d, {
    bk_type: pick(b.bk_type, Object.keys(L.bk_type)), bk_turnover: pick(b.bk_turnover, Object.keys(L.bk_turnover)),
  });
  if (services.includes("real_estate")) Object.assign(d, {
    re_purpose: pick(b.re_purpose, Object.keys(L.re_purpose)), re_budget: pick(b.re_budget, Object.keys(L.re_budget)),
    re_type: pick(b.re_type, Object.keys(L.re_type)), re_bedrooms: str(b.re_bedrooms, 20) || null, re_areas: str(b.re_areas, 300) || null,
    re_status: pick(b.re_status, Object.keys(L.re_status)), re_payment: pick(b.re_payment, Object.keys(L.re_payment)),
  });
  return d;
}

export function summarise(r: any) {
  const d = r.details || {}, s: string[] = r.services || [], parts: string[] = [];
  const j = (xs: unknown[]) => xs.filter((x) => x !== null && x !== undefined && x !== "").join(" · ");
  if (s.includes("company_setup")) parts.push("Company: " + j([lab("co_jurisdiction", d.co_jurisdiction), lab("co_emirate", d.co_emirate), d.co_activity,
    d.co_shareholders ? d.co_shareholders + " shareholder(s)" : "", d.co_visas ? d.co_visas + " visa(s)" : "", lab("co_office", d.co_office)]));
  if (s.includes("foundation")) parts.push("Foundation: " + j([lab("fd_purpose", d.fd_purpose), d.fd_beneficiaries ? d.fd_beneficiaries + " beneficiaries" : ""]));
  if (s.includes("bank_account")) parts.push("Bank: " + j([lab("bk_type", d.bk_type), lab("bk_turnover", d.bk_turnover)]));
  if (s.includes("real_estate")) parts.push("Real estate: " + j([lab("re_purpose", d.re_purpose), lab("re_budget", d.re_budget), lab("re_type", d.re_type),
    d.re_bedrooms ? d.re_bedrooms + " bed" : "", lab("re_status", d.re_status), lab("re_payment", d.re_payment)]));
  if (r.timeline) parts.push(lab("timeline", r.timeline));
  return parts.map((p) => p.replace(/: $/, "")).join(" | ");
}

function summaryTable(r: any) {
  const d = r.details || {};
  const rows: [string, unknown][] = [
    ["Reference", r.reference], ["Name", r.full_name], ["Applying as", r.applicant_type === "company" ? `Company — ${r.company_name || ""}` : "Individual"],
    ["Email", r.email], ["Phone", r.phone], ["Nationality", r.nationality], ["Residence", r.country_of_residence],
    ["Services", (r.services || []).map((k: string) => SERVICES[k] || k).join(", ")],
    ["Business activity", d.co_activity], ["Jurisdiction", lab("co_jurisdiction", d.co_jurisdiction)], ["Emirate", lab("co_emirate", d.co_emirate)],
    ["Shareholders", d.co_shareholders], ["Residence visas", d.co_visas], ["Office", lab("co_office", d.co_office)],
    ["Existing company abroad", d.co_existing ? (d.co_existing_country || "Yes") : (r.services || []).includes("company_setup") ? "No" : ""],
    ["Foundation purpose", lab("fd_purpose", d.fd_purpose)], ["Assets to hold", d.fd_assets], ["Beneficiaries", d.fd_beneficiaries],
    ["Bank account", lab("bk_type", d.bk_type)], ["Expected turnover", lab("bk_turnover", d.bk_turnover)],
    ["Property purpose", lab("re_purpose", d.re_purpose)], ["Budget", lab("re_budget", d.re_budget)], ["Property type", lab("re_type", d.re_type)],
    ["Bedrooms", d.re_bedrooms], ["Preferred areas", d.re_areas], ["Ready / off-plan", lab("re_status", d.re_status)], ["Payment", lab("re_payment", d.re_payment)],
    ["Timeline", lab("timeline", r.timeline)], ["Source of funds", r.source_of_funds], ["How they heard of us", r.how_heard], ["Notes", r.notes],
  ];
  return '<table style="border-collapse:collapse;font:14px Arial,sans-serif">' + rows.filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `<tr><td style="padding:5px 12px 5px 0;color:#637287;vertical-align:top">${esc(k)}</td><td style="padding:5px 0">${esc(v)}</td></tr>`).join("") + "</table>";
}

async function sendEmail(to: string | string[], subject: string, html: string, replyTo?: string, cc?: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, error: "RESEND_API_KEY not set" };
  const from = Deno.env.get("GV_FROM") || "Blue Ocean Ventures <noreply@blueoceanventures.co>";
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, html, ...(replyTo ? { reply_to: replyTo } : {}), ...(cc ? { cc: [cc] } : {}) }),
  });
  if (!r.ok) return { ok: false, error: "Resend " + r.status + ": " + (await r.text()).slice(0, 200) };
  return { ok: true };
}
const wrapHtml = (body: string) => `<div style="font:15px Arial,sans-serif;color:#26364a">${body}</div>`;

// ---------- client-facing email text ----------
const CT: Record<string, Record<string, string>> = {
  en: {
    conf_s: "Your UAE request", conf_1: "Thank you. We have received your request", conf_2: "Our team will review it and contact you with the next steps and a quote.",
    acc: "Create your Blue Ocean account with this same email address to follow your request and upload documents when we ask for them:", acc_btn: "Create my account",
    docs_s: "Documents needed for your UAE request", docs_1: "To move your request forward, please upload the following documents in your Client Dashboard:",
    again_s: "Please upload a document again", again_1: "We need a new version of this document for your request",
    dash: "Open my Client Dashboard", regards: "Kind regards",
  },
  fr: {
    conf_s: "Votre demande EAU", conf_1: "Merci. Nous avons bien reçu votre demande", conf_2: "Notre équipe va l’étudier et vous recontactera avec les prochaines étapes et un devis.",
    acc: "Créez votre compte Blue Ocean avec cette même adresse e-mail pour suivre votre demande et envoyer vos documents lorsque nous vous les demanderons :", acc_btn: "Créer mon compte",
    docs_s: "Documents requis pour votre demande EAU", docs_1: "Pour faire avancer votre demande, merci de déposer les documents suivants dans votre espace client :",
    again_s: "Merci de déposer à nouveau un document", again_1: "Nous avons besoin d’une nouvelle version de ce document pour votre demande",
    dash: "Ouvrir mon espace client", regards: "Cordialement",
  },
  es: {
    conf_s: "Su solicitud para los EAU", conf_1: "Gracias. Hemos recibido su solicitud", conf_2: "Nuestro equipo la revisará y le contactará con los siguientes pasos y un presupuesto.",
    acc: "Cree su cuenta de Blue Ocean con este mismo correo para seguir su solicitud y subir documentos cuando se los pidamos:", acc_btn: "Crear mi cuenta",
    docs_s: "Documentos necesarios para su solicitud", docs_1: "Para avanzar con su solicitud, suba los siguientes documentos en su panel de cliente:",
    again_s: "Por favor, vuelva a subir un documento", again_1: "Necesitamos una nueva versión de este documento para su solicitud",
    dash: "Abrir mi panel de cliente", regards: "Saludos cordiales",
  },
};
const ct = (r: any) => CT[r.language] || CT.en;
const btn = (href: string, text: string) => `<p><a href="${esc(href)}" style="display:inline-block;background:#1767c9;color:#fff;padding:11px 18px;border-radius:5px;text-decoration:none;font-weight:700">${esc(text)}</a></p>`;
const dashUrl = `${SITE}/client-portal.html#uae`;

async function staffUser(url: string, anon: string, req: Request) {
  const token = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "")?.[1]?.trim();
  if (!token || token === anon) return null;
  const uc = createClient(url, anon, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: u } = await uc.auth.getUser(token);
  if (!u?.user) return null;
  const { data: ok } = await uc.rpc("bov_hub_access");
  return ok === true ? u.user : null;
}
async function signedInUser(db: any, req: Request, anon: string) {
  const token = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "")?.[1]?.trim();
  if (!token || token === anon) return null;
  const { data } = await db.auth.getUser(token);
  return data?.user || null;
}
const owns = (u: any, r: any) => !!u && (r.user_id === u.id || (!!u.email_confirmed_at && String(u.email || "").toLowerCase() === String(r.email || "").toLowerCase()));

async function docLinks(db: any, requestId: string, seconds: number) {
  const { data } = await db.from("bov_uae_documents").select("*").eq("request_id", requestId).in("status", ["uploaded", "accepted"]).order("created_at");
  const out: { label: string; url: string }[] = [];
  for (const d of data || []) {
    if (!d.storage_path) continue;
    const { data: s } = await db.storage.from(BUCKET).createSignedUrl(d.storage_path, seconds);
    if (s?.signedUrl) out.push({ label: d.label, url: s.signedUrl });
  }
  return out;
}

Deno.serve(async (req: Request) => {
  const headers = cors(req);
  const respond = (d: unknown, s = 200) => Response.json(d, { status: s, headers: { ...headers, "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (!url || !anon || !service) return respond({ error: "Server configuration incomplete" }, 503);
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const notify = Deno.env.get("GV_NOTIFY_TO") || "info@blueoceanventures.co";

  try {
    const ctype = req.headers.get("content-type") || "";

    // ---------- client upload ----------
    if (ctype.includes("multipart/form-data")) {
      const f = await req.formData();
      if (String(f.get("action")) !== "upload") return respond({ error: "Unknown action" }, 400);
      const user = await signedInUser(db, req, anon);
      if (!user) return respond({ error: "Please sign in again." }, 401);
      const docId = String(f.get("doc_id") || "");
      if (!uuid.test(docId)) return respond({ error: "Unknown document" }, 400);
      const { data: doc } = await db.from("bov_uae_documents").select("*").eq("id", docId).maybeSingle();
      if (!doc) return respond({ error: "Unknown document" }, 404);
      const { data: r } = await db.from("bov_uae_requests").select("*").eq("id", doc.request_id).maybeSingle();
      if (!r || !owns(user, r)) return respond({ error: "This document is not part of your requests." }, 403);
      if (doc.status === "accepted") return respond({ error: "This document has already been accepted." }, 409);
      const file = f.get("file");
      if (!(file instanceof File) || file.size === 0) return respond({ error: "Choose a file to upload." }, 400);
      if (file.size > MAX_FILE || !TYPES[file.type]) return respond({ error: "Files must be PDF, Word, JPG, PNG, WEBP or HEIC, under 10 MB." }, 400);
      const path = `${r.id}/${doc.id}-${Date.now()}.${TYPES[file.type]}`;
      const up = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: true });
      if (up.error) { console.error("upload", up.error.message); return respond({ error: "Upload failed. Please try again." }, 500); }
      if (doc.storage_path) await db.storage.from(BUCKET).remove([doc.storage_path]).catch(() => {});
      await db.from("bov_uae_documents").update({ status: "ready", storage_path: path, file_name: file.name.slice(0, 160), uploaded_at: null }).eq("id", doc.id);
      return respond({ ok: true });
    }

    if (!ctype.includes("application/json")) return respond({ error: "Unsupported request" }, 415);
    const b = await req.json().catch(() => ({}));

    // ---------- client: send or remove prepared documents ----------
    if (b.action === "send" || b.action === "remove") {
      const user = await signedInUser(db, req, anon);
      if (!user) return respond({ error: "Please sign in again." }, 401);
      if (b.action === "remove") {
        if (!uuid.test(String(b.doc_id || ""))) return respond({ error: "Unknown document" }, 400);
        const { data: doc } = await db.from("bov_uae_documents").select("*").eq("id", b.doc_id).maybeSingle();
        const { data: r } = doc ? await db.from("bov_uae_requests").select("*").eq("id", doc.request_id).maybeSingle() : { data: null };
        if (!doc || !r || !owns(user, r)) return respond({ error: "This document is not part of your requests." }, 403);
        if (doc.status !== "ready") return respond({ error: "Only documents that have not been sent can be removed." }, 409);
        if (doc.storage_path) await db.storage.from(BUCKET).remove([doc.storage_path]).catch(() => {});
        await db.from("bov_uae_documents").update({ status: doc.review_note ? "rejected" : "requested", storage_path: null, file_name: null }).eq("id", doc.id);
        return respond({ ok: true });
      }
      if (!uuid.test(String(b.id || ""))) return respond({ error: "Unknown request" }, 400);
      const { data: r } = await db.from("bov_uae_requests").select("*").eq("id", b.id).maybeSingle();
      if (!r || !owns(user, r)) return respond({ error: "This request is not yours." }, 403);
      const { data: docs } = await db.from("bov_uae_documents").select("*").eq("request_id", r.id).order("created_at");
      const ready = (docs || []).filter((d: any) => d.status === "ready");
      if (!ready.length) return respond({ error: "There is nothing to send yet. Upload a document first." }, 400);
      const now = new Date().toISOString();
      await db.from("bov_uae_documents").update({ status: "uploaded", uploaded_at: now }).in("id", ready.map((d: any) => d.id));
      ready.forEach((d: any) => d.status = "uploaded");
      const missing = (docs || []).filter((d: any) => d.status === "requested" || d.status === "rejected");
      const received = (docs || []).filter((d: any) => d.status === "uploaded" || d.status === "accepted");
      if (!missing.length && r.status === "documents_requested") await db.from("bov_uae_requests").update({ status: "documents_received" }).eq("id", r.id);
      await db.from("bov_uae_events").insert({ request_id: r.id, actor: user.id, kind: "documents_sent", detail: `Client sent: ${ready.map((d: any) => d.label).join(", ")}` });
      await sendEmail(notify, `${missing.length ? "Documents received" : "All documents received"} — ${r.reference} (${r.full_name})`,
        wrapHtml(`<p><strong>${esc(r.full_name)}</strong> sent ${ready.length} document(s) for ${esc(r.reference)}.</p>
         <p><strong>Just sent:</strong></p><ul>${ready.map((d: any) => `<li>${esc(d.label)}</li>`).join("")}</ul>
         <p><strong>Received in total:</strong> ${received.length} of ${(docs || []).length}</p>
         ${missing.length ? `<p><strong>Still missing:</strong></p><ul>${missing.map((d: any) => `<li>${esc(d.label)}</li>`).join("")}</ul>` : "<p>Every requested document is now in.</p>"}
         <p>Review them in the Knowledge Hub › UAE Services: ${SITE}/knowledge-hub.html</p>`), r.email).catch(() => {});
      return respond({ ok: true, sent: ready.length, missing: missing.length });
    }

    // ---------- public request ----------
    if (b.action === "submit") {
      if (str(b.website)) return respond({ success: true, reference: "UAE-OK" }); // honeypot
      const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
      const ipHash = ip ? Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip + url)))).slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("") : null;
      const user = await signedInUser(db, req, anon);
      if (ipHash && !user) {
        const since = new Date(Date.now() - 3600e3).toISOString();
        const { count } = await db.from("bov_uae_requests").select("id", { count: "exact", head: true }).eq("source_ip_hash", ipHash).gte("created_at", since);
        if ((count || 0) >= 8) return respond({ error: "Too many requests from this connection. Please try again later or email us." }, 429);
      }
      const services = (Array.isArray(b.services) ? b.services : []).map(String).filter((s: string) => SERVICES[s]);
      const r: any = {
        language: pick(b.language, ["en", "fr", "es"]) || "en", user_id: user?.id || null,
        full_name: str(b.full_name, 160), email: str(b.email, 200).toLowerCase(), phone: str(b.phone, 60) || null,
        nationality: str(b.nationality, 80) || null, country_of_residence: str(b.country_of_residence, 80) || null,
        applicant_type: pick(b.applicant_type, ["individual", "company"]) || "individual", company_name: str(b.company_name, 160) || null,
        services: [...new Set(services)], timeline: pick(b.timeline, Object.keys(L.timeline)),
        source_of_funds: str(b.source_of_funds, 600) || null, how_heard: str(b.how_heard, 200) || null, notes: str(b.notes, 2000) || null,
        consent_processing: b.consent_processing === true || b.consent_processing === "yes", consent_partner: b.consent_partner === true || b.consent_partner === "yes",
        source_ip_hash: ipHash,
      };
      r.details = buildDetails(b, r.services);
      if (r.full_name.length < 3) return respond({ error: "Please enter your full name." }, 400);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email)) return respond({ error: "Please enter a valid email address." }, 400);
      if (!r.services.length) return respond({ error: "Please choose at least one service." }, 400);
      if (!r.consent_processing || !r.consent_partner) return respond({ error: "Both consents are required to handle your request." }, 400);
      r.summary = summarise(r);
      const { data: row, error } = await db.from("bov_uae_requests").insert(r).select("*").single();
      if (error || !row) { console.error("insert", error?.message); return respond({ error: "Your request could not be saved. Please try again." }, 500); }
      await db.from("bov_uae_events").insert({ request_id: row.id, actor: user?.id || null, kind: "received", detail: row.summary });

      await sendEmail(notify, `New UAE request ${row.reference} — ${row.full_name} (${row.services.map((k: string) => SERVICES[k]).join(", ")})`,
        wrapHtml(`<p><strong>New "Invest & Set Up in the UAE" request</strong></p><p>${esc(row.summary)}</p>${summaryTable(row)}
        <p>Manage it in the Knowledge Hub › UAE Services: ${SITE}/knowledge-hub.html</p>`), row.email).catch(() => {});
      const t = ct(row);
      const signup = `${SITE}/account.html?next=uae&email=${encodeURIComponent(row.email)}`;
      await sendEmail(row.email, `${t.conf_s} — ${row.reference}`,
        wrapHtml(`<p>${t.conf_1} (<strong>${esc(row.reference)}</strong>).</p><p>${t.conf_2}</p><p>${t.acc}</p>${btn(user ? dashUrl : signup, user ? t.dash : t.acc_btn)}<p>${t.regards},<br>Blue Ocean Ventures</p>`), notify).catch(() => {});
      return respond({ success: true, reference: row.reference, signed_in: !!user });
    }

    // ---------- staff actions ----------
    const staff = await staffUser(url, anon, req);
    if (!staff) return respond({ error: "Staff Knowledge Hub access required" }, 403);

    if (b.action === "doc_link" || b.action === "review_doc") {
      if (!uuid.test(String(b.doc_id || ""))) return respond({ error: "doc_id must be a UUID" }, 400);
      const { data: doc } = await db.from("bov_uae_documents").select("*").eq("id", b.doc_id).maybeSingle();
      if (!doc) return respond({ error: "Document not found" }, 404);
      if (b.action === "doc_link") {
        if (!doc.storage_path) return respond({ error: "Nothing uploaded yet" }, 404);
        const { data: s } = await db.storage.from(BUCKET).createSignedUrl(doc.storage_path, 600);
        return respond({ ok: true, url: s?.signedUrl });
      }
      const decision = pick(b.decision, ["accepted", "rejected"]);
      if (!decision) return respond({ error: "decision must be accepted or rejected" }, 400);
      const note = str(b.note, 400) || null;
      await db.from("bov_uae_documents").update({ status: decision, review_note: note }).eq("id", doc.id);
      await db.from("bov_uae_events").insert({ request_id: doc.request_id, actor: staff.id, kind: "document", detail: `${decision === "accepted" ? "Accepted" : "Asked again"}: ${doc.label}${note ? " — " + note : ""}` });
      if (decision === "rejected") {
        const { data: r } = await db.from("bov_uae_requests").select("*").eq("id", doc.request_id).single();
        if (r.status === "documents_received") await db.from("bov_uae_requests").update({ status: "documents_requested" }).eq("id", r.id);
        const t = ct(r);
        await sendEmail(r.email, `${t.again_s} — ${r.reference}`, wrapHtml(`<p>${t.again_1} (<strong>${esc(r.reference)}</strong>):</p><p><strong>${esc(doc.label)}</strong>${note ? "<br>" + esc(note) : ""}</p>${btn(dashUrl, t.dash)}<p>${t.regards},<br>Blue Ocean Ventures</p>`), notify).catch(() => {});
      }
      return respond({ ok: true });
    }

    if (!uuid.test(String(b.id || ""))) return respond({ error: "id must be a UUID" }, 400);
    const { data: r } = await db.from("bov_uae_requests").select("*").eq("id", b.id).maybeSingle();
    if (!r) return respond({ error: "Request not found" }, 404);

    if (b.action === "request_docs") {
      const items = (Array.isArray(b.items) ? b.items : []).map((x: any) => ({ label: str(x?.label, 120), note: str(x?.note, 300) || null })).filter((x: any) => x.label.length >= 2).slice(0, 20);
      if (!items.length) return respond({ error: "Choose at least one document" }, 400);
      const { error } = await db.from("bov_uae_documents").insert(items.map((x: any) => ({ ...x, request_id: r.id })));
      if (error) return respond({ error: error.message }, 500);
      await db.from("bov_uae_requests").update({ status: "documents_requested" }).eq("id", r.id);
      await db.from("bov_uae_events").insert({ request_id: r.id, actor: staff.id, kind: "documents_requested", detail: items.map((x: any) => x.label).join(", ") });
      const t = ct(r);
      const signup = `${SITE}/account.html?next=uae&email=${encodeURIComponent(r.email)}`;
      const sent = await sendEmail(r.email, `${t.docs_s} — ${r.reference}`, wrapHtml(`<p>${t.docs_1}</p><ul>${items.map((x: any) => `<li><strong>${esc(x.label)}</strong>${x.note ? " — " + esc(x.note) : ""}</li>`).join("")}</ul>${btn(dashUrl, t.dash)}<p style="font-size:13px;color:#637287">${t.acc} <a href="${esc(signup)}">${t.acc_btn}</a></p><p>${t.regards},<br>Blue Ocean Ventures</p>`), notify);
      return respond({ ok: true, emailed: sent.ok, error: sent.ok ? undefined : sent.error });
    }

    if (b.action === "send_partner") {
      if (!uuid.test(String(b.partner_id || ""))) return respond({ ok: false, error: "Choose a partner first" }, 400);
      const { data: p } = await db.from("bov_partners").select("id,name,email,contact_name,active,services").eq("id", b.partner_id).maybeSingle();
      if (!p || !p.active) return respond({ ok: false, error: "That partner is not active" }, 400);
      const needed = new Set((r.services || []).map((s: string) => PARTNER_SERVICE[s]));
      if (!(p.services || []).some((s: string) => needed.has(s))) return respond({ ok: false, error: "That partner does not handle these services" }, 400);
      if (!r.consent_partner) return respond({ ok: false, error: "The client did not consent to sharing with a partner" }, 400);
      const links = await docLinks(db, r.id, 7 * 24 * 3600);
      const html = wrapHtml(`<p>Dear ${esc(p.contact_name || p.name + " team")},</p>
        <p>Please find below a new client referral from <strong>Blue Ocean Ventures</strong>.</p><p><strong>${esc(r.summary || "")}</strong></p>${summaryTable(r)}
        ${links.length ? `<p style="margin-top:16px"><strong>Documents</strong> (secure links, valid 7 days):</p><ul>${links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join("")}</ul>` : ""}
        <p>Please confirm receipt and the proposed next steps by replying to this email, quoting reference <strong>${esc(r.reference)}</strong>.</p><p>Kind regards,<br>Blue Ocean Ventures</p>`);
      const s = await sendEmail(p.email, `Blue Ocean referral ${r.reference} — ${(r.services || []).map((k: string) => SERVICES[k]).join(", ")}: ${r.full_name}`, html, notify, notify);
      if (!s.ok) return respond(s, 502);
      await db.from("bov_uae_requests").update({ status: "sent_to_partner", partner_sent_at: new Date().toISOString(), partner_id: p.id, partner_name: p.name }).eq("id", r.id);
      await db.from("bov_uae_events").insert({ request_id: r.id, actor: staff.id, kind: "partner_referral", detail: `Referral emailed to ${p.name}` });
      return respond({ ok: true });
    }
    return respond({ error: "Unknown action" }, 400);
  } catch (err) {
    console.error("bov-uae-services", err instanceof Error ? err.message : err);
    return respond({ error: "Internal error. Please try again or email us." }, 500);
  }
});
