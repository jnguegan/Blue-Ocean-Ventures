// Supabase Edge Function: bov-study-austria
// Collects every Austrian degree programme from the ministry database studienwahl.at (BMFWF) into
// bov_at_programmes, crawling category pages and programme pages in small polite batches.
// Auth: signed-in Knowledge Hub staff (JWT checked in-function + bov_hub_access()). Deploy with Verify JWT OFF.
// Body: { mode: "status" }                      -> programme and queue counts
//       { mode: "seed" }                        -> (re)start the crawl from the start pages
//       { mode: "batch", limit?: number }       -> process the next pages of the queue
//       { mode: "refresh" }                     -> mark everything to be read again (full update)
//       { mode: "probe", url: string }          -> read one page and show what was found (nothing stored)
// Requires supabase/blue-ocean-study-austria.sql.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const HOST = "www.studienwahl.at";
const START = ["https://www.studienwahl.at/en", "https://www.studienwahl.at/programmes-in-english"];
const UA = { "User-Agent": "Mozilla/5.0 (compatible; BlueOceanVenturesStudyAustria/1.0; +https://blueoceanventures.co)", "Accept": "text/html", "Accept-Language": "en" };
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
const LABELS = ["Higher education institution", "Group of fields of study", "Degree programme", "Type", "Academic degree", "Duration", "Languages of instruction",
  "Costs", "Type of higher education institution", "Location", "Entrance examinations", "Supplementary examinations", "Verbund", "URL student information", "Download curriculum", "Curriculum"];
const LABEL_RE = new RegExp("^(" + LABELS.map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")\\s*:+\\s*(.*)$", "i");
function fields(lines: string[]) {
  const out: Record<string, string> = {};
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(LABEL_RE);
    if (!m) continue;
    const key = LABELS.find((l) => l.toLowerCase() === m[1].toLowerCase())!;
    if (out[key]) continue;
    let v = m[2].replace(/^:+\s*/, "").trim();
    if (!v && i + 1 < lines.length && !LABEL_RE.test(lines[i + 1]) && !/:\s*$/.test(lines[i + 1])) v = lines[i + 1].replace(/^:+\s*/, "").trim();
    if (v) out[key] = v.slice(0, 500);
  }
  return out;
}
function linkAfter(html: string, label: string): string | null {
  const i = html.search(new RegExp(label.replace(/\s+/g, "\\s*(?:<[^>]+>\\s*)*"), "i"));
  if (i < 0) return null;
  const m = html.slice(i, i + 2500).match(/href\s*=\s*["']([^"']+)["']/i);
  return m ? decode(m[1]).trim() : null;
}
const h1 = (html: string) => { const m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i); return m ? decode(m[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim() : null; };
const prettySlug = (s: string) => s.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export function levelOf(type: string): string {
  const t = (type || "").toLowerCase();
  if (/continuing|university course|master.?s course|master professional|bachelor professional|university college course|extended programme/.test(t)) return "continuing";
  if (/teacher training.*bachelor/.test(t)) return "teacher_bachelor";
  if (/teacher training.*master|master.*teacher training/.test(t)) return "teacher_master";
  if (/phd|doctor/.test(t)) return "phd";
  if (/master/.test(t)) return "master";
  if (/bachelor/.test(t)) return "bachelor";
  if (/diploma/.test(t)) return "diploma";
  return "other";
}
export function languageGroup(langs: string[]): string {
  const l = langs.map((x) => x.toLowerCase());
  const de = l.some((x) => x.startsWith("german") || x.startsWith("deutsch")), en = l.some((x) => x.startsWith("english") || x.startsWith("englisch"));
  if (en && de) return "mixed";
  if (en) return "english";
  if (de) return "german";
  return l.length ? "other" : "german";
}

export function parseProgramme(url: string, html: string) {
  const lines = toLines(html);
  const f = fields(lines);
  if (!f["Higher education institution"] || !f["Type"]) return null;
  const path = new URL(url).pathname.split("/").filter(Boolean);
  const last = path[path.length - 1] || "";
  const sourceId = last.replace(/\.en\.html$|\.html$/, "");
  const dur = (f["Duration"] || "").match(/(\d+)\s*Semester/i), ects = (f["Duration"] || "").match(/(\d+)\s*ECTS/i);
  const langs = (f["Languages of instruction"] || "").split(/,|;|\/| and /).map((s) => s.trim()).filter(Boolean);
  const none = (v?: string) => !v || /^(none|no|keine?|-|–)$/i.test(v.trim()) ? null : v.trim();
  const title = h1(html) || [f["Type"], f["Degree programme"]].filter(Boolean).join(" ");
  const sIdx = lines.findIndex((l) => /^Content and focus of the degree programme/i.test(l));
  const sum: string[] = [];
  for (let i = sIdx + 1; sIdx >= 0 && i < lines.length && sum.length < 4; i++) { if (LABEL_RE.test(lines[i]) || /:\s*$/.test(lines[i])) break; sum.push(lines[i]); }
  const summary = sum.length ? sum.join(" ").slice(0, 700) : null;
  return {
    source_url: url.split("#")[0], source_id: sourceId, title: title.slice(0, 300), programme: f["Degree programme"] || null,
    level: levelOf(f["Type"]), level_label: f["Type"], degree: f["Academic degree"] || null,
    field_group: f["Group of fields of study"] || (path[1] ? prettySlug(path[1]) : null), field_sub: path[2] ? prettySlug(path[2]) : null,
    institution: f["Higher education institution"], institution_type: f["Type of higher education institution"] || null, location: f["Location"] || null,
    duration_semesters: dur ? parseInt(dur[1], 10) : null, ects: ects ? parseInt(ects[1], 10) : null,
    languages: langs, language_group: languageGroup(langs),
    entrance_exam: none(f["Entrance examinations"]), supplementary_exams: none(f["Supplementary examinations"]), costs: f["Costs"] || null,
    student_info_url: linkAfter(html, "URL student information"), curriculum_url: linkAfter(html, "Download curriculum"),
    summary, raw: f, last_seen: new Date().toISOString(), active: true,
  };
}

export function linksOf(base: string, html: string): { url: string; kind: "list" | "detail" }[] {
  const out = new Map<string, "list" | "detail">();
  for (const m of html.matchAll(/href\s*=\s*["']([^"'#]+)["']/gi)) {
    let u: URL;
    try { u = new URL(decode(m[1]), base); } catch { continue; }
    if (u.host !== HOST || !u.pathname.startsWith("/studies/")) continue;
    if (u.search && !/page|offset|start/i.test(u.search)) continue;
    const last = u.pathname.split("/").filter(Boolean).pop() || "";
    const isDetail = /^\d+-.+\.html$/.test(last);
    if (isDetail && !last.endsWith(".en.html")) continue;           // English pages only
    if (!isDetail && !u.pathname.endsWith("/")) continue;           // category pages end with a slash
    out.set(u.origin + u.pathname + u.search, isDetail ? "detail" : "list");
  }
  return [...out].map(([url, kind]) => ({ url, kind }));
}

async function getPage(url: string): Promise<string> {
  const r = await fetch(url, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw Error("HTTP " + r.status);
  return await r.text();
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
  if (!await staffUser(url, anon, req)) return respond({ error: "Staff Knowledge Hub access required" }, 403);
  const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const b = await req.json().catch(() => ({}));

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
      const u = String(b.url || START[0]);
      if (new URL(u).host !== HOST) return respond({ error: "Only studienwahl.at pages" }, 400);
      const html = await getPage(u);
      const links = linksOf(u, html);
      return respond({ ok: true, bytes: html.length, programme: parseProgramme(u, html), fields: fields(toLines(html)),
        links: { detail: links.filter((l) => l.kind === "detail").length, list: links.filter((l) => l.kind === "list").length, sample: links.slice(0, 25) } });
    }

    if (b.mode === "seed" || b.mode === "refresh") {
      if (b.mode === "refresh") await db.from("bov_at_crawl").update({ status: "todo", tries: 0, last_error: null }).neq("status", "skipped");
      const found: { url: string; kind: string }[] = [];
      for (const s of START) { try { found.push(...linksOf(s, await getPage(s))); } catch (e) { console.error("start", s, e); } }
      await enqueue(found);
      return respond({ ok: true, seeded: found.length, ...(await status()) });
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
