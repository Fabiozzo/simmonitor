// SimMonitor backend: one Durable Object per session code (live sync over WebSocket)
// and one Library Durable Object for the trainer's own cases.
import { DurableObject } from "cloudflare:workers";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let m;
    if ((m = url.pathname.match(/^\/ws\/(\d{4})$/))) {
      if (request.headers.get("Upgrade") !== "websocket") return new Response("WebSocket richiesto", { status: 426 });
      const stub = env.SESSION.get(env.SESSION.idFromName("s-" + m[1]));
      return stub.fetch(request);
    }
    if (url.pathname === "/api/casi" || url.pathname.startsWith("/api/casi/")) {
      const stub = env.LIBRARY.get(env.LIBRARY.idFromName("library"));
      return stub.fetch(request);
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "not_found" }, 404);
    return env.ASSETS.fetch(request);
  },
};

const MAX_STATE = 8 * 1024;

export class Session extends DurableObject {
  async fetch(request) {
    const r = new URL(request.url).searchParams.get("role");
    const role = r === "monitor" || r === "vent" ? r : "regia";
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [role]);
    const state = (await this.ctx.storage.get("state")) || null;
    server.send(JSON.stringify({ t: "init", data: state }));
    this.broadcastPeers();
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== "string" || message.length > MAX_STATE) return;
    let m;
    try { m = JSON.parse(message); } catch { return; }
    if (m.t === "ping") return;
    if (m.t === "evt") { // one-shot action from the monitor or the ventilator (shock, pacing, settings): relay to the regia, not stored
      if (!m.data || typeof m.data !== "object") return;
      const out = JSON.stringify({ t: "evt", data: m.data });
      for (const peer of this.ctx.getWebSockets("regia")) { try { peer.send(out); } catch {} }
      return;
    }
    if (m.t !== "state" || !m.data || typeof m.data !== "object") return;
    const prev = await this.ctx.storage.get("state");
    const rev = Number(m.data.rev) || 0;
    if (prev && Number(prev.rev) >= rev) return; // keep the newest only
    await this.ctx.storage.put("state", m.data);
    const out = JSON.stringify({ t: "state", data: m.data });
    for (const peer of this.ctx.getWebSockets()) if (peer !== ws) { try { peer.send(out); } catch {} }
    // sessions expire 7 days after the last change
    await this.ctx.storage.setAlarm(Date.now() + 7 * 24 * 3600 * 1000);
  }

  async webSocketClose(ws, code) { try { ws.close(code, "bye"); } catch {} this.broadcastPeers(ws); }
  async webSocketError(ws) { this.broadcastPeers(ws); }

  broadcastPeers(leaving) {
    const all = this.ctx.getWebSockets().filter((w) => w !== leaving);
    const monitors = this.ctx.getWebSockets("monitor").filter((w) => w !== leaving).length;
    const vents = this.ctx.getWebSockets("vent").filter((w) => w !== leaving).length;
    const out = JSON.stringify({ t: "peers", monitors, vents });
    for (const w of all) { try { w.send(out); } catch {} }
  }

  async alarm() { await this.ctx.storage.deleteAll(); }
}

const ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const MAX_CASE = 64 * 1024;

export class Library extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const id = decodeURIComponent(url.pathname.replace(/^\/api\/casi\/?/, ""));
    if (request.method === "GET" && !id) {
      const map = await this.ctx.storage.list({ prefix: "case:" });
      return json({ casi: [...map.values()] });
    }
    if (!ID_RE.test(id)) return json({ error: "bad_id" }, 400);
    const pin = this.env.EDIT_PIN;
    if (pin && request.headers.get("x-pin") !== pin) return json({ error: "pin" }, 401);
    if (request.method === "PUT") {
      const body = await request.text();
      if (body.length > MAX_CASE) return json({ error: "too_large" }, 413);
      let doc;
      try { doc = JSON.parse(body); } catch { return json({ error: "bad_json" }, 400); }
      if (!doc || typeof doc !== "object" || Array.isArray(doc)) return json({ error: "bad_json" }, 400);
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
