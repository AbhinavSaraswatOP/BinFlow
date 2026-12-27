"""Simulate the ESP32 POST and its retry against a running Flask server."""

import getpass, json, secrets, urllib.request, urllib.error

key = getpass.getpass("Device key from the local server: ")
p = dict(
    id=1,
    simulated=True,
    packet="test-" + secrets.token_hex(8),
    deviceMs=15000,
    h=100,
    a=100,
    b=100,
    u=[17, 17, 18, 17, 91],
    v=[16.5, 17, 17, 17, 17.5],
    weight=1.2,
)
for expected in [201, 200]:
    req = urllib.request.Request(
        "http://127.0.0.1:5050/api/readings",
        data=json.dumps(p).encode(),
        headers={"Content-Type": "application/json", "X-Bin-Key": key},
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as r:
            data = json.load(r)
            print(
                "HTTP",
                r.status,
                "| Fill",
                data["fill"],
                "% |",
                data["issue"] or "Accepted",
            )
            assert r.status == expected and data["fill"] == 83
    except urllib.error.HTTPError as e:
        raise SystemExit("HTTP " + str(e.code) + ". Check the session key and port.")
print("One packet stored. Retry acknowledged without a duplicate.")
