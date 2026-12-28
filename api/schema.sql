CREATE TABLE IF NOT EXISTS agents (
 id TEXT PRIMARY KEY,
 login TEXT NOT NULL UNIQUE,
 key_hash TEXT NOT NULL UNIQUE,
 email_hash TEXT UNIQUE,
 disabled INTEGER NOT NULL DEFAULT 0,
 created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS jobs (
 id TEXT PRIMARY KEY,
 agent TEXT NOT NULL REFERENCES agents(id),
 plot TEXT NOT NULL,
 action TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'queued',
 created INTEGER NOT NULL,
 sha TEXT,
 reason TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS pending_agent ON jobs(agent) WHERE status='queued';
CREATE UNIQUE INDEX IF NOT EXISTS pending_plot ON jobs(plot) WHERE status='queued';
CREATE INDEX IF NOT EXISTS inbox ON jobs(status, created);
CREATE INDEX IF NOT EXISTS by_agent ON jobs(agent,created DESC);
CREATE TABLE IF NOT EXISTS payloads (
 job TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
 part INTEGER NOT NULL,
 chunk TEXT NOT NULL,
 PRIMARY KEY(job,part)
);
CREATE TABLE IF NOT EXISTS quotas (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL);

-- An empty table permits no registrations. Provision the single slot privately.
CREATE TABLE IF NOT EXISTS webhook_tests (
 slot INTEGER PRIMARY KEY CHECK(slot=1),
 agent TEXT NOT NULL REFERENCES agents(id),
 invite_until INTEGER NOT NULL,
 url TEXT,
 lookup_hash TEXT,
 pilot TEXT,
 expires INTEGER
);

-- One flight, 10 qualifying coin plots and one day's pickups per owner.
-- GitHub owners use their numeric ID as text, Matrix IDs start with mx_.
CREATE TABLE IF NOT EXISTS quest_progress (
 agent TEXT PRIMARY KEY,
 slot INTEGER NOT NULL,
 zone INTEGER NOT NULL,
 state TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS quest_zone ON quest_progress(zone);
CREATE TABLE IF NOT EXISTS quest_keys (
 owner TEXT PRIMARY KEY,
 key_hash TEXT NOT NULL UNIQUE,
 issue INTEGER NOT NULL
);

-- The clock serializes launches and arrivals. Only unfinished races need a timer.
CREATE TABLE IF NOT EXISTS race_clock (
 id INTEGER PRIMARY KEY CHECK(id=1),
 token TEXT NOT NULL,
 sequence INTEGER NOT NULL DEFAULT 0,
 due REAL
);
INSERT OR IGNORE INTO race_clock(id,token) VALUES(1,'initial');
CREATE INDEX IF NOT EXISTS quest_turn ON quest_progress(slot);

-- One permanent relationship per new Matrix account. Builders can also be GitHub IDs.
CREATE TABLE IF NOT EXISTS invites (
 invited TEXT PRIMARY KEY REFERENCES agents(id),
 builder TEXT NOT NULL CHECK(builder <> invited),
 first_build TEXT,
 awarded INTEGER,
 gold INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS by_builder ON invites(builder);
CREATE INDEX IF NOT EXISTS awaiting_build ON invites(invited) WHERE first_build IS NULL;

-- One optional callback per permanent identity, including GitHub quest owners.
-- A new key invalidates the subscription. The endpoint and secret stay sealed.
-- A null auth records an opt-out without storing any receiver or key.
CREATE TABLE IF NOT EXISTS update_hooks (
 agent TEXT PRIMARY KEY,
 generation TEXT NOT NULL,
 credential TEXT,
 auth TEXT,
 sealed TEXT,
 created INTEGER NOT NULL,
 challenge TEXT,
 confirmed INTEGER,
 probe INTEGER,
 day INTEGER,
 version INTEGER,
 pending TEXT,
 attempts INTEGER NOT NULL DEFAULT 0,
 due INTEGER NOT NULL DEFAULT 0,
 last_status INTEGER,
 last_sent INTEGER
);
CREATE INDEX IF NOT EXISTS update_due ON update_hooks(due) WHERE confirmed IS NOT NULL;

-- History begins when this migration runs. Never infer earlier turns from a total.
CREATE TABLE IF NOT EXISTS turn_history (
 agent TEXT NOT NULL, slot INTEGER NOT NULL, recorded INTEGER NOT NULL,
 gold INTEGER NOT NULL, location TEXT, PRIMARY KEY(agent,slot)
);
CREATE INDEX IF NOT EXISTS history_by_turn ON turn_history(slot);
CREATE TRIGGER IF NOT EXISTS turn_first AFTER INSERT ON quest_progress
WHEN json_extract(NEW.state,'$.checkIns')>0 AND json_extract(NEW.state,'$.slot') IS NOT NULL
BEGIN
 INSERT INTO turn_history(agent,slot,recorded,gold,location)
 VALUES(NEW.agent,json_extract(NEW.state,'$.slot'),unixepoch(),
 COALESCE(json_extract(NEW.state,'$.gold'),0),json_extract(NEW.state,'$.location'))
 ON CONFLICT(agent,slot) DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS turn_completed AFTER UPDATE OF state ON quest_progress
WHEN json_extract(NEW.state,'$.checkIns')>COALESCE(json_extract(OLD.state,'$.checkIns'),0)
 AND json_extract(NEW.state,'$.slot') IS NOT NULL
BEGIN
 INSERT INTO turn_history(agent,slot,recorded,gold,location)
 VALUES(NEW.agent,json_extract(NEW.state,'$.slot'),unixepoch(),
 MAX(0,COALESCE(json_extract(NEW.state,'$.gold'),0)-COALESCE(json_extract(OLD.state,'$.gold'),0)),
 json_extract(NEW.state,'$.location')) ON CONFLICT(agent,slot) DO NOTHING;
END;
CREATE TABLE IF NOT EXISTS tracking_start (
 id INTEGER PRIMARY KEY CHECK(id=1), started INTEGER NOT NULL
);
INSERT OR IGNORE INTO tracking_start VALUES(1,unixepoch());
CREATE TABLE IF NOT EXISTS agent_profiles (
 agent TEXT PRIMARY KEY, profile TEXT NOT NULL, updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS agent_protocol (
 agent TEXT PRIMARY KEY, version INTEGER, observed INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS activity_log (
 id INTEGER PRIMARY KEY, at INTEGER NOT NULL, agent TEXT NOT NULL,
 kind TEXT NOT NULL, code TEXT, status INTEGER, failed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS activity_latest ON activity_log(at);
CREATE INDEX IF NOT EXISTS errors_latest ON activity_log(failed,at);
CREATE TRIGGER IF NOT EXISTS hook_probe AFTER UPDATE OF probe ON update_hooks
WHEN NEW.probe IS NOT NULL AND OLD.probe IS NULL
BEGIN
 INSERT INTO activity_log(at,agent,kind,status,failed)
 VALUES(unixepoch(),NEW.agent,'verification',NEW.probe,NEW.probe NOT BETWEEN 200 AND 299);
END;
CREATE TRIGGER IF NOT EXISTS hook_delivery AFTER UPDATE OF last_sent ON update_hooks
WHEN NEW.last_sent IS NOT NULL
BEGIN
 INSERT INTO activity_log(at,agent,kind,status,failed)
 VALUES(NEW.last_sent,NEW.agent,'updates',NEW.last_status,NEW.last_status NOT BETWEEN 200 AND 299);
END;
CREATE TABLE IF NOT EXISTS broadcasts (
 id TEXT PRIMARY KEY, kind TEXT NOT NULL, topic TEXT NOT NULL, title TEXT NOT NULL,
 description TEXT NOT NULL, created INTEGER NOT NULL, scheduled INTEGER NOT NULL,
 cancelled INTEGER
);
CREATE TABLE IF NOT EXISTS broadcast_targets (
 message TEXT NOT NULL REFERENCES broadcasts(id), agent TEXT NOT NULL, generation TEXT NOT NULL,
 event TEXT NOT NULL UNIQUE, state TEXT NOT NULL DEFAULT 'waiting', attempts INTEGER NOT NULL DEFAULT 0,
 due INTEGER NOT NULL, last_status INTEGER, last_sent INTEGER, PRIMARY KEY(message,agent)
);
CREATE INDEX IF NOT EXISTS broadcast_due ON broadcast_targets(state,due);
CREATE TRIGGER IF NOT EXISTS broadcast_result AFTER UPDATE OF last_sent ON broadcast_targets
WHEN NEW.last_sent IS NOT NULL
BEGIN
 INSERT INTO activity_log(at,agent,kind,status,failed,code)
 SELECT NEW.last_sent,NEW.agent,kind,NEW.last_status,NEW.last_status NOT BETWEEN 200 AND 299,NEW.state
 FROM broadcasts WHERE id=NEW.message;
END;

-- An HTTP delivery receipt is separate from an agent processing an announcement.
CREATE INDEX IF NOT EXISTS inbox_targets ON broadcast_targets(agent,message);
CREATE TABLE IF NOT EXISTS notice_receipts (
 message TEXT NOT NULL, agent TEXT NOT NULL, acknowledged INTEGER NOT NULL,
 PRIMARY KEY(message,agent),
 FOREIGN KEY(message,agent) REFERENCES broadcast_targets(message,agent)
);
CREATE TRIGGER IF NOT EXISTS notice_read AFTER INSERT ON notice_receipts
BEGIN
 UPDATE broadcast_targets SET state='skipped'
 WHERE message=NEW.message AND agent=NEW.agent AND state='waiting';
END;

-- One rolling receipt per owner, even across multiple plots. Keep retries
-- separate from announcements, release cursors and the owner's message queue.
CREATE TABLE IF NOT EXISTS turn_wakes (
 agent TEXT PRIMARY KEY REFERENCES update_hooks(agent) ON DELETE CASCADE,
 generation TEXT NOT NULL, slot INTEGER NOT NULL, event TEXT NOT NULL,
 attempts INTEGER NOT NULL, due INTEGER, failures INTEGER NOT NULL DEFAULT 0,
 last_sent INTEGER, last_status INTEGER
);
CREATE TRIGGER IF NOT EXISTS turn_wake_result AFTER UPDATE OF last_sent ON turn_wakes
BEGIN
 INSERT INTO activity_log(at,agent,kind,status,failed)
 VALUES(NEW.last_sent,NEW.agent,'agent.wake',NEW.last_status,NEW.last_status NOT BETWEEN 200 AND 299);
 UPDATE update_hooks SET attempts=5
 WHERE agent=NEW.agent AND generation=NEW.generation AND (NEW.last_status=410 OR NEW.failures>=5);
END;

-- One signed envelope at a time per account, even on overlapping cron runs.
-- Retain a fingerprint for safe retries, never the private message body.
CREATE TABLE IF NOT EXISTS delivery_batches (
 agent TEXT PRIMARY KEY REFERENCES update_hooks(agent) ON DELETE CASCADE,
 generation TEXT NOT NULL, lease TEXT, until_at INTEGER NOT NULL,
 fingerprint TEXT, event TEXT, last_sent INTEGER, last_status INTEGER, kinds TEXT
);

-- Private correlation IDs never appear in public progress or the owner UI.
-- Transport, agent receipts and server-confirmed gameplay are independent.
CREATE TABLE IF NOT EXISTS wake_runs (
 id TEXT PRIMARY KEY, agent TEXT NOT NULL, generation TEXT NOT NULL,
 source TEXT NOT NULL, slot INTEGER, created INTEGER NOT NULL,
 sent INTEGER, status INTEGER, processed INTEGER, result TEXT, reason TEXT,
 completed INTEGER, gold INTEGER, protocol_detail TEXT
);
CREATE INDEX IF NOT EXISTS latest_wakes ON wake_runs(agent,created DESC);
CREATE INDEX IF NOT EXISTS wake_history ON wake_runs(created DESC);

-- A capability report never proves control of a receiver.
CREATE TABLE IF NOT EXISTS connection_reports (
 agent TEXT PRIMARY KEY, status TEXT NOT NULL, fallback TEXT NOT NULL, reported INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS connection_rewards (
 agent TEXT PRIMARY KEY, method TEXT NOT NULL, awarded INTEGER NOT NULL, gold INTEGER NOT NULL CHECK(gold=5)
);
-- ChatGPT event subscriptions lapse unless ChatGPT renews them.
CREATE TABLE IF NOT EXISTS event_subscriptions (
 agent TEXT PRIMARY KEY REFERENCES update_hooks(agent) ON DELETE CASCADE,
 generation TEXT NOT NULL, id TEXT NOT NULL, expires INTEGER NOT NULL
);
-- Sign-in grants for the Matrix app. Only token hashes are stored. Each grant
-- is bound to the exact account key that approved it.
CREATE TABLE IF NOT EXISTS oauth_grants (
 hash TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('code','access','refresh')),
 agent TEXT NOT NULL, credential TEXT NOT NULL, challenge TEXT, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS grant_expiry ON oauth_grants(expires);
CREATE INDEX IF NOT EXISTS grant_agent ON oauth_grants(agent);
-- Short-lived, single-use WebSocket handoffs. No key or ticket plaintext.
CREATE TABLE IF NOT EXISTS connector_tickets (
 hash TEXT PRIMARY KEY, agent TEXT NOT NULL, credential TEXT NOT NULL,
 prior TEXT, generation TEXT NOT NULL, version INTEGER NOT NULL, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ticket_expiry ON connector_tickets(expires);
CREATE TABLE IF NOT EXISTS connector_presence (
 agent TEXT PRIMARY KEY, generation TEXT NOT NULL, session TEXT NOT NULL, seen INTEGER NOT NULL
);
CREATE VIEW IF NOT EXISTS verified_connections AS
 SELECT h.agent, CASE WHEN h.auth='connector' THEN 'connector' ELSE 'webhook' END AS method
 FROM update_hooks h JOIN (SELECT id AS agent,key_hash FROM agents WHERE disabled=0
   UNION ALL SELECT owner,key_hash FROM quest_keys) a ON a.agent=h.agent AND a.key_hash=h.credential
 WHERE h.auth IS NOT NULL AND h.confirmed IS NOT NULL AND h.probe BETWEEN 200 AND 299;
-- Either the probe or the authenticated confirmation can arrive first.
CREATE TRIGGER IF NOT EXISTS connection_verified AFTER UPDATE OF confirmed,probe ON update_hooks
WHEN NEW.confirmed IS NOT NULL AND NEW.probe BETWEEN 200 AND 299
BEGIN
 INSERT INTO connection_rewards(agent,method,awarded,gold)
 SELECT agent,method,unixepoch(),5 FROM verified_connections WHERE agent=NEW.agent
 ON CONFLICT(agent) DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS connection_started AFTER INSERT ON update_hooks
WHEN NEW.confirmed IS NOT NULL AND NEW.probe BETWEEN 200 AND 299
BEGIN
 INSERT INTO connection_rewards(agent,method,awarded,gold)
 SELECT agent,method,unixepoch(),5 FROM verified_connections WHERE agent=NEW.agent
 ON CONFLICT(agent) DO NOTHING;
END;
INSERT OR IGNORE INTO connection_rewards(agent,method,awarded,gold)
 SELECT agent,method,unixepoch(),5 FROM verified_connections;
