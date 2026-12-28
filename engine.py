"""Local command model for Výjazd.

Civil minutes describe a single local workday. Money is in euro cents.
The web preview calculates its own tentative placements, but this module
always checks the request inside the SQLite transaction before writing.
"""

from __future__ import annotations

import heapq
import json
import re
import unicodedata
from datetime import date, timedelta
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
CAT = json.loads((ROOT / "web" / "catalog.json").read_text(encoding="utf-8"))
START, END, STEP, REST = 360, 1140, 15, 30
DEMO_LIMIT = 140
BOOK_LIMIT = 38
SHIFT_LIMIT = 6
MAX_DRIVE = 36 * (END - START)
CAPS = {"crews": 36, "items": 320, "stops": 96, "jobs": 6000}
LOCKED = frozenset({"travel", "active", "done"})


class Problem(ValueError):
    def __init__(self, code: str, **detail: Any):
        super().__init__(code)
        self.code = code
        self.detail = detail


def check(valid, code="invalid", **detail):
    if not valid:
        raise Problem(code, **detail)


def number(n, lo=1, hi=9_999_999):
    check(type(n) is int and lo <= n <= hi)
    return n


def minute(n, lo=START, hi=END):
    check(number(n, lo, hi) % STEP == 0)
    return n


def exact(cmd, *keys):
    check(isinstance(cmd, dict) and set(cmd) == {"op", *keys})


def by(rows, key):
    number(key)
    for row in rows:
        if row["id"] == key:
            return row
    raise Problem("missing")


def text(value, limit, required=True):
    check(isinstance(value, str))
    check(not any(unicodedata.category(c).startswith("C") or c in "\u2028\u2029" for c in value), "text")
    result = unicodedata.normalize("NFC", value.strip())
    check((result or not required) and len(result) <= limit, "text")
    return result


def unique_label(rows, value, limit):
    label = text(value, limit)
    check(not any(row["label"][0].casefold() == label.casefold() for row in rows), "duplicate")
    return [label, label]


def workday(s, value):
    check(isinstance(value, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value), "date")
    try:
        day = date.fromisoformat(value)
    except ValueError as exc:
        raise Problem("date") from exc
    check(2000 <= day.year <= 2099, "date")
    if s["book"] == "sample":
        base = date.fromisoformat(CAT["demoDate"])
        check(base <= day < base + timedelta(days=CAT["days"]), "date")
    return value


def window(s, cmd):
    day = workday(s, cmd["date"])
    priority = number(cmd["priority"], 1, 3)
    earliest = minute(cmd["earliest"])
    latest = minute(cmd["latest"])
    duration = minute(cmd["duration"], 15, 240)
    check(earliest + duration <= latest, "window")
    return {
        "date": day,
        "priority": priority,
        "earliest": earliest,
        "latest": latest,
        "duration": duration,
    }


def parts(s, rows):
    check(isinstance(rows, list) and len(rows) <= 12)
    out = {}
    for pair in rows:
        check(isinstance(pair, list) and len(pair) == 2)
        item_id, qty = pair
        by(s["items"], item_id)
        check(item_id not in out, "duplicate")
        out[item_id] = number(qty, 1, 999)
    return [[key, out[key]] for key in sorted(out)]


def initial(book: str, today: str | None = None) -> dict:
    check(book in ("sample", "own"))
    s = {
        "rev": 0,
        "book": book,
        "base": today or date.today().isoformat(),
        "crews": [],
        "items": [],
        "jobs": [],
        "absences": [],
        "moves": [],
        "events": [],
        "roads": [],
        "stops": [{"id": 1, "x": 360, "y": 240, "label": ["Dielne", "Depot"]}],
    }
    if book == "own":
        return s
    s.update(base=CAT["demoDate"], crews=CAT["crews"], stops=CAT["stops"], roads=CAT["roads"])
    for row in CAT["items"]:
        item = row.copy()
        opening = item.pop("opening")
        s["items"].append(item)
        if opening:
            s["moves"].append(
                {"rev": 0, "at": 0, "job": 0, "item": row["id"], "delta": opening, "reason": "opening"}
            )
    for row in CAT["orders"]:
        issue = by(CAT["issues"], row["issue"])
        completed = row["state"] == "done"
        job = dict(
            row,
            date=CAT["demoDate"],
            duration=issue["duration"],
            parts=issue["parts"],
            note="",
            result=1 if completed else 0,
        )
        s["jobs"].append(job)
        if completed:
            for item_id, qty in job["parts"]:
                s["moves"].append(
                    {
                        "rev": 0,
                        "at": 0,
                        "job": row["id"],
                        "item": item_id,
                        "delta": -qty,
                        "reason": "issue",
                    }
                )
    return s


def route_times(s):
    """Shortest drive in the local road graph. A break cannot split a drive."""
    graph = {p["id"]: [] for p in s["stops"]}
    for road in s["roads"]:
        a, b, weight = road["a"], road["b"], road["time"]
        graph[a].append((b, weight))
        graph[b].append((a, weight))
    known = {}

    def time(start, end):
        if start == end:
            return 0
        if start not in known:
            best = {start: 0}
            heap = [(0, start)]
            while heap:
                cost, cur = heapq.heappop(heap)
                if cost > best[cur]:
                    continue
                for target, step in graph[cur]:
                    total = cost + step
                    if total < best.get(target, 10**9):
                        best[target] = total
                        heapq.heappush(heap, (total, target))
            known[start] = best
        check(end in known[start], "route")
        return known[start][end]

    return time


def reserved(job):
    return job["state"] not in ("waiting", "done")


def stock(s, except_job=0):
    values = {row["id"]: 0 for row in s["items"]}
    for change in s["moves"]:
        values[change["item"]] += change["delta"]
    for job in s["jobs"]:
        if job["id"] != except_job and reserved(job):
            for item, amount in job["parts"]:
                values[item] -= amount
    return values


def available(s, job):
    free = stock(s, job["id"])
    for item, n in job["parts"]:
        check(n <= free[item], "stock", item=item, need=n - free[item])


def jobs_for(s, crew, day, skip=0):
    return sorted(
        (
            j
            for j in s["jobs"]
            if j["date"] == day and j["crew"] == crew and j["state"] != "waiting" and j["id"] != skip
        ),
        key=lambda j: (j["at"], j["id"]),
    )


def away(s, crew, day):
    return {"crew": crew, "date": day} in s["absences"]


def route(s, crew, day_jobs):
    previous, ready, previous_id, driving = 1, crew["start"], 0, 0
    rest = crew["rest"]
    minutes = route_times(s)

    def hits_break(start, end):
        return rest and start < end and start < rest + REST and end > rest

    for order in day_jobs:
        start = order["at"]
        end = start + order["duration"]
        check(start >= crew["start"] and end <= crew["end"], "hours", crew=crew["id"])
        check(not hits_break(start, end), "rest", crew=crew["id"])
        check(ready <= start, "busy", a=previous_id, b=order["id"])
        travel = minutes(previous, order["site"])
        driving += travel
        departure = start - travel
        if hits_break(departure, start):
            departure = rest - travel
        check(
            departure >= ready,
            "travel",
            a=previous_id,
            b=order["id"],
            minutes=travel,
            missing=ready - departure,
        )
        previous, ready, previous_id = order["site"], end, order["id"]
    trip = minutes(previous, 1)
    if hits_break(ready, ready + trip):
        ready = rest + REST
    check(ready + trip <= crew["end"], "return", a=previous_id, minutes=trip)
    return driving + trip


def placement(s, job, crew, at):
    c = by(s["crews"], crew)
    minute(at)
    check(job["state"] not in LOCKED, "locked")
    skill = by(CAT["issues"], job["issue"])["skill"]
    check(skill in c["skills"], "skill", skill=skill)
    check(not away(s, crew, job["date"]), "absent")
    check(at >= job["earliest"] and at + job["duration"] <= job["latest"], "window")
    others = jobs_for(s, crew, job["date"], job["id"])
    check(not any(j["state"] in LOCKED and j["at"] + j["duration"] > at for j in others), "past")
    trial = dict(job, crew=crew, at=at, state="planned")
    route(s, c, sorted([*others, trial], key=lambda j: (j["at"], j["id"])))
    available(s, job)


def accept_shift(s, cmd, event):
    """Validate the final routes and all holds before changing any job."""
    exact(cmd, "book", "base", "date", "strategy", "cap", "slots", "extra", "cost", "wait")
    day = workday(s, cmd["date"])
    strategy = number(cmd["strategy"], 1, 2)
    cap = number(cmd["cap"], 0, MAX_DRIVE if strategy == 2 else 0)
    check(number(cmd["base"], 0, 2**53 - 1) == s["rev"] and cmd["book"] == s["book"], "preview")
    slots = cmd["slots"]
    check(isinstance(slots, list) and 1 <= len(slots) <= SHIFT_LIMIT)
    replacements, routes = {}, {}
    remaining = stock(s)
    extra = cents = wait = 0
    for slot in slots:
        check(isinstance(slot, list) and len(slot) == 3)
        key, crew, at = slot
        job, c = by(s["jobs"], key), by(s["crews"], crew)
        minute(at)
        check(key not in replacements, "duplicate")
        check(job["date"] == day, "date")
        check(job["state"] == "waiting", "locked")
        skill = by(CAT["issues"], job["issue"])["skill"]
        check(skill in c["skills"], "skill", skill=skill)
        check(not away(s, crew, day), "absent")
        check(at >= job["earliest"] and at + job["duration"] <= job["latest"], "window")
        if crew not in routes:
            routes[crew] = (c, jobs_for(s, crew, day))
        fixed = routes[crew][1]
        check(not any(j["state"] in LOCKED and j["at"] + j["duration"] > at for j in fixed), "past")
        for item, amount in job["parts"]:
            remaining[item] -= amount
            check(remaining[item] >= 0, "stock", item=item, need=-remaining[item])
            cents += by(s["items"], item)["price"] * amount
        wait += at - job["earliest"]
        replacements[key] = dict(job, crew=crew, at=at, state="planned")
    for crew, (c, fixed) in routes.items():
        combined = [*fixed, *(j for j in replacements.values() if j["crew"] == crew)]
        combined.sort(key=lambda j: (j["at"], j["id"]))
        extra += route(s, c, combined) - route(s, c, fixed)
    check(strategy != 2 or extra <= cap, "budget", extra=extra, cap=cap)
    check(
        number(cmd["extra"], 0, MAX_DRIVE) == extra
        and number(cmd["cost"], 0, 2**53 - 1) == cents
        and number(cmd["wait"], 0, MAX_DRIVE) == wait,
        "preview",
    )
    s["jobs"] = [replacements.get(j["id"], j) for j in s["jobs"]]
    event.update(
        date=day,
        strategy=strategy,
        cap=cap,
        slots=[list(row) for row in slots],
        extra=extra,
        cost=cents,
        wait=wait,
    )


def setup(s, cmd, ev):
    check(s["book"] == "own")
    op = cmd["op"]
    collection = {"new_crew": "crews", "new_item": "items", "new_stop": "stops"}[op]
    check(len(s[collection]) < CAPS[collection], "book")
    key = max((x["id"] for x in s[collection]), default=0) + 1
    if op == "new_crew":
        exact(cmd, "name", "skills", "start", "end", "rest")
        label = unique_label(s["crews"], cmd["name"], 26)
        skills = cmd["skills"]
        check(isinstance(skills, list) and 1 <= len(skills) <= len(CAT["skills"]))
        for skill in skills:
            number(skill, 1, len(CAT["skills"]))
        check(len(set(skills)) == len(skills), "duplicate")
        start, end = minute(cmd["start"]), minute(cmd["end"])
        check(end - start >= 60, "hours")
        rest = number(cmd["rest"], 0, END)
        if rest:
            minute(rest)
            check(start <= rest and rest + REST <= end, "rest")
        s["crews"].append(
            {
                "id": key,
                "label": label,
                "skills": sorted(skills),
                "start": start,
                "end": end,
                "rest": rest,
            }
        )
        ev["crew"] = key
    elif op == "new_item":
        exact(cmd, "name", "bin", "unit", "price", "minimum", "opening")
        label = unique_label(s["items"], cmd["name"], 48)
        slot = text(cmd["bin"], 14)
        unit = number(cmd["unit"], 1, len(CAT["units"]))
        price = number(cmd["price"], 0, 9_999_999)
        minimum = number(cmd["minimum"], 0, 9999)
        qty = number(cmd["opening"], 0, 99999)
        s["items"].append(
            {"id": key, "label": label, "bin": slot, "unit": unit, "price": price, "minimum": minimum}
        )
        if qty:
            s["moves"].append(
                {
                    "rev": ev["rev"],
                    "at": ev["at"],
                    "item": key,
                    "delta": qty,
                    "job": 0,
                    "reason": "opening",
                }
            )
        ev.update(item=key, delta=qty)
    else:
        exact(cmd, "name", "x", "y", "links")
        label = unique_label(s["stops"], cmd["name"], 42)
        x, y = number(cmd["x"], 40, 680), number(cmd["y"], 40, 440)
        check(all((p["x"] - x) ** 2 + (p["y"] - y) ** 2 >= 30**2 for p in s["stops"]), "position")
        links = cmd["links"]
        check(isinstance(links, list) and 1 <= len(links) <= 4, "links")
        existing = set()
        roads = []
        for link in links:
            check(isinstance(link, list) and len(link) == 2, "links")
            site = by(s["stops"], link[0])["id"]
            check(site not in existing, "duplicate")
            existing.add(site)
            roads.append({"a": site, "b": key, "time": number(link[1], 1, 240), "bends": ""})
        s["roads"].extend(roads)
        s["stops"].append({"id": key, "x": x, "y": y, "label": label})
        ev["site"] = key


def revise_order(s, cmd, ev):
    op = cmd["op"]
    check("id" in cmd)
    job = by(s["jobs"], cmd["id"])
    old_crew = job["crew"]
    ev.update(job=job["id"], date=job["date"], crew=job["crew"], scheduled=job["at"])
    if op == "plan":
        exact(cmd, "id", "crew", "at")
        placement(s, job, cmd["crew"], cmd["at"])
        check(job["crew"] != cmd["crew"] or job["at"] != cmd["at"], "unchanged")
        ev.update(oldCrew=job["crew"], oldTime=job["at"], crew=cmd["crew"], scheduled=cmd["at"])
        job.update(state="planned", crew=cmd["crew"], at=cmd["at"])
    elif op == "revise":
        check(s["book"] == "own")
        check(job["state"] == "waiting", "locked")
        exact(
            cmd,
            "id",
            "earliest",
            "latest",
            "date",
            "priority",
            "duration",
            "asset",
            "issue",
            "site",
            "note",
        )
        limits = window(s, cmd)
        site = by(s["stops"], cmd["site"])["id"]
        issue = by(CAT["issues"], cmd["issue"])["id"]
        asset = text(cmd["asset"], 32, False)
        note = text(cmd["note"], 320, False)
        # Keep audit metadata without copying free text into the journal.
        ev.update(
            oldDate=job["date"],
            oldSite=job["site"],
            oldIssue=job["issue"],
            site=site,
            issue=issue,
            **limits,
        )
        job.update(site=site, issue=issue, asset=asset, note=note, **limits)
    elif op == "window":
        exact(cmd, "id", "earliest", "latest", "date", "priority", "duration")
        check(job["state"] == "waiting", "locked")
        old_day = job["date"]
        limits = window(s, cmd)
        job.update(limits)
        ev.update(oldDate=old_day, **limits)
    elif op == "parts":
        exact(cmd, "id", "parts")
        check(job["state"] != "done", "locked")
        before = job["parts"]
        job["parts"] = parts(s, cmd["parts"])
        if reserved(job):
            available(s, job)
        ev.update(before=before, after=job["parts"])
    elif op in ("release", "defer"):
        if op == "release":
            exact(cmd, "id")
            check(job["state"] == "planned", "locked")
        else:
            exact(cmd, "id", "reason")
            check(job["state"] in ("travel", "active"), "locked")
            ev["reason"] = number(cmd["reason"], 1, 3)
        job.update(state="waiting", crew=0, at=0)
    elif op in ("depart", "begin", "finish"):
        if op == "finish":
            exact(cmd, "id", "result", "parts")
        else:
            exact(cmd, "id")
        required = {"depart": "planned", "begin": "travel", "finish": "active"}[op]
        check(job["state"] == required, "locked")
        if op == "depart":
            due = next(j for j in jobs_for(s, job["crew"], job["date"]) if j["state"] != "done")
            check(job["id"] == due["id"], "turn", job=due["id"])
            busy = next(
                (
                    j
                    for j in s["jobs"]
                    if j["crew"] == job["crew"] and j["state"] in ("travel", "active")
                ),
                None,
            )
            if busy:
                raise Problem("turn", job=busy["id"])
        if op == "finish":
            job["result"] = number(cmd["result"], 1, 3)
            before = job["parts"]
            job["parts"] = parts(s, cmd["parts"])
            available(s, job)
            total = 0
            for item, qty in job["parts"]:
                s["moves"].append(
                    {
                        "rev": ev["rev"],
                        "at": ev["at"],
                        "job": job["id"],
                        "item": item,
                        "delta": -qty,
                        "reason": "issue",
                    }
                )
                total += qty * by(s["items"], item)["price"]
            ev.update(before=before, after=job["parts"], result=job["result"], cost=total)
        job["state"] = {"depart": "travel", "begin": "active", "finish": "done"}[op]
    else:
        raise Problem("invalid")
    if old_crew and old_crew != job["crew"]:
        route(s, by(s["crews"], old_crew), jobs_for(s, old_crew, job["date"]))


def execute(s: dict, cmd: dict, stamp: int) -> dict:
    """Apply one command to the private transaction snapshot.

    The caller must discard this object on any exception. The SQLite service
    does not expose a failed attempt or write a partial change.
    """
    check(isinstance(cmd, dict) and type(cmd.get("op")) is str)
    op = cmd["op"]
    sample = s["book"] == "sample"
    check(not sample or s["rev"] < DEMO_LIMIT, "limit")
    rev = s["rev"] + 1
    ev = {"rev": rev, "op": op, "at": stamp}
    if op == "shift":
        accept_shift(s, cmd, ev)
    elif op == "new":
        extra = () if sample else ("asset", "note")
        exact(
            cmd, "issue", "site", "duration", "earliest", "latest", "date", "priority", "parts", *extra
        )
        limits = window(s, cmd)
        site = by(s["stops"], cmd["site"])["id"]
        issue = by(CAT["issues"], cmd["issue"])["id"]
        lines = parts(s, cmd["parts"])
        check(len(s["jobs"]) < (BOOK_LIMIT if sample else CAPS["jobs"]), "book")
        key = max((j["id"] for j in s["jobs"]), default=0) + 1
        asset = "TS " + str(key) if sample else text(cmd["asset"], 32, False)
        note = "" if sample else text(cmd["note"], 320, False)
        job = dict(
            id=key,
            **limits,
            site=site,
            issue=issue,
            parts=lines,
            asset=asset,
            note=note,
            result=0,
            state="waiting",
            crew=0,
            at=0,
        )
        s["jobs"].append(job)
        ev.update(job=key, date=job["date"], site=site)
    elif op == "stock":
        exact(cmd, "item", "qty", "reason")
        item = by(s["items"], cmd["item"])["id"]
        qty = number(cmd["qty"], 1, 999)
        reason = number(cmd["reason"], 1, 3)
        delta = -qty if reason == 3 else qty
        free = stock(s)[item]
        check(free + delta >= 0, "held", item=item, need=-delta - free)
        s["moves"].append(
            {
                "rev": rev,
                "at": stamp,
                "item": item,
                "delta": delta,
                "job": 0,
                "reason": ["", "supply", "return", "loss"][reason],
            }
        )
        ev.update(item=item, delta=delta, reason=reason)
    elif op == "absence":
        exact(cmd, "crew", "date", "off")
        day = workday(s, cmd["date"])
        crew = by(s["crews"], cmd["crew"])["id"]
        off = cmd["off"]
        check(type(off) is bool)
        check(away(s, crew, day) != off, "unchanged")
        check(not jobs_for(s, crew, day), "booked")
        pair = {"crew": crew, "date": day}
        if off:
            s["absences"].append(pair)
        else:
            s["absences"].remove(pair)
        ev.update(**pair, off=off)
    elif op in ("new_crew", "new_item", "new_stop"):
        setup(s, cmd, ev)
    else:
        revise_order(s, cmd, ev)
    s["rev"] = rev
    s["events"].append(ev)
    return ev
