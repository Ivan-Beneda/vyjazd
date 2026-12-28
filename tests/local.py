"""Local integration tests. Pass a new directory to retain evidence in isolation."""

import contextlib
import json
import sqlite3
import sys
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import database
import engine
import server

DAY = "2026-06-11"
TEAM = {"op": "new_crew", "name": "Elektro 3", "start": 420, "end": 960, "rest": 720, "skills": [1]}
ITEM = {
    "op": "new_item",
    "name": "Konzola",
    "bin": "B3",
    "opening": 12,
    "price": 215,
    "unit": 1,
    "minimum": 4,
}
SITE = {"op": "new_stop", "name": "Servisná hala", "x": 222, "y": 333, "links": [[1, 11]]}
JOB = {
    "op": "new",
    "issue": 1,
    "site": 2,
    "priority": 1,
    "duration": 60,
    "date": DAY,
    "earliest": 420,
    "latest": 840,
    "asset": "VO 153",
    "note": "Modelový zásah",
    "parts": [[1, 4]],
}
PLAN = {"op": "plan", "id": 1, "crew": 1, "at": 435}


class Local(unittest.TestCase):
    def setUp(self):
        self.home = ROOT / self._testMethodName
        self.own = database.Ledger(self.home, "own")

    def record(self, *actions):
        for command in actions:
            start = self.own.state()["rev"]
            result = self.own.act(start, command)
            self.assertEqual(result["rev"], start + 1)
            self.assertEqual(result, self.own.state())
        return result

    def reject(self, reason, command):
        before = self.own.state()
        with self.assertRaises(engine.Problem) as issue:
            self.own.act(before["rev"], command)
        self.assertEqual(issue.exception.code, reason)
        self.assertEqual(self.own.state(), before)

    def test_batch_is_one_revision_even_when_two_readers_compete(self):
        ledger = database.Ledger(self.home, "sample")
        before = ledger.state()
        draft = {
            "op": "shift",
            "book": "sample",
            "date": DAY,
            "base": 0,
            "strategy": 1,
            "cap": 0,
            "cost": 11516,
            "wait": 240,
            "extra": 76,
            "slots": [[241, 2, 570], [242, 1, 600], [244, 3, 660], [245, 1, 720]],
        }
        original = database.write_job
        writes = []

        def partial(connection, job):
            original(connection, job)
            writes.append(job["id"])
            if len(writes) == 3:
                raise RuntimeError("injected partial write")

        with (
            patch("database.write_job", partial),
            self.assertRaisesRegex(RuntimeError, "partial write"),
        ):
            ledger.act(0, draft)
        self.assertEqual(len(writes), 3)
        self.assertEqual(ledger.state(), before)
        for change in (
            {"book": "own"},
            {"base": 1},
            {"cost": 11515},
            {"extra": 75},
            {"wait": 239},
            {"strategy": 2, "cap": 75},
            {"slots": draft["slots"] + [[243, 3, 660]]},
            {"slots": draft["slots"] + [[245, 1, 720]]},
        ):
            with self.assertRaises(engine.Problem):
                ledger.act(0, {**draft, **change})
            self.assertEqual(ledger.state(), before)

        def send(_):
            try:
                return ledger.act(0, draft)["rev"]
            except database.Stale:
                return 0

        with ThreadPoolExecutor(max_workers=4) as pool:
            self.assertEqual(sum(pool.map(send, range(4))), 1)
        committed = ledger.state()
        self.assertEqual(len(committed["events"]), 1)
        self.assertEqual(committed["moves"], before["moves"])
        for key, crew, start in draft["slots"]:
            job = engine.by(committed["jobs"], key)
            self.assertEqual((job["state"], job["crew"], job["at"]), ("planned", crew, start))
        restored = self.home / "recover"
        restored.mkdir()
        target = restored / "vyjazd-sample.sqlite3"
        data = ledger.snapshot(1)
        with target.open("xb") as f:
            f.write(data)
        self.assertEqual(target.read_bytes(), data)
        self.assertEqual(database.Ledger(restored, "sample").state(), committed)

    def test_own_batch_holds_sparse_stock_across_days(self):
        self.record(TEAM, ITEM, SITE, JOB, JOB, dict(JOB, date="2026-06-12", parts=[[1, 5]]))
        self.record(dict(PLAN, id=3))
        cmd = {
            "op": "shift",
            "base": 7,
            "book": "own",
            "strategy": 2,
            "date": DAY,
            "cap": 22,
            "slots": [[1, 1, 435], [2, 1, 495]],
            "extra": 22,
            "cost": 1720,
            "wait": 90,
        }
        self.reject("stock", cmd)
        self.record({"op": "stock", "item": 1, "reason": 1, "qty": 1})
        self.reject("preview", cmd)
        after = self.record(dict(cmd, base=8))
        self.assertEqual(engine.stock(after)[1], 0)
        self.assertEqual(after["events"][-1]["extra"], 22)
        self.assertEqual(after["events"][-1]["cost"], 1720)

    def test_setup_validation(self):
        self.reject("invalid", {**TEAM, "skills": []})
        self.reject("invalid", {**TEAM, "skills": [True]})
        self.reject("text", {**TEAM, "name": "\0"})
        self.reject("rest", {**TEAM, "rest": 405})
        self.reject("hours", {**TEAM, "start": 930})
        self.reject("position", {**SITE, "x": 366, "y": 240})
        self.reject("links", {**SITE, "links": []})
        self.reject("duplicate", {**SITE, "links": [[1, 10], [1, 14]]})
        self.reject("invalid", {**ITEM, "price": 10.2})
        self.record(TEAM, ITEM, SITE)
        self.reject("duplicate", {**TEAM, "name": " ELEKTRO 3 "})
        self.reject("duplicate", {**ITEM, "name": "konzola"})
        self.reject("date", {**JOB, "date": "2026-02-29"})
        self.reject("text", {**JOB, "note": "A" * 321})

    def test_paths_and_access(self):
        self.record(
            TEAM, ITEM, SITE, {**SITE, "name": "Dvor", "x": 194, "y": 103, "links": [[1, 60], [2, 9]]}
        )
        self.assertEqual(engine.route_times(self.own.state())(1, 3), 20)
        self.record({**JOB, "site": 3})
        self.reject("travel", PLAN)
        self.record({**PLAN, "at": 450})
        self.reject("booked", {"op": "absence", "date": DAY, "crew": 1, "off": True})
        self.record({"op": "release", "id": 1})
        self.record({"op": "absence", "date": DAY, "crew": 1, "off": True})
        self.reject("absent", {**PLAN, "at": 450})
        self.record({"op": "absence", "date": DAY, "crew": 1, "off": False}, {**PLAN, "at": 450})
        self.assertEqual(self.own.state()["absences"], [])

    def test_ledger_and_reopen(self):
        s = self.record(TEAM, ITEM, SITE, JOB, PLAN)
        self.assertEqual(engine.stock(s), {1: 8})
        self.reject("held", {"op": "stock", "item": 1, "qty": 9, "reason": 3})
        self.reject("locked", {"op": "begin", "id": 1})
        self.record({"op": "depart", "id": 1}, {"op": "begin", "id": 1})
        self.reject("stock", {"op": "finish", "id": 1, "result": 1, "parts": [[1, 13]]})
        s = self.record({"op": "finish", "id": 1, "result": 1, "parts": [[1, 3]]})
        self.assertEqual(engine.stock(s), {1: 9})
        self.assertEqual(s["events"][-1]["cost"], 645)
        self.assertEqual(s["moves"][-1]["delta"], -3)
        self.reject("locked", {"op": "parts", "id": 1, "parts": []})
        self.assertEqual(database.Ledger(self.home, "own").state(), s)
        sample = database.Ledger(self.home, "sample")
        self.assertEqual(sample.state(), engine.initial("sample"))
        sample.act(0, {"op": "stock", "item": 1, "qty": 2, "reason": 1})
        with self.assertRaises(engine.Problem):
            sample.act(1, TEAM)
        self.assertEqual(self.own.state(), s)
        with self.assertRaises(database.Stale):
            self.own.snapshot(0)
        data = self.own.snapshot(s["rev"])
        with contextlib.closing(sqlite3.connect(":memory:")) as backup:
            backup.deserialize(data)
            self.assertEqual(backup.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            self.assertEqual(backup.execute("PRAGMA foreign_key_check").fetchall(), [])
            backup.row_factory = sqlite3.Row
            self.assertEqual(database.read(backup), s)

    def test_waiting_corrections(self):
        self.record(TEAM, ITEM, SITE, JOB)
        change = {k: v for k, v in JOB.items() if k not in ("op", "parts")}
        change.update(op="revise", id=1, asset="Dvor 3", site=1, issue=2, note="Iný istič")
        updated = self.record(change)
        self.assertEqual(updated["jobs"][0]["asset"], "Dvor 3")
        self.assertEqual(updated["jobs"][0]["parts"], [[1, 4]])
        self.assertNotIn("Iný istič", json.dumps(updated["events"], ensure_ascii=False))
        self.record(PLAN)
        self.reject("locked", change)
        sample = database.Ledger(self.home, "sample")
        with self.assertRaises(engine.Problem):
            sample.act(0, {**change, "id": 241})
        self.assertEqual(sample.state()["rev"], 0)

    def test_write_fault_before_commit(self):
        s = self.record(TEAM, ITEM, SITE, JOB, PLAN, {"op": "depart", "id": 1}, {"op": "begin", "id": 1})
        save = database.save

        def fail(connection, state, event):
            save(connection, state, event)
            raise sqlite3.OperationalError("simulated write error")

        with patch.object(database, "save", fail), self.assertRaises(sqlite3.OperationalError):
            self.own.act(s["rev"], {"op": "finish", "id": 1, "result": 1, "parts": [[1, 3]]})
        self.assertEqual(self.own.state(), s)
        self.record({"op": "finish", "id": 1, "result": 1, "parts": [[1, 3]]})

    def test_same_revision_once(self):
        self.record(ITEM)
        barrier = threading.Barrier(6)

        def contender(n):
            barrier.wait(timeout=10)
            try:
                self.own.act(1, {"op": "stock", "item": 1, "reason": 1, "qty": 2})
                return True
            except database.Stale as stale:
                self.assertEqual(stale.state["rev"], 2)
                return False

        with ThreadPoolExecutor(max_workers=6) as pool:
            self.assertEqual(sum(pool.map(contender, range(6))), 1)
        self.assertEqual(engine.stock(self.own.state()), {1: 14})
        self.assertEqual(len(self.own.state()["moves"]), 2)

    def test_concurrent_first_open(self):
        with ThreadPoolExecutor(max_workers=5) as pool:
            states = list(pool.map(lambda _: database.Ledger(self.home, "sample").state(), range(5)))
        self.assertTrue(all(s == engine.initial("sample") for s in states))

    def test_http_boundaries(self):
        with server.Service(("127.0.0.1", 0), {"own": self.own}) as http:
            thread = threading.Thread(target=http.serve_forever, args=(0.05,), daemon=True)
            thread.start()

            def post(payload, **headers):
                with contextlib.closing(HTTPConnection("127.0.0.1", http.server_port, timeout=4)) as c:
                    base = {"Origin": http.origin, "X-Vyjazd": "1", "Content-Type": "application/json"}
                    c.request("POST", "/api/vyjazd", payload, {**base, **headers})
                    res = c.getresponse()
                    self.assertEqual(res.getheader("X-Frame-Options"), "DENY")
                    self.assertIn("no-store", res.getheader("Cache-Control"))
                    return res.status, res.read()

            try:
                body = json.dumps({"op": "read", "book": "own"})
                self.assertEqual(post(body, Origin="https://invalid.example")[0], 403)
                self.assertEqual(post(body, Host="invalid.example")[0], 403)
                self.assertEqual(post(body, **{"X-Vyjazd": "0"})[0], 403)
                self.assertEqual(post(body, **{"Content-Type": "text/plain"})[0], 415)
                self.assertEqual(post(" " * 8193)[0], 413)
                self.assertEqual(post(b'{"op":"read","op":"read","book":"own"}')[0], 422)
                self.assertEqual(post(body)[0], 200)
                save = json.dumps({"op": "act", "book": "own", "expect": 0, "command": TEAM})
                self.assertEqual(post(save)[0], 200)
                self.assertEqual(post(save)[0], 409)
                backup = json.dumps({"op": "backup", "book": "own", "expect": 1})
                self.assertTrue(post(backup)[1].startswith(b"SQLite format 3"))
            finally:
                http.shutdown()
                thread.join(timeout=2)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Pass a fresh output directory")
    ROOT = Path(sys.argv.pop()).resolve()
    ROOT.mkdir(parents=True, exist_ok=False)
    unittest.main(verbosity=2)
