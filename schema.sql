-- Local desktop store. A work order's requested parts and posted movements
-- are distinct. A zero line is an inactive request, never a stock write.
PRAGMA user_version=1;
CREATE TABLE ledger (
  id INTEGER PRIMARY KEY CHECK(id=1),
  book TEXT NOT NULL CHECK(book IN ('sample','own')),
  base TEXT NOT NULL,
  rev INTEGER NOT NULL CHECK(rev>=0)
) STRICT;

CREATE TABLE stops (
  id INTEGER PRIMARY KEY,
  sk TEXT NOT NULL,
  en TEXT NOT NULL,
  x INTEGER NOT NULL CHECK(x BETWEEN 0 AND 720),
  y INTEGER NOT NULL CHECK(y BETWEEN 0 AND 480)
) STRICT;

CREATE TABLE roads (
  a INTEGER NOT NULL REFERENCES stops(id),
  b INTEGER NOT NULL REFERENCES stops(id),
  time INTEGER NOT NULL CHECK(time BETWEEN 1 AND 240),
  bends TEXT NOT NULL,
  CHECK(a<>b),
  UNIQUE(a,b)
) STRICT;

CREATE TABLE crews (
  id INTEGER PRIMARY KEY,
  sk TEXT NOT NULL,
  en TEXT NOT NULL,
  skills INTEGER NOT NULL CHECK(skills BETWEEN 1 AND 15),
  start INTEGER NOT NULL CHECK(start>=360 AND start%15=0),
  end INTEGER NOT NULL CHECK(end<=1140 AND end%15=0 AND end>=start+60),
  rest INTEGER NOT NULL CHECK(rest=0 OR (rest>=start AND rest+30<=end AND rest%15=0))
) STRICT;

CREATE TABLE days_off (
  crew INTEGER NOT NULL REFERENCES crews(id),
  date TEXT NOT NULL,
  off INTEGER NOT NULL CHECK(off IN (0,1)),
  changed INTEGER NOT NULL,
  PRIMARY KEY(crew,date)
) STRICT;

CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  sk TEXT NOT NULL,
  en TEXT NOT NULL,
  bin TEXT NOT NULL,
  unit INTEGER NOT NULL CHECK(unit BETWEEN 1 AND 5),
  price INTEGER NOT NULL CHECK(price BETWEEN 0 AND 9999999),
  minimum INTEGER NOT NULL CHECK(minimum BETWEEN 0 AND 9999)
) STRICT;

CREATE TABLE jobs (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  site INTEGER NOT NULL REFERENCES stops(id),
  issue INTEGER NOT NULL CHECK(issue BETWEEN 1 AND 12),
  asset TEXT NOT NULL,
  note TEXT NOT NULL,
  priority INTEGER NOT NULL CHECK(priority BETWEEN 1 AND 3),
  earliest INTEGER NOT NULL CHECK(earliest>=360 AND earliest%15=0),
  latest INTEGER NOT NULL CHECK(latest<=1140 AND latest%15=0),
  duration INTEGER NOT NULL CHECK(duration BETWEEN 15 AND 240 AND duration%15=0),
  state TEXT NOT NULL CHECK(state IN ('waiting','planned','travel','active','done')),
  crew INTEGER REFERENCES crews(id),
  at INTEGER,
  result INTEGER NOT NULL CHECK(result BETWEEN 0 AND 3),
  CHECK(earliest+duration<=latest),
  CHECK((state='done')=(result<>0)),
  CHECK((state='waiting' AND crew IS NULL AND at IS NULL)
    OR (state<>'waiting' AND crew IS NOT NULL AND at IS NOT NULL AND at%15=0
        AND at>=earliest AND at+duration<=latest))
) STRICT;
CREATE INDEX jobs_shift ON jobs(date,crew,at);
CREATE UNIQUE INDEX one_active_crew ON jobs(crew) WHERE state IN ('travel','active');

CREATE TABLE parts (
  job INTEGER NOT NULL REFERENCES jobs(id),
  item INTEGER NOT NULL REFERENCES items(id),
  qty INTEGER NOT NULL CHECK(qty BETWEEN 0 AND 999),
  PRIMARY KEY(job,item)
) STRICT;

CREATE TABLE movements (
  seq INTEGER PRIMARY KEY,
  item INTEGER NOT NULL REFERENCES items(id),
  delta INTEGER NOT NULL CHECK(delta<>0),
  reason TEXT NOT NULL CHECK(reason IN ('opening','supply','return','loss','issue')),
  job INTEGER REFERENCES jobs(id),
  rev INTEGER NOT NULL,
  at INTEGER NOT NULL,
  CHECK((reason='issue')=(job IS NOT NULL)),
  CHECK((reason IN ('loss','issue'))=(delta<0))
) STRICT;
CREATE INDEX movements_item ON movements(item,seq);
CREATE UNIQUE INDEX issue_once ON movements(job,item) WHERE job IS NOT NULL;

CREATE TABLE events (
  rev INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  op TEXT NOT NULL,
  job INTEGER REFERENCES jobs(id),
  data TEXT NOT NULL CHECK(json_valid(data))
) STRICT;
CREATE INDEX events_job ON events(job,rev);
