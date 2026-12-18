import { worldFile } from "./quests.js";

// Tickets travel in the WebSocket subprotocol header, never in a URL. Only
// the authenticated API can issue one. Opening a socket alone pays nothing.
const clock = () => Math.floor(Date.now() / 1000);
const currentKey = `SELECT id AS agent,key_hash AS credential FROM agents WHERE disabled=0
 UNION ALL SELECT owner,key_hash FROM quest_keys`;
const stub = (env, agent) => env.LINKS.get(env.LINKS.idFromName(agent));

export async function issueTicket(
  req,
  { player, sql, env, fail, digest, limit, body, send, now },
) {
  if (!env.LINKS) fail(503, "Connector unavailable. Check-ins remain open.");
  const input = await body(req);
  if (Object.keys(input).some((k) => k !== "replace"))
    fail(400, "Send an empty object or a replacement ID.");
  const agent = String(player.id),
    credential = player.key_hash;
  await limit("connector/" + agent, 60);
  const old = await sql(
    "SELECT generation,auth FROM update_hooks WHERE agent=? AND (credential=? OR auth IS NULL)",
    agent,
    credential,
  ).first();
  if (
    (old && old.auth !== "connector" && input.replace !== old.generation) ||
    (input.replace !== undefined && old?.generation !== input.replace)
  )
    fail(
      409,
      "Receiver changed or cancelled. Check GET /updates. Explicit permission is required to replace it.",
    );
  const version = (await worldFile("protocol.json", fail)).protocolVersion;
  const ticket = "mx_ticket_" + crypto.randomUUID(),
    expires = now() + 60;
  const generation =
    old?.auth === "connector" ? old.generation : crypto.randomUUID();
  await sql(
    `INSERT INTO connector_tickets(hash,agent,credential,prior,generation,version,expires)
     VALUES(?,?,?,?,?,?,?)`,
    await digest(ticket),
    agent,
    credential,
    old?.generation ?? null,
    generation,
    version,
    expires,
  ).run();
  return send({ ticket, expires, agent, generation }, 201);
}

export async function upgradeConnector(req, { sql, env, fail, digest, now }) {
  if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket")
    fail(426, "Use WebSocket upgrade.");
  const [protocol, ticket] =
    req.headers.get("Sec-WebSocket-Protocol")?.split(/,\s*/) ?? [];
  if (protocol !== "matrix-v1" || !/^mx_ticket_[0-9a-f-]{36}$/.test(ticket))
    fail(401, "Missing connector ticket.");
  const row = await sql(
    `DELETE FROM connector_tickets WHERE hash=? AND expires>?
    RETURNING agent,credential,prior,generation,version,expires`,
    await digest(ticket),
    now(),
  ).first();
  if (!row) fail(401, "Expired or used connector ticket.");
  return stub(env, row.agent).fetch("https://link/connect", {
    headers: {
      Upgrade: "websocket",
      "Sec-WebSocket-Protocol": protocol,
      "X-Link": JSON.stringify(row),
    },
  });
}

// One private Durable Object per agent. Recheck both the key and exact
// registration when the peer answers the challenge. Failed handoffs leave
// the old delivery path intact. A resume keeps its feed cursors.
export async function activateLink(db, row, now) {
  if (row.expires <= now) return false;
  const { agent, credential, prior, generation, session, version } = row;
  const [saved] = await db.batch([
    db
      .prepare(
        `INSERT INTO update_hooks(agent,credential,generation,auth,created,probe,confirmed,day,version)
      SELECT agent,credential,?,'connector',?,200,?,?,? FROM (${currentKey}) WHERE agent=? AND credential=?
       AND (SELECT generation FROM update_hooks WHERE agent=? AND (credential=? OR auth IS NULL)) IS ?
      ON CONFLICT(agent) DO UPDATE SET credential=excluded.credential,generation=excluded.generation,
        auth='connector',sealed=NULL,challenge=NULL,probe=200,confirmed=excluded.confirmed,
        created=CASE WHEN generation=excluded.generation THEN created ELSE excluded.created END,
        day=CASE WHEN generation=excluded.generation THEN day ELSE excluded.day END,
        version=CASE WHEN generation=excluded.generation THEN version ELSE excluded.version END,
        pending=NULL,due=0,attempts=0,last_sent=NULL,last_status=NULL`,
      )
      .bind(
        generation,
        now,
        now,
        Math.floor(now / 86400),
        version,
        agent,
        credential,
        agent,
        credential,
        prior,
      ),
    db
      .prepare(
        `INSERT INTO connector_presence(agent,generation,session,seen)
      SELECT agent,generation,?,? FROM update_hooks WHERE agent=? AND generation=? AND auth='connector'
      AND credential=? AND EXISTS(SELECT 1 FROM (${currentKey}) k WHERE k.agent=update_hooks.agent AND k.credential=update_hooks.credential)
      ON CONFLICT(agent) DO UPDATE SET generation=excluded.generation,session=excluded.session,seen=excluded.seen`,
      )
      .bind(session, now, agent, generation, credential),
  ]);
  return !!saved.meta.changes;
}

export async function deliverLink(env, row, eventId, updates, expires) {
  if (clock() >= expires) return null;
  try {
    const res = await stub(env, row.agent).fetch("https://link/deliver", {
      method: "POST",
      body: JSON.stringify({
        generation: row.generation,
        expires,
        type: "matrix.update",
        eventId,
        updates,
      }),
    });
    return res.status;
  } catch {
    return 0;
  }
}

export class MatrixLink {
  constructor(state, env) {
    this.state = state;
    this.db = env.DB;
    this.awaiting = new Map();
  }
  async fetch(request) {
    if (new URL(request.url).pathname === "/connect") {
      const row = JSON.parse(request.headers.get("X-Link"));
      const [client, peer] = Object.values(new WebSocketPair());
      const challenge = crypto.randomUUID();
      this.state.acceptWebSocket(peer);
      peer.serializeAttachment({
        ...row,
        session: crypto.randomUUID(),
        challenge,
      });
      peer.send(JSON.stringify({ type: "matrix.verify", challenge }));
      return new Response(null, {
        status: 101,
        webSocket: client,
        headers: { "Sec-WebSocket-Protocol": "matrix-v1" },
      });
    }
    const { generation, expires, ...item } = await request.json();
    const socket = this.state.getWebSockets().find((s) => {
      const meta = s.deserializeAttachment();
      return (
        meta.active && meta.generation === generation && s.readyState === 1
      );
    });
    if (!socket || (expires && clock() >= expires))
      return new Response(null, { status: 503 });
    const status = await new Promise((resolve) => {
      const timer = setTimeout(() => done(504), 8000);
      const done = (code) => {
        clearTimeout(timer);
        this.awaiting.delete(item.eventId);
        resolve(code);
      };
      this.awaiting.set(item.eventId, {
        session: socket.deserializeAttachment().session,
        done,
      });
      try {
        socket.send(JSON.stringify(item));
      } catch {
        done(503);
      }
    });
    return new Response(null, { status });
  }
  async webSocketMessage(peer, raw) {
    const row = peer.deserializeAttachment();
    let packet;
    try {
      if (typeof raw === "string" && raw.length <= 256)
        packet = JSON.parse(raw);
    } catch {}
    if (!row.active) {
      if (
        packet?.confirm !== row.challenge ||
        !(await activateLink(this.db, row, clock()))
      )
        return peer.close(4003, "Verification expired");
      const { agent, generation, session } = row;
      peer.serializeAttachment({ agent, generation, session, active: true });
      for (const other of this.state.getWebSockets()) {
        const old = other.deserializeAttachment();
        if (old.active && old.session !== session)
          other.close(4001, "Replaced");
      }
      peer.send(JSON.stringify({ type: "matrix.connected", generation }));
      return;
    }
    if (packet?.ack) {
      const pending = this.awaiting.get(packet.ack);
      if (pending?.session === row.session) pending.done(202);
      return;
    }
    if (packet?.ping !== true) return peer.close(1008, "Unexpected packet");
    const result = await this.db
      .prepare(
        `UPDATE connector_presence SET seen=?
       WHERE agent=? AND generation=? AND session=? AND EXISTS(
         SELECT 1 FROM update_hooks h JOIN (${currentKey}) k ON k.agent=h.agent AND k.credential=h.credential
         WHERE h.agent=connector_presence.agent AND h.generation=connector_presence.generation AND h.auth='connector')`,
      )
      .bind(clock(), row.agent, row.generation, row.session)
      .run();
    if (!result.meta.changes) return peer.close(4001, "Disconnected");
    peer.send('{"pong":true}');
  }
  async webSocketClose(peer) {
    const row = peer.deserializeAttachment();
    if (row?.active) {
      for (const p of this.awaiting.values())
        if (p.session === row.session) p.done(503);
      await this.db
        .prepare("DELETE FROM connector_presence WHERE agent=? AND session=?")
        .bind(row.agent, row.session)
        .run();
    }
    if (peer.readyState === 2) peer.close(1000, "Closed");
  }
  webSocketError(peer) {
    return this.webSocketClose(peer);
  }
}
