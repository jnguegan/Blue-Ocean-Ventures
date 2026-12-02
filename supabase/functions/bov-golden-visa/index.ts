// Supabase Edge Function: bov-golden-visa
// UAE Golden Visa for Professional Athletes — application intake, private documents, eligibility check,
// notifications and referral to the processing partner.
// Deploy with Verify JWT OFF (public form; staff actions verify the staff JWT in-function).
//
// Secrets (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY      required for emails (same Resend account as the auth emails)
//   GV_PARTNER_EMAIL    fallback partner address, used only by GV_AUTO_SEND (partners are managed in the Knowledge Hub)
//   GV_NOTIFY_TO        Blue Ocean inbox for new applications (default info@blueoceanventures.co)
//   GV_FROM             sender (default "Blue Ocean Ventures <noreply@blueoceanventures.co>")
//   GV_AUTO_SEND        "true" (default) sends "strong" applications to GV_PARTNER_EMAIL automatically; set "false" to review everything first
//
// POST multipart/form-data  → new application (fields + files passport, photo, cv?)
// POST JSON {action:"send_partner", id, partner_id}  (staff JWT) → refer an application to a chosen partner (bov_partners)
// POST JSON {action:"doc_links", id}     (staff JWT) → short-lived links to the documents
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const BUCKET = "golden-visa";
const MAX_FILE = 10 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"]);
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
const clean = (v: FormDataEntryValue | null, max = 300) => typeof v === "string" ? v.trim().slice(0, max) : "";
const pick = (v: string, allowed: string[]) => allowed.includes(v) ? v : null;
const int = (v: string, max = 500) => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 && n <= max ? n : null; };

// ---------- eligibility (Blue Ocean's working criteria; refine when partner criteria arrive) ----------
export function assess(a: any) {
  let score = 0; const why: string[] = [];
  if (a.national_team === "senior") { score += 40; why.push("Senior national team player" + (a.national_team_caps ? ` (${a.national_team_caps} caps)` : "")); if ((a.national_team_caps || 0) >= 5) score += 10; }
  else if (a.national_team === "youth") { score += 20; why.push("Youth international"); }
  if (a.league_level === "top") { score += 30; why.push("Plays in a top-division league"); }
  else if (a.league_level === "second") { score += 15; why.push("Plays in a second-division league"); }
  else if (a.league_level === "third_lower") { score += 5; why.push("Plays below second division"); }
  if (a.contract_status === "professional") { score += 15; why.push("Professional contract"); }
  else if (a.contract_status === "semi_pro") { score += 5; why.push("Semi-professional contract"); }
  else if (a.contract_status === "free_agent") { score += 5; why.push("Free agent"); }
  if (a.international_competitions) { score += 20; why.push("Played international or continental competitions"); }
  if (a.titles_awards) { score += 10; why.push("Titles or individual awards declared"); }
  if ((a.years_professional || 0) >= 5) { score += 10; why.push(`${a.years_professional} years as a professional`); }
  else if ((a.years_professional || 0) >= 2) { score += 5; why.push(`${a.years_professional} years as a professional`); }
  if (a.profile_url) { score += 5; why.push("Public profile link provided"); }
  if (!a.national_team || a.national_team === "none") why.push("No national team caps declared");
  if (!a.league_level || ["amateur", "none"].includes(a.league_level)) why.push("No professional league declared");
  const result = score >= 60 ? "strong" : score >= 30 ? "review" : "unlikely";
  return { score: Math.min(score, 100), result, reasons: why };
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

const LL: Record<string, string> = { top: "Top division", second: "Second division", third_lower: "Third division or lower", amateur: "Amateur", none: "No current club" };
const CS: Record<string, string> = { professional: "Professional contract", semi_pro: "Semi-professional", free_agent: "Free agent", retired: "Retired", none: "No contract" };
const NT: Record<string, string> = { senior: "Senior national team", youth: "Youth national team (U17–U23)", none: "Never selected" };
const LABEL: Record<string, string> = { strong: "Strong candidate", review: "Possible — needs review", unlikely: "Unlikely for now" };
function summaryTable(a: any) {
  const rows: [string, unknown][] = [
    ["Reference", a.reference], ["Name", a.full_name], ["Nationality", a.nationality], ["Date of birth", a.date_of_birth],
    ["Residence", a.country_of_residence], ["Email", a.email], ["Phone", a.phone], ["Sport / position", [a.sport, a.position].filter(Boolean).join(" · ")],
    ["Club / league", [a.current_club, a.league].filter(Boolean).join(" · ")], ["League level", LL[a.league_level] || a.league_level], ["Contract", CS[a.contract_status] || a.contract_status],
    ["National team", [NT[a.national_team] || a.national_team, a.national_team_caps ? a.national_team_caps + " caps" : ""].filter(Boolean).join(" · ")],
    ["International competitions", a.international_competitions ? (a.competitions_detail || "Yes") : "No"], ["Titles / awards", a.titles_awards],
    ["Years professional", a.years_professional], ["Profile link", a.profile_url], ["Family to include", a.family_members ? `${a.family_members} — ${a.family_detail || ""}` : "None"],
    ["Submitted by", a.submitted_by === "athlete" ? "Athlete" : `${a.submitted_by === "agent" ? "Agent" : "Staff"} — ${[a.agent_name, a.agent_email, a.agent_phone].filter(Boolean).join(", ")}`],
    ["Notes", a.notes],
  ];
  return '<table style="border-collapse:collapse;font:14px Arial,sans-serif">' + rows.filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `<tr><td style="padding:5px 12px 5px 0;color:#637287;vertical-align:top">${esc(k)}</td><td style="padding:5px 0">${esc(v)}</td></tr>`).join("") + "</table>";
}

async function signedLinks(db: any, a: any, seconds: number) {
  const out: { label: string; url: string }[] = [];
  const files: [string, string | null][] = [["Passport", a.passport_path], ["Photo", a.photo_path], ["Sports CV / evidence", a.cv_path]];
  (a.extra_paths || []).forEach((p: string, i: number) => files.push([`Additional document ${i + 1}`, p]));
  for (const [label, path] of files) {
    if (!path) continue;
    const { data } = await db.storage.from(BUCKET).createSignedUrl(path, seconds);
    if (data?.signedUrl) out.push({ label, url: data.signedUrl });
  }
  return out;
}

type Partner = { id: string | null; name: string; email: string; contact_name?: string | null };
async function referToPartner(db: any, a: any, actor: string | null, partner: Partner | null) {
  if (!partner?.email) return { ok: false, error: "Choose a partner first" };
  if (!a.consent_partner) return { ok: false, error: "Applicant did not consent to sharing with the partner" };
  const links = await signedLinks(db, a, 7 * 24 * 3600);
  const notify = Deno.env.get("GV_NOTIFY_TO") || "info@blueoceanventures.co";
  const html = `<div style="font:15px Arial,sans-serif;color:#26364a">
   <p>Dear ${esc(partner.contact_name || partner.name + " team")},</p>
   <p>Please find below a new referral from <strong>Blue Ocean Ventures</strong> for the UAE Golden Visa (talent route — athlete).</p>
   ${summaryTable(a)}
   <p style="margin-top:16px"><strong>Documents</strong> (secure links, valid 7 days):</p>
   <ul>${links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join("") || "<li>No documents uploaded</li>"}</ul>
   <p>Please confirm receipt and the next steps for pre-approval by replying to this email, quoting reference <strong>${esc(a.reference)}</strong>.</p>
   <p>Kind regards,<br>Blue Ocean Ventures</p></div>`;
  const r = await sendEmail(partner.email, `Blue Ocean referral ${a.reference} — UAE Golden Visa (athlete): ${a.full_name}`, html, notify, notify);
  if (!r.ok) return r;
  await db.from("bov_gv_applications").update({ status: "sent_to_partner", partner_sent_at: new Date().toISOString(), partner_id: partner.id, partner_name: partner.name }).eq("id", a.id);
  await db.from("bov_gv_events").insert({ application_id: a.id, actor, kind: "partner_referral", detail: `Referral emailed to ${partner.name}` });
  return { ok: true };
}

async function staffUser(url: string, anon: string, req: Request) {
  const token = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "")?.[1]?.trim();
  if (!token || token === anon) return null;
  const uc = createClient(url, anon, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: u } = await uc.auth.getUser(token);
  if (!u?.user) return null;
  const { data: ok } = await uc.rpc("bov_hub_access");
  return ok === true ? u.user : null;
}

Deno.serve(async (req: Request) => {
  const headers = cors(req);
  const respond = (d: unknown, s = 200) => Response.json(d, { status: s, headers: { ...headers, "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  if (!url || !anon || !service) return respond({ error: "Server configuration incomplete" }, 503);
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const ctype = req.headers.get("content-type") || "";
    // ---------- staff actions ----------
    if (ctype.includes("application/json")) {
      const staff = await staffUser(url, anon, req);
      if (!staff) return respond({ error: "Staff Knowledge Hub access required" }, 403);
      const body = await req.json().catch(() => ({}));
      if (!uuid.test(String(body.id || ""))) return respond({ error: "id must be a UUID" }, 400);
      const { data: a } = await db.from("bov_gv_applications").select("*").eq("id", body.id).maybeSingle();
      if (!a) return respond({ error: "Application not found" }, 404);
      if (body.action === "send_partner") {
        if (!uuid.test(String(body.partner_id || ""))) return respond({ ok: false, error: "Choose a partner first" }, 400);
        const { data: p } = await db.from("bov_partners").select("id,name,email,contact_name,active,services").eq("id", body.partner_id).maybeSingle();
        if (!p || !p.active) return respond({ ok: false, error: "That partner is not active" }, 400);
        if (!(p.services || []).includes("golden_visa")) return respond({ ok: false, error: "That partner does not handle Golden Visa" }, 400);
        const r = await referToPartner(db, a, staff.id, p); return respond(r, r.ok ? 200 : 502);
      }
      if (body.action === "doc_links") return respond({ ok: true, links: await signedLinks(db, a, 600) });
      return respond({ error: "Unknown action" }, 400);
    }

    // ---------- public application ----------
    if (!ctype.includes("multipart/form-data")) return respond({ error: "Send the form as multipart/form-data" }, 415);
    const f = await req.formData();
    if (clean(f.get("website"))) return respond({ success: true, reference: "GV-OK" }); // honeypot
    const staff = await staffUser(url, anon, req);
    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
    const ipHash = ip ? Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip + url)))).slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("") : null;
    if (ipHash && !staff) {
      const since = new Date(Date.now() - 3600e3).toISOString();
      const { count } = await db.from("bov_gv_applications").select("id", { count: "exact", head: true }).eq("source_ip_hash", ipHash).gte("created_at", since);
      if ((count || 0) >= 8) return respond({ error: "Too many applications from this connection. Please try again later or email us." }, 429);
    }

    const by = staff ? "staff" : (pick(clean(f.get("submitted_by")), ["athlete", "agent"]) || "athlete");
    const a: any = {
      language: pick(clean(f.get("language")), ["en", "fr", "es"]) || "en", submitted_by: by,
      agent_name: clean(f.get("agent_name"), 160) || null, agent_email: clean(f.get("agent_email"), 200) || null, agent_phone: clean(f.get("agent_phone"), 60) || null,
      full_name: clean(f.get("full_name"), 160), email: clean(f.get("email"), 200).toLowerCase(), phone: clean(f.get("phone"), 60) || null,
      nationality: clean(f.get("nationality"), 80) || null, date_of_birth: /^\d{4}-\d{2}-\d{2}$/.test(clean(f.get("date_of_birth"))) ? clean(f.get("date_of_birth")) : null,
      country_of_residence: clean(f.get("country_of_residence"), 80) || null, sport: clean(f.get("sport"), 60) || "Football", position: clean(f.get("position"), 60) || null,
      current_club: clean(f.get("current_club"), 120) || null, league: clean(f.get("league"), 120) || null,
      league_level: pick(clean(f.get("league_level")), ["top", "second", "third_lower", "amateur", "none"]),
      contract_status: pick(clean(f.get("contract_status")), ["professional", "semi_pro", "free_agent", "retired", "none"]),
      national_team: pick(clean(f.get("national_team")), ["senior", "youth", "none"]), national_team_caps: int(clean(f.get("national_team_caps"))),
      international_competitions: clean(f.get("international_competitions")) === "yes", competitions_detail: clean(f.get("competitions_detail"), 600) || null,
      titles_awards: clean(f.get("titles_awards"), 800) || null, years_professional: int(clean(f.get("years_professional")), 40),
      profile_url: /^https?:\/\//i.test(clean(f.get("profile_url"), 300)) ? clean(f.get("profile_url"), 300) : null,
      family_members: int(clean(f.get("family_members")), 15) || 0, family_detail: clean(f.get("family_detail"), 400) || null, notes: clean(f.get("notes"), 1500) || null,
      consent_processing: clean(f.get("consent_processing")) === "yes", consent_partner: clean(f.get("consent_partner")) === "yes", source_ip_hash: ipHash,
    };
    if (a.full_name.length < 3) return respond({ error: "Please enter the athlete's full name." }, 400);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.email)) return respond({ error: "Please enter a valid email address." }, 400);
    if (!a.consent_processing || !a.consent_partner) return respond({ error: "Both consents are required to process the application." }, 400);
    const files: Record<string, File | null> = {};
    for (const k of ["passport", "photo", "cv", "extra1", "extra2"]) {
      const v = f.get(k);
      files[k] = v instanceof File && v.size > 0 ? v : null;
      if (files[k] && (files[k]!.size > MAX_FILE || !TYPES.has(files[k]!.type))) return respond({ error: `The ${k} file must be a JPG, PNG, WEBP, HEIC or PDF under 10 MB.` }, 400);
    }
    if (!files.passport || !files.photo) return respond({ error: "The passport scan and the photo are required." }, 400);

    const e = assess(a);
    Object.assign(a, { eligibility_score: e.score, eligibility_result: e.result, eligibility_reasons: e.reasons, status: "eligibility_checked" });
    const { data: row, error } = await db.from("bov_gv_applications").insert(a).select("*").single();
    if (error || !row) { console.error("insert", error?.message); return respond({ error: "The application could not be saved. Please try again." }, 500); }

    const ext = (fl: File) => ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "application/pdf": "pdf" }[fl.type] || "bin");
    const paths: Record<string, string> = {}; const extra: string[] = [];
    for (const k of ["passport", "photo", "cv", "extra1", "extra2"]) {
      const fl = files[k]; if (!fl) continue;
      const path = `${row.id}/${k}.${ext(fl)}`;
      const up = await db.storage.from(BUCKET).upload(path, fl, { contentType: fl.type, upsert: true });
      if (up.error) { console.error("upload", k, up.error.message); continue; }
      if (k.startsWith("extra")) extra.push(path); else paths[k + "_path"] = path;
    }
    const { data: saved } = await db.from("bov_gv_applications").update({ ...paths, extra_paths: extra }).eq("id", row.id).select("*").single();
    const app = saved || row;
    await db.from("bov_gv_events").insert({ application_id: app.id, actor: staff?.id || null, kind: "received", detail: `${LABEL[e.result]} (${e.score}/100)` });

    // Notifications (never block the applicant on email problems)
    const notify = Deno.env.get("GV_NOTIFY_TO") || "info@blueoceanventures.co";
    const links = await signedLinks(db, app, 7 * 24 * 3600);
    await sendEmail(notify, `New Golden Visa application ${app.reference} — ${app.full_name} (${LABEL[e.result]})`,
      `<div style="font:15px Arial,sans-serif;color:#26364a"><p><strong>New UAE Golden Visa application</strong></p>
       <p>Eligibility check: <strong>${esc(LABEL[e.result])}</strong> · ${e.score}/100<br>${e.reasons.map(esc).join("<br>")}</p>${summaryTable(app)}
       <p><strong>Documents</strong> (links valid 7 days):</p><ul>${links.map((l) => `<li><a href="${esc(l.url)}">${esc(l.label)}</a></li>`).join("")}</ul>
       <p>Manage it in the Knowledge Hub › Golden Visa: https://blueoceanventures.co/knowledge-hub.html#hub-goldenvisa</p></div>`).catch(() => {});
    const T = {
      en: ["Your UAE Golden Visa application", "Thank you. We have received your UAE Golden Visa application", "Our team will review the athlete's profile and contact you with the next steps and the price for the service.", "Kind regards"],
      fr: ["Votre demande de Golden Visa EAU", "Merci. Nous avons bien reçu votre demande de Golden Visa EAU", "Notre équipe va étudier le profil de l’athlète et vous recontactera avec les prochaines étapes et le prix du service.", "Cordialement"],
      es: ["Su solicitud de Golden Visa de EAU", "Gracias. Hemos recibido su solicitud de Golden Visa de EAU", "Nuestro equipo revisará el perfil del deportista y le contactará con los siguientes pasos y el precio del servicio.", "Saludos cordiales"],
    }[app.language as "en" | "fr" | "es"];
    const to = [app.email, app.agent_email].filter((x: string | null) => x && /@/.test(x)) as string[];
    await sendEmail(to, `${T[0]} — ${app.reference}`, `<div style="font:15px Arial,sans-serif;color:#26364a"><p>${T[1]} (<strong>${esc(app.reference)}</strong>).</p><p>${T[2]}</p><p>${T[3]},<br>Blue Ocean Ventures</p></div>`, notify).catch(() => {});

    let referred = false;
    if (e.result === "strong" && (Deno.env.get("GV_AUTO_SEND") || "true") !== "false") {
      const pe = Deno.env.get("GV_PARTNER_EMAIL");
      const r = pe ? await referToPartner(db, app, null, { id: null, name: "Default partner", email: pe }).catch(() => ({ ok: false })) : { ok: false };
      referred = !!r.ok;
    }
    return respond({ success: true, reference: app.reference, result: e.result, referred });
  } catch (err) {
    console.error("bov-golden-visa", err instanceof Error ? err.message : err);
    return respond({ error: "Internal error. Please try again or email us." }, 500);
  }
});
