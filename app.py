"""BinFlow local demonstration. Run python app.py or python app.py --lan."""

import platform
import argparse, hmac, json, math, os, random, secrets, sqlite3, time
from pathlib import Path
from statistics import median
from contextlib import contextmanager
from flask import Flask, request, abort, jsonify
import storage, build_network
from importlib.metadata import version
from ortools.constraint_solver import pywrapcp, routing_enums_pb2

ROOT = Path(__file__).resolve().parent
app = Flask(__name__, static_folder=str(ROOT / "dist"), static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 128 * 1024
DB = Path(os.environ.get("BINFLOW_SQLITE", ROOT / "binflow.sqlite"))
KEY = os.environ.get("BINFLOW_KEY") or secrets.token_hex(12)
print("Loading Yelahanka roads and calculating directed distances...", flush=True)
network = build_network.build()
print(
    f"{network['nodeCount']} junctions and road points · {network['edgeCount']} directed edges",
    flush=True,
)
bins, distances = network["bins"], network["dist"]
DEFAULT = dict(threshold=70, capacity=1000, speed=22, mileage=5, stop=4)
IDS = range(1, len(bins))


def now():
    return int(time.time() * 1000)


def check(condition):
    if not condition:
        abort(400, "Invalid reading or configuration")


def number(x, lo, hi):
    check(type(x) in (int, float) and lo <= x <= hi)
    return x


def estimate(samples, empty, height):
    valid = [x for x in samples if type(x) in (float, int) and 2 <= x <= empty]
    return (
        min(100, math.floor(100 * (empty - median(valid)) / height + 0.5))
        if len(valid) >= 3
        else None
    )


def measure(raw, previous, source="Lab"):
    check(isinstance(raw, dict))
    i = raw.get("id")
    check(type(i) == int and i in IDS)
    h = number(raw.get("h", 100), 10, 200)
    a, b = [number(raw.get(k, 100), 10, 250) for k in ("a", "b")]
    u, v = [raw.get(k, []) for k in ("u", "v")]
    for seq in (u, v):
        check(isinstance(seq, list) and len(seq) <= 31)
        for x in seq:
            if x is not None:
                number(x, -10000, 10000)
    weight = raw.get("weight")
    if weight is not None:
        number(weight, 0, 1000)
    us, tof = estimate(u, a, h), estimate(v, b, h)
    fill = None if None in (us, tof) else (us + tof + 1) // 2
    reason = ""
    if fill is None:
        reason = "Fewer than three valid samples on one or both sensors."
    elif abs(us - tof) > 15:
        reason = "The sensors differ by more than 15 percentage points."
    elif fill >= 96:
        reason = "Both sensors are close to the lid. Inspect for an obstruction."
    elif previous is not None and abs(fill - previous) > 30:
        reason = "Fill changed by more than 30 points since the last trusted reading."
    issue = ("Sensor error" if fill is None else "Needs verification") if reason else ""
    t = now() if source == "ESP32" else number(raw.get("t", now()), 0, 10**14)
    r = dict(
        id=i,
        source=source,
        t=t,
        u=u,
        v=v,
        h=h,
        a=a,
        b=b,
        us=us,
        tof=tof,
        fill=fill,
        weight=weight,
        issue=issue,
        why=reason,
        trusted=previous if issue else fill,
    )
    if source in ("Lab", "ESP32"):
        check(type(raw.get("lidOpen", False)) == bool)
        r["lidOpen"] = raw.get("lidOpen")
        r["ageMs"] = number(raw.get("ageMs", 0), 0, 2**32)
        if r["lidOpen"]:
            r.update(
                issue="Lid open",
                why="Close the lid and take a new sample. Tilted sensors cannot measure fill reliably.",
                fill=None,
                us=None,
                tof=None,
                trusted=previous,
            )
        if r["ageMs"] >= 60000:
            r.update(
                issue="Stale reading",
                why="This packet was delayed by at least 60 seconds. Take a fresh reading or verify the bin.",
                trusted=previous,
            )
    if "actual" in raw and source == "Lab":
        r["actual"] = number(raw["actual"], 0, 100)
    if source == "ESP32":
        if raw.get("simulated") is True:
            r["source"] = "API test"
        r["packet"] = raw["packet"]
        if "rssi" in raw:
            r["rssi"] = number(raw["rssi"], -128, 0)
        r["pending"] = number(raw.get("pending", 0), 0, 60)
        r["measuredAt"] = t - r["ageMs"]
        r["deviceMs"] = number(raw.get("deviceMs", 0), 0, 2**32)
    return r


def mock(i, fill, t):
    samples = [100 - fill + q for q in [-0.5, 0, 0.5, 0, 0]]
    return dict(id=i, u=samples, v=samples, t=t)


def record(s, r):
    old = s["records"][r["id"]]
    # A packet captured before a worker intervention must not undo it.
    if (
        old
        and r["source"] in ("ESP32", "Lab", "API test")
        and old["source"] in ("Worker", "Collected")
        and r.get("measuredAt", r["t"]) < old["t"]
    ):
        r["archived"] = True
        r["why"] = "Captured before the worker update. Retained in history only."
    else:
        s["records"][r["id"]] = r
    s["history"].insert(0, r)
    del s["history"][500:]


def seed():
    s = dict(records=[None] * len(bins), history=[], config=DEFAULT.copy())
    for j in (3, 2, 1, 0):
        for i in IDS:
            p = mock(i, bins[i]["initial"] - 3 * j, now() - 900000 * j)
            if not j and i == 4:
                p["u"] = [6] * 5
            if not j and i == 13:
                p["v"] = []
            record(s, measure(p, (s["records"][i] or {}).get("trusted"), "Simulation"))
    return s


def demand(r):
    return math.ceil(bins[r["id"]]["volume"] * (100 if r["issue"] else r["fill"]) / 100)


def routes(s):
    c, rs = s["config"], s["records"]
    cap = c["capacity"]
    fixed = []
    ids = [0]
    for i in IDS:
        if not fixed or total + demand(rs[i]) > cap:
            total = 0
            fixed.append([])
        fixed[-1].append(i)
        total += demand(rs[i])
        if bins[i]["kind"] != "Standard" or (
            not rs[i]["issue"] and rs[i]["fill"] >= c["threshold"]
        ):
            ids.append(i)
    if len(ids) == 1:
        return dict(fixed=fixed, smart=[])
    # Each virtual vehicle represents one separate round trip by the truck.
    count = len(ids) - 1
    mgr = pywrapcp.RoutingIndexManager(len(ids), count, 0)
    model = pywrapcp.RoutingModel(mgr)
    node = lambda x: ids[mgr.IndexToNode(x)]
    cost = model.RegisterTransitCallback(lambda x, y: distances[node(x)][node(y)])
    model.SetArcCostEvaluatorOfAllVehicles(cost)
    loads = model.RegisterUnaryTransitCallback(
        lambda x: demand(rs[node(x)]) if node(x) else 0
    )
    model.AddDimensionWithVehicleCapacity(loads, 0, [cap] * count, True, "Volume")
    params = pywrapcp.DefaultRoutingSearchParameters()
    params.first_solution_strategy = (
        routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    )
    params.local_search_metaheuristic = (
        routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    )
    params.time_limit.FromMilliseconds(260)
    # Start from the nearest feasible stop. OR-Tools can reassign trips and refine this order.
    pending = set(range(1, len(ids)))
    initial = []
    while pending:
        free = cap
        trip = []
        here = 0
        while True:
            choices = [j for j in pending if demand(rs[ids[j]]) <= free]
            if not choices:
                break
            j = min(choices, key=lambda j: (distances[here][ids[j]], j))
            here = ids[j]
            free -= demand(rs[here])
            trip.append(j)
            pending.remove(j)
        if not trip:
            raise ValueError("A single bin exceeds truck capacity")
        initial.append(trip)
    model.CloseModelWithParameters(params)
    seed_assignment = model.ReadAssignmentFromRoutes(
        initial + [[] for _ in range(count - len(initial))], True
    )
    solution = (
        model.SolveFromAssignmentWithParameters(seed_assignment, params)
        if seed_assignment
        else model.SolveWithParameters(params)
    )
    if not solution:
        raise RuntimeError("No route could be found")
    smart = []
    for v in range(count):
        x = model.Start(v)
        trip = []
        while not model.IsEnd(x):
            if node(x):
                trip.append(node(x))
            x = solution.Value(model.NextVar(x))
        if trip:
            smart.append(trip)
    assert sorted(sum(smart, [])) == ids[1:]
    assert all(sum(demand(rs[i]) for i in t) <= cap for t in smart)
    return dict(fixed=fixed, smart=smart)


@contextmanager
def database():
    with storage.connection(DB) as db:
        storage.schema(db, network)
        s = storage.get_state(db)
        if s is None:
            s = seed()
            persist(db, s)
        latest = s["records"][1]
        if (
            latest["source"] in ("ESP32", "API test")
            and latest["issue"] != "Stale reading"
            and now() - latest.get("measuredAt", latest["t"]) >= 60000
        ):
            s["records"][1] = {
                **latest,
                "issue": "Stale reading",
                "why": "No fresh ESP32 sample for 60 seconds. Check power and Wi-Fi or verify this bin.",
            }
            persist(db, s)
        yield db, s


def persist(db, s):
    s["plan"] = routes(s)
    s["rev"] = s.get("rev", 0) + 1
    storage.save(db, s, network, demand, now())


@app.get("/api/network")
def network_api():
    with database() as (db, s):
        coords = storage.sites(db)
        return jsonify(
            {**network, "bins": [{**b, "coord": coords[b["id"]]} for b in bins]}
        )


@app.get("/api/system")
def system():
    with database() as (db, s):
        dbname = "PostgreSQL + PostGIS" if db.pg else "SQLite"
        if db.pg:
            query = "SELECT current_setting('server_version'),postgis_lib_version()"
            v, g = db.execute(query).fetchone()
            dbversion = f"{v} / PostGIS {g}"
            spatial = db.execute(
                "SELECT COUNT(*) FROM bf_trips WHERE revision=? AND ST_IsValid(geom)",
                (s["rev"],),
            ).fetchone()[0]
        else:
            dbversion = sqlite3.sqlite_version
            spatial = None
        return jsonify(
            python=platform.python_version(),
            database=dbname,
            dbversion=dbversion,
            geometryCount=spatial,
            versions={n: version(n) for n in ("Flask", "osmnx", "networkx", "ortools")},
            readingCount=db.execute("SELECT COUNT(*) FROM bf_readings").fetchone()[0],
            revision=s["rev"],
            nodes=network["nodeCount"],
            edges=network["edgeCount"],
            pairs=len(bins) * (len(bins) - 1),
            solver="Google OR-Tools",
            algorithm="Guided Local Search",
            paths="Dijkstra",
            input="B01 · " + s["records"][1]["source"],
            lan=app.config.get("BIN_LAN", False),
        )


@app.before_request
def local_only():
    if request.path != "/api/readings" and request.remote_addr not in (
        "127.0.0.1",
        "::1",
        None,
    ):
        abort(403)


@app.get("/")
def dashboard():
    return (
        (ROOT / "dist/index.html")
        .read_text(encoding="utf-8")
        .replace("<head>", "<head><script>window.BINFLOW_LOCAL=true</script>")
    )


@app.get("/api/state")
def state():
    with database() as (_, s):
        return jsonify(s)


@app.post("/api/readings")
def device():
    if not hmac.compare_digest(
        request.headers.get("X-Bin-Key", "").encode(), KEY.encode()
    ):
        abort(401)
    p = request.get_json()
    check(isinstance(p, dict) and type(p.get("id")) is int and p.get("id") == 1)
    packet = p.get("packet")
    check(isinstance(packet, str) and 1 <= len(packet) <= 80)
    with database() as (db, s):
        duplicate = db.execute(
            "SELECT reading FROM bf_packets WHERE packet=?", (packet,)
        ).fetchone()
        if duplicate:
            return jsonify(json.loads(duplicate[0]))
        r = measure(p, s["records"][1]["trusted"], "ESP32")
        db.execute("INSERT INTO bf_packets VALUES(?,?)", (packet, json.dumps(r)))
        record(s, r)
        persist(db, s)
        return jsonify({k: v for k, v in r.items() if k != "revision"}), 201


@app.post("/api/action")
def change():
    a = request.get_json()
    check(isinstance(a, dict))
    op = a.get("type")
    with database() as (db, s):
        rs = s["records"]
        if op == "reset":
            s = {**seed(), "rev": s["rev"]}
            storage.reset(db)
        elif op == "config":
            c = a.get("config")
            check(isinstance(c, dict) and set(c) == set(DEFAULT))
            for k, lo, hi in [
                ("threshold", 1, 100),
                ("capacity", 120, 10000),
                ("speed", 1, 100),
                ("mileage", 0.5, 40),
                ("stop", 0, 60),
            ]:
                number(c[k], lo, hi)
            check(type(c["capacity"]) == int and type(c["threshold"]) == int)
            s["config"] = c
        elif op == "step":
            for i in range(2, len(rs)):
                r = rs[i]
                if not r["issue"]:
                    record(
                        s,
                        measure(
                            mock(i, min(97, r["fill"] + random.randint(3, 11)), now()),
                            r["trusted"],
                            "Simulation",
                        ),
                    )
        elif op == "sample":
            packets = a.get("packets")
            check(isinstance(packets, list) and 1 <= len(packets) <= 61)
            for p in packets:
                check(
                    isinstance(p, dict) and type(p.get("id")) == int and p["id"] in IDS
                )
                record(s, measure(p, rs[p["id"]]["trusted"]))
        elif op in ("collect", "verify"):
            i = a.get("id")
            check(type(i) == int and i in IDS)
            value = 0 if op == "collect" else number(a.get("fill"), 0, 100)
            note = a.get("note", "")
            check(isinstance(note, str) and len(note) <= 160)
            record(
                s,
                dict(
                    id=i,
                    t=now(),
                    fill=value,
                    trusted=value,
                    issue="",
                    why="",
                    note=note,
                    source="Collected" if op == "collect" else "Worker",
                    observed=rs[i]["t"],
                ),
            )
        else:
            abort(400)
        persist(db, s)
        return jsonify(s)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--lan", action="store_true", help="Expose only device ingestion on the LAN"
    )
    parser.add_argument(
        "--open", action="store_true", help="Launch the dashboard in your browser"
    )
    parser.add_argument(
        "--postgis", action="store_true", help="Connect to a PostGIS database"
    )
    args = parser.parse_args()
    if args.postgis and not os.getenv("BINFLOW_DATABASE_URL"):
        import getpass
        from psycopg.conninfo import make_conninfo

        print(
            "Enter your PostgreSQL connection details. Enable PostGIS in this database first."
        )
        os.environ["BINFLOW_DATABASE_URL"] = make_conninfo(
            host=input("Host [localhost] ").strip() or "localhost",
            port=input("Port [5432] ").strip() or "5432",
            dbname=input("Database [binflow] ").strip() or "binflow",
            user=input("Username [postgres] ").strip() or "postgres",
            password=getpass.getpass("Password (hidden) "),
        )

    app.config["BIN_LAN"] = args.lan
    with database() as (db, s):
        print(
            (
                "Connected to PostgreSQL + PostGIS"
                if db.pg
                else f"SQLite database at {DB}"
            ),
            flush=True,
        )
    if args.lan:
        print("Device key for this session:", KEY, flush=True)
    if args.open:
        import webbrowser, threading

        threading.Timer(1, lambda: webbrowser.open("http://127.0.0.1:5050/")).start()
    from waitress import serve

    print("BinFlow is running at http://127.0.0.1:5050/", flush=True)
    serve(app, host="0.0.0.0" if args.lan else "127.0.0.1", port=5050, threads=4)
