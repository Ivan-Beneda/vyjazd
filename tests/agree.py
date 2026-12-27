"""Independent differential checker. Each trace uses a new private SQLite file."""

import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import database
import engine


def digest(state):
    data = json.dumps(state, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(data.encode("utf-8")).hexdigest()


def check(directory):
    root = Path(directory)
    root.mkdir(exist_ok=False, parents=True)
    total = 0
    for line in sys.stdin:
        trace = json.loads(line)
        book = database.Ledger(root / str(trace["seed"]), "sample")
        s = book.state()
        assert digest(s) == trace["initial"]
        for n, event in enumerate(trace["cases"]):
            before = digest(s)
            try:
                s = book.act(s["rev"], event["command"], event["stamp"])
                assert event.get("error") is None, (trace["seed"], n, event)
            except engine.Problem as e:
                assert e.code == event.get("error"), (trace["seed"], n, e.code, event)
                assert digest(book.state()) == before
            assert digest(s) == event["after"], (trace["seed"], n, "state mismatch", event)
            total += 1
    print(total, "commands checked against SQLite")


if __name__ == "__main__":
    check(sys.argv[1])
