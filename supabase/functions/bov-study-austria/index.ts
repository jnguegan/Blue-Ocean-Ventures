// Supabase Edge Function: bov-study-austria
// Collects every Austrian degree programme from the ministry database studienwahl.at (BMFWF) into
// bov_at_programmes, crawling category pages and programme pages in small polite batches.
// Auth: signed-in Knowledge Hub staff (JWT checked in-function + bov_hub_access()). Deploy with Verify JWT OFF.
// Reads the German results pages (studien/?page=N) and programme pages; stores English labels.
// Body: { mode: "status" }                      -> programme and queue counts
//       { mode: "seed" }                        -> (re)start the crawl from the start pages
//       { mode: "batch", limit?: number }       -> process the next pages of the queue
//       { mode: "refresh" }                     -> mark everything to be read again (full update)
//       { mode: "probe", url: string }          -> read one page and show what was found (nothing stored)
//       { mode: "request_report" }              -> signed-in student: emails Blue Ocean + confirmation (payment to be arranged)
//       { mode: "notify_release", student_id }  -> staff: emails the student that the report is ready
// Emails use RESEND_API_KEY, GV_NOTIFY_TO and GV_FROM (shared with the other services).
// Requires supabase/blue-ocean-study-austria.sql.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const HOST = "www.studienwahl.at";
const LIST = "https://www.studienwahl.at/studien/";
const PER_PAGE = 10;
const listPage = (n: number) => `${LIST}?page=${n}&per-page=${PER_PAGE}`;
const UA = { "User-Agent": "Mozilla/5.0 (compatible; BlueOceanVenturesStudyAustria/1.0; +https://blueoceanventures.co)", "Accept": "text/html", "Accept-Language": "de,en" };
const TIME_BUDGET_MS = 95000;
const PARALLEL = 4;
const MAX_QUEUE = 25000;

const allowedOrigins = new Set(["https://blueoceanventures.co", "https://www.blueoceanventures.co"]);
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

// ---------- parsing ----------
const ENT: Record<string, string> = { "&amp;": "&", "&nbsp;": " ", "&quot;": '"', "&#39;": "'", "&rsquo;": "’", "&lsquo;": "‘", "&ndash;": "–", "&mdash;": "—", "&lt;": "<", "&gt;": ">", "&auml;": "ä", "&ouml;": "ö", "&uuml;": "ü", "&Auml;": "Ä", "&Ouml;": "Ö", "&Uuml;": "Ü", "&szlig;": "ß" };
const decode = (s: string) => s.replace(/&[a-zA-Z]+;|&#\d+;|&#x[0-9a-f]+;/gi, (m) => ENT[m] ?? (m.startsWith("&#x") ? String.fromCodePoint(parseInt(m.slice(3, -1), 16)) : m.startsWith("&#") ? String.fromCodePoint(parseInt(m.slice(2, -1), 10)) : m));
function toLines(html: string): string[] {
  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ");
  const text = body.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li|h[1-6]|dt|dd|tr|td|th|section|article|span|strong|b|label)>/gi, "\n").replace(/<[^>]+>/g, " ");
  return decode(text).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
}
// English and German labels of studienwahl.at programme pages → our keys
const LABEL_MAP: Record<string, string> = {
  "higher education institution": "institution", "hochschule": "institution", "bildungseinrichtung": "institution",
  "group of fields of study": "field", "studienrichtungsgruppe": "field",
  "degree programme": "programme", "studium": "programme",
  "type": "type", "typ": "type",
  "academic degree": "degree", "akad. grad": "degree", "akademischer grad": "degree",
  "duration": "duration", "studiendauer": "duration", "dauer": "duration",
  "languages of instruction": "languages", "unterrichtssprachen": "languages", "unterrichtssprache": "languages",
  "costs": "costs", "kosten": "costs",
  "type of higher education institution": "inst_type", "typ der hochschule": "inst_type",
  "location": "location", "ort": "location",
  "entrance examinations": "entrance", "eignungsprüfungen": "entrance", "aufnahmeverfahren": "entrance", "aufnahmeprüfungen": "entrance",
  "supplementary examinations": "supplementary", "zusatzprüfungen": "supplementary", "ergänzungsprüfungen": "supplementary",
  "url student information": "info_url", "url studierendeninfo": "info_url",
  "download curriculum": "curriculum_url", "download studienplan": "curriculum_url",
};
const LABELS = Object.keys(LABEL_MAP).sort((a, b) => b.length - a.length);
const LABEL_RE = new RegExp("^(" + LABELS.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\s*:+\\s*(.*)$", "i");
function fields(lines: string[]) {
  const out: Record<string, string> = {};
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(LABEL_RE);
    if (!m) continue;
    const key = LABEL_MAP[m[1].toLowerCase()];
    if (out[key]) continue;
    let v = m[2].replace(/^:+\s*/, "").trim();
    if (!v && i + 1 < lines.length && !LABEL_RE.test(lines[i + 1]) && !/:\s*$/.test(lines[i + 1]) && lines[i + 1].length < 160 && !/Treffer|\bhits\b|Filter|Suche|Search|Kontakt|Contact|Impressum|Imprint/i.test(lines[i + 1])) v = lines[i + 1].replace(/^:+\s*/, "").trim();
    if (v) out[key] = v.slice(0, 500);
  }
  return out;
}
function linkAfter(html: string, labels: string[]): string | null {
  let i = -1;
  for (const label of labels) { i = html.search(new RegExp(label.replace(/[.]/g, "\\.").replace(/\s+/g, "\\s*(?:<[^>]+>\\s*)*"), "i")); if (i >= 0) break; }
  if (i < 0) return null;
  const m = html.slice(i, i + 2500).match(/href\s*=\s*["']([^"']+)["']/i);
  return m ? decode(m[1]).trim() : null;
}
const h1 = (html: string) => { const m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i); return m ? decode(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim() : null; };
const prettySlug = (s: string) => s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const FIELD_EN: Record<string, string> = {
  "künstlerische studien": "Art Studies", "ingenieurwissenschaften": "Engineering Sciences", "geisteswissenschaften": "Humanities", "geistes- und kulturwissenschaften": "Humanities",
  "rechtswissenschaften": "Law", "medizin/gesundheit": "Medicine/Healthcare", "naturwissenschaften": "Natural Sciences",
  "sozial- und wirtschaftswissenschaften": "Social and Economic Sciences", "lehramtsstudien": "Teacher Training Programmes", "theologische studien": "Theological Studies",
};
export function levelOf(type: string): string {
  const t = (type || "").toLowerCase();
  if (/continuing|university course|course|professional|extended programme|lehrgang|weiterbildung|erweiterungs|hochschullehrgang/.test(t)) return "continuing";
  if (/(teacher training|lehramt).*bachelor|bachelor.*lehramt/.test(t)) return "teacher_bachelor";
  if (/(teacher training|lehramt).*master|master.*(teacher training|lehramt)/.test(t)) return "teacher_master";
  if (/phd|doctor|doktorat/.test(t)) return "phd";
  if (/master/.test(t)) return "master";
  if (/bachelor/.test(t)) return "bachelor";
  if (/diploma|diplom/.test(t)) return "diploma";
  return "other";
}
export function languagesOf(v: string): string[] {
  const out = new Set<string>();
  for (const part of (v || "").split(/,|;|\/| and | und /).map((x) => x.trim().toLowerCase()).filter(Boolean)) {
    if (/^(german|deutsch)/.test(part)) out.add("German");
    else if (/teilweise englisch|partly english/.test(part)) { out.add("English (partly)"); }
    else if (/^(english|englisch)/.test(part)) out.add("English");
    else out.add(part.replace(/\b\w/g, (c) => c.toUpperCase()));
  }
  return [...out];
}
export function languageGroup(langs: string[]): string {
  const de = langs.includes("German"), en = langs.some((x) => x.startsWith("English"));
  if (en && de) return "mixed";
  if (langs.includes("English (partly)")) return "mixed";
  if (en) return "english";
  if (de) return "german";
  return langs.length ? "other" : "german";
}
const none = (v?: string) => !v || /^(none|no|nein|keine?|-|–|veröffentlicht im:?)$/i.test(v.trim()) ? null : v.trim();

export function parseProgramme(url: string, html: string) {
  const lines = toLines(html);
  const f = fields(lines);
  if (!f.institution || !f.type) return null;
  if (/-0-0\.(de|en)\.html$/.test(url)) return null; // overview page grouping several institutions
  const path = new URL(url).pathname.split("/").filter(Boolean);
  const last = path[path.length - 1] || "";
  const sourceId = last.replace(/\.(de|en)\.html$|\.html$/, "");
  const dur = (f.duration || "").match(/(\d+)\s*Semester/i), ects = (f.duration || "").match(/(\d+)\s*ECTS/i);
  const langs = languagesOf(f.languages || "");
  const title = h1(html) || [f.type, f.programme].filter(Boolean).join(" ");
  const sIdx = lines.findIndex((l) => /^(Content and focus of the degree programme|Inhalt und Schwerpunkt|Inhalte? und Schwerpunkte?)/i.test(l));
  const sum: string[] = [];
  for (let i = sIdx + 1; sIdx >= 0 && i < lines.length && sum.length < 4; i++) { if (LABEL_RE.test(lines[i]) || /:\s*$/.test(lines[i])) break; sum.push(lines[i]); }
  const groups = (f.field || "").split(/,\s*/).map((g) => FIELD_EN[g.trim().toLowerCase()] || g.trim()).filter(Boolean);
  const field = groups[0] || (path[1] ? prettySlug(path[1]) : null);
  const abs = (v?: string | null) => v && /^https?:\/\//i.test(v.trim()) ? v.trim().split(/\s/)[0] : null;
  const href = (labels: string[]) => { const v = linkAfter(html, labels); if (!v) return null; try { const u = new URL(v, url); return u.host === HOST ? null : u.href; } catch { return null; } };
  const infoUrl = abs(f.info_url) || href(["URL Studierendeninfo", "URL student information"]);
  const curriculumUrl = abs(f.curriculum_url) || href(["Download Studienplan", "Download curriculum"]);
  const prog = `${f.programme || ""} ${title}`.toLowerCase(), instType = (f.inst_type || "").toLowerCase();
  const entrance = none(f.entrance)
    || (/aufnahmeverfahren|aufnahmetest|admission-procedure|entrance-exam|reihungstest|eignungs/i.test(infoUrl || "") ? "Admission procedure (see the university admission page)" : null)
    || (/humanmedizin|zahnmedizin|medizin\b|dental|veterinärmedizin|veterinary|psycholog|pharmaz/.test(prog) ? "Entrance test (restricted programme)" : null)
    || (groups.includes("Art Studies") ? "Artistic entrance examination" : null)
    || (/fachhochschule/.test(instType) ? "Selection procedure of the university of applied sciences (application, test and/or interview)" : null);
  const institution = f.institution.replace(/\s*\(https?:[^)]*\)\s*$/, "").trim();
  return {
    source_url: url.split("#")[0], source_id: sourceId, title: title.slice(0, 300), programme: f.programme || null,
    level: levelOf(f.type), level_label: f.type, degree: f.degree || null,
    field_group: field, field_sub: path[2] && !/^\d+-/.test(path[2]) ? prettySlug(path[2]) : null,
    institution, institution_type: f.inst_type || null, location: f.location || null,
    duration_semesters: dur ? parseInt(dur[1], 10) : null, ects: ects ? parseInt(ects[1], 10) : null,
    languages: langs, language_group: languageGroup(langs),
    entrance_exam: entrance, supplementary_exams: none(f.supplementary), costs: f.costs || null,
    student_info_url: infoUrl, curriculum_url: curriculumUrl,
    summary: sum.length ? sum.join(" ").replace(/^This study programme is only available in German\.\s*(-->)?\s*/i, "").slice(0, 700) : null, raw: { ...f, field_groups: groups }, last_seen: new Date().toISOString(), active: true,
  };
}

// Detail pages linked from a results page (German pages: /studien/…/123-name-x-y-town.de.html)
export function linksOf(base: string, html: string): { url: string; kind: "list" | "detail" }[] {
  const out = new Map<string, "list" | "detail">();
  for (const m of html.matchAll(/href\s*=\s*["']([^"'#]+)["']/gi)) {
    let u: URL;
    try { u = new URL(decode(m[1]), base); } catch { continue; }
    if (u.host !== HOST || !(u.pathname.startsWith("/studien/") || u.pathname.startsWith("/studies/"))) continue;
    const last = u.pathname.split("/").filter(Boolean).pop() || "";
    if (/^\d+-.+\.(de|en)\.html$/.test(last) && !/-0-0\.(de|en)\.html$/.test(last)) out.set(u.origin + u.pathname, "detail");
  }
  return [...out].map(([url, kind]) => ({ url, kind }));
}
export const totalHits = (html: string) => { const m = toLines(html).join(" ").match(/ergab\s+([\d.]+)\s+Treffer|returned\s+([\d,]+)\s+hits|([\d.,]+)\s+(Treffer|hits)/i); return m ? parseInt((m[1] || m[2] || m[3]).replace(/[.,]/g, ""), 10) : 0; };

async function getPage(url: string): Promise<string> {
  const r = await fetch(url, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Error("HTTP " + r.status);
  return await r.text();
}

// ---------- student emails ----------
const SITE = "https://blueoceanventures.co";
const escH = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
async function sendEmail(to: string, subject: string, html: string, replyTo?: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, error: "RESEND_API_KEY not set" };
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ from: Deno.env.get("GV_FROM") || "Blue Ocean Ventures <noreply@blueoceanventures.co>", to: [to], subject, html, ...(replyTo ? { reply_to: replyTo } : {}) }) });
  return r.ok ? { ok: true } : { ok: false, error: "Resend " + r.status };
}
const MAIL: Record<string, Record<string, string>> = {
  en: { req_s: "Your Study in Austria report request", req_1: "Thank you. We have received your request for your personal admission report (€100).", req_2: "We will contact you shortly by email with the payment details. As soon as the payment is received, your report will be prepared and released in your Client Dashboard.",
        rel_s: "Your Study in Austria report is ready", rel_1: "Your personal admission report is ready.", rel_2: "Open it in your Client Dashboard:", btn: "Open my report", regards: "Kind regards" },
  ru: { req_s: "Ваш запрос отчёта «Учёба в Австрии»", req_1: "Спасибо. Мы получили ваш запрос персонального отчёта о поступлении (100 €).", req_2: "В ближайшее время мы свяжемся с вами по электронной почте и сообщим реквизиты для оплаты. Как только оплата поступит, ваш отчёт будет подготовлен и появится в вашем личном кабинете.",
        rel_s: "Ваш отчёт «Учёба в Австрии» готов", rel_1: "Ваш персональный отчёт о поступлении готов.", rel_2: "Откройте его в личном кабинете:", btn: "Открыть отчёт", regards: "С уважением" },
  de: { req_s: "Ihre Anfrage: Bericht „Studieren in Österreich“", req_1: "Vielen Dank. Wir haben Ihre Anfrage für Ihren persönlichen Zulassungsbericht (100 €) erhalten.", req_2: "Wir melden uns in Kürze per E-Mail mit den Zahlungsdetails. Sobald die Zahlung eingegangen ist, wird Ihr Bericht erstellt und in Ihrem Kundenbereich freigegeben.",
        rel_s: "Ihr Bericht „Studieren in Österreich“ ist fertig", rel_1: "Ihr persönlicher Zulassungsbericht ist fertig.", rel_2: "Öffnen Sie ihn in Ihrem Kundenbereich:", btn: "Bericht öffnen", regards: "Mit freundlichen Grüßen" },
};
const wrap = (b: string) => `<div style="font:15px Arial,sans-serif;color:#26364a">${b}</div>`;
const button = (href: string, t: string) => `<p><a href="${href}" style="display:inline-block;background:#1767c9;color:#fff;padding:11px 18px;border-radius:5px;text-decoration:none;font-weight:700">${escH(t)}</a></p>`;
async function requestReport(db: any, req: Request, anon: string, respond: (d: unknown, s?: number) => Response) {
  const token = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") || "")?.[1]?.trim();
  if (!token || token === anon) return respond({ error: "Please sign in again." }, 401);
  const { data: u } = await db.auth.getUser(token);
  if (!u?.user) return respond({ error: "Please sign in again." }, 401);
  const { data: s } = await db.from("bov_at_students").select("*").eq("user_id", u.user.id).maybeSingle();
  if (!s) return respond({ error: "Complete your profile first." }, 400);
  if (["paid", "released", "closed"].includes(s.status)) return respond({ ok: true, status: s.status });
  await db.from("bov_at_students").update({ status: "payment_pending", requested_at: new Date().toISOString() }).eq("id", s.id);
  const notify = Deno.env.get("GV_NOTIFY_TO") || "info@blueoceanventures.co";
  const { count } = await db.from("bov_at_student_docs").select("id", { count: "exact", head: true }).eq("student_id", s.id);
  await sendEmail(notify, `Study in Austria report requested — ${s.reference} — ${s.full_name || u.user.email}`,
    wrap(`<p><strong>${escH(s.full_name || "")}</strong> (${escH(u.user.email)}) requested the €100 admission report.</p>
      <p>Certificate country: ${escH(s.certificate_country || "—")} · Target: ${escH(s.target_level || "—")} · Documents uploaded: ${count || 0}</p>
      <p>Payment to be arranged with the student. Then in the Knowledge Hub › Study in Austria › Students: Mark as paid → Release report.<br>${SITE}/knowledge-hub.html#hub-austria</p>`), u.user.email).catch(() => {});
  const t = MAIL[s.language] || MAIL.en;
  await sendEmail(u.user.email, `${t.req_s} — ${s.reference}`, wrap(`<p>${t.req_1}</p><p>${t.req_2}</p><p>${t.regards},<br>Blue Ocean Ventures</p>`), notify).catch(() => {});
  return respond({ ok: true, status: "payment_pending" });
}
async function notifyRelease(db: any, id: string, respond: (d: unknown, s?: number) => Response) {
  const { data: s } = await db.from("bov_at_students").select("id,reference,language,user_id,email,status").eq("id", id).maybeSingle();
  if (!s) return respond({ error: "Student not found" }, 404);
  let email = s.email;
  if (!email) { const { data } = await db.auth.admin.getUserById(s.user_id); email = data?.user?.email; }
  if (!email) return respond({ error: "No email for this student" }, 400);
  const t = MAIL[s.language] || MAIL.en;
  const r = await sendEmail(email, `${t.rel_s} — ${s.reference}`, wrap(`<p>${t.rel_1}</p><p>${t.rel_2}</p>${button(SITE + "/client-portal.html#study", t.btn)}<p>${t.regards},<br>Blue Ocean Ventures</p>`), Deno.env.get("GV_NOTIFY_TO") || "info@blueoceanventures.co");
  return respond(r.ok ? { ok: true } : { ok: false, error: r.error }, r.ok ? 200 : 502);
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
  const b = await req.json().catch(() => ({}));
  if (b.mode === "request_report") return await requestReport(db, req, anon, respond);
  if (!await staffUser(url, anon, req)) return respond({ error: "Staff Knowledge Hub access required" }, 403);
  if (b.mode === "notify_release") return await notifyRelease(db, String(b.student_id || ""), respond);

  const count = async (table: string, filter?: [string, string]) => {
    let q = db.from(table).select("*", { count: "exact", head: true });
    if (filter) q = q.eq(filter[0], filter[1]);
    const { count: c } = await q; return c || 0;
  };
  const status = async () => ({
    programmes: await count("bov_at_programmes"),
    queue: { todo: await count("bov_at_crawl", ["status", "todo"]), done: await count("bov_at_crawl", ["status", "done"]), error: await count("bov_at_crawl", ["status", "error"]) },
  });
  const enqueue = async (items: { url: string; kind: string }[]) => {
    if (!items.length) return 0;
    const total = await count("bov_at_crawl");
    if (total > MAX_QUEUE) return 0;
    const { error } = await db.from("bov_at_crawl").upsert(items.map((i) => ({ url: i.url, kind: i.kind })), { onConflict: "url", ignoreDuplicates: true });
    if (error) console.error("enqueue", error.message);
    return items.length;
  };

  try {
    if (b.mode === "status") return respond({ ok: true, ...(await status()) });

    if (b.mode === "probe") {
      const u = String(b.url || listPage(1));
      if (new URL(u).host !== HOST) return respond({ error: "Only studienwahl.at pages" }, 400);
      const html = await getPage(u);
      const links = linksOf(u, html);
      return respond({ ok: true, bytes: html.length, hits: totalHits(html), programme: parseProgramme(u, html), fields: fields(toLines(html)),
        links: { detail: links.filter((l) => l.kind === "detail").length, list: links.filter((l) => l.kind === "list").length, sample: links.slice(0, 25) } });
    }

    if (b.mode === "seed" || b.mode === "refresh") {
      if (b.mode === "refresh") await db.from("bov_at_crawl").update({ status: "todo", tries: 0, last_error: null }).neq("status", "skipped");
      const first = await getPage(listPage(1));
      const total = totalHits(first);
      if (!total) return respond({ ok: false, error: "Could not read the number of programmes on studienwahl.at" }, 502);
      const pages = Math.ceil(total / PER_PAGE);
      const found = Array.from({ length: pages }, (_, k) => ({ url: listPage(k + 1), kind: "list" }));
      await enqueue(found);
      return respond({ ok: true, seeded: found.length, total, ...(await status()) });
    }

    if (b.mode === "batch") {
      const limit = Math.min(Math.max(parseInt(b.limit, 10) || 60, 1), 150);
      const started = Date.now();
      // Category pages first (they reveal programmes), then programme pages.
      const { data: lists } = await db.from("bov_at_crawl").select("url,kind,tries").eq("status", "todo").eq("kind", "list").limit(limit);
      const { data: details } = await db.from("bov_at_crawl").select("url,kind,tries").eq("status", "todo").eq("kind", "detail").limit(Math.max(limit - (lists?.length || 0), 0));
      const jobs = [...(lists || []), ...(details || [])];
      let saved = 0, read = 0, failed = 0, discovered = 0;
      const work = async (j: any) => {
        if (Date.now() - started > TIME_BUDGET_MS) return;
        try {
          const html = await getPage(j.url);
          read++;
          const links = linksOf(j.url, html);
          discovered += await enqueue(links);
          const p = parseProgramme(j.url, html);
          if (p) {
            const { error } = await db.from("bov_at_programmes").upsert(p, { onConflict: "source_id" });
            if (error) throw Error(error.message); saved++;
          }
          await db.from("bov_at_crawl").update({ status: "done", tries: (j.tries || 0) + 1, last_error: null, updated_at: new Date().toISOString() }).eq("url", j.url);
        } catch (e) {
          failed++;
          const tries = (j.tries || 0) + 1;
          await db.from("bov_at_crawl").update({ status: tries >= 3 ? "error" : "todo", tries, last_error: String(e instanceof Error ? e.message : e).slice(0, 300), updated_at: new Date().toISOString() }).eq("url", j.url);
        }
      };
      for (let i = 0; i < jobs.length; i += PARALLEL) {
        if (Date.now() - started > TIME_BUDGET_MS) break;
        await Promise.all(jobs.slice(i, i + PARALLEL).map(work));
        await new Promise((r) => setTimeout(r, 300)); // be polite to the ministry server
      }
      return respond({ ok: true, read, saved, failed, discovered, ...(await status()) });
    }
    return respond({ error: "Unknown mode" }, 400);
  } catch (err) {
    console.error("bov-study-austria", err instanceof Error ? err.message : err);
    return respond({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
