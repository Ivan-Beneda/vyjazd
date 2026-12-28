"""SQLite unit of work. Every command validates a fresh, private snapshot."""

import json
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path

import engine


class Stale(Exception):
    def __init__(self, state):
        super().__init__("stale")
        self.state = state


def labels(obj):
    x = dict(obj)
    x["label"] = [x.pop("sk"), x.pop("en")]
    return x


def read(c):
    info = c.execute("SELECT book,base,rev FROM ledger WHERE id=1").fetchone()
    if not info:
        raise RuntimeError("uninitialised")
    s = dict(info)
    s["stops"] = [labels(r) for r in c.execute("SELECT * FROM stops ORDER BY id")]
    s["roads"] = [dict(r) for r in c.execute("SELECT * FROM roads ORDER BY rowid")]
    s["crews"] = []
    for row in c.execute("SELECT * FROM crews ORDER BY id"):
        crew = labels(row)
        crew["skills"] = [n + 1 for n in range(4) if crew["skills"] & (1 << n)]
        s["crews"].append(crew)
    s["absences"] = [
        dict(r) for r in c.execute("SELECT crew,date FROM days_off WHERE off=1 ORDER BY changed")
    ]
    s["items"] = [labels(r) for r in c.execute("SELECT * FROM items ORDER BY id")]
    requested = {}
    for job, item, qty in c.execute("SELECT job,item,qty FROM parts WHERE qty>0 ORDER BY job,item"):
        requested.setdefault(job, []).append([item, qty])
    s["jobs"] = []
    for row in c.execute("SELECT * FROM jobs ORDER BY id"):
        job = dict(row)
        job.update(crew=job["crew"] or 0, at=job["at"] or 0, parts=requested.get(job["id"], []))
        s["jobs"].append(job)
    s["moves"] = [
        dict(row)
        for row in c.execute(
            "SELECT rev,at,coalesce(job,0) AS job,item,delta,reason FROM movements ORDER BY seq"
        )
    ]
    s["events"] = [json.loads(r[0]) for r in c.execute("SELECT data FROM events ORDER BY rev")]
    return s


def insert_stop(c, stop):
    c.execute("INSERT INTO stops VALUES(?,?,?,?,?)", (stop["id"], *stop["label"], stop["x"], stop["y"]))


def insert_road(c, road):
    c.execute("INSERT INTO roads VALUES(:a,:b,:time,:bends)", road)


def insert_crew(c, row):
    mask = sum(1 << (skill - 1) for skill in row["skills"])
    c.execute(
        "INSERT INTO crews VALUES(?,?,?,?,?,?,?)",
        (row["id"], *row["label"], mask, row["start"], row["end"], row["rest"]),
    )


def insert_item(c, row):
    c.execute(
        "INSERT INTO items VALUES(?,?,?,?,?,?,?)",
        (row["id"], *row["label"], row["bin"], row["unit"], row["price"], row["minimum"]),
    )


def insert_move(c, m):
    c.execute(
        "INSERT INTO movements(item,delta,reason,job,rev,at) VALUES(:item,:delta,:reason,:job,:rev,:at)",
        dict(m, job=m["job"] or None),
    )


def write_job(c, job):
    record = dict(job, crew=job["crew"] or None, at=job["at"] or None)
    c.execute(
        """INSERT INTO jobs VALUES(:id,:date,:site,:issue,:asset,:note,:priority,:earliest,:latest,
                 :duration,:state,:crew,:at,:result)
                 ON CONFLICT(id) DO UPDATE SET date=:date,site=:site,issue=:issue,asset=:asset,note=:note,
                 priority=:priority,earliest=:earliest,
                 latest=:latest,duration=:duration,state=:state,crew=:crew,at=:at,result=:result""",
        record,
    )
    c.execute("UPDATE parts SET qty=0 WHERE job=?", (job["id"],))
    for item, n in job["parts"]:
        c.execute(
            """INSERT INTO parts VALUES(?,?,?)
                     ON CONFLICT(job,item) DO UPDATE SET qty=excluded.qty""",
            (job["id"], item, n),
        )


def seed(c, book):
    s = engine.initial(book)
    c.execute("INSERT INTO ledger VALUES(1,:book,:base,:rev)", s)
    for stop in s["stops"]:
        insert_stop(c, stop)
    for road in s["roads"]:
        insert_road(c, road)
    for crew in s["crews"]:
        insert_crew(c, crew)
    for item in s["items"]:
        insert_item(c, item)
    for job in s["jobs"]:
        write_job(c, job)
    for move in s["moves"]:
        insert_move(c, move)
    if read(c) != s:
        raise RuntimeError("seed validation")


def save(c, s, event):
    op = event["op"]
    rev = event["rev"]
    if op == "new_crew":
        insert_crew(c, s["crews"][-1])
    elif op == "new_item":
        insert_item(c, s["items"][-1])
    elif op == "new_stop":
        stop = s["stops"][-1]
        insert_stop(c, stop)
        for road in s["roads"]:
            if road["b"] == stop["id"]:
                insert_road(c, road)
    elif op == "absence":
        c.execute(
            """INSERT INTO days_off VALUES(:crew,:date,:off,:rev)
                     ON CONFLICT(crew,date) DO UPDATE SET off=:off,changed=:rev""",
            event,
        )
    elif op == "shift":
        for key, _, _ in event["slots"]:
            write_job(c, engine.by(s["jobs"], key))
    elif "job" in event:
        write_job(c, engine.by(s["jobs"], event["job"]))
    for m in s["moves"]:
        if m["rev"] == rev:
            insert_move(c, m)
    c.execute(
        "INSERT INTO events VALUES(?,?,?,?,?)",
        (
            rev,
            event["at"],
            op,
            event.get("job"),
            json.dumps(event, ensure_ascii=False, separators=(",", ":")),
        ),
    )
    q = c.execute("UPDATE ledger SET rev=? WHERE id=1 AND rev=?", (rev, rev - 1))
    if q.rowcount != 1 or read(c) != s:
        raise RuntimeError("snapshot validation")


class Ledger:
    def __init__(self, directory: Path, book: str):
        engine.check(book in ("sample", "own"))
        self.book = book
        directory.mkdir(parents=True, exist_ok=True)
        self.file = directory / ("vyjazd-" + book + ".sqlite3")
        # A second launch may race the first. Hold the write lock before
        # reading user_version and execute the schema in the same transaction.
        with self.session(write=True) as c:
            version = c.execute("PRAGMA user_version").fetchone()[0]
            if version == 0:
                if c.execute("SELECT count(*) FROM sqlite_master").fetchone()[0]:
                    raise RuntimeError("unknown database")
                schema = (engine.ROOT / "schema.sql").read_text(encoding="utf-8")
                block = ""
                for line in schema.splitlines(keepends=True):
                    block += line
                    if sqlite3.complete_statement(block):
                        c.execute(block)
                        block = ""
                if block.strip():
                    raise RuntimeError("incomplete schema")
                seed(c, book)
            elif version != 1:
                raise RuntimeError("unsupported schema")
            if c.execute("SELECT book FROM ledger WHERE id=1").fetchone()[0] != book:
                raise RuntimeError("unexpected ledger")
            if (
                c.execute("PRAGMA quick_check").fetchone()[0] != "ok"
                or c.execute("PRAGMA foreign_key_check").fetchone()
            ):
                raise RuntimeError("database needs attention")

    @contextmanager
    def session(self, *, write=False):
        c = sqlite3.connect(self.file, timeout=4, isolation_level=None)
        c.row_factory = sqlite3.Row
        try:
            c.execute("PRAGMA foreign_keys=ON")
            c.execute("PRAGMA trusted_schema=OFF")
            c.execute("BEGIN IMMEDIATE" if write else "BEGIN")
            yield c
            c.execute("COMMIT")
        finally:
            if c.in_transaction:
                c.execute("ROLLBACK")
            c.close()

    def state(self):
        with self.session() as c:
            return read(c)

    def act(self, expected, cmd, stamp=None):
        with self.session(write=True) as c:
            s = read(c)
            if s["rev"] != expected:
                raise Stale(s)
            event = engine.execute(s, cmd, int(time.time()) if stamp is None else stamp)
            save(c, s, event)
            return s

    def snapshot(self, expected):
        with self.session() as c:
            if c.execute("SELECT rev FROM ledger WHERE id=1").fetchone()[0] != expected:
                raise Stale(read(c))
            return c.serialize()
