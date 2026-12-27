"""Integration tests for file persistence, network generation and the selected DB engine."""

import unittest, os, tempfile
from pathlib import Path
from unittest.mock import patch
import app as a


class TestIntegration(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        dbpatch = patch.object(a, "DB", Path(self.temp.name) / "binflow.sqlite")
        dbpatch.start()
        self.addCleanup(dbpatch.stop)
        url = os.environ.get("BINFLOW_TEST_DATABASE_URL", "")
        if url:
            import psycopg, uuid

            schema = "bf_test_" + uuid.uuid4().hex
            admin = psycopg.connect(url, autocommit=True)
            self.addCleanup(admin.close)
            admin.execute("CREATE SCHEMA " + schema)
            self.addCleanup(admin.execute, "DROP SCHEMA " + schema + " CASCADE")
            url = psycopg.conninfo.make_conninfo(
                url, options="-c search_path=" + schema + ",public"
            )
        env = patch.dict(os.environ, {"BINFLOW_DATABASE_URL": url})
        env.start()
        self.addCleanup(env.stop)
        self.client = a.app.test_client()

    def test_database_network_and_routes(self):
        graph = self.client.get("/api/network").get_json()
        sys = self.client.get("/api/system").get_json()
        self.assertEqual(sys["readingCount"], 60)
        self.assertEqual(sys["pairs"], 240)
        self.assertEqual(len(graph["bins"]), 16)
        self.assertGreater(sys["nodes"], 4000)
        for i in range(16):
            for j in range(16):
                if i == j:
                    continue
                self.assertGreater(graph["dist"][i][j], 0)
                self.assertEqual(graph["paths"][i][j][0], graph["bins"][i]["coord"])
                self.assertEqual(graph["paths"][i][j][-1], graph["bins"][j]["coord"])
        state = self.client.get("/api/state").get_json()
        print("Database:", sys["database"], sys["dbversion"], "Plan:", state["plan"])
        self.assertEqual(len(sum(state["plan"]["smart"], [])), 7)
        for strategy, plans in state["plan"].items():
            m = sum(a.distances[i][j] for t in plans for i, j in zip([0] + t, t + [0]))
            print(strategy, m, "m")
            self.assertGreater(m, 0)
        with a.database() as (db, s):
            self.assertEqual(
                db.execute("SELECT COUNT(*) FROM bf_vehicle").fetchone()[0], 1
            )
            self.assertEqual(
                db.execute(
                    "SELECT COUNT(*) FROM bf_trips WHERE load_l > capacity_l"
                ).fetchone()[0],
                0,
            )
            self.assertEqual(
                db.execute("SELECT COUNT(*) FROM bf_bins").fetchone()[0], 16
            )
            if db.pg:
                self.assertEqual(
                    db.execute(
                        "SELECT count(*) FROM bf_bins WHERE ST_SRID(geom)=4326"
                    ).fetchone()[0],
                    16,
                )
                self.assertEqual(
                    sys["geometryCount"], sum(len(t) for t in s["plan"].values())
                )
                self.assertGreater(
                    db.execute(
                        "SELECT SUM(ST_Length(geom::geography)) FROM bf_trips WHERE strategy='smart'"
                    ).fetchone()[0],
                    10000,
                )
        changed = self.client.post(
            "/api/action", json=dict(type="verify", id=1, fill=15)
        ).get_json()
        self.assertNotIn(1, sum(changed["plan"]["smart"], []))
        self.assertEqual(self.client.get("/api/system").get_json()["readingCount"], 61)
        self.assertEqual(self.client.get("/api/state").get_json(), changed)


if __name__ == "__main__":
    unittest.main()
