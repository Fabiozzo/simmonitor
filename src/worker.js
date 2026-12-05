// SimMonitor backend.
// - Session Durable Object: live sync over WebSocket, one per session code (per client).
// - Multi-client mode (when the D1 binding DB exists): clients ("strutture"), users, login,
//   cases per client in D1, case media (X-rays, ECG, ultrasound clips) in R2, lab results in D1.
// - Without DB the site works as before (single shared library, optional EDIT_PIN).
import { DurableObject } from "cloudflare:workers";
import {
  applySessionEdit, clockTimeout, hasCardiopulmonaryState, issueDisease, issueResuscitation, issueTherapy, pausePhysiology,
  requestCompensation, resuscitationVentilator, setIntegratedVentilator, startCardiopulmonary,
  tickPhysiology, validatedVentilator
} from "./session-physiology.js";
import {issueBloodGas} from "./session-blood-gas.js";
import {issueMetabolicSettings} from "./session-metabolism.js";
import {issueAirwaySettings} from "./session-airway.js";
import {validCaseDisease} from "./session-disease.js";
import {managedScenario} from "./session-eligibility.js";
import {issueScenario,scenarioReplay,scenarioVitals,validScenarioCommand} from "./session-scenario.js";
import {SessionHistory} from "./session-history.js";
import {alarmEvent,connectionEvent,observedDeviceEvent,ventilatorEvent} from "./history-capture.js";
import {isNeuroRespiratoryAdministration} from "./session-therapy.js";
import "../public/device-telemetry.js";
import "../public/scenario-examples.js";

const telemetry = globalThis.SimtactDeviceTelemetry;
const telemetryEncoder = new TextEncoder();

const json = (data, status = 200, extra) =>
  new Response(JSON.stringify(data), {
    status,
    headers: Object.assign({ "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }, extra || {}),
  });
const err = (code, status) => json({ error: code }, status);
function invalidSocketUpgrade(request, url) {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return new Response("WebSocket richiesto", { status: 426 });
  }
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) return new Response("Origine non permessa", { status: 403 });
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (env.DB) return await multi(request, env, url);
      return await legacy(request, env, url);
    } catch (e) {
      if (e && e.status) return err(e.message, e.status);
      console.error(e && e.stack ? e.stack : e);
      return err("server", 500);
    }
  },
};

/* ---------------- single shared site (before the multi-client setup) ---------------- */
async function legacy(request, env, url) {
  let m;
  if ((m = url.pathname.match(/^\/ws\/(\d{4})$/))) {
    const invalid = invalidSocketUpgrade(request,url);
    if (invalid) return invalid;
    return env.SESSION.get(env.SESSION.idFromName("s-" + m[1])).fetch(request);
  }
  if (url.pathname === "/api/me") return json({ multi: false });
  if (url.pathname === "/api/casi" || url.pathname.startsWith("/api/casi/")) {
    return env.LIBRARY.get(env.LIBRARY.idFromName("library")).fetch(request);
  }
  if (url.pathname.startsWith("/api/")) return err("not_found", 404);
  return env.ASSETS.fetch(request);
}

/* ---------------- multi-client ---------------- */
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/;
const USER_RE = /^[a-z0-9._@-]{2,60}$/;
const EMAIL_RE = /^[^\s@<>(),;:"]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/;
const LANGS = ["it", "de", "fr", "en"];
const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const RESERVED = new Set(["www", "admin", "api", "app", "mail", "static", "assets"]);
const ROLES = ["admin", "formatore", "dispositivo"];
const KINDS = ["rx", "ecg", "eco", "lab", "foto", "doc"];
const MIMES = {
  "image/jpeg": 1, "image/png": 1, "image/webp": 1, "image/gif": 1,
  "video/mp4": 1, "video/webm": 1, "video/quicktime": 1, "application/pdf": 1,
};
const MAX_FILE = 95 * 1024 * 1024; // Workers accept request bodies up to 100 MB
const MAX_LOGO = 300 * 1024;
const MAX_CASE = 64 * 1024;
const SESSION_DAYS = 30;
const COOKIE = "sm_sess";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS tenants (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, color TEXT, logo TEXT, logo_type TEXT, logo_v INTEGER,
     quota_mb INTEGER NOT NULL DEFAULT 2048, active INTEGER NOT NULL DEFAULT 1, note TEXT, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, username TEXT NOT NULL, name TEXT, role TEXT NOT NULL,
     pw TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, last_login INTEGER, UNIQUE(tenant_id, username))`,
  `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT, tenant_id TEXT, role TEXT NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cases (tenant_id TEXT NOT NULL, id TEXT NOT NULL, doc TEXT NOT NULL, updated INTEGER NOT NULL, updated_by TEXT,
     PRIMARY KEY (tenant_id, id))`,
  `CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, note TEXT,
     mime TEXT, size INTEGER NOT NULL DEFAULT 0, r2key TEXT, data TEXT, created INTEGER NOT NULL, created_by TEXT)`,
  `CREATE INDEX IF NOT EXISTS media_tenant ON media (tenant_id, created)`,
  `CREATE TABLE IF NOT EXISTS login_fails (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pw_resets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL)`,
];
let schemaReady = false;
async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
  // v2.2: e-mail address per user (password reset, sign-in with e-mail)
  const cols = (await env.DB.prepare("PRAGMA table_info(users)").all()).results.map((c) => c.name);
  if (!cols.includes("email")) await env.DB.prepare("ALTER TABLE users ADD COLUMN email TEXT").run();
  schemaReady = true;
}

const rid = (n = 16) => {
  const b = crypto.getRandomValues(new Uint8Array(n));
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
};
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function sha256hex(s) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
function sameStr(a, b) { // constant time for equal lengths
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const PBKDF2_ITER = 100000; // maximum supported by Workers
async function hashPw(pw, saltB64, iter = PBKDF2_ITER) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: iter }, key, 256);
  return `pbkdf2$${iter}$${b64(salt)}$${b64(bits)}`;
}
async function checkPw(pw, stored) {
  const p = String(stored || "").split("$");
  if (p.length !== 4 || p[0] !== "pbkdf2") return false;
  return sameStr(await hashPw(pw, p[2], Number(p[1])), stored);
}
const pwOk = (pw) => typeof pw === "string" && pw.length >= 8 && pw.length <= 200;

function cookieGet(request, name) {
  const c = request.headers.get("cookie") || "";
  for (const part of c.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
function cookieSet(url, value, maxAge) {
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

/* tenant from the host name (<slug>.<BASE_DOMAIN>) when a domain is configured */
function hostSlug(env, url) {
  const base = String(env.BASE_DOMAIN || "").toLowerCase().replace(/^\.+|\.+$/g, "");
  if (!base) return null;
  const h = url.hostname.toLowerCase();
  if (!h.endsWith("." + base)) return null;
  const sub = h.slice(0, -base.length - 1);
  return SLUG_RE.test(sub) && !RESERVED.has(sub) ? sub : null;
}

async function tenantBySlug(env, slug) {
  if (!slug || !SLUG_RE.test(slug)) return null;
  return await env.DB.prepare("SELECT * FROM tenants WHERE slug=?").bind(slug).first();
}
const publicTenant = (t) => t && { slug: t.slug, name: t.name, color: t.color || "", logo: t.logo ? `/api/logo/${t.slug}?v=${t.logo_v || 0}` : "" };

async function getAuth(request, env, url) {
  const tok = cookieGet(request, COOKIE);
  if (!tok || !/^[0-9a-f]{64}$/.test(tok)) return null;
  const sid = await sha256hex(tok);
  const s = await env.DB.prepare("SELECT * FROM sessions WHERE id=?").bind(sid).first();
  if (!s || s.expires < Date.now()) return null;
  const a = { sid, role: s.role, userId: s.user_id, tenantId: s.tenant_id, user: null, tenant: null };
  if (s.role === "super") {
    if (!env.SUPERADMIN_PASSWORD) return null;
    return a;
  }
  const row = await env.DB.prepare(
    "SELECT u.id uid, u.username, u.name uname, u.email uemail, u.role, u.active uact, t.* FROM users u JOIN tenants t ON t.id=u.tenant_id WHERE u.id=?"
  ).bind(s.user_id).first();
  if (!row || !row.uact || !row.active) return null;
  const hs = hostSlug(env, url);
  if (hs && hs !== row.slug) return null; // a session belongs to its own client's address
  a.role = row.role;
  a.user = { id: row.uid, username: row.username, name: row.uname || row.username, email: row.uemail || "", role: row.role };
  a.tenant = row;
  return a;
}

async function newSession(env, url, role, userId, tenantId) {
  const tok = rid(32);
  await env.DB.prepare("INSERT INTO sessions (id,user_id,tenant_id,role,expires) VALUES (?,?,?,?,?)")
    .bind(await sha256hex(tok), userId, tenantId, role, Date.now() + SESSION_DAYS * 864e5).run();
  if (Math.random() < 0.05) await env.DB.prepare("DELETE FROM sessions WHERE expires<?").bind(Date.now()).run();
  return cookieSet(url, tok, SESSION_DAYS * 86400);
}

/* brute-force brake: 10 wrong passwords per address and account in 15 minutes */
async function failCheck(env, k) {
  const r = await env.DB.prepare("SELECT n, until FROM login_fails WHERE k=?").bind(k).first();
  return r && r.until > Date.now() && r.n >= 10;
}
async function failAdd(env, k) {
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO login_fails (k,n,until) VALUES (?,1,?) ON CONFLICT(k) DO UPDATE SET n=CASE WHEN until<? THEN 1 ELSE n+1 END, until=CASE WHEN until<? THEN excluded.until ELSE until END"
  ).bind(k, now + 15 * 60e3, now, now).run();
}

async function body(request, max = 64 * 1024) {
  const t = await request.text();
  if (t.length > max) throw Object.assign(new Error("too_large"), { status: 413 });
  try { const o = JSON.parse(t || "{}"); if (o && typeof o === "object" && !Array.isArray(o)) return o; } catch {}
  throw Object.assign(new Error("bad_json"), { status: 400 });
}
const s = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isTrainer = (a) => a && (a.role === "admin" || a.role === "formatore");

async function usage(env, tenantId) {
  const r = await env.DB.prepare("SELECT COALESCE(SUM(size),0) b, COUNT(*) n FROM media WHERE tenant_id=?").bind(tenantId).first();
  return { bytes: r.b, files: r.n };
}

async function multi(request, env, url) {
  const p = url.pathname;
  if (!p.startsWith("/api/") && !p.startsWith("/ws/")) return env.ASSETS.fetch(request);
  await ensureSchema(env);
  const method = request.method;
  // mutating API calls must come from our own pages (custom header: no cross-site forms)
  if (p.startsWith("/api/") && method !== "GET" && method !== "HEAD" && request.headers.get("x-sm") !== "1") return err("csrf", 403);

  let m;
  /* ---- public ---- */
  if ((m = p.match(/^\/api\/logo\/([a-z0-9-]{1,32})$/))) {
    const t = await tenantBySlug(env, m[1]);
    if (!t || !t.logo) return new Response("", { status: 404 });
    return new Response(unb64(t.logo), { headers: { "content-type": t.logo_type || "image/png", "cache-control": "public, max-age=300" } });
  }
  if (p === "/api/login" && method === "POST") return login(request, env, url);
  if (p === "/api/forgot" && method === "POST") return forgot(request, env, url);
  if (p === "/api/reset" && method === "POST") return resetPw(request, env);
  if (p === "/api/logout" && method === "POST") {
    const tok = cookieGet(request, COOKIE);
    if (tok && /^[0-9a-f]{64}$/.test(tok)) await env.DB.prepare("DELETE FROM sessions WHERE id=?").bind(await sha256hex(tok)).run();
    return json({ ok: true }, 200, { "set-cookie": cookieSet(url, "", 0) });
  }

  const a = await getAuth(request, env, url);
  if (p === "/api/me") {
    const hs = hostSlug(env, url);
    const ask = hs || s(url.searchParams.get("c"), 32).toLowerCase();
    if (!a) {
      const t = await tenantBySlug(env, ask);
      return json({ multi: true, auth: false, hostTenant: !!hs, tenant: t && t.active ? publicTenant(t) : null, media: !!env.MEDIA, mail: mailOn(env) });
    }
    if (a.role === "super") return json({ multi: true, auth: true, super: true, user: { username: "admin", name: "Super-admin", role: "super" }, media: !!env.MEDIA, baseDomain: env.BASE_DOMAIN || "" });
    return json({ multi: true, auth: true, hostTenant: !!hs, user: a.user, tenant: publicTenant(a.tenant), media: !!env.MEDIA, mail: mailOn(env) });
  }
  // public demo: live sessions only (built-in cases), nothing saved, no client data
  if (!a && (m = p.match(/^\/ws\/(\d{4})$/)) && url.searchParams.get("demo") === "1") {
    const invalid = invalidSocketUpgrade(request,url);
    if (invalid) return invalid;
    return env.SESSION.get(env.SESSION.idFromName("demo-" + m[1])).fetch(scopedSocketRequest(request,"demo"));
  }
  if (!a) return p.startsWith("/ws/") ? new Response("Accesso richiesto", { status: 401 }) : err("auth", 401);

  /* ---- live session ---- */
  if ((m = p.match(/^\/ws\/(\d{4})$/))) {
    const invalid = invalidSocketUpgrade(request,url);
    if (invalid) return invalid;
    if (a.role === "super") return new Response("Usa un account della struttura", { status: 403 });
    const role = url.searchParams.get("role");
    if ((role === "regia" || !["monitor", "vent", "screen"].includes(role)) && !isTrainer(a)) return new Response("Ruolo non permesso", { status: 403 });
    return env.SESSION.get(env.SESSION.idFromName("t-" + a.tenant.id + "-" + m[1])).fetch(scopedSocketRequest(request,a.tenant.id));
  }

  if (p === "/api/password" && method === "POST") {
    if (a.role === "super") return err("super_secret", 400);
    const b = await body(request);
    if (!pwOk(b.nuova)) return err("weak", 400);
    const u = await env.DB.prepare("SELECT pw FROM users WHERE id=?").bind(a.user.id).first();
    if (!u || !(await checkPw(String(b.attuale || ""), u.pw))) return err("wrong", 403);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET pw=? WHERE id=?").bind(await hashPw(b.nuova), a.user.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND id<>?").bind(a.user.id, a.sid),
    ]);
    return json({ ok: true });
  }

  if (p === "/api/profile" && method === "PUT") {
    if (a.role === "super") return err("forbidden", 403);
    const b = await body(request);
    const email = cleanEmail(b.email);
    if (email === false) return err("bad_email", 400);
    await env.DB.prepare("UPDATE users SET email=?, name=? WHERE id=?").bind(email, typeof b.name === "string" ? s(b.name, 80) : a.user.name, a.user.id).run();
    return json({ ok: true });
  }

  if (p.startsWith("/api/super/")) {
    if (a.role !== "super") return err("forbidden", 403);
    return superApi(request, env, url, p.slice(10));
  }
  if (a.role === "super") return err("forbidden", 403);
  const T = a.tenant;

  /* ---- cases of this client ---- */
  if (p === "/api/casi" && method === "GET") {
    if (!isTrainer(a)) return json({ casi: [] });
    const r = await env.DB.prepare("SELECT id, doc FROM cases WHERE tenant_id=?").bind(T.id).all();
    return json({ casi: r.results.map((x) => Object.assign(JSON.parse(x.doc), { id: x.id })) });
  }
  if ((m = p.match(/^\/api\/casi\/(.+)$/))) {
    const id = decodeURIComponent(m[1]);
    if (!ID_RE.test(id)) return err("bad_id", 400);
    if (!isTrainer(a)) return err("forbidden", 403);
    if (method === "PUT") {
      const doc = await body(request, MAX_CASE);
      if (!validCaseDisease(doc)) return err("bad_disease_scenario", 400);
      delete doc.id;
      await env.DB.prepare("INSERT INTO cases (tenant_id,id,doc,updated,updated_by) VALUES (?,?,?,?,?) ON CONFLICT(tenant_id,id) DO UPDATE SET doc=excluded.doc, updated=excluded.updated, updated_by=excluded.updated_by")
        .bind(T.id, id, JSON.stringify(doc), Date.now(), a.user.username).run();
      return json({ ok: true });
    }
    if (method === "DELETE") {
      await env.DB.prepare("DELETE FROM cases WHERE tenant_id=? AND id=?").bind(T.id, id).run();
      return json({ ok: true });
    }
    return err("method", 405);
  }

  /* ---- media: images, clips, PDF in R2; lab results as data ---- */
  if (p === "/api/media" && method === "GET") {
    if (!isTrainer(a)) return err("forbidden", 403);
    const r = await env.DB.prepare("SELECT id,kind,name,note,mime,size,created,created_by,data FROM media WHERE tenant_id=? ORDER BY created DESC").bind(T.id).all();
    return json({ media: r.results.map(mediaOut), usage: await usage(env, T.id), quotaMb: T.quota_mb, storage: !!env.MEDIA });
  }
  if (p === "/api/media" && method === "POST") return upload(request, env, a, url);
  if (p === "/api/media/lab" && method === "POST") {
    if (!isTrainer(a)) return err("forbidden", 403);
    const b = await body(request, 32 * 1024);
    const data = cleanLab(b.data);
    const name = s(b.name, 80) || "Esami di laboratorio";
    const id = "m" + rid(12);
    await env.DB.prepare("INSERT INTO media (id,tenant_id,kind,name,note,mime,size,r2key,data,created,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
      .bind(id, T.id, "lab", name, s(b.note, 300), "application/json", 0, null, JSON.stringify(data), Date.now(), a.user.username).run();
    return json({ ok: true, id });
  }
  if ((m = p.match(/^\/api\/media\/(m[0-9a-f]{24})(\/file)?$/))) {
    const row = await env.DB.prepare("SELECT * FROM media WHERE id=? AND tenant_id=?").bind(m[1], T.id).first();
    if (!row) return err("not_found", 404);
    if (m[2]) return mediaFile(request, env, row);
    if (method === "GET") return json(mediaOut(row));
    if (!isTrainer(a)) return err("forbidden", 403);
    if (method === "PUT") {
      const b = await body(request, 32 * 1024);
      const name = s(b.name, 80) || row.name, note = typeof b.note === "string" ? s(b.note, 300) : row.note || "";
      const kind = KINDS.includes(b.kind) && (row.kind === "lab") === (b.kind === "lab") ? b.kind : row.kind;
      const data = row.kind === "lab" && b.data ? JSON.stringify(cleanLab(b.data)) : row.data;
      await env.DB.prepare("UPDATE media SET name=?, note=?, kind=?, data=? WHERE id=?").bind(name, note, kind, data, row.id).run();
      return json({ ok: true });
    }
    if (method === "DELETE") {
      if (row.r2key && env.MEDIA) await env.MEDIA.delete(row.r2key);
      await env.DB.prepare("DELETE FROM media WHERE id=?").bind(row.id).run();
      return json({ ok: true });
    }
    return err("method", 405);
  }

  /* ---- client administration (role admin) ---- */
  if (p.startsWith("/api/admin/")) {
    if (a.role !== "admin") return err("forbidden", 403);
    return tenantAdmin(request, env, a, p.slice(10));
  }
  return err("not_found", 404);
}

/* "" clears, false = invalid */
function cleanEmail(v) {
  if (v == null || v === "") return v == null ? null : "";
  const e = s(v, 254).toLowerCase();
  return e === "" ? "" : EMAIL_RE.test(e) ? e : false;
}

function mediaOut(r) {
  const o = { id: r.id, kind: r.kind, name: r.name, note: r.note || "", mime: r.mime || "", size: r.size || 0, created: r.created, by: r.created_by || "" };
  if (r.kind === "lab") { try { o.data = JSON.parse(r.data || "{}"); } catch { o.data = { rows: [] }; } }
  return o;
}
function cleanLab(d) {
  d = d && typeof d === "object" ? d : {};
  const rows = (Array.isArray(d.rows) ? d.rows : []).slice(0, 80).map((r) => ({
    test: s(r && r.test, 60), value: s(r && r.value, 30), unit: s(r && r.unit, 20), ref: s(r && r.ref, 30),
    flag: ["H", "L", "HH", "LL", ""].includes(r && r.flag) ? r.flag : "",
  })).filter((r) => r.test || r.value);
  return { rows, when: s(d.when, 40), sample: s(d.sample, 40) };
}

async function upload(request, env, a, url) {
  if (!isTrainer(a)) return err("forbidden", 403);
  if (!env.MEDIA) return err("no_storage", 503);
  const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!MIMES[mime]) return err("type", 415);
  const len = Number(request.headers.get("content-length"));
  if (!len || len > MAX_FILE) return err("too_large", 413);
  const u = await usage(env, a.tenant.id);
  if (u.bytes + len > a.tenant.quota_mb * 1024 * 1024) return err("quota", 413);
  let name = "";
  try { name = decodeURIComponent(request.headers.get("x-name") || ""); } catch {}
  name = s(name, 80) || "File";
  let kind = request.headers.get("x-kind") || "";
  if (!KINDS.includes(kind) || kind === "lab") kind = mime.startsWith("video/") ? "eco" : mime === "application/pdf" ? "doc" : "rx";
  const id = "m" + rid(12);
  const key = `${a.tenant.id}/${id}`;
  await env.MEDIA.put(key, request.body, { httpMetadata: { contentType: mime } });
  await env.DB.prepare("INSERT INTO media (id,tenant_id,kind,name,note,mime,size,r2key,data,created,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?)")
    .bind(id, a.tenant.id, kind, name, "", mime, len, key, null, Date.now(), a.user.username).run();
  return json({ ok: true, id });
}

async function mediaFile(request, env, row) {
  if (!row.r2key) return err("not_found", 404);
  if (!env.MEDIA) return err("no_storage", 503);
  const range = request.headers.get("range");
  const obj = await env.MEDIA.get(row.r2key, range ? { range: request.headers } : undefined);
  if (!obj) return err("not_found", 404);
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set("etag", obj.httpEtag);
  h.set("accept-ranges", "bytes");
  h.set("cache-control", "private, max-age=86400");
  if (range && obj.range) {
    const off = obj.range.offset ?? (obj.range.suffix != null ? obj.size - obj.range.suffix : 0);
    const ln = obj.range.length ?? obj.size - off;
    h.set("content-range", `bytes ${off}-${off + ln - 1}/${obj.size}`);
    h.set("content-length", String(ln));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set("content-length", String(obj.size));
  return new Response(obj.body, { headers: h });
}

async function findUser(env, tenantId, ident) {
  if (!ident) return null;
  const u = await env.DB.prepare("SELECT * FROM users WHERE tenant_id=? AND username=?").bind(tenantId, ident).first();
  if (u || !ident.includes("@")) return u;
  const r = await env.DB.prepare("SELECT * FROM users WHERE tenant_id=? AND lower(email)=?").bind(tenantId, ident).all();
  return r.results.length === 1 ? r.results[0] : null; // an address shared by two accounts never signs in alone
}

/* ---- e-mail (Resend API: secret RESEND_API_KEY, variable MAIL_FROM) ---- */
const mailOn = (env) => !!(env.RESEND_API_KEY && env.MAIL_FROM);
const MAIL = {
  it: { s: "SimMonitor: imposta la tua password", b: (n, t, l, h) => `Ciao ${n},\n\nper impostare una nuova password per SimMonitor (${t}) apri questo link:\n${l}\n\nIl link vale ${h} ore e si può usare una sola volta. Se non l'hai chiesto tu, ignora questo messaggio.` },
  de: { s: "SimMonitor: Passwort festlegen", b: (n, t, l, h) => `Hallo ${n}\n\nUm ein neues Passwort für SimMonitor (${t}) festzulegen, öffnen Sie diesen Link:\n${l}\n\nDer Link ist ${h} Stunden gültig und nur einmal verwendbar. Falls Sie das nicht angefordert haben, ignorieren Sie diese Nachricht.` },
  fr: { s: "SimMonitor : définir votre mot de passe", b: (n, t, l, h) => `Bonjour ${n},\n\npour définir un nouveau mot de passe SimMonitor (${t}), ouvrez ce lien :\n${l}\n\nLe lien est valable ${h} heures et ne peut être utilisé qu'une fois. Si vous n'avez rien demandé, ignorez ce message.` },
  en: { s: "SimMonitor: set your password", b: (n, t, l, h) => `Hello ${n},\n\nto set a new SimMonitor password (${t}) open this link:\n${l}\n\nThe link is valid for ${h} hours and works once. If you did not ask for this, ignore this message.` },
};
async function sendMail(env, to, subject, text) {
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text }),
    });
    if (!r.ok) { console.error("mail", r.status, await r.text()); return false; }
    return true;
  } catch (e) {
    console.error("mail", e && e.message);
    return false;
  }
}
async function sendReset(env, url, u, tenant, lang, hours) {
  if (!mailOn(env) || !u.email) return false;
  const tok = rid(32);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM pw_resets WHERE user_id=? OR expires<?").bind(u.id, Date.now()),
    env.DB.prepare("INSERT INTO pw_resets (id,user_id,expires) VALUES (?,?,?)").bind(await sha256hex(tok), u.id, Date.now() + hours * 3600e3),
  ]);
  const m = MAIL[LANGS.includes(lang) ? lang : "it"];
  const link = `${url.origin}/admin.html?reset=${tok}`;
  return sendMail(env, u.email, m.s, m.b(u.name || u.username, tenant.name + " · " + u.username, link, hours));
}

async function forgot(request, env, url) {
  const b = await body(request, 4096);
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const k = "forgot|" + ip;
  if (await failCheck(env, k)) return err("locked", 429);
  await failAdd(env, k); // every request counts: at most 10 in 15 minutes
  if (!mailOn(env)) return err("no_mail", 503);
  const t = await tenantBySlug(env, hostSlug(env, url) || s(b.tenant, 32).toLowerCase());
  if (t && t.active) {
    const u = await findUser(env, t.id, s(b.ident, 120).toLowerCase());
    if (u && u.active && u.email) await sendReset(env, url, u, t, b.lang, 2);
  }
  return json({ ok: true }); // same answer whether the account exists or not
}

async function resetPw(request, env) {
  const b = await body(request, 4096);
  if (typeof b.token !== "string" || !/^[0-9a-f]{64}$/.test(b.token)) return err("bad_token", 400);
  const id = await sha256hex(b.token);
  const r = await env.DB.prepare("SELECT * FROM pw_resets WHERE id=?").bind(id).first();
  if (!r || r.expires < Date.now()) return err("bad_token", 400);
  if (request.method === "GET" || b.check) {
    const u = await env.DB.prepare("SELECT u.username, t.name tname, t.slug FROM users u JOIN tenants t ON t.id=u.tenant_id WHERE u.id=?").bind(r.user_id).first();
    return u ? json({ ok: true, username: u.username, tenant: u.tname, slug: u.slug }) : err("bad_token", 400);
  }
  if (!pwOk(b.password)) return err("weak", 400);
  const u = await env.DB.prepare("SELECT t.slug FROM users u JOIN tenants t ON t.id=u.tenant_id WHERE u.id=?").bind(r.user_id).first();
  if (!u) return err("bad_token", 400);
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET pw=? WHERE id=?").bind(await hashPw(b.password), r.user_id),
    env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(r.user_id),
    env.DB.prepare("DELETE FROM pw_resets WHERE user_id=?").bind(r.user_id),
  ]);
  return json({ ok: true, slug: u ? u.slug : "" });
}

async function login(request, env, url) {
  const b = await body(request, 4096);
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const username = s(b.username, 120).toLowerCase();
  const pw = typeof b.password === "string" ? b.password : "";
  if (b.super) {
    const k = "super|" + ip;
    if (await failCheck(env, k)) return err("locked", 429);
    if (!env.SUPERADMIN_PASSWORD) return err("no_super", 503);
    if (username !== "admin" || !sameStr(await sha256hex(pw), await sha256hex(env.SUPERADMIN_PASSWORD))) { await failAdd(env, k); return err("wrong", 401); }
    return json({ ok: true }, 200, { "set-cookie": await newSession(env, url, "super", null, null) });
  }
  const slug = hostSlug(env, url) || s(b.tenant, 32).toLowerCase();
  const k = slug + "|" + username + "|" + ip;
  if (await failCheck(env, k)) return err("locked", 429);
  const t = await tenantBySlug(env, slug);
  const u = t && t.active ? await findUser(env, t.id, username) : null;
  if (!u || !u.active || !(await checkPw(pw, u.pw))) { await failAdd(env, k); return err(t ? "wrong" : "tenant", 401); }
  await env.DB.prepare("UPDATE users SET last_login=? WHERE id=?").bind(Date.now(), u.id).run();
  return json({ ok: true, tenant: t.slug }, 200, { "set-cookie": await newSession(env, url, u.role, u.id, t.id) });
}

/* users of one client: used by the client admin and by the super-admin */
async function usersApi(request, env, tenantId, rest, selfId, url) {
  const method = request.method;
  let m;
  if (rest === "" && method === "GET") {
    const r = await env.DB.prepare("SELECT id,username,name,email,role,active,created,last_login FROM users WHERE tenant_id=? ORDER BY username").bind(tenantId).all();
    return json({ users: r.results, mail: mailOn(env) });
  }
  if (rest === "" && method === "POST") {
    const b = await body(request);
    const username = s(b.username, 60).toLowerCase();
    if (!USER_RE.test(username)) return err("bad_username", 400);
    if (!ROLES.includes(b.role)) return err("bad_role", 400);
    const email = cleanEmail(b.email);
    if (email === false) return err("bad_email", 400);
    // no password: the user sets it from the e-mail link
    if (!(b.password == null && email && mailOn(env)) && !pwOk(b.password)) return err("weak", 400);
    const dup = await env.DB.prepare("SELECT 1 FROM users WHERE tenant_id=? AND username=?").bind(tenantId, username).first();
    if (dup) return err("exists", 409);
    const id = "u" + rid(10);
    await env.DB.prepare("INSERT INTO users (id,tenant_id,username,name,email,role,pw,active,created) VALUES (?,?,?,?,?,?,?,1,?)")
      .bind(id, tenantId, username, s(b.name, 80), email || null, b.role, await hashPw(b.password == null ? rid(24) : b.password), Date.now()).run();
    let mailed = false;
    if (b.sendLink && email) {
      const t = await env.DB.prepare("SELECT * FROM tenants WHERE id=?").bind(tenantId).first();
      mailed = await sendReset(env, url, { id, username, name: s(b.name, 80), email }, t, b.lang, 72);
    }
    return json({ ok: true, id, mailed });
  }
  if ((m = rest.match(/^\/(u[0-9a-f]{20})$/))) {
    const u = await env.DB.prepare("SELECT * FROM users WHERE id=? AND tenant_id=?").bind(m[1], tenantId).first();
    if (!u) return err("not_found", 404);
    if (method === "PUT") {
      const b = await body(request);
      if (selfId === u.id && ((b.role && b.role !== u.role) || b.active === false)) return err("self", 400);
      const role = ROLES.includes(b.role) ? b.role : u.role;
      const active = typeof b.active === "boolean" ? (b.active ? 1 : 0) : u.active;
      const name = typeof b.name === "string" ? s(b.name, 80) : u.name;
      const email = b.email === undefined ? u.email : cleanEmail(b.email);
      if (email === false) return err("bad_email", 400);
      const st = [env.DB.prepare("UPDATE users SET role=?, active=?, name=?, email=? WHERE id=?").bind(role, active, name, email || null, u.id)];
      if (b.password != null) {
        if (!pwOk(b.password)) return err("weak", 400);
        st.push(env.DB.prepare("UPDATE users SET pw=? WHERE id=?").bind(await hashPw(b.password), u.id));
      }
      if (b.password != null || !active || role !== u.role) st.push(env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(u.id));
      await env.DB.batch(st);
      return json({ ok: true });
    }
    if (method === "POST" && url.searchParams.has("link")) {
      if (!u.email) return err("no_email", 400);
      if (!mailOn(env)) return err("no_mail", 503);
      const t = await env.DB.prepare("SELECT * FROM tenants WHERE id=?").bind(tenantId).first();
      const b = await body(request);
      return (await sendReset(env, url, u, t, b.lang, 72)) ? json({ ok: true }) : err("mail_failed", 502);
    }
    if (method === "DELETE") {
      if (selfId === u.id) return err("self", 400);
      await env.DB.batch([
        env.DB.prepare("DELETE FROM pw_resets WHERE user_id=?").bind(u.id),
        env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(u.id),
        env.DB.prepare("DELETE FROM users WHERE id=?").bind(u.id),
      ]);
      return json({ ok: true });
    }
  }
  return err("not_found", 404);
}

async function setBrand(env, tenantId, b) {
  const st = [];
  if (typeof b.name === "string" && s(b.name, 80)) st.push(env.DB.prepare("UPDATE tenants SET name=? WHERE id=?").bind(s(b.name, 80), tenantId));
  if (typeof b.color === "string") {
    const c = /^#[0-9a-fA-F]{6}$/.test(b.color) ? b.color : "";
    st.push(env.DB.prepare("UPDATE tenants SET color=? WHERE id=?").bind(c, tenantId));
  }
  if (b.logo === null) st.push(env.DB.prepare("UPDATE tenants SET logo=NULL, logo_type=NULL WHERE id=?").bind(tenantId));
  else if (typeof b.logo === "string") {
    const mm = b.logo.match(/^data:(image\/(?:png|jpeg|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/);
    if (!mm) throw Object.assign(new Error("logo"), { status: 400 });
    if (mm[2].length * 0.75 > MAX_LOGO) throw Object.assign(new Error("logo_large"), { status: 413 });
    if (mm[1] === "image/svg+xml") throw Object.assign(new Error("logo"), { status: 400 }); // SVG can carry scripts
    st.push(env.DB.prepare("UPDATE tenants SET logo=?, logo_type=?, logo_v=? WHERE id=?").bind(mm[2], mm[1], Date.now(), tenantId));
  }
  if (st.length) await env.DB.batch(st);
}

async function tenantAdmin(request, env, a, rest) {
  try {
    if (rest === "/tenant" && request.method === "GET") {
      const t = a.tenant;
      return json({ tenant: Object.assign(publicTenant(t), { quotaMb: t.quota_mb }), usage: await usage(env, t.id) });
    }
    if (rest === "/tenant" && request.method === "PUT") { await setBrand(env, a.tenant.id, await body(request, 512 * 1024)); return json({ ok: true }); }
    if (rest === "/users" || rest.startsWith("/users/")) return await usersApi(request, env, a.tenant.id, rest.slice(6), a.user.id, new URL(request.url));
  } catch (e) {
    if (e.status) return err(e.message, e.status);
    throw e;
  }
  return err("not_found", 404);
}

async function superApi(request, env, url, rest) {
  const method = request.method;
  let m;
  try {
    if (rest === "/tenants" && method === "GET") {
      const r = await env.DB.prepare(
        `SELECT t.id,t.slug,t.name,t.color,t.quota_mb,t.active,t.note,t.created, (t.logo IS NOT NULL) has_logo,
           (SELECT COUNT(*) FROM users u WHERE u.tenant_id=t.id) users,
           (SELECT COUNT(*) FROM cases c WHERE c.tenant_id=t.id) cases,
           (SELECT COALESCE(SUM(size),0) FROM media x WHERE x.tenant_id=t.id) bytes,
           (SELECT COUNT(*) FROM media x WHERE x.tenant_id=t.id) files
         FROM tenants t ORDER BY t.name`
      ).all();
      return json({ tenants: r.results, baseDomain: env.BASE_DOMAIN || "", storage: !!env.MEDIA, legacy: !!env.LIBRARY, mail: mailOn(env) });
    }
    if (rest === "/tenants" && method === "POST") {
      const b = await body(request);
      const slug = s(b.slug, 32).toLowerCase();
      if (!SLUG_RE.test(slug) || RESERVED.has(slug)) return err("bad_slug", 400);
      if (await tenantBySlug(env, slug)) return err("exists", 409);
      const name = s(b.name, 80);
      if (!name) return err("bad_name", 400);
      const admin = s(b.adminUser, 60).toLowerCase();
      if (!USER_RE.test(admin)) return err("bad_username", 400);
      if (!pwOk(b.adminPassword)) return err("weak", 400);
      const adminEmail = cleanEmail(b.adminEmail);
      if (adminEmail === false) return err("bad_email", 400);
      const id = "t" + rid(8);
      const quota = Math.max(100, Math.min(100000, Number(b.quotaMb) || 2048));
      await env.DB.batch([
        env.DB.prepare("INSERT INTO tenants (id,slug,name,quota_mb,active,note,created) VALUES (?,?,?,?,1,?,?)").bind(id, slug, name, quota, s(b.note, 300), Date.now()),
        env.DB.prepare("INSERT INTO users (id,tenant_id,username,name,email,role,pw,active,created) VALUES (?,?,?,?,?,?,?,1,?)")
          .bind("u" + rid(10), id, admin, s(b.adminName, 80), adminEmail || null, "admin", await hashPw(b.adminPassword), Date.now()),
      ]);
      return json({ ok: true, id });
    }
    if ((m = rest.match(/^\/tenants\/(t[0-9a-f]{16})(\/.*)?$/))) {
      const t = await env.DB.prepare("SELECT * FROM tenants WHERE id=?").bind(m[1]).first();
      if (!t) return err("not_found", 404);
      const sub = m[2] || "";
      if (sub === "" && method === "PUT") {
        const b = await body(request, 512 * 1024);
        await setBrand(env, t.id, b);
        const st = [];
        if (b.quotaMb != null) st.push(env.DB.prepare("UPDATE tenants SET quota_mb=? WHERE id=?").bind(Math.max(100, Math.min(100000, Number(b.quotaMb) || t.quota_mb)), t.id));
        if (typeof b.active === "boolean") st.push(env.DB.prepare("UPDATE tenants SET active=? WHERE id=?").bind(b.active ? 1 : 0, t.id));
        if (typeof b.note === "string") st.push(env.DB.prepare("UPDATE tenants SET note=? WHERE id=?").bind(s(b.note, 300), t.id));
        if (st.length) await env.DB.batch(st);
        return json({ ok: true });
      }
      if (sub === "" && method === "DELETE") {
        const b = await body(request);
        if (b.confirm !== t.slug) return err("confirm", 400);
        if (env.MEDIA) {
          const keys = (await env.DB.prepare("SELECT r2key FROM media WHERE tenant_id=? AND r2key IS NOT NULL").bind(t.id).all()).results.map((x) => x.r2key);
          for (let i = 0; i < keys.length; i += 500) await env.MEDIA.delete(keys.slice(i, i + 500));
        }
        await env.DB.batch([
          env.DB.prepare("DELETE FROM pw_resets WHERE user_id IN (SELECT id FROM users WHERE tenant_id=?)").bind(t.id),
          env.DB.prepare("DELETE FROM sessions WHERE tenant_id=?").bind(t.id),
          env.DB.prepare("DELETE FROM users WHERE tenant_id=?").bind(t.id),
          env.DB.prepare("DELETE FROM cases WHERE tenant_id=?").bind(t.id),
          env.DB.prepare("DELETE FROM media WHERE tenant_id=?").bind(t.id),
          env.DB.prepare("DELETE FROM tenants WHERE id=?").bind(t.id),
        ]);
        return json({ ok: true });
      }
      if (sub === "/import-legacy" && method === "POST") {
        if (!env.LIBRARY) return err("no_legacy", 404);
        const r = await env.LIBRARY.get(env.LIBRARY.idFromName("library")).fetch(new Request("https://library/api/casi"));
        const list = (await r.json()).casi || [];
        const st = list.filter((c) => c && ID_RE.test(String(c.id))).map((c) => {
          const id = String(c.id), doc = Object.assign({}, c);
          delete doc.id;
          return env.DB.prepare("INSERT OR IGNORE INTO cases (tenant_id,id,doc,updated,updated_by) VALUES (?,?,?,?,?)").bind(t.id, id, JSON.stringify(doc), Date.now(), "import");
        });
        if (st.length) await env.DB.batch(st);
        return json({ ok: true, imported: st.length });
      }
      if (sub === "/users" || sub.startsWith("/users/")) return await usersApi(request, env, t.id, sub.slice(6), null, url);
    }
  } catch (e) {
    if (e.status) return err(e.message, e.status);
    throw e;
  }
  return err("not_found", 404);
}

/* ---------------- live session ---------------- */
const MAX_STATE = 8 * 1024;
const MAX_DOMAIN_COMMAND = 1024;
const MAX_HISTORY_COMMAND = 4096;
const WS_ROLES = ["monitor", "vent", "screen"];
const ROOM_RETENTION_MS=7*24*3600*1000;

const scenarioTenantHeader="x-simtact-session-tenant";
function scopedSocketRequest(request,tenant) {
  const headers=new Headers(request.headers);
  headers.set(scenarioTenantHeader,tenant);
  return new Request(request,{headers});
}

function instructorState(state,withDefinition=false) {
  if (!state) return state;
  const {diseaseResus,scenarioPlan,scenarioReceipts,...visible}=scenarioVitals(state);
  if (withDefinition && scenarioPlan?.definition && managedScenario(state)) {
    visible.scenario={...visible.scenario,definition:scenarioPlan.definition};
  }
  if (!state.egaSamples?.length) return visible;
  return {...visible,egaSamples:state.egaSamples.map(({snapshot,results,manual,...sample})=>{
    return sample.issuedDate===null ? sample : {...sample,results,manual};
  })};
}

function participantState(state,role) {
  if (!state) return state;
  const {therapy,therapyElectrical,metabolism,metabolismSettings,egaSamples,airwaySettings,neurology,
    disease,diseaseStatus,diseaseResus,scenario,scenarioPlan,scenarioReceipts,...physiology} = scenarioVitals(state);
  const {show} = physiology;
  if (!show?.report && show?.source!=="scenario") return physiology;
  const audience = role==="monitor" ? "monitor" : role==="screen" ? "schermo" : null;
  const inAudience = audience && (show.to===audience || show.to==="tutti");
  return inAudience ? physiology : {...physiology,show:null};
}

function withObservedVentilator({state,ventInput}) {
  if (!state || hasCardiopulmonaryState(state)) return state;
  if (ventInput) return {...state,vent:ventInput.vent};
  if (state.vent?.on) return {...state,vent:{...state.vent,on:false,o2:0}};
  return state;
}

export class Session extends DurableObject {
  history() {
    this.audit??=new SessionHistory(this.ctx.storage,this.ctx.id.toString());
    return this.audit;
  }

  historyRecent(data) {
    if (data) this.relayTelemetry({t:"history-recent",data});
  }

  async fetch(request) {
    const params = new URL(request.url).searchParams;
    const r = params.get("role");
    const role = WS_ROLES.includes(r) ? r : "regia";
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    await this.ctx.blockConcurrencyWhile(async () => {
      if (this.env.DB) {
        const scope=request.headers.get(scenarioTenantHeader);
        const saved=await this.ctx.storage.get("scenarioTenant");
        if (scope && !saved) await this.ctx.storage.put("scenarioTenant",scope);
      }
      const current = await this.loadLive();
      const attachment = role === "monitor" ? this.monitorAttachment(params.get("device")) : crypto.randomUUID();
      this.ctx.acceptWebSocket(server, [role]);
      server.serializeAttachment(attachment);
      server.send(JSON.stringify({t:"init", data:role === "regia" ? instructorState(current.state,true) : participantState(current.state,role),
        ...(role === "monitor" ? {deviceId:attachment.id} : {}),
        ...(role === "regia" ? {serverNow:Date.now(), editAcks:true} : {})}));
      const now=Date.now();
      const audit=this.history();
      const joined=connectionEvent(role,"connected",attachment.connection??attachment,attachment.id);
      this.historyRecent(await audit.commit(await audit.observation(current.state,joined,now)));
      if (!current.state) await this.ctx.storage.setAlarm(audit.alarmAt(now+ROOM_RETENTION_MS));
      this.broadcastPeers();
    });
    return new Response(null, { status: 101, webSocket: client });
  }

  async loadScenarioCase(id) {
    const example=globalThis.SimtactScenarioExamples.cases("it").find(candidate=>candidate.id===id);
    if (example) return example;
    if (this.env.DB) {
      const tenant=await this.ctx.storage.get("scenarioTenant");
      if (!tenant || tenant==="demo") return null;
      const result=await this.env.DB.prepare("SELECT doc FROM cases WHERE tenant_id=? AND id=?").bind(tenant,id).first();
      return result ? JSON.parse(result.doc) : null;
    }
    if (!this.env.LIBRARY) return null;
    const library=this.env.LIBRARY.get(this.env.LIBRARY.idFromName("library"));
    const result=await library.fetch(new Request("https://library/api/casi/"+id));
    return result.ok ? result.json() : null;
  }

  monitorAttachment(requested) {
    let startedAt = Math.max(Date.now(), (this.lastMonitorStart || 0) + 1);
    let canReuse = telemetry.isDeviceId(requested);
    for (const peer of this.ctx.getWebSockets("monitor")) {
      if (peer.readyState !== 1) continue;
      const attachment = peer.deserializeAttachment();
      startedAt = Math.max(startedAt,(attachment?.startedAt || 0) + 1);
      if (attachment?.id === requested) canReuse = false;
    }
    this.lastMonitorStart = startedAt;
    return {id:canReuse ? requested : crypto.randomUUID(), connection:crypto.randomUUID(), startedAt, seq:0, last:null};
  }

  relayTelemetry(message) {
    const out = JSON.stringify(message);
    for (const peer of this.ctx.getWebSockets("regia")) { try { peer.send(out); } catch {} }
  }

  async monitorTelemetry(ws, data, message) {
    if (!this.ctx.getTags(ws).includes("monitor") || message.length > telemetry.MAX_MESSAGE_BYTES ||
      telemetryEncoder.encode(message).byteLength > telemetry.MAX_MESSAGE_BYTES) return;
    const attachment = ws.deserializeAttachment();
    const now = Date.now();
    if (!telemetry.isDeviceId(attachment?.id) || attachment.offline || data?.seq <= attachment.seq ||
      (attachment.last && now-attachment.last.at < telemetry.MIN_SEND_MS) || !telemetry.validMonitorPacket(data)) return;
    const last = telemetry.mark(data.snapshot,now);
    if (!telemetry.canSend(attachment.last,last)) return;
    const {id,connection,startedAt} = attachment;
    const alarm=alarmEvent(id,attachment.historyAlarms??[],data.snapshot.alarms);
    const sample=!attachment.historySampleAt||now-attachment.historySampleAt>=10000;
    ws.serializeAttachment({...attachment,seq:data.seq,last,historyAlarms:data.snapshot.alarms,
      historySampleAt:sample?now:attachment.historySampleAt});
    this.relayTelemetry({t:"telemetry",data:{id,connection,startedAt,sentAt:now,seq:data.seq,snapshot:data.snapshot}});
    if (sample||alarm) await this.ctx.blockConcurrencyWhile(async () => {
      const state=await this.ctx.storage.get("state");
      const audit=this.history();
      const change=await audit.observation(state,alarm,now,sample?{id,snapshot:data.snapshot}:undefined);
      this.historyRecent(await audit.commit(change));
    });
  }

  async loadLive() {
    const values = await this.ctx.storage.get(["state", "clock", "ventInput", "ventHold"]);
    const state = values.get("state") || null;
    const clock = values.get("clock") || null;
    const ventInput = values.get("ventInput") || null;
    const ventHold = values.get("ventHold") === true;
    const active = state?.resus ? !state.resus.paused : !!state?.hemo?.autonomic;
    if (active && (!clock || Date.now() >= clock.at + clockTimeout)) {
      return {state:await this.saveLive(state,{state:pausePhysiology(state),clock:null},null,null,{type:"timeout"}),
        clock:null,ventInput,ventHold};
    }
    return {state,clock,ventInput,ventHold};
  }

  async saveLive(previous, next, editor, editId, cause={type:"state"}) {
    const now = Date.now();
    const state = {...next.state, rev:Math.max(now, (Number(previous?.rev) || 0) + 1)};
    const storage = {state,clock:next.clock};
    if (Object.hasOwn(next,"ventInput")) storage.ventInput = next.ventInput;
    if (state.caseId && !managedScenario(state)) storage.ventHold = false;
    else if (hasCardiopulmonaryState(previous) && !hasCardiopulmonaryState(state)) storage.ventHold = true;
    const audit=this.history();
    const change=await audit.stateChange(previous,state,cause,now);
    const recent=await audit.commit(change,storage);
    await this.ctx.storage.setAlarm(audit.alarmAt(next.clock ? next.clock.at+clockTimeout : now+ROOM_RETENTION_MS));
    const withDefinition=previous?.scenario?.generation!==state.scenario?.generation;
    const packet = {t:"state",data:instructorState(state,withDefinition)};
    const out = JSON.stringify(packet);
    const publicOutputs = new Map();
    for (const peer of this.ctx.getWebSockets()) {
      try {
        const [role] = this.ctx.getTags(peer);
        if (peer === editor) peer.send(JSON.stringify({...packet,ack:editId}));
        else if (role === "regia") peer.send(out);
        else {
          const output = publicOutputs.get(role) ?? JSON.stringify({t:"state",data:participantState(state,role)});
          publicOutputs.set(role,output);
          peer.send(output);
        }
      } catch {}
    }
    this.historyRecent(recent);
    return state;
  }

  async receiveVentilator(ws,vent,explicit) {
    const source = ws.deserializeAttachment();
    if (typeof source!=="string") return null;
    return this.ctx.blockConcurrencyWhile(async () => {
      const {state,clock,ventInput,ventHold} = await this.loadLive();
      const integrated = hasCardiopulmonaryState(state) ||
        (state?.resus && !!resuscitationVentilator({...state,vent}));
      // A second device can take over once the first goes into standby or disconnects.
      // Its periodic re-announcements must not replace the current running device.
      if (ventInput?.vent.on && ventInput.source!==source) return integrated || ventHold ? null : "legacy";
      const observed = {source,vent};
      const unchanged = ventInput?.source===source && JSON.stringify(ventInput.vent)===JSON.stringify(vent);
      const sameSettings = JSON.stringify(ventInput?.vent ?? state?.vent)===JSON.stringify(vent);
      const event=ventilatorEvent(ventInput?.vent??state?.vent,vent,"settings");
      const saveObservation=async next=>{
        const now=Date.now();
        const audit=this.history();
        const change=await audit.observation(state,event,now);
        this.historyRecent(await audit.commit(change,next));
      };
      if (managedScenario(state) && !integrated) {
        if (!unchanged) await saveObservation({ventInput:observed});
        return null;
      }
      if (ventHold && !integrated) {
        // A periodic announcement or reconnect cannot overwrite a manual vital edit.
        // Retain the device settings for explicit reactivation of integrated physiology.
        if (!explicit || sameSettings) {
          if (!unchanged) await saveObservation({ventInput:observed});
          return null;
        }
        await saveObservation({ventInput:observed,ventHold:false});
        return "legacy";
      }
      if (!unchanged || (integrated && !hasCardiopulmonaryState(state))) {
        if (integrated) {
          const patient = setIntegratedVentilator(startCardiopulmonary(state),vent);
          await this.saveLive(state,{state:patient,clock,ventInput:observed},null,null,{type:"ventilator",event});
        } else {
          await saveObservation({ventInput:observed});
          if (!state) await this.ctx.storage.setAlarm(Date.now()+ROOM_RETENTION_MS);
        }
      }
      return integrated ? "authoritative" : "legacy";
    });
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== "string" || message.length > MAX_STATE) return;
    let m;
    try { m = JSON.parse(message); } catch { return; }
    if (!m || typeof m !== "object" || m.t === "ping") return;
    if (m.t === "history") {
      if (!this.ctx.getTags(ws).includes("regia") || message.length>MAX_HISTORY_COMMAND ||
        telemetryEncoder.encode(message).byteLength>MAX_HISTORY_COMMAND) return;
      await this.ctx.blockConcurrencyWhile(async () => {
        const stored=await this.ctx.storage.get(["state","clock"]);
        const {type,reason,recent,...data}=await this.history().request(m.data,stored.get("state"),stored.get("clock"),Date.now());
        ws.send(JSON.stringify({t:reason?"history-rejected":"history-"+type,data:reason?{...data,reason}:data}));
        this.historyRecent(recent);
      });
      return;
    }
    if (m.t === "telemetry") {
      await this.monitorTelemetry(ws,m.data,message);
      return;
    }
    if (m.t === "evt") {
      if (!m.data || typeof m.data !== "object") return;
      if (m.data.k === "vent") {
        if (!this.ctx.getTags(ws).includes("vent")) return;
        const vent = validatedVentilator(m.data.v);
        if (!vent) return;
        const {id,at,msg} = m.data;
        const description = typeof msg==="string" ? msg.slice(0,300) : "";
        const routing = await this.receiveVentilator(ws,vent,description.trim().length>0);
        if (!routing) return;
        m.data = {k:"vent",id:typeof id==="string" ? id.slice(0,100) : undefined,
          at:Number.isSafeInteger(at) ? at : undefined,msg:description,v:vent,authoritative:routing==="authoritative"};
      } else {
        const [role]=this.ctx.getTags(ws);
        const event=observedDeviceEvent(role,m.data,ws.deserializeAttachment()?.id);
        if (event) await this.ctx.blockConcurrencyWhile(async () => {
          const state=await this.ctx.storage.get("state");
          const audit=this.history();
          this.historyRecent(await audit.commit(await audit.observation(state,event,Date.now())));
        });
      }
      const out = JSON.stringify({ t: "evt", data: m.data });
      for (const peer of this.ctx.getWebSockets("regia")) { try { peer.send(out); } catch {} }
      return;
    }
    if (!["seed","state","edit","hemo-start","hemo-edit","hemo-tick","resus","therapy","metabolism","airway","ega","disease","scenario"].includes(m.t) ||
        !this.ctx.getTags(ws).includes("regia")) return;
    if (m.t !== "hemo-tick" && (!m.data || typeof m.data !== "object" || Array.isArray(m.data))) return;
    if (["therapy","metabolism","airway","ega","disease","scenario"].includes(m.t) && message.length > MAX_DOMAIN_COMMAND) return;
    await this.ctx.blockConcurrencyWhile(async () => {
      const live = await this.loadLive();
      const {state,clock} = live;
      const owner = ws.deserializeAttachment();
      const cause={type:m.t,command:m.data};
      if (["resus","ega"].includes(m.t) && telemetry.isDeviceId(m.opId)) {
        cause.eventKey=m.t+":"+m.opId;
        if (await this.history().hasOperation(cause.eventKey)) {
          if (m.t==="ega") ws.send(JSON.stringify({t:"ega-ack",data:{id:m.data.id,type:m.data.type}}));
          return;
        }
      }
      let next;
      if (m.t === "scenario") {
        if (!validScenarioCommand(m.data)) {
          const supplied=m.data?.id;
          const id=typeof supplied==="string" && /^[A-Za-z0-9_-]{1,64}$/.test(supplied) ? supplied : null;
          ws.send(JSON.stringify({t:"scenario-rejected",data:{id,reason:"invalid"}}));
          return;
        }
        const {id,caseId,type}=m.data;
        const patient=["start","restart","resume"].includes(type) ? withObservedVentilator(live) : state;
        const document=type==="start" && !managedScenario(state) && !scenarioReplay(state,id)
          ? await this.loadScenarioCase(caseId) : null;
        const result=issueScenario(patient,clock,m.data,owner,Date.now(),crypto.randomUUID(),document);
        if (result.reason) {
          ws.send(JSON.stringify({t:"scenario-rejected",data:{id,reason:result.reason}}));
        } else {
          if (!result.duplicate) await this.saveLive(state,result,null,null,cause);
          if (result.acquired) ws.send(JSON.stringify({t:"hemo-owner",data:result.clock.run}));
          ws.send(JSON.stringify({t:"scenario-ack",data:{id}}));
        }
        return;
      } else if (m.t === "disease") {
        const patient=m.data.type==="start" ? withObservedVentilator(live) : state;
        const result=issueDisease(patient,clock,m.data,owner,Date.now(),crypto.randomUUID());
        if (result.reason) {
          ws.send(JSON.stringify({t:"disease-rejected",data:{reason:result.reason}}));
        } else {
          await this.saveLive(state,result,null,null,cause);
          if (result.acquired) ws.send(JSON.stringify({t:"hemo-owner",data:result.clock.run}));
          ws.send(JSON.stringify({t:"disease-ack",data:{}}));
        }
        return;
      } else if (m.t === "metabolism" || m.t === "airway" || m.t === "ega") {
        const {id,type} = m.data;
        const correlation = m.t === "ega" ? {id:typeof id==="string" && id.length<=36 ? id : null,
          type:typeof type==="string" && type.length<=16 ? type : null} : {};
        const result = m.t === "ega" ? issueBloodGas(state,clock,m.data,Date.now())
          : m.t === "airway" ? issueAirwaySettings(state,clock,m.data) : issueMetabolicSettings(state,clock,m.data);
        if (result.reason) {
          ws.send(JSON.stringify({t:m.t+"-rejected",data:{...correlation,reason:result.reason}}));
        } else {
          if (!result.duplicate) await this.saveLive(state,result,null,null,cause);
          ws.send(JSON.stringify({t:m.t+"-ack",data:correlation}));
        }
        return;
      } else if (m.t === "therapy") {
        const integrates = isNeuroRespiratoryAdministration(m.data) ||
          !clock && (m.data.cardiopulmonary===true || m.data.metabolism===true);
        const patient = integrates ? withObservedVentilator(live) : state;
        const therapy = owner ? issueTherapy(patient,clock,m.data,owner,Date.now(),clock?undefined:crypto.randomUUID())
          : {reason:"unavailable"};
        const id = typeof m.data.id === "string" && m.data.id.length<=64 ? m.data.id : null;
        if (therapy.reason) {
          ws.send(JSON.stringify({t:"therapy-rejected",data:{id,reason:therapy.reason}}));
          return;
        }
        if (!therapy.duplicate) {
          await this.saveLive(state,therapy,null,null,cause);
          if (therapy.acquired) ws.send(JSON.stringify({t:"hemo-owner",data:therapy.clock.run}));
        }
        ws.send(JSON.stringify({t:"therapy-ack",data:{id}}));
        return;
      } else if (m.t === "resus") {
        const patient = m.data.type==="arrest" && !state?.resus ? withObservedVentilator(live) : state;
        next = managedScenario(state) && m.data.type==="resume" ? {reason:"unavailable"}
          : issueResuscitation(patient,clock,m.data,owner,Date.now(),crypto.randomUUID());
        if (next.reason) {
          ws.send(JSON.stringify({t:"resus-rejected",data:next.reason}));
          return;
        }
      } else if (m.t === "hemo-start") {
        const patient = m.data.cardiopulmonary===true || m.data.metabolism===true ? withObservedVentilator(live) : state;
        next = managedScenario(state) && state.scenario.status!=="running" ? {reason:"unavailable"}
          : requestCompensation(patient,m.data,clock,owner,Date.now(),crypto.randomUUID());
        if (next.reason) {
          ws.send(JSON.stringify({t:"hemo-rejected",data:next.reason}));
          return;
        }
      } else if (m.t === "hemo-tick" && state && owner && m.data === clock?.run) {
        next = tickPhysiology(state,clock,owner,Date.now());
      } else if (m.t === "hemo-edit" && state && m.data.run === clock?.run) {
        next = applySessionEdit(state,{hemo:m.data.changes},clock,true);
      } else if (m.t === "seed" && !state) {
        next = applySessionEdit({},m.data,null,false,true);
      } else if (m.t === "edit" || m.t === "state") {
        const legacy = m.t === "state";
        if (!legacy || !state || Number(m.data.rev) > Number(state.rev)) {
          next = applySessionEdit(state || {},m.data,clock,false,legacy);
          if (!legacy && m.data.vlink===true && next?.state.resus && !hasCardiopulmonaryState(next.state)) {
            const patient = withObservedVentilator({state:next.state,ventInput:live.ventInput});
            if (resuscitationVentilator(patient)) next.state = startCardiopulmonary(patient);
          }
        }
      }
      if (next) {
        const editId = m.t === "edit" && Number.isSafeInteger(m.editId) && m.editId > 0 ? m.editId : null;
        await this.saveLive(state,next,editId === null ? undefined : ws,editId,cause);
        if (m.t === "hemo-start" && !next.upgraded || next.acquired) ws.send(JSON.stringify({t:"hemo-owner",data:next.clock.run}));
      } else if (m.t === "hemo-edit") {
        ws.send(JSON.stringify({t:"hemo-rejected",data:state?.hemo?.autonomic?"active":"unavailable"}));
      } else if (m.t === "seed" && state) {
        ws.send(JSON.stringify({t:"state",data:instructorState(state,true)}));
      }
    });
  }

  async endConnection(ws) {
    // The runtime can remove socket tags while a close or error handler awaits storage.
    // Capture the server-issued identity before waiting or acknowledging the close.
    let source,role;
    try { source = ws.deserializeAttachment(); } catch {}
    try { [role]=this.ctx.getTags(ws); } catch {}
    if (typeof source !== "string") {
      if (telemetry.isDeviceId(source?.id) && !source.offline) {
        const {id,connection,startedAt} = source;
        // The socket might have already closed. Duplicate offline notices are harmless.
        try { ws.serializeAttachment({...source,offline:true}); } catch {}
        this.relayTelemetry({t:"telemetry-offline",data:{id,connection,startedAt}});
        await this.ctx.blockConcurrencyWhile(async () => {
          const state=await this.ctx.storage.get("state");
          const audit=this.history();
          this.historyRecent(await audit.commit(await audit.observation(state,
            connectionEvent("monitor","disconnected",connection,id),Date.now())));
        });
      }
      this.broadcastPeers(ws);
      return;
    }
    await this.ctx.blockConcurrencyWhile(async () => {
      const {state,clock,ventInput} = await this.loadLive();
      if (ventInput?.source===source) {
        if (hasCardiopulmonaryState(state)) {
          const patient = setIntegratedVentilator(state,{...ventInput.vent,on:false,o2:0});
          const event=ventilatorEvent(ventInput.vent,patient.vent,"disconnect");
          await this.saveLive(state,{state:patient,clock,ventInput:null},null,null,{type:"ventilator",event});
        } else await this.ctx.storage.put({ventInput:null});
      }
      if (clock && clock.owner === source) {
        await this.saveLive(state,{state:pausePhysiology(state),clock:null},null,null,{type:"disconnect"});
      }
      if (role) {
        const audit=this.history();
        this.historyRecent(await audit.commit(await audit.observation(state,
          connectionEvent(role,"disconnected",source),Date.now())));
      }
      this.broadcastPeers(ws);
    });
  }

  async webSocketClose(ws, code) {
    const cleanup = this.endConnection(ws);
    try { ws.close(code, "bye"); } catch {}
    await cleanup;
  }
  async webSocketError(ws) { await this.endConnection(ws); }

  broadcastPeers(leaving) {
    const all = this.ctx.getWebSockets().filter((w) => w !== leaving);
    const n = (tag) => this.ctx.getWebSockets(tag).filter((w) => w !== leaving).length;
    const out = JSON.stringify({ t: "peers", monitors: n("monitor"), vents: n("vent"), screens: n("screen") });
    for (const w of all) { try { w.send(out); } catch {} }
  }

  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      const audit=this.history();
      const now=Date.now();
      await audit.expire(now);
      const clock = await this.ctx.storage.get("clock");
      if (clock) {
        const current = await this.loadLive();
        if (current.clock) await this.ctx.storage.setAlarm(audit.alarmAt(current.clock.at+clockTimeout));
      } else {
        const state = await this.ctx.storage.get("state");
        const expires = Number(state?.rev)+ROOM_RETENTION_MS;
        if (expires>now) await this.ctx.storage.setAlarm(audit.alarmAt(expires));
        else {
          await this.ctx.storage.deleteAll();
          this.audit=null;
        }
      }
    });
  }
}

/* ---------------- shared case library of the single-site version ---------------- */
const MAX_LEGACY_CASE = 64 * 1024;

export class Library extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const id = decodeURIComponent(url.pathname.replace(/^\/api\/casi\/?/, ""));
    if (request.method === "GET" && !id) {
      const map = await this.ctx.storage.list({ prefix: "case:" });
      return json({ casi: [...map.values()] });
    }
    if (!ID_RE.test(id)) return json({ error: "bad_id" }, 400);
    if (request.method === "GET") {
      const doc=await this.ctx.storage.get("case:"+id);
      return doc ? json(doc) : json({error:"not_found"},404);
    }
    const pin = this.env.EDIT_PIN;
    if (pin && request.headers.get("x-pin") !== pin) return json({ error: "pin" }, 401);
    if (request.method === "PUT") {
      const body = await request.text();
      if (body.length > MAX_LEGACY_CASE) return json({ error: "too_large" }, 413);
      let doc;
      try { doc = JSON.parse(body); } catch { return json({ error: "bad_json" }, 400); }
      if (!doc || typeof doc !== "object" || Array.isArray(doc)) return json({ error: "bad_json" }, 400);
      if (!validCaseDisease(doc)) return json({error:"bad_disease_scenario"},400);
      doc.id = id;
      await this.ctx.storage.put("case:" + id, doc);
      return json({ ok: true });
    }
    if (request.method === "DELETE") {
      await this.ctx.storage.delete("case:" + id);
      return json({ ok: true });
    }
    return json({ error: "method" }, 405);
  }
}
