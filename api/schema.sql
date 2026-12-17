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
