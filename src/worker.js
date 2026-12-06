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
import {issueBloodGas,physiologicalBloodGasAvailable,validBloodGasRequest} from "./session-blood-gas.js";
import {programmedBloodGas} from "./synthetic-blood-gas.js";
import {issueMetabolicSettings} from "./session-metabolism.js";
import {issueAirwaySettings} from "./session-airway.js";
import {validCaseDisease} from "./session-disease.js";
import {managedScenario} from "./session-eligibility.js";
import {issueScenario,scenarioReplay,scenarioVitals,validScenarioCommand} from "./session-scenario.js";
import {checkedMediaBody,deleteMedia,mediaOperationSchema,uploadMedia} from "./media-storage.js";
import {SessionHistory} from "./session-history.js";
import {isLogbookRequest} from "./observer-history.js";
import {alarmEvent,connectionEvent,observedDeviceEvent,ventilatorEvent} from "./history-capture.js";
import {demoAddressBucket,demoCredential,deviceState,historyGeneration,liveEdit,liveProtocol,monitorNotice,
  observerInviteCommand,presentationInviteCommand,presentationView,privateGuestRole,publishedFor,roomCode,
  socketCredential} from "./session-access.js";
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
      console.error("SIMTACT request failed", e?.name || "Error");
      return err("server", 500);
    }
  },
};

/* ---------------- single shared site (before the multi-client setup) ---------------- */
async function legacy(request, env, url) {
  let m;
  if (url.pathname === "/api/demo-room") return reserveDemoRoom(request,env,url,"s-");
  if ((m = url.pathname.match(/^\/ws\/(\d{4})$/))) {
    const invalid = invalidSocketUpgrade(request,url);
    if (invalid) return invalid;
    return demoSocket(request,env,m[1],"s-");
  }
  if (url.pathname === "/api/me") return json({ multi: false, privateDemo:true });
  if (url.pathname === "/api/casi" || url.pathname.startsWith("/api/casi/")) {
    return demoLibrary(request,env,url);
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
  ...mediaOperationSchema,
  `CREATE TABLE IF NOT EXISTS tenants (id TEXT PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL, color TEXT, logo TEXT, logo_type TEXT, logo_v INTEGER,
     quota_mb INTEGER NOT NULL DEFAULT 2048, active INTEGER NOT NULL DEFAULT 1, note TEXT, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, username TEXT NOT NULL, name TEXT, role TEXT NOT NULL,
     pw TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, last_login INTEGER, UNIQUE(tenant_id, username))`,
  `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT, tenant_id TEXT, role TEXT NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS tenant_rooms (tenant_id TEXT NOT NULL, code TEXT NOT NULL,
     PRIMARY KEY(tenant_id,code))`,
  `CREATE TABLE IF NOT EXISTS super_sessions (id TEXT PRIMARY KEY, credential_proof TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS cases (tenant_id TEXT NOT NULL, id TEXT NOT NULL, doc TEXT NOT NULL, updated INTEGER NOT NULL, updated_by TEXT,
     PRIMARY KEY (tenant_id, id))`,
  `CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, note TEXT,
     mime TEXT, size INTEGER NOT NULL DEFAULT 0, r2key TEXT, data TEXT, created INTEGER NOT NULL, created_by TEXT)`,
  `CREATE INDEX IF NOT EXISTS media_tenant ON media (tenant_id, created)`,
  `CREATE TABLE IF NOT EXISTS login_fails (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS pw_resets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL)`,
];
let schemaReady;
async function ensureSchema(env) {
  if (schemaReady) return schemaReady;
  schemaReady = initializeSchema(env.DB);
  try { await schemaReady; }
  catch (error) { schemaReady=undefined; throw error; }
}

async function initializeSchema(db) {
  await db.batch(SCHEMA.map(sql=>db.prepare(sql)));
  const hasEmail = async () => (await db.prepare("PRAGMA table_info(users)").all()).results.some(column=>column.name==="email");
  if (await hasEmail()) return;
  try { await db.prepare("ALTER TABLE users ADD COLUMN email TEXT").run(); }
  catch (error) {
    // A cold isolate may initialize the same database while this request is in flight.
    if (!(await hasEmail())) throw error;
  }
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
const demoNamespace="https://session.internal";
const demoLibraryKey=digest=>"library-demo-"+digest;
const sessionStub=(env,name)=>env.SESSION.get(env.SESSION.idFromName(name));
const libraryStub=(env,name)=>env.LIBRARY.get(env.LIBRARY.idFromName(name));
const sameOrigin=(request,url)=>!request.headers.has("origin")||request.headers.get("origin")===url.origin;

async function reserveDemoRoom(request,env,url,prefix) {
  if (request.method!=="POST") return err("method",405);
  if (request.headers.get("x-sm")!=="1"||!sameOrigin(request,url)) return err("csrf",403);
  const ip=demoAddressBucket(request.headers.get("cf-connecting-ip"));
  const rate=await sessionStub(env,"demo-alloc-"+await sha256hex(ip)).fetch(demoNamespace+"/allocation", {method:"POST"});
  if (!rate.ok) return err("locked",429);
  for (let attempt=0;attempt<8;attempt++) {
    const bytes=crypto.getRandomValues(new Uint32Array(1));
    const code=String(1000+bytes[0]%9000);
    const key=rid(32);
    const answer=await sessionStub(env,prefix+code).fetch(demoNamespace+"/reserve", {
      method:"POST",headers:{"x-simtact-digest":await sha256hex(key)},
    });
    if (answer.ok) return json({code,key},201);
  }
  return err("room_unavailable",503);
}

async function guestSocket(request,env,name,role) {
  const key=socketCredential(request.headers.get("sec-websocket-protocol"),"simtact."+role+".");
  if (!key) return err("forbidden",403);
  const headers=new Headers(request.headers);
  headers.delete("sec-websocket-protocol");
  headers.delete(liveAuthHeader);
  headers.delete(liveExpiryHeader);
  headers.delete("x-simtact-digest");
  headers.delete(observerDigestHeader);
  headers.delete(presentationDigestHeader);
  headers.set(role==="observer" ? observerDigestHeader : presentationDigestHeader,await sha256hex(key));
  return sessionStub(env,name).fetch(new Request(request,{headers}));
}

async function demoSocket(request,env,code,prefix) {
  const url=new URL(request.url);
  const role=url.searchParams.get("role");
  if (role!=="regia"&&!privateGuestRole(role)&&!WS_ROLES.includes(role)) return err("forbidden",403);
  const headers=new Headers(request.headers);
  if (privateGuestRole(role)) {
    headers.set(demoAccessHeader,"1");
    headers.delete(scenarioTenantHeader);
    return guestSocket(new Request(request,{headers}),env,prefix+code,role);
  }
  const key=role==="regia" ? socketCredential(headers.get("sec-websocket-protocol"),"simtact.key.") : null;
  if (role==="regia"&&!key) return err("forbidden",403);
  headers.delete("sec-websocket-protocol");
  headers.delete(liveAuthHeader);
  headers.delete(liveExpiryHeader);
  headers.delete(scenarioTenantHeader);
  headers.delete(observerDigestHeader);
  headers.delete(presentationDigestHeader);
  headers.delete("x-simtact-digest");
  headers.set(demoAccessHeader,"1");
  if (key) headers.set("x-simtact-digest",await sha256hex(key));
  return sessionStub(env,prefix+code).fetch(new Request(request,{headers}));
}

async function demoLibrary(request,env,url) {
  const shared=libraryStub(env,"library");
  const reading=request.method==="GET";
  const code=request.headers.get("x-simtact-room")??"";
  const key=request.headers.get("x-simtact-key")??"";
  if (!roomCode.test(code)||!demoCredential.test(key)) {
    return reading ? shared.fetch(request) : err("forbidden",403);
  }
  if (!reading&&(request.headers.get("x-sm")!=="1"||!sameOrigin(request,url))) return err("csrf",403);
  const digest=await sha256hex(key);
  const answer=await sessionStub(env,"s-"+code).fetch(demoNamespace+"/library", {
    headers:{"x-simtact-digest":digest},
  });
  if (!answer.ok) return reading ? shared.fetch(request) : err("forbidden",403);
  const scoped=libraryStub(env,demoLibraryKey(digest));
  const headers=new Headers(request.headers);
  headers.delete("x-simtact-key");
  headers.set("x-simtact-private-library","1");
  const local=await scoped.fetch(new Request(request,{headers}));
  if (reading&&url.pathname==="/api/casi") {
    const [base,own]=await Promise.all([shared.fetch(request).then(result=>result.json()),local.json()]);
    return json({casi:[...new Map([...base.casi,...own.casi].map(item=>[item.id,item])).values()]});
  }
  return reading&&local.status===404 ? shared.fetch(request) : local;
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
  const a = { sid, expires:s.expires, role: s.role, userId: s.user_id, tenantId: s.tenant_id, user: null, tenant: null };
  if (s.role === "super") {
    if (!env.SUPERADMIN_PASSWORD) return null;
    const proof=await env.DB.prepare("SELECT credential_proof FROM super_sessions WHERE id=?").bind(sid).first();
    if (!proof||!sameStr(proof.credential_proof,await superCredentialProof(env,tok))) return null;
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

const superCredentialProof=(env,token)=>sha256hex(JSON.stringify([token,env.SUPERADMIN_PASSWORD,env.SUPERADMIN_SESSION_EPOCH??null]));

async function newSession(env, url, role, userId, tenantId) {
  const tok = rid(32);
  const sid=await sha256hex(tok);
  const maxAge=role==="super" ? 8*3600 : SESSION_DAYS*86400;
  const session=env.DB.prepare("INSERT INTO sessions (id,user_id,tenant_id,role,expires) VALUES (?,?,?,?,?)")
    .bind(sid, userId, tenantId, role, Date.now() + maxAge*1000);
  if (role==="super") await env.DB.batch([session,env.DB.prepare(
    "INSERT INTO super_sessions (id,credential_proof) VALUES (?,?)"
  ).bind(sid,await superCredentialProof(env,tok))]);
  else await session.run();
  if (Math.random() < 0.05) await env.DB.batch([
    env.DB.prepare("DELETE FROM sessions WHERE expires<?").bind(Date.now()),
    env.DB.prepare("DELETE FROM super_sessions WHERE id NOT IN (SELECT id FROM sessions)")
  ]);
  return cookieSet(url,tok,maxAge);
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
  const tooLarge=()=>Object.assign(new Error("too_large"),{status:413});
  if (Number(request.headers.get("content-length"))>max) throw tooLarge();
  const reader=request.body?.getReader();
  const decoder=new TextDecoder();
  let t="", size=0;
  if (reader) {
    while (true) {
      const {value,done}=await reader.read();
      if (done) break;
      size+=value.byteLength;
      if (size>max) {
        await reader.cancel();
        throw tooLarge();
      }
      t+=decoder.decode(value,{stream:true});
    }
    t+=decoder.decode();
  }
  try { const o = JSON.parse(t || "{}"); if (o && typeof o === "object" && !Array.isArray(o)) return o; } catch {}
  throw Object.assign(new Error("bad_json"), { status: 400 });
}
const s = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const isTrainer = (a) => a && (a.role === "admin" || a.role === "formatore");

async function usage(env, tenantId) {
  const r = await env.DB.prepare(`SELECT
    COALESCE(SUM(size),0) + (SELECT COALESCE(SUM(size),0) FROM media_operations
      WHERE tenant_id=? AND state!='deleted') b, COUNT(*) n FROM media WHERE tenant_id=?`).bind(tenantId,tenantId).first();
  return { bytes: r.b, files: r.n };
}

async function multi(request, env, url) {
  const p = url.pathname;
  if (!p.startsWith("/api/") && !p.startsWith("/ws/")) return env.ASSETS.fetch(request);
  await ensureSchema(env);
  const method = request.method;
  // mutating API calls must come from our own pages (custom header: no cross-site forms)
  if (p.startsWith("/api/")&&method!=="GET"&&method!=="HEAD"&&
      (request.headers.get("x-sm")!=="1"||!sameOrigin(request,url))) return err("csrf",403);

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
  if (p==="/api/demo-room"&&!a) return reserveDemoRoom(request,env,url,"demo-");
  if (p === "/api/me") {
    const hs = hostSlug(env, url);
    const ask = hs || s(url.searchParams.get("c"), 32).toLowerCase();
    if (!a) {
      const t = await tenantBySlug(env, ask);
      return json({ multi: true, auth: false, privateDemo:true, hostTenant: !!hs, tenant: t && t.active ? publicTenant(t) : null, media: !!env.MEDIA, mail: mailOn(env) });
    }
    if (a.role === "super") return json({ multi: true, auth: true, super: true, user: { username: "admin", name: "Super-admin", role: "super" }, media: !!env.MEDIA, baseDomain: env.BASE_DOMAIN || "" });
    return json({ multi: true, auth: true, hostTenant: !!hs, user: a.user, tenant: publicTenant(a.tenant), media: !!env.MEDIA, mail: mailOn(env) });
  }
  const role=url.searchParams.get("role");
  const guest=privateGuestRole(role);
  // public demo: live sessions only (built-in cases), nothing saved, no client data
  if ((!a||guest) && (m = p.match(/^\/ws\/(\d{4})$/)) && url.searchParams.get("demo") === "1") {
    const invalid = invalidSocketUpgrade(request,url);
    if (invalid) return invalid;
    return demoSocket(scopedSocketRequest(request,"demo"),env,m[1],"demo-");
  }
  if (guest && (m=p.match(/^\/ws\/(\d{4})$/))) {
    const invalid=invalidSocketUpgrade(request,url);
    if (invalid) return invalid;
    const slug=hostSlug(env,url)||url.searchParams.get("c");
    const tenant=slug ? await tenantBySlug(env,slug) : a?.tenant;
    if (!tenant?.active) return err("forbidden",403);
    return guestSocket(scopedSocketRequest(request,tenant.id),env,"t-"+tenant.id+"-"+m[1],role);
  }
  if (!a) return p.startsWith("/ws/") ? new Response("Accesso richiesto", { status: 401 }) : err("auth", 401);

  /* ---- live session ---- */
  if ((m = p.match(/^\/ws\/(\d{4})$/))) {
    const invalid = invalidSocketUpgrade(request,url);
    if (invalid) return invalid;
    if (a.role === "super") return new Response("Usa un account della struttura", { status: 403 });
    const role = url.searchParams.get("role");
    if ((role === "regia" || !["monitor", "vent", "screen"].includes(role)) && !isTrainer(a)) return new Response("Ruolo non permesso", { status: 403 });
    return sessionStub(env,"t-"+a.tenant.id+"-"+m[1]).fetch(scopedSocketRequest(request,a.tenant.id,a.sid,a.expires));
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
  if (p === "/api/media" && method === "POST") return upload(request, env, a);
  if (p === "/api/media/lab" && method === "POST") {
    if (!isTrainer(a)) return err("forbidden", 403);
    const b = await body(request, 32 * 1024);
    const data = cleanLab(b.data);
    const name = s(b.name, 80) || "Esami di laboratorio";
    const id = "m" + rid(12);
    const inserted=await env.DB.prepare(`INSERT INTO media (id,tenant_id,kind,name,note,mime,size,r2key,data,created,created_by)
      SELECT ?,id,'lab',?,?,'application/json',0,NULL,?,?,? FROM tenants WHERE id=? AND active=1`)
      .bind(id,name,s(b.note,300),JSON.stringify(data),Date.now(),a.user.username,T.id).run();
    if (inserted.meta.changes!==1) return err("forbidden",403);
    return json({ ok: true, id });
  }
  if ((m = p.match(/^\/api\/media\/(m[0-9a-f]{24})(\/file)?$/))) {
    const reading=method==="GET"||method==="HEAD";
    const trainer=isTrainer(a);
    if (!trainer) {
      if (!reading) return err("forbidden",403);
      const code=url.searchParams.get("room")??"";
      const role=url.searchParams.get("role");
      if (!roomCode.test(code)||!["monitor","screen"].includes(role)) return err("not_found",404);
      const path=demoNamespace+"/published?"+new URLSearchParams({id:m[1],role});
      const published=await sessionStub(env,"t-"+T.id+"-"+code).fetch(path);
      if (!published.ok) return err("not_found",404);
    }
    if (!m[2] && method==="DELETE") {
      const result=await deleteMedia(env.DB,env.MEDIA,T.id,m[1],Date.now());
      if (result==="unavailable") return err("no_storage",503);
      if (result==="pending") return err("media_pending",409);
      if (result==="missing") return err("not_found",404);
      return json({ok:true});
    }
    const row = await env.DB.prepare("SELECT * FROM media WHERE id=? AND tenant_id=?").bind(m[1], T.id).first();
    if (!row) return err("not_found", 404);
    if (m[2]) return reading ? mediaFile(request,env,row) : err("method",405);
    if (method==="HEAD") return new Response(null,{headers:{"cache-control":"no-store"}});
    if (method==="GET") {
      const {by,note,...visible}=mediaOut(row);
      return json(trainer ? {...visible,by,note} : visible);
    }
    if (method === "PUT") {
      const b = await body(request, 32 * 1024);
      const name = s(b.name, 80) || row.name, note = typeof b.note === "string" ? s(b.note, 300) : row.note || "";
      const kind = KINDS.includes(b.kind) && (row.kind === "lab") === (b.kind === "lab") ? b.kind : row.kind;
      const data = row.kind === "lab" && b.data ? JSON.stringify(cleanLab(b.data)) : row.data;
      await env.DB.prepare("UPDATE media SET name=?, note=?, kind=?, data=? WHERE id=?").bind(name, note, kind, data, row.id).run();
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

async function upload(request, env, a) {
  if (!isTrainer(a)) return err("forbidden", 403);
  if (!env.MEDIA) return err("no_storage", 503);
  const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!Object.hasOwn(MIMES,mime)) return err("type",415);
  const len = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(len)||len<=0||len>MAX_FILE) return err("too_large",413);
  const retryKey=request.headers.get("idempotency-key");
  if (retryKey!==null && !/^[A-Za-z0-9_-]{16,80}$/.test(retryKey)) return err("invalid_idempotency_key",400);
  const stream=await checkedMediaBody(request.body,mime);
  if (!stream) return err("type",415);
  let name = "";
  try { name = decodeURIComponent(request.headers.get("x-name") || ""); } catch {}
  name = s(name, 80) || "File";
  let kind = request.headers.get("x-kind") || "";
  if (!KINDS.includes(kind) || kind === "lab") kind = mime.startsWith("video/") ? "eco" : mime === "application/pdf" ? "doc" : "rx";
  const tenant=a.tenant.id;
  const token=retryKey===null ? rid(12) : (await sha256hex(JSON.stringify([tenant,a.user.id,retryKey]))).slice(0,24);
  const id="m"+token;
  const result=await uploadMedia(env.DB,env.MEDIA,{
    id,tenant,key:tenant+"/"+id,size:len,mime,kind,name,now:Date.now(),by:a.user.username,
  },stream,size=>new FixedLengthStream(size));
  if (result==="ready") return json({ok:true,id});
  if (result==="quota") return err("quota",413);
  return err(result==="pending"?"media_pending":"media_conflict",409);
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
  h.set("cache-control", "private, no-store");
  h.set("x-content-type-options","nosniff");
  h.set("content-security-policy","sandbox");
  if (request.method==="HEAD") {
    await obj.body?.cancel();
    h.set("content-length",String(obj.size));
    return new Response(null,{headers:h});
  }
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
    if (!r.ok) { console.error("SIMTACT mail provider rejected request", r.status); return false; }
    return true;
  } catch (e) {
    console.error("SIMTACT mail transport failed", e?.name || "Error");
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
  const link = `${url.origin}/admin.html#reset=${tok}`;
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
  const hash=await hashPw(b.password);
  const now=Date.now();
  const available="EXISTS (SELECT 1 FROM pw_resets WHERE id=? AND user_id=? AND expires>?)";
  const [reset]=await env.DB.batch([
    env.DB.prepare("UPDATE users SET pw=? WHERE id=? AND "+available).bind(hash,r.user_id,id,r.user_id,now),
    env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND "+available).bind(r.user_id,id,r.user_id,now),
    env.DB.prepare("DELETE FROM pw_resets WHERE user_id=? AND "+available).bind(r.user_id,id,r.user_id,now),
  ]);
  if (!reset.meta.changes) return err("bad_token",400);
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
        if (typeof b.active === "boolean") st.push(env.DB.prepare(`UPDATE tenants SET active=? WHERE id=?
          AND NOT EXISTS (SELECT 1 FROM media_tenant_deletions WHERE tenant_id=tenants.id)`).bind(b.active ? 1 : 0, t.id));
        if (typeof b.note === "string") st.push(env.DB.prepare("UPDATE tenants SET note=? WHERE id=?").bind(s(b.note, 300), t.id));
        if (st.length) await env.DB.batch(st);
        return json({ ok: true });
      }
      if (sub === "" && method === "DELETE") {
        const b = await body(request);
        if (b.confirm !== t.slug) return err("confirm", 400);
        await env.DB.batch([
          env.DB.prepare("INSERT OR IGNORE INTO media_tenant_deletions (tenant_id) SELECT id FROM tenants WHERE id=?").bind(t.id),
          env.DB.prepare("UPDATE tenants SET active=0 WHERE id=?").bind(t.id),
        ]);
        if (await env.DB.prepare("SELECT 1 FROM media_operations WHERE tenant_id=? AND state='uploading' LIMIT 1").bind(t.id).first()) {
          return err("media_pending",409);
        }
        const rooms=(await env.DB.prepare("SELECT code FROM tenant_rooms WHERE tenant_id=? ORDER BY code").bind(t.id).all()).results;
        for (const {code} of rooms) {
          const removed=await sessionStub(env,"t-"+t.id+"-"+code).fetch(demoNamespace+"/purge-tenant",{
            method:"POST",headers:{[scenarioTenantHeader]:t.id},
          });
          if (!removed.ok) return err("room_cleanup",503);
          await env.DB.prepare("DELETE FROM tenant_rooms WHERE tenant_id=? AND code=?").bind(t.id,code).run();
        }
        const media=(await env.DB.prepare(`SELECT id FROM media WHERE tenant_id=?
          UNION SELECT id FROM media_operations WHERE tenant_id=? AND state='deleting'`).bind(t.id,t.id).all()).results;
        for (const {id} of media) {
          if (await deleteMedia(env.DB,env.MEDIA,t.id,id,Date.now())==="unavailable") return err("no_storage",503);
        }
        await env.DB.batch([
          env.DB.prepare("DELETE FROM pw_resets WHERE user_id IN (SELECT id FROM users WHERE tenant_id=?)").bind(t.id),
          env.DB.prepare("DELETE FROM sessions WHERE tenant_id=?").bind(t.id),
          env.DB.prepare("DELETE FROM users WHERE tenant_id=?").bind(t.id),
          env.DB.prepare("DELETE FROM cases WHERE tenant_id=?").bind(t.id),
          env.DB.prepare("DELETE FROM media WHERE tenant_id=?").bind(t.id),
          env.DB.prepare("DELETE FROM media_operations WHERE tenant_id=?").bind(t.id),
          env.DB.prepare("DELETE FROM media_tenant_deletions WHERE tenant_id=?").bind(t.id),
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
const UNUSED_DEMO_MS=15*60*1000;
const ROOM_RETENTION_MS=7*24*3600*1000;
const LIVE_AUTH_MS=30*1000;

const scenarioTenantHeader="x-simtact-session-tenant";
const demoAccessHeader="x-simtact-demo-access";
const liveAuthHeader="x-simtact-session-auth";
const liveExpiryHeader="x-simtact-session-expiry";
const observerDigestHeader="x-simtact-observer-digest";
const presentationDigestHeader="x-simtact-presentation-digest";
const observerInviteStorage="observerInvite";
const presentationInvitePrefix="presentationInvite:";
const presentationInviteKey=generation=>presentationInvitePrefix+generation;
function scopedSocketRequest(request,tenant,sid,expires) {
  const headers=new Headers(request.headers);
  headers.set(scenarioTenantHeader,tenant);
  headers.delete(demoAccessHeader);
  headers.delete("x-simtact-digest");
  headers.delete(observerDigestHeader);
  headers.delete(presentationDigestHeader);
  if (sid) headers.set(liveAuthHeader,sid);
  if (expires) headers.set(liveExpiryHeader,String(expires));
  else headers.delete(liveExpiryHeader);
  if (!sid) headers.delete(liveAuthHeader);
  return new Request(request,{headers});
}

const socketConnection=attachment=>typeof attachment==="string" ? attachment : attachment?.connection;
function mayReceive(peer) {
  try { return peer.deserializeAttachment()?.revoked!==true&&(peer.readyState===undefined||peer.readyState===1); }
  catch { return false; }
}

const guestTenant=attachment=>attachment?.guestTenant??attachment?.observerTenant;
function revokeGuest(peer) {
  try {
    peer.serializeAttachment({...peer.deserializeAttachment(),observerTenant:null,guestTenant:null,revoked:true});
    peer.send(JSON.stringify({t:"access-revoked"}));
  } catch {}
  try { peer.close(1008,"access"); } catch {}
}

function instructorState(state,withDefinition=false) {
  if (!state) return state;
  const {diseaseResus,scenarioPlan,scenarioReceipts,...visible}=scenarioVitals(state);
  if (state.scenario?.override) {
    visible.calculatedVitals=Object.fromEntries(Object.keys(state.scenario.override.values).map(key=>[key,state[key]]));
  }
  if (withDefinition && scenarioPlan?.definition && managedScenario(state)) {
    visible.scenario={...visible.scenario,definition:scenarioPlan.definition};
  }
  if (!state.egaSamples?.length) return visible;
  return {...visible,egaSamples:state.egaSamples.map(({snapshot,results,manual,baseline,...sample})=>{
    return sample.issuedDate===null ? sample : {...sample,results,manual,...(baseline&&{baseline})};
  })};
}

function participantState(state,role) {
  return deviceState(state&&scenarioVitals(state),role);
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

  historyRecent(data,logbookChanged=false) {
    if (data) this.relayTelemetry({t:"history-recent",data});
    if (data||logbookChanged) {
      for (const role of ["observer","regia"]) for (const peer of this.ctx.getWebSockets(role)) {
        try { if (mayReceive(peer)) peer.send('{"t":"logbook-changed"}'); } catch {}
      }
    }
  }

  async scheduleAlarm(fallback) {
    let deadline=this.history().alarmAt(fallback);
    for (const peer of this.ctx.getWebSockets()) {
      try {
        const attachment=peer.deserializeAttachment();
        deadline=Math.min(deadline,attachment?.auth?.next??Infinity,guestTenant(attachment)?.next??Infinity);
      } catch {}
    }
    if (this.scheduledAt===undefined) this.scheduledAt=await this.ctx.storage.getAlarm?.()??null;
    if (this.scheduledAt!==null&&this.scheduledAt<=deadline) return;
    await this.ctx.storage.setAlarm(deadline);
    this.scheduledAt=deadline;
  }

  async checkLiveAccess(now) {
    await this.checkGuestTenant(now);
    const due=new Map();
    for (const peer of this.ctx.getWebSockets()) {
      let attachment;
      try { attachment=peer.deserializeAttachment(); } catch { continue; }
      const auth=attachment?.auth;
      if (!auth||auth.next>now) continue;
      const key=auth.tenant+":"+auth.sid;
      if (!due.has(key)) due.set(key,[]);
      due.get(key).push({peer,attachment,auth});
    }
    if (!due.size) return;
    const groups=[...due.values()];
    let verification;
    try {
      verification=await this.env.DB.batch(groups.map(([{auth}])=>this.env.DB.prepare(
        "SELECT s.expires,u.role FROM sessions s JOIN users u ON u.id=s.user_id JOIN tenants t ON t.id=u.tenant_id WHERE s.id=? AND s.tenant_id=? AND t.id=? AND u.active=1 AND t.active=1"
      ).bind(auth.sid,auth.tenant,auth.tenant)));
    } catch { /* brief grace is available only for recently verified, unexpired sessions */ }
    for (const [index,group] of groups.entries()) for (const {peer,attachment,auth} of group) {
      if (!verification&&auth.expires>now&&auth.verifiedAt+LIVE_AUTH_MS+10000>now) {
        const next=Math.min(now+2000,auth.expires,auth.verifiedAt+LIVE_AUTH_MS+10000);
        try { peer.serializeAttachment({...attachment,auth:{...auth,next}}); } catch {}
        continue;
      }
      const access=verification?.[index]?.results?.[0];
      const [role]=this.ctx.getTags(peer);
      if (!access||access.expires<=now||!ROLES.includes(access.role)||(role==="regia"&&!isTrainer(access))) {
        // Revoke protocol access before notifying the peer. The network may
        // defer a close acknowledgement, so release owned resources locally.
        try {
          peer.serializeAttachment({...attachment,auth:null,revoked:true});
          peer.send(JSON.stringify({t:"access-revoked"}));
        } catch {}
        try { peer.close(1008,"access"); } catch {}
        await this.releaseOwnedInputs(socketConnection(attachment));
      } else {
        try { peer.serializeAttachment({...attachment,auth:{...auth,verifiedAt:now,expires:access.expires,next:Math.min(now+LIVE_AUTH_MS,access.expires)}}); } catch {}
      }
    }
  }

  async checkGuestTenant(now) {
    const peers=[...this.ctx.getWebSockets("observer"),...this.ctx.getWebSockets("presentation")].filter(mayReceive);
    if (!peers.some(peer=>(guestTenant(peer.deserializeAttachment())?.next??Infinity)<=now)) return;
    let active,tenant;
    try {
      tenant=await this.ctx.storage.get("scenarioTenant");
      active=tenant&&await this.env.DB.prepare("SELECT active FROM tenants WHERE id=?").bind(tenant).first();
    } catch { /* Guest access requires an active tenant. */ }
    for (const peer of peers) {
      try {
        const attachment=peer.deserializeAttachment();
        const access=guestTenant(attachment);
        if (!access) continue;
        if (!active?.active||access.id!==tenant) revokeGuest(peer);
        else peer.serializeAttachment({...attachment,observerTenant:null,guestTenant:{id:tenant,next:now+LIVE_AUTH_MS}});
      } catch {}
    }
  }

  async internalRequest(request,url) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const now=Date.now();
      const storage=this.ctx.storage;
      if (url.pathname==="/purge-tenant"&&request.method==="POST") {
        const scope=request.headers.get(scenarioTenantHeader);
        const stored=await storage.get("scenarioTenant");
        if (!scope||stored&&scope!==stored) return err("forbidden",403);
        for (const peer of this.ctx.getWebSockets()) {
          try {
            peer.serializeAttachment({...peer.deserializeAttachment(),revoked:true});
            peer.send(JSON.stringify({t:"access-revoked"}));
            peer.close(1008,"tenant deleted");
          } catch {}
        }
        await storage.deleteAlarm();
        await storage.deleteAll();
        this.scheduledAt=null;
        this.audit=null;
        return new Response(null,{status:204});
      }
      if (url.pathname==="/allocation"&&request.method==="POST") {
        const current=await storage.get("allocation");
        const bucket=current?.until>now ? current : {count:0,until:now+15*60*1000};
        if (bucket.count>=30) return err("locked",429);
        await storage.put("allocation",{...bucket,count:bucket.count+1});
        await this.scheduleAlarm(bucket.until);
        return new Response(null,{status:204});
      }
      if (url.pathname==="/published"&&request.method==="GET") {
        const state=await storage.get("state");
        return new Response(null,{status:publishedFor(state?.show,url.searchParams.get("role"))?.id
          ===url.searchParams.get("id") ? 204 : 404});
      }
      const digest=request.headers.get("x-simtact-digest")??"";
      if (!demoCredential.test(digest)) return err("forbidden",403);
      const saved=await storage.get("demoRoom");
      if (url.pathname==="/reserve"&&request.method==="POST") {
        if (saved||this.ctx.getWebSockets().some(peer=>peer.readyState===1)||
            await storage.get("state")||await storage.get("history:index")) return err("occupied",409);
        await storage.put("demoRoom",{digest,createdAt:now});
        await this.scheduleAlarm(now+UNUSED_DEMO_MS);
        return new Response(null,{status:204});
      }
      if (url.pathname==="/library"&&request.method==="GET"&&sameStr(saved?.digest,digest)) {
        return new Response(null,{status:204});
      }
      return err("forbidden",403);
    });
  }

  async fetch(request) {
    const url=new URL(request.url);
    if (url.origin===demoNamespace) return this.internalRequest(request,url);
    const params = url.searchParams;
    const r = params.get("role");
    if (r==="observer") return this.ctx.blockConcurrencyWhile(()=>this.connectObserver(request));
    if (r==="presentation") return this.ctx.blockConcurrencyWhile(()=>this.connectPresentation(request,params.get("run")));
    const role = WS_ROLES.includes(r) ? r : "regia";
    return this.ctx.blockConcurrencyWhile(async () => {
      const storage=this.ctx.storage;
      const scope=request.headers.get(scenarioTenantHeader);
      const demo=request.headers.get(demoAccessHeader)==="1";
      const sid=request.headers.get(liveAuthHeader);
      let demoRoom;
      if (demo) {
        demoRoom=await storage.get("demoRoom");
        if (role==="regia"&&!sameStr(demoRoom?.digest,request.headers.get("x-simtact-digest"))) return err("forbidden",403);
        if ((!demoRoom||demoRoom.createdAt+UNUSED_DEMO_MS<=Date.now())&&!await storage.get("state")) {
          return err("not_found",404);
        }
      } else if (this.env.DB&&!sid) return err("forbidden",403);
      const peers=this.ctx.getWebSockets().filter(peer=>mayReceive(peer)&&!this.ctx.getTags(peer).some(privateGuestRole));
      const instructors=peers.filter(peer=>this.ctx.getTags(peer).includes("regia")).length;
      if (role==="regia" ? instructors>=4 : peers.length-instructors>=20) {
        return err("room_full",429);
      }
      try { await this.history().checkStorage(); }
      catch (error) {
        if (error.status===503) return err(error.message,503);
        throw error;
      }
      if (this.env.DB&&scope&&!demo) {
        const saved=await this.ctx.storage.get("scenarioTenant");
        if (saved&&scope!==saved) return err("forbidden",403);
        const code=url.pathname.slice(4);
        if (!roomCode.test(code)) return err("not_found",404);
        const tracked=await this.env.DB.prepare(`INSERT INTO tenant_rooms (tenant_id,code)
          SELECT id,? FROM tenants WHERE id=? AND active=1
          ON CONFLICT(tenant_id,code) DO UPDATE SET code=excluded.code`).bind(code,scope).run();
        if (!tracked.meta.changes) return err("forbidden",403);
        if (!saved) await storage.put("scenarioTenant",scope);
      }
      const now=Date.now();
      if (demo&&role!=="regia") {
        const saved=await storage.get("demoJoins");
        const window=saved?.until>now?saved:{until:now+60000,total:0,counts:{}};
        const bucket=await sha256hex(demoAddressBucket(request.headers.get("cf-connecting-ip")));
        const count=window.counts[bucket]??0;
        if (count>=64||window.total>=120) return err("locked",429);
        await storage.put("demoJoins",{...window,total:window.total+1,counts:{...window.counts,[bucket]:count+1}});
      }
      const current = await this.loadLive();
      const expires=Number(request.headers.get(liveExpiryHeader));
      const auth=sid&&scope ? {sid,tenant:scope,expires,verifiedAt:now,next:Math.min(expires||Infinity,now+LIVE_AUTH_MS)} : null;
      const attachment=role==="monitor" ? {...this.monitorAttachment(params.get("device")),auth}
        : {connection:crypto.randomUUID(),auth};
      const pair = new WebSocketPair();
      const [client,server] = Object.values(pair);
      this.ctx.acceptWebSocket(server, [role]);
      server.serializeAttachment(attachment);
      server.send(JSON.stringify({t:"init", data:role === "regia" ? instructorState(current.state,true) : participantState(current.state,role),
        ...(role === "monitor" ? {deviceId:attachment.id} : {}),
        ...(role === "regia" ? {serverNow:Date.now(), editAcks:true} : {})}));
      const audit=this.history();
      const joined=connectionEvent(role,"connected",attachment.connection,attachment.id);
      this.historyRecent(await audit.commit(await audit.observation(current.state,joined,now)));
      const roomUntil=current.state ? current.state.rev+ROOM_RETENTION_MS
        : demoRoom ? demoRoom.createdAt+UNUSED_DEMO_MS : now+ROOM_RETENTION_MS;
      if (!current.state) await storage.put("emptyRoomUntil",roomUntil);
      await this.scheduleAlarm(current.clock ? current.clock.at+clockTimeout : roomUntil);
      this.broadcastPeers();
      const headers=demo&&role==="regia" ? {"Sec-WebSocket-Protocol":liveProtocol} : undefined;
      return new Response(null,{status:101,webSocket:client,headers});
    });
  }

  async connectObserver(request) {
    const stored=await this.ctx.storage.get([observerInviteStorage,"scenarioTenant","state","demoRoom","emptyRoomUntil"]);
    const invite=stored.get(observerInviteStorage);
    if (!sameStr(invite?.digest,request.headers.get(observerDigestHeader))) return err("forbidden",403);
    const demo=request.headers.get(demoAccessHeader)==="1";
    const tenant=request.headers.get(scenarioTenantHeader);
    if (!demo&&(!tenant||tenant!==stored.get("scenarioTenant"))) return err("forbidden",403);
    const now=Date.now();
    const state=stored.get("state");
    const demoRoom=stored.get("demoRoom");
    const roomUntil=state ? Number(state.rev)+ROOM_RETENTION_MS
      : demoRoom ? demoRoom.createdAt+UNUSED_DEMO_MS : stored.get("emptyRoomUntil")??0;
    if (roomUntil<=now) return err("forbidden",403);
    if (this.ctx.getWebSockets("observer").filter(mayReceive).length>=4) return err("room_full",429);
    try { await this.history().checkStorage(); }
    catch (error) {
      if (error.status===503) return err(error.message,503);
      throw error;
    }
    const [client,server]=Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server,["observer"]);
    server.serializeAttachment({observerActor:invite.actor,
      guestTenant:demo ? null : {id:tenant,next:now+LIVE_AUTH_MS}});
    server.send(JSON.stringify({t:"init",data:null,serverNow:now}));
    await this.scheduleAlarm(roomUntil);
    return new Response(null,{status:101,webSocket:client,headers:{"Sec-WebSocket-Protocol":liveProtocol}});
  }

  async changeObserverInvite(ws,command) {
    const send=(type,data)=>ws.send(JSON.stringify({t:"observer-invite-"+type,data}));
    if (!observerInviteCommand(command)) return send("rejected",{id:null,reason:"invalid"});
    const {id,type}=command;
    await this.ctx.blockConcurrencyWhile(async () => {
      if (!mayReceive(ws)) return;
      const previous=await this.ctx.storage.get(observerInviteStorage);
      if (previous?.requests?.includes(id)) return send("rejected",{id,reason:"duplicate"});
      const requests=[...(previous?.requests??[]).slice(-15),id];
      const key=type==="create" ? rid(32) : null;
      const invite=key ? {requests,digest:await sha256hex(key),actor:rid()} : {requests};
      await this.ctx.storage.put(observerInviteStorage,invite);
      for (const peer of this.ctx.getWebSockets("observer")) revokeGuest(peer);
      send("ack",{id,...(key&&{key})});
    });
  }

  async connectPresentation(request,generation) {
    if (!historyGeneration.test(generation??"")) return err("forbidden",403);
    const stored=await this.ctx.storage.get([presentationInviteKey(generation),"scenarioTenant"]);
    const invite=stored.get(presentationInviteKey(generation));
    const now=Date.now();
    if (!sameStr(invite?.digest,request.headers.get(presentationDigestHeader))||invite.expiresAt<=now) return err("forbidden",403);
    const demo=request.headers.get(demoAccessHeader)==="1";
    const tenant=request.headers.get(scenarioTenantHeader);
    if (!demo&&(!tenant||tenant!==stored.get("scenarioTenant"))) return err("forbidden",403);
    if (this.ctx.getWebSockets("presentation").filter(mayReceive).length>=4) return err("room_full",429);
    const run=await this.presentationRun(generation,now);
    if (run?.endedAt==null) return err("forbidden",403);
    const [client,server]=Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server,["presentation"]);
    server.serializeAttachment({presentationGeneration:generation,
      guestTenant:demo ? null : {id:tenant,next:now+LIVE_AUTH_MS}});
    server.send(JSON.stringify({t:"presentation",data:presentationView(run)}));
    await this.scheduleAlarm(invite.expiresAt);
    return new Response(null,{status:101,webSocket:client,headers:{"Sec-WebSocket-Protocol":liveProtocol}});
  }

  async presentationRun(generation,now) {
    const {run}=await this.history().request({type:"get",generation},null,null,now);
    return run;
  }

  closePresentations(generation) {
    for (const peer of this.ctx.getWebSockets("presentation")) {
      try {
        if (peer.deserializeAttachment()?.presentationGeneration===generation) revokeGuest(peer);
      } catch {}
    }
  }

  async changePresentationInvite(ws,command) {
    const send=(type,data)=>ws.send(JSON.stringify({t:"presentation-invite-"+type,data}));
    if (!presentationInviteCommand(command)) return send("rejected",{id:null,reason:"invalid"});
    const {id,type,generation}=command;
    await this.ctx.blockConcurrencyWhile(async () => {
      if (!mayReceive(ws)) return;
      const now=Date.now();
      const run=await this.presentationRun(generation,now);
      if (run?.endedAt==null) return send("rejected",{id,generation,reason:run ? "active" : "not-found"});
      const storageKey=presentationInviteKey(generation);
      const previous=await this.ctx.storage.get(storageKey);
      if (type==="status") {
        return send("ack",{id,type,generation,active:!!previous?.digest&&previous.expiresAt>now});
      }
      if (previous?.requests?.includes(id)) return send("rejected",{id,generation,reason:"duplicate"});
      const requests=[...(previous?.requests??[]).slice(-15),id];
      const expiresAt=run.endedAt+globalThis.SimtactEvents.limits.maxAgeMs;
      const key=type==="create" ? rid(32) : null;
      await this.ctx.storage.put(storageKey,{requests,expiresAt,...(key&&{digest:await sha256hex(key)})});
      this.closePresentations(generation);
      this.relayTelemetry({t:"presentation-invite-changed",data:{generation,active:!!key}});
      send("ack",{id,type,generation,active:!!key,...(key&&{key})});
    });
  }

  async retirePresentationInvites(now) {
    const stale=await this.ctx.storage.list({prefix:presentationInvitePrefix});
    for (const [key,invite] of stale) {
      if (invite.expiresAt>now) continue;
      await this.ctx.storage.delete(key);
      this.closePresentations(key.slice(presentationInvitePrefix.length));
    }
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
    const url="https://library/api/casi/"+id;
    const reservation=await this.ctx.storage.get("demoRoom");
    if (reservation) {
      const result=await libraryStub(this.env,demoLibraryKey(reservation.digest)).fetch(url);
      if (result.ok) return result.json();
    }
    const result=await libraryStub(this.env,"library").fetch(url);
    return result.ok ? result.json() : null;
  }

  async loadProgrammedBloodGas(state) {
    if (!this.env.DB||!state?.caseId) return null;
    const tenant=await this.ctx.storage.get("scenarioTenant");
    if (!tenant||tenant==="demo") return null;
    const definition=state.scenarioPlan?.definition??await this.loadScenarioCase(state.caseId);
    const attachments=Array.isArray(definition?.media)?definition.media:[];
    const phases=Array.isArray(definition?.fasi)?definition.fasi:[];
    const media=[...new Set(attachments.filter(id=>typeof id==="string"&&/^m[0-9a-f]{24}$/.test(id)))].slice(0,40);
    const phase=phases[state.phaseIdx];
    const assigned=new Set(phases.map(item=>item?.mostra));
    const ids=media.filter(id=>id===phase?.mostra||!assigned.has(id));
    if (!ids.length) return null;
    const {results}=await this.env.DB.prepare(`SELECT id,data FROM media WHERE tenant_id=? AND kind='lab'
      AND id IN (${ids.map(()=>"?").join(",")})`).bind(tenant,...ids).all();
    const candidates=results.flatMap(row=>{
      try {
        const values=programmedBloodGas(JSON.parse(row.data));
        return values?[[row.id,values]]:[];
      } catch { return []; }
    });
    const selected=candidates.find(([id])=>id===phase?.mostra);
    return selected?.[1]??(candidates.length===1?candidates[0][1]:null);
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
    for (const peer of this.ctx.getWebSockets("regia")) {
      try { if (mayReceive(peer)) peer.send(out); } catch {}
    }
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
    await this.scheduleAlarm(next.clock ? next.clock.at+clockTimeout : now+ROOM_RETENTION_MS);
    const withDefinition=previous?.scenario?.generation!==state.scenario?.generation;
    const packet = {t:"state",data:instructorState(state,withDefinition)};
    const out = JSON.stringify(packet);
    const publicOutputs = new Map();
    this.sentScreenState??=new WeakMap();
    for (const peer of this.ctx.getWebSockets()) {
      try {
        if (!mayReceive(peer)) continue;
        const [role] = this.ctx.getTags(peer);
        if (privateGuestRole(role)) continue;
        if (peer === editor) peer.send(JSON.stringify({...packet,ack:editId}));
        else if (role === "regia") peer.send(out);
        else {
          if (!publicOutputs.has(role)) {
            const data=participantState(state,role);
            publicOutputs.set(role,{frame:JSON.stringify({t:"state",data}),
              signature:role==="screen"?JSON.stringify(data.show):null});
          }
          const {signature,frame}=publicOutputs.get(role);
          if (role==="screen"&&cause.type==="hemo-tick"&&signature===this.sentScreenState.get(peer)) continue;
          peer.send(frame);
          if (role==="screen") this.sentScreenState.set(peer,signature);
        }
      } catch {}
    }
    this.historyRecent(recent);
    return state;
  }

  async receiveVentilator(ws,vent,explicit) {
    const source=socketConnection(ws.deserializeAttachment());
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
          if (!state) await this.scheduleAlarm(Date.now()+ROOM_RETENTION_MS);
        }
      }
      return integrated ? "authoritative" : "legacy";
    });
  }

  async webSocketMessage(ws, message) {
    if (typeof message!=="string"||message.length>MAX_STATE||telemetryEncoder.encode(message).byteLength>MAX_STATE) return;
    if (!mayReceive(ws)) return;
    const [role]=this.ctx.getTags(ws);
    if (role==="presentation") return;
    let m;
    try { m = JSON.parse(message); } catch { return; }
    if (!m||typeof m!=="object") return;
    const now=Date.now();
    const attachment=ws.deserializeAttachment();
    if (Math.min(attachment?.auth?.next??Infinity,guestTenant(attachment)?.next??Infinity)<=now) {
      await this.ctx.blockConcurrencyWhile(()=>this.checkLiveAccess(now));
      if (!mayReceive(ws)) return;
    }
    const instructor=role==="regia";
    const capacity=instructor ? 48 : 20;
    const replenishment=instructor ? 0.012 : 0.008;
    this.limits??=new WeakMap();
    const previous=this.limits.get(ws);
    const credit=previous ? Math.min(capacity,previous.credit+Math.max(0,now-previous.at)*replenishment) : capacity;
    if (credit<1) return;
    this.limits.set(ws,{at:now,credit:credit-1});
    if (m.t==="ping") {
      if (typeof m.data==="string"&&/^[A-Za-z0-9_-]{1,48}$/.test(m.data)) ws.send(JSON.stringify({t:"pong",data:m.data}));
      return;
    }
    if (m.t === "history") {
      const logbook=isLogbookRequest(m.data);
      const limit=instructor&&m.data?.type==="objectives" ? MAX_STATE : MAX_HISTORY_COMMAND;
      if (!(instructor||role==="observer"&&logbook) || message.length>limit ||
        telemetryEncoder.encode(message).byteLength>limit) return;
      await this.ctx.blockConcurrencyWhile(async () => {
        if (!mayReceive(ws)) return;
        const stored=await this.ctx.storage.get(["state","clock"]);
        const actor=logbook ? {role,id:instructor ? "regia" : attachment.observerActor} : undefined;
        const {type,reason,recent,logbookChanged,...data}=
          await this.history().request(m.data,stored.get("state"),stored.get("clock"),Date.now(),actor);
        if (!reason&&m.data?.type==="delete"&&data.generation&&!await this.presentationRun(data.generation,Date.now())) {
          await this.ctx.storage.delete(presentationInviteKey(data.generation));
          this.closePresentations(data.generation);
          this.relayTelemetry({t:"presentation-invite-changed",data:{generation:data.generation,active:false}});
        }
        ws.send(JSON.stringify({t:reason?"history-rejected":"history-"+type,data:reason?{...data,reason}:data}));
        this.historyRecent(recent,logbookChanged);
      });
      return;
    }
    if (role==="observer") return;
    if (m.t==="observer-invite") {
      if (instructor) await this.changeObserverInvite(ws,m.data);
      return;
    }
    if (m.t==="presentation-invite") {
      if (instructor) await this.changePresentationInvite(ws,m.data);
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
        if (role!=="monitor") return;
        m.data=monitorNotice(m.data,now);
        if (!m.data) return;
        const event=observedDeviceEvent(role,m.data,ws.deserializeAttachment()?.id);
        if (event) await this.ctx.blockConcurrencyWhile(async () => {
          const state=await this.ctx.storage.get("state");
          const audit=this.history();
          this.historyRecent(await audit.commit(await audit.observation(state,event,Date.now())));
        });
      }
      const out = JSON.stringify({ t: "evt", data: m.data });
      for (const peer of this.ctx.getWebSockets("regia")) {
        try { if (mayReceive(peer)) peer.send(out); } catch {}
      }
      return;
    }
    if (!["seed","state","edit","hemo-start","hemo-pause","hemo-edit","hemo-tick","resus","therapy","metabolism","airway","ega","disease","scenario"].includes(m.t) ||
        !this.ctx.getTags(ws).includes("regia")) return;
    if (m.t !== "hemo-tick" && (!m.data || typeof m.data !== "object" || Array.isArray(m.data))) return;
    if (["therapy","metabolism","airway","ega","disease","scenario"].includes(m.t) && message.length > MAX_DOMAIN_COMMAND) return;
    if (["seed","state","edit"].includes(m.t)) m.data=liveEdit(m.data);
    const mutate=async () => {
      const live = await this.loadLive();
      const {state,clock} = live;
      const owner=socketConnection(ws.deserializeAttachment());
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
        const now=Date.now();
        let context;
        if (m.t==="ega"&&type==="sample"&&state&&validBloodGasRequest(m.data)&&
          !state.egaSamples?.some(sample=>sample.id===id)&&!physiologicalBloodGasAvailable(state)) {
          const index=await this.history().loadIndex();
          const run=index.runs.find(entry=>entry.generation===index.active);
          const programmed=await this.loadProgrammedBloodGas(state).catch(()=>null);
          const generation=run?.generation??state.scenario?.generation??`${this.ctx.id}:${state.caseId||'free'}`;
          context={generation,startedAt:run?.startedAt,programmed};
        }
        const result = m.t === "ega" ? issueBloodGas(state,clock,m.data,now,context)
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
      } else if (m.t === "hemo-pause") {
        if (!state || !owner || clock?.owner!==owner || m.data.run!==clock.run || managedScenario(state)) {
          ws.send(JSON.stringify({t:"hemo-rejected",data:"unavailable"}));
          return;
        }
        next={state:pausePhysiology(state),clock:null};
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
    };
    await this.ctx.blockConcurrencyWhile(async () => {
      try { await mutate(); }
      catch (error) {
        if (error.code!=="history-capacity") throw error;
        ws.send(JSON.stringify(m.t==="scenario"
          ? {t:"scenario-rejected",data:{id:m.data.id,reason:"history-capacity"}}
          : {t:"history-capacity"}));
      }
    });
  }

  async endConnection(ws) {
    // The runtime can remove socket tags while a close or error handler awaits storage.
    // Capture the server-issued identity before waiting or acknowledging the close.
    let source,role;
    try { source = ws.deserializeAttachment(); } catch {}
    try { [role]=this.ctx.getTags(ws); } catch {}
    if (source?.revoked||source?.observerActor||source?.presentationGeneration||privateGuestRole(role)) return;
    if (telemetry.isDeviceId(source?.id)) {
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
    source=socketConnection(source);
    if (!source) return;
    await this.ctx.blockConcurrencyWhile(async () => {
      const state=await this.releaseOwnedInputs(source);
      if (role) {
        const audit=this.history();
        this.historyRecent(await audit.commit(await audit.observation(state,
          connectionEvent(role,"disconnected",source),Date.now())));
      }
      this.broadcastPeers(ws);
    });
  }

  async releaseOwnedInputs(source) {
    let {state,clock,ventInput}=await this.loadLive();
    if (ventInput?.source===source) {
      if (hasCardiopulmonaryState(state)) {
        const patient=setIntegratedVentilator(state,{...ventInput.vent,on:false,o2:0});
        const event=ventilatorEvent(ventInput.vent,patient.vent,"disconnect");
        state=await this.saveLive(state,{state:patient,clock,ventInput:null},null,null,{type:"ventilator",event});
      } else await this.ctx.storage.put({ventInput:null});
    }
    if (clock&&clock.owner===source) {
      state=await this.saveLive(state,{state:pausePhysiology(state),clock:null},null,null,{type:"disconnect"});
    }
    return state;
  }

  async webSocketClose(ws, code) {
    const cleanup = this.endConnection(ws);
    try { ws.close(code, "bye"); } catch {}
    await cleanup;
  }
  async webSocketError(ws) { await this.endConnection(ws); }

  broadcastPeers(leaving) {
    const active=peer=>peer!==leaving&&mayReceive(peer);
    const all=this.ctx.getWebSockets().filter(peer=>active(peer)&&!this.ctx.getTags(peer).some(privateGuestRole));
    const n=tag=>this.ctx.getWebSockets(tag).filter(active).length;
    const out = JSON.stringify({ t: "peers", monitors: n("monitor"), vents: n("vent"), screens: n("screen") });
    for (const w of all) { try { w.send(out); } catch {} }
  }

  async alarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      this.scheduledAt=null;
      const audit=this.history();
      const now=Date.now();
      try { await audit.checkStorage(); }
      catch (error) {
        if (error.status===503) {
          console.error("SIMTACT unsupported history storage");
          return;
        }
        throw error;
      }
      await audit.expire(now);
      await this.retirePresentationInvites(now);
      await this.checkLiveAccess(now);
      const {state,clock}=await this.loadLive();
      const stored=await this.ctx.storage.get(["demoRoom","emptyRoomUntil","allocation"]);
      const reservedAt=stored.get("demoRoom")?.createdAt;
      const expires=state ? Number(state.rev)+ROOM_RETENTION_MS : Math.max(stored.get("emptyRoomUntil")??0,
        reservedAt===undefined ? 0 : reservedAt+UNUSED_DEMO_MS,stored.get("allocation")?.until??0);
      if (expires>now) await this.scheduleAlarm(clock ? clock.at+clockTimeout : expires);
      else {
        // Expiration releases the code and its previously attached devices.
        for (const peer of this.ctx.getWebSockets()) {
          try { peer.close(1008,"expired"); } catch {}
        }
        await this.ctx.storage.deleteAll();
        this.audit=null;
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
    const isPrivate=request.headers.get("x-simtact-private-library")==="1";
    const pin=isPrivate ? null : this.env.EDIT_PIN;
    if (pin && request.headers.get("x-pin") !== pin) return json({ error: "pin" }, 401);
    if (request.method === "PUT") {
      let doc;
      try { doc=await body(request,MAX_LEGACY_CASE); }
      catch (error) { return err(error.message,error.status??400); }
      if (!validCaseDisease(doc)) return json({error:"bad_disease_scenario"},400);
      doc.id = id;
      return this.ctx.blockConcurrencyWhile(async () => {
        if (isPrivate&&!await this.ctx.storage.get("case:"+id)&&
            (await this.ctx.storage.list({prefix:"case:",limit:32})).size>=32) return err("quota",413);
        await this.ctx.storage.put("case:"+id,doc);
        if (isPrivate) await this.ctx.storage.setAlarm(Date.now()+ROOM_RETENTION_MS);
        return json({ok:true});
      });
    }
    if (request.method === "DELETE") {
      await this.ctx.storage.delete("case:" + id);
      return json({ ok: true });
    }
    return json({ error: "method" }, 405);
  }

  async alarm() { await this.ctx.storage.deleteAll(); }
}
