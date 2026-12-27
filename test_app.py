import unittest, tempfile, os
from unittest.mock import patch
from pathlib import Path
import app as a


class TestBinFlow(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        for change in (
            patch.dict(os.environ, {"BINFLOW_DATABASE_URL": ""}),
            patch.object(a, "DB", Path(tmp.name) / "test.sqlite"),
        ):
            change.start()
            self.addCleanup(change.stop)
        self.client = a.app.test_client()

    def post(self, **data):
        r = self.client.post("/api/action", json=data)
        self.assertEqual(r.status_code, 200)
        return r.get_json()

    def test_threshold_and_critical(self):
        s = a.seed()
        for i in [1, 5, 7, 11]:
            p = a.mock(i, 70, 0)
            a.record(s, a.measure(p, 69))
        self.assertIn(1, sum(a.routes(s)["smart"], []))
        s["config"]["threshold"] = 71
        for i in [5, 7, 11]:
            s["records"][i]["issue"] = "Sensor error"
        ids = sum(a.routes(s)["smart"], [])
        self.assertNotIn(1, ids)
        self.assertTrue(all(i in ids for i in (5, 7, 11)))

    def test_median_and_faults(self):
        p = a.mock(1, 80, 0)
        self.assertEqual(a.measure({**p, "u": [20, 20, 20, -1, 700]}, 79)["fill"], 80)
        self.assertEqual(a.measure({**p, "v": []}, 79)["issue"], "Sensor error")
        self.assertEqual(
            a.measure({**p, "u": [3] * 5}, 79)["issue"], "Needs verification"
        )
        self.assertEqual(a.measure(p, 23)["issue"], "Needs verification")
        self.assertEqual(a.measure({**p, "weight": 0.1}, 79)["issue"], "")
        self.assertEqual(a.measure(a.mock(1, 97, 0), 94)["issue"], "Needs verification")

    def test_age_and_lid(self):
        from unittest.mock import patch

        p = dict(id=1, u=[14] * 5, v=[14] * 5, packet="case", rssi=-56, pending=3)

        def deliver(**fields):
            r = self.client.post(
                "/api/readings", json={**p, **fields}, headers={"X-Bin-Key": a.KEY}
            )
            self.assertEqual(r.status_code, 201)
            return r.get_json()

        def get():
            return self.client.get("/api/state").get_json()

        with patch.object(a, "now", return_value=10100000):
            r = deliver(lidOpen=True)
            self.assertEqual(r["issue"], "Lid open")
            self.assertIsNone(r["fill"])
            self.assertEqual(r["trusted"], 86)
            r = deliver(packet="b", ageMs=100)
            self.assertEqual(r["rssi"], -56)
            self.assertEqual(r["pending"], 3)
            self.assertIn(1, sum(get()["plan"]["smart"], []))
        with patch.object(a, "now", return_value=10159899):
            self.assertFalse(get()["records"][1]["issue"])
        with patch.object(a, "now", return_value=10159900):
            s = get()
            self.assertEqual(s["records"][1]["issue"], "Stale reading")
            self.assertNotIn(1, sum(s["plan"]["smart"], []))
            self.assertFalse(s["history"][0]["issue"])
            rev = s["rev"]
            self.assertEqual(get()["rev"], rev)
            self.assertEqual(deliver(packet="c", ageMs=90000)["issue"], "Stale reading")
            deliver(packet="d", ageMs=0)
            self.assertIn(1, sum(get()["plan"]["smart"], []))
            self.post(type="verify", id=1, fill=20)
            self.assertTrue(deliver(packet="e", ageMs=90000)["archived"])
            self.assertEqual(get()["records"][1]["fill"], 20)

    def test_lab_failsafe(self):
        p = dict(id=5, t=a.now(), u=[], v=[], lidOpen=True)
        s = self.post(type="sample", packets=[p])
        self.assertIn(5, sum(s["plan"]["smart"], []))
        self.assertEqual(a.demand(s["records"][5]), 120)
        self.assertEqual(s["records"][5]["issue"], "Lid open")
        bad = dict(type="sample", packets=[{**p, "lidOpen": "false"}])
        self.assertEqual(self.client.post("/api/action", json=bad).status_code, 400)

    def test_capacity(self):
        for cap in [120, 250, 400, 1000]:
            s = a.seed()
            s["config"].update(capacity=cap, threshold=1)
            routes = a.routes(s)
            for key in ("smart", "fixed"):
                for t in routes[key]:
                    self.assertLessEqual(sum(a.demand(s["records"][i]) for i in t), cap)

    def test_web_actions(self):
        self.assertIn(b"BINFLOW_LOCAL", self.client.get("/").data)
        for url in ["/app.js", "/logo.svg", "/map.svg", "/style.css", "/leaflet.css"]:
            with self.client.get(url) as r:
                self.assertEqual(r.status_code, 200)
        s = self.post(
            type="sample", packets=[dict(id=1, u=[4] * 5, v=[65] * 5, actual=35)]
        )
        self.assertNotIn(1, sum(s["plan"]["smart"], []))
        s = self.post(type="verify", id=1, fill=90, note="Checked")
        self.assertIn(1, sum(s["plan"]["smart"], []))
        self.assertEqual(self.client.get("/api/state").get_json(), s)
        s = self.post(type="collect", id=1)
        self.assertEqual(s["records"][1]["fill"], 0)
        self.assertEqual(
            self.post(type="config", config={**a.DEFAULT, "capacity": 200})["config"][
                "capacity"
            ],
            200,
        )
        self.assertEqual(self.post(type="reset")["config"], a.DEFAULT)

    def test_device_and_retries(self):
        packet = dict(id=1, u=[16] * 5, v=[18] * 5, packet="demo-1")
        url = "/api/readings"
        self.assertEqual(self.client.post(url, json=packet).status_code, 401)
        for status in [201, 200]:
            r = self.client.post(url, json=packet, headers={"X-Bin-Key": a.KEY})
            self.assertEqual(r.status_code, status)
            self.assertEqual(r.get_json()["fill"], 83)
        s = self.client.get("/api/state").get_json()
        self.assertEqual(len(s["history"]), 61)
        self.assertEqual(s["records"][1]["source"], "ESP32")

    def test_reject_bad_inputs(self):
        for invalid in [
            dict(type="config", config={**a.DEFAULT, "capacity": 50}),
            dict(type="verify", id=3, fill=105),
            dict(type="sample", packets=[dict(id=1, u="bad")]),
        ]:
            self.assertEqual(
                self.client.post("/api/action", json=invalid).status_code, 400
            )
        self.assertEqual(
            self.client.get(
                "/api/state", environ_base={"REMOTE_ADDR": "192.168.0.2"}
            ).status_code,
            403,
        )


if __name__ == "__main__":
    unittest.main()
