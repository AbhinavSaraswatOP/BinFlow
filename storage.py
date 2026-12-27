"""Transactional prototype storage. Set BINFLOW_DATABASE_URL for a separate PostGIS deployment."""

import json, os, sqlite3
from contextlib import contextmanager


class SQL:
    def __init__(self, db, pg):
        self.db, self.pg = db, pg

    def execute(self, stmt, args=()):
        return self.db.execute(stmt.replace("?", "%s") if self.pg else stmt, args)

    def many(self, stmt, items):
        if not items:
            return
        with_cursor = self.db.cursor()
        try:
            with_cursor.executemany(stmt.replace("?", "%s") if self.pg else stmt, items)
        finally:
            with_cursor.close()


@contextmanager
def connection(filename):
    url = os.getenv("BINFLOW_DATABASE_URL")
    if url:
        import psycopg

        db = psycopg.connect(url, connect_timeout=8)
    else:
        db = sqlite3.connect(filename, timeout=20)
    q = SQL(db, bool(url))
    try:
        if q.pg:
            db.execute("SELECT pg_advisory_xact_lock(8182508)")
        else:
            db.execute("PRAGMA foreign_keys=ON")
            db.execute("BEGIN IMMEDIATE")
        yield q
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def schema(q, network):
    # Skip DDL and site writes on normal polling requests.
    if q.pg:
        if q.execute(
            "SELECT to_regclass(quote_ident(current_schema()) || '.bf_state')"
        ).fetchone()[0]:
            return
    elif q.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='bf_state'"
    ).fetchone():
        return
    if q.pg:
        # An administrator must first enable the PostGIS extension in this database.
        q.execute("SELECT PostGIS_Version()")
    point = ", geom geometry(Point,4326)" if q.pg else ""
    line = ", geom geometry(LineString,4326)" if q.pg else ""
    for stmt in [
        "CREATE TABLE IF NOT EXISTS bf_state (id INTEGER PRIMARY KEY, data TEXT NOT NULL)",
        "CREATE TABLE IF NOT EXISTS bf_packets (packet TEXT PRIMARY KEY, reading TEXT NOT NULL)",
        f"CREATE TABLE IF NOT EXISTS bf_bins (id INTEGER PRIMARY KEY, name TEXT, lat DOUBLE PRECISION, lon DOUBLE PRECISION, kind TEXT, volume INTEGER{point})",
        "CREATE TABLE IF NOT EXISTS bf_vehicle (id INTEGER PRIMARY KEY, capacity_l INTEGER, speed_kmh DOUBLE PRECISION,mileage_kmpl DOUBLE PRECISION,service_min DOUBLE PRECISION,threshold_pct INTEGER)",
        "CREATE TABLE IF NOT EXISTS bf_readings (revision BIGINT, ordinal INTEGER, bin_id INTEGER REFERENCES bf_bins(id), timestamp_ms BIGINT, source TEXT, fill_pct DOUBLE PRECISION, status TEXT, weight_kg DOUBLE PRECISION, data TEXT NOT NULL, PRIMARY KEY(revision,ordinal))",
        "CREATE INDEX IF NOT EXISTS bf_history ON bf_readings(bin_id,timestamp_ms)",
        f"CREATE TABLE IF NOT EXISTS bf_trips (revision BIGINT, strategy TEXT, trip_no INTEGER, vehicle_id INTEGER REFERENCES bf_vehicle(id), capacity_l INTEGER, load_l INTEGER, distance_m INTEGER, stops TEXT, created_ms BIGINT{line}, PRIMARY KEY(revision,strategy,trip_no))",
    ]:
        q.execute(stmt)
    if q.pg:
        q.execute(
            "CREATE INDEX IF NOT EXISTS bf_site_location ON bf_bins USING gist (geom)"
        )
    site_rows = []
    for b in network["bins"]:
        y, x = b["coord"]
        site_rows.append(
            (b["id"], b["name"], y, x, b["kind"], b["volume"])
            + ((x, y) if q.pg else ())
        )
    loc = ", ST_SetSRID(ST_MakePoint(?,?),4326)" if q.pg else ""
    change = ",geom=excluded.geom" if q.pg else ""
    q.many(
        "INSERT INTO bf_bins VALUES (?,?,?,?,?,?"
        + loc
        + ") ON CONFLICT(id) DO UPDATE SET name=excluded.name, lat=excluded.lat,lon=excluded.lon,kind=excluded.kind,volume=excluded.volume"
        + change,
        site_rows,
    )


def get_state(q):
    row = q.execute("SELECT data FROM bf_state WHERE id=1").fetchone()
    if not row:
        return None
    s = json.loads(row[0])
    s["history"] = [
        json.loads(r[0])
        for r in q.execute(
            "SELECT data FROM bf_readings ORDER BY revision DESC, ordinal LIMIT 500"
        ).fetchall()
    ]
    return s


def reset(q):
    for t in ["bf_readings", "bf_trips", "bf_packets"]:
        q.execute("DELETE FROM " + t)


def save(q, s, network, demand, created):
    c = s["config"]
    rev = s["rev"]
    q.execute(
        "INSERT INTO bf_vehicle VALUES(1,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET capacity_l=excluded.capacity_l,speed_kmh=excluded.speed_kmh,mileage_kmpl=excluded.mileage_kmpl,service_min=excluded.service_min,threshold_pct=excluded.threshold_pct",
        (c["capacity"], c["speed"], c["mileage"], c["stop"], c["threshold"]),
    )
    events = []
    for i, r in enumerate(s["history"]):
        if "revision" in r:
            break
        r["revision"] = rev
        status = r["issue"] or (
            "FULL"
            if r["fill"] >= c["threshold"]
            else "NORMAL" if r["fill"] >= 5 else "EMPTY"
        )
        events.append(
            (
                rev,
                i,
                r["id"],
                int(r["t"]),
                r["source"],
                r["fill"],
                status.upper().replace(" ", "_"),
                r.get("weight"),
                json.dumps(r, allow_nan=False),
            )
        )
    q.many("INSERT INTO bf_readings VALUES (?,?,?,?,?,?,?,?,?)", events)
    for strategy, plans in s["plan"].items():
        for idx, t in enumerate(plans, 1):
            order = [0, *t, 0]
            legs = list(zip(order, order[1:]))
            meters = sum(network["dist"][i][j] for i, j in legs)
            load = sum(demand(s["records"][i]) for i in t)
            params = (
                rev,
                strategy,
                idx,
                1,
                c["capacity"],
                load,
                meters,
                json.dumps(order),
                created,
            )
            suffix = ""
            if q.pg:
                coords = [[x, y] for i, j in legs for y, x in network["paths"][i][j]]
                suffix = ",ST_SetSRID(ST_GeomFromGeoJSON(?),4326)"
                params += (json.dumps({"type": "LineString", "coordinates": coords}),)
            q.execute(
                "INSERT INTO bf_trips VALUES(?,?,?,?,?,?,?,?,?" + suffix + ")", params
            )
    # Current status has a separate snapshot so expiry never alters historic sensor evidence.
    state = {k: v for k, v in s.items() if k != "history"}
    q.execute(
        "INSERT INTO bf_state VALUES (1,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
        (json.dumps(state, allow_nan=False),),
    )


def sites(q):
    query = (
        "SELECT id,ST_Y(geom),ST_X(geom) FROM bf_bins ORDER BY id"
        if q.pg
        else "SELECT id,lat,lon FROM bf_bins ORDER BY id"
    )
    return {i: [lat, lon] for i, lat, lon in q.execute(query).fetchall()}
