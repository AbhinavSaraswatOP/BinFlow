# BinFlow V3.1 | Smart waste collection and dynamic routing

BMS Institute of Technology and Management · Environmental Science BCSP508 · Batch B11

Pranati Allurkar, Piyush Kumar, Abhinav Saraswat and Alija Gupta  
Guide Dr. Mohan B A

## Start here

1. Extract the entire ZIP to a writable folder, such as `C:\BinFlow`. Keep the subfolders together.
2. Install **64-bit Python 3.12** with the Python launcher on Windows. Python 3.11 is also supported by the launcher. Double-click **Start_BinFlow.bat**. The first run installs packages from the internet into a local virtual environment. The dashboard, map, fonts and road extract are bundled.
3. Wait for the terminal to show that BinFlow is running. If the browser does not open, visit [the local dashboard](http://127.0.0.1:5050/). Keep the terminal open. Press Ctrl+C there to stop. Run only one launcher at a time.
4. Click **System status** to see the active Python packages, database, hardware input, graph size and solver. Select a pair of stops to compare each direction, or export the 16 × 16 distance matrix. **Hardware lab** works without an ESP32.

Use **Start_ESP32.bat** for a physical board or **Start_PostGIS.bat** for an existing spatial database. All launchers serve the same compiled React application through Flask. Opening `dist/index.html` on its own cannot start the Python services.

For macOS or Linux, open a terminal in the extracted folder and run

```bash
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python app.py --open
```

## Where the report and PPT are implemented

Report sections 9, 10 and 14 correspond to slides 8–14 of the Review 1 presentation.

| Component | Working implementation | How to demonstrate it |
| --- | --- | --- |
| Arduino C++ and ESP32 | `firmware/SmartBin/SmartBin.ino` samples both sensors, filters distances, calculates provisional fill and queues JSON over Wi-Fi. | Open in Arduino IDE. On a connected board use Serial Monitor commands D and T. |
| HC-SR04 and VL53L0X | The sketch reads ultrasonic and ToF distances. The lab models each sensing path and faults separately. | Compare Cardboard with Stick and Sensor fault. |
| Optional HX711 and load cell | Firmware switch `USE_SCALE` and lab weight control. | In the lab, enable the scale and vary weight while holding distance constant. |
| Flask REST API | `app.py` validates readings, flags inconsistencies and saves a route on each change. | Send a lab reading, verify it in Bins, then inspect [the saved state](http://127.0.0.1:5050/api/state). |
| SQLite or PostgreSQL with PostGIS | `storage.py` uses the selected database for sites, readings, truck settings, trips and packet IDs. | System status identifies the active engine. PostGIS also stores spatial points and lines. |
| OpenStreetMap, OSMnx and NetworkX | `build_network.py` reads `roads.osm` on startup and calculates directed Dijkstra distances. | Compare two stops in System status. One-way roads can make the return distance different. |
| Google OR-Tools | `routes()` in `app.py` builds a capacity-constrained routing model. | Reduce truck capacity and check the load on each trip. |
| React.js and Leaflet | `src/main.jsx`, `src/Map.jsx` and `src/Lab.jsx` use results from Flask. | Choose Both on the map and compare distance, time, fuel, CO₂ and percentage savings. |

## Hardware simulation

**Selecting a dustbin.** The Hardware lab opens with B01’s saved reading. Choose another bin in the dropdown or select **Bins → bin ID → Test sensors**. The diagram and controls now load the selected record. For a fresh database B02 shows 43%, B03 shows 92% and B05 shows 46%. B13 has a failed sensor, so its diagram shows a dash. Its slider is a test reference only.

**Testing a change.** Select Cardboard to preview 83%. Use **Send reading** to save it, or **Restore saved reading** to discard it. Selecting another bin discards unsent changes and stops Auto send. Offline packets that were already queued retain their original bin IDs. Reconnect before refreshing or closing the page. For a saved simulation such as Stick, the diagram shows the known test level and the saved fill label shows the sensor estimate. These may differ when an object blocks a sensor.

1. Open **Hardware lab → Run self-test**. Expand any of the 12 cases to see the expected decision, then export the CSV. These tests exercise the browser logic with a 70% reference threshold without changing your current data.
2. Select **B01 → Open lid → Send reading**. The two distance readings pause. The bin cannot trigger ordinary collection until the lid closes and a good reading arrives, or a worker verifies the fill.
3. Select **Delayed packet → Send reading**. The lab simulates an 83% reading delayed by 90 seconds. **Inspect bin** shows its age and a chart of recent readings. Select **Cardboard → Send reading** for a fresh reading. With the initial threshold and trusted history, B01 returns to the plan.
4. Repeat the open-lid test on **B05 General Hospital**. The site remains mandatory. Check **Bins** to see why each stop is scheduled or skipped.
5. Scroll below the comparison table in **Overview**. The first change measures the effect of choosing fewer bins in the original ID order. The second measures the effect of changing the order and trip assignments for exactly those same bins. Both numbers depend on the scenario.

### Live hardware diagnostics

The local Flask dashboard shows the most recent ESP32 packet arrival, Wi-Fi signal in dBm, sample delay and the number of other packets waiting at transmission. Open the Serial Monitor at 115200 baud. Send **D** to print connection, queue, ToF and lid status. Send **T** to request a fresh measurement before the next scheduled sample.

The firmware reports the elapsed time between taking a measurement and transmitting it. The server uses that delay to estimate when the sample was taken. After 60 seconds without a fresh physical reading, Flask flags B01 on the next dashboard poll. This limit allows four normal 15-second sampling intervals. A reading captured before the current worker verification or emptying event is retained in history without undoing that intervention. Fixed demo snapshots do not expire automatically. Use **Delayed packet** or buffer a lab reading offline for at least 60 seconds to demonstrate expiry.

### Optional magnetic lid switch

The default sketch keeps the lid input disabled. The existing build needs no new component. For the optional sensor, use a passive normally open reed contact that closes when the magnet on the lid approaches. With power disconnected, connect one end to GPIO27 and the other to GND. Set **USE_LID_SWITCH** to **1** in the sketch and upload it. The internal pull-up sets an open contact HIGH. Closed lid should read LOW. Do not apply an external voltage to the switch.

Check both positions with **D** before a collection trial. If the lid opens while the controller collects samples, the controller discards that batch and reports the lid state. A broken wire can also show as open. Fit the magnet so the contact closes with the lid fully seated. See [Espressif's classic ESP32 GPIO reference](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html).

## Five-minute demonstration

1. Open **Overview**. The initial plan schedules 7 of 15 bins. Use **Both** on the map to compare the dashed fixed route with the blue optimized one. Open **Simulate trip** to animate the drive. This preview leaves fill readings unchanged.
2. Open **Hardware lab** with B01 selected. Choose **Cardboard**, then **Send reading**. Both sensors report 17 cm and 83% fill in a 100 cm bin. The low weight does not veto a high fill estimate.
3. Choose **Stick**. The ultrasonic path sees the stick at 4 cm, while the infrared sensor measures 65 cm. Select **Wi-Fi on** to take the simulator offline, then **Queue reading**. The dashboard retains the previous reading. Reconnect by pressing **Offline**. The buffered packet is delivered and flagged.
4. Choose **Inspect bin**. Review the raw samples, record a worker observation of 35%, and select **Verify fill**. The ordinary stop stays off the route. Change the selected bin to B05 General Hospital and send **Sensor fault**. It remains mandatory even when the sensor fails.
5. Open **Route planner**. Move the threshold and change the truck to 200 L. Each trip shows its own load. Click a trip to isolate it, or click again to restore all trips. Export the stop list and comparison CSVs. **Bins** offers a history CSV.
6. Return to **Hardware lab** for mean fill error, agreement, false positives, missed high fills and packet delivery. Each figure reflects the cases you actually sent. **Route settings** has a reset option for a fresh demo.

## Reading and routing rules

The dashboard starts with simulated locations and readings, including two inspection cases. The depot is a model collection and unloading point. None of the markers assert the presence of a municipal dustbin. B01 can receive device readings. **Simulate readings** leaves B01 and unresolved alerts alone.

* Each sensor supplies five distances in cm. At least three must be valid between 2 cm and the calibrated empty distance. The median rejects outliers. Fill equals 100 × (empty distance − median distance) / usable height, limited to 0–100%.
* With valid estimates, use their rounded mean. Differences over 15 percentage points, a jump of more than 30 points from the last trusted value, or an estimate at or above 96% require inspection. These are adjustable engineering assumptions in the source, pending field calibration. Missing or invalid data trigger a sensor error. A worker check establishes a new trusted reference.
* At exactly 70%, a verified ordinary bin qualifies under the initial threshold. Hospital, school and market stops always qualify. A fault at a mandatory stop reserves 120 L. Other loads use the ceiling of fill × 120 L / 100. Lowering the capacity splits the plan into multiple depot-to-depot trips. The minimum capacity covers one full bin.
* The fixed plan visits all bins in ID order, with unloading when necessary. A greedy route starts with the nearest eligible stop that fits in the truck and repeats until another trip is needed. OR-Tools improves this starting solution with Guided Local Search. The search has a 260 ms time budget and can produce different feasible plans. It does not prove global optimality.
* Time in minutes = 60 × distance / speed + number of stops × service minutes. Diesel in litres = distance / mileage. Estimated emissions = diesel × 2.68 kg CO₂/L. Savings use the fixed plan as denominator. Example assumptions are 22 km/h, 5 km/L, 4 minutes per stop and 1,000 L capacity. Estimates omit live traffic, idling, unloading time, turn restrictions and unexpected closures.
* In a tested reset scenario the fixed and optimized distances are 31.159 km and 11.878 km. The model estimates around 10.33 kg less CO₂. This example includes a smaller set of stops and an improved order. The reduction is specific to this chosen baseline and simulated demand. It is not a field result.

## Software and data

Flask serves the ready-built React app in `dist/`. Leaflet draws the local basemap and road paths. Each startup reads a prefiltered, drivable OpenStreetMap extract covering part of Yelahanka. OSMnx loads it, then NetworkX finds the largest strongly connected component. The 15 model bins and depot are snapped to connected road points. Dijkstra computes the 240 non-diagonal distances. Full road lengths determine the costs, with slightly simplified paths for the screen and PostGIS.

**Storage.** SQLite creates `binflow.sqlite` in the project folder. The tables are `bf_bins`, `bf_vehicle`, `bf_readings`, `bf_trips`, `bf_packets` and `bf_state`. Reading and trip history persist across restarts. The dashboard shows up to 500 recent readings. A reset clears saved readings, routes and packet records in the active database. Refreshing the page clears unsent simulated packets. The physical controller buffers up to 60 packets in RAM while powered.

**Development.** The project runs without Node.js. To edit the frontend, install Node.js and run `npm install`, `npm run build` and `npm test` from the extracted folder. Run `python -m unittest -v` in the activated Python environment for backend checks. These tests use temporary SQLite files by default. The optional `BINFLOW_TEST_DATABASE_URL` selects a dedicated PostGIS test database for the integration test, which creates and removes its own temporary schema.

Road database and basemap © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Road extract and derived routing database provided under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Third-party browser package notices are in `dist/THIRD_PARTY.txt`.

## Optional PostgreSQL and PostGIS setup

1. Use a dedicated PostgreSQL database, for example `binflow`, on a server with the PostGIS extension installed. In that database run `enable_postgis.sql` as an administrator. Give the application user permission to create and use tables in its schema.
2. Stop the SQLite server. Launch **Start_PostGIS.bat** and enter the host, port, database, user and password. The password is hidden. You can also set `BINFLOW_DATABASE_URL` in the server environment before starting Flask. That variable takes precedence if set. Keep passwords out of the project files.
3. Open **System status**. Confirm the database name, PostGIS version and count of valid route lines. The deployment stores WGS84 site points and trip lines with SRID 4326. Use `inspect_postgis.sql` in the same database to inspect them. Line lengths may differ slightly from the routing costs because display geometry is simplified.
4. For PostGIS plus a physical bin, run `Start_PostGIS.bat --lan` in Command Prompt. On Linux or macOS, run `python app.py --postgis --lan --open`. Omit `--lan` when using the simulator alone.

Each engine keeps a separate history and starts with the same sample data in an empty database. The launchers do not migrate data between engines. To return to SQLite, stop the server, clear any database URL you set and start **Start_BinFlow.bat**.

## Physical ESP32 setup

The supplied sketch targets a classic ESP32 DevKit with Arduino. Board labels vary. Check the pinout and power requirements of your particular modules before connecting them. Disconnect power while wiring and use a common ground. Use the USB-powered board and suitable, regulated module supplies. The HC-SR04 Echo output requires level conversion. **Never connect 5 V Echo directly to ESP32 GPIO.**

![ESP32 GPIO connections](wiring.svg)

| Component | Connection |
| --- | --- |
| HC-SR04 | 5 V supply, common ground, TRIG to GPIO18 |
| HC-SR04 Echo | Echo through 2.2 kΩ to GPIO19, with 3.3 kΩ from GPIO19 to GND. Nominal 5 V becomes 3 V. |
| VL53L0X breakout | Use a 3.3 V compatible breakout with 3.3 V I²C logic. SDA to GPIO21, SCL to GPIO22, GND to ground. |
| Optional lid contact | Normally open reed contact between GPIO27 and ground. The lid magnet closes the contact. |
| Optional HX711 module | Use a 3.3 V compatible module, DOUT to GPIO32 and SCK to GPIO33. Connect the load cell per its own E+, E−, A+, A− labels. |

References for voltage compatibility include [Adafruit’s HC-SR04 guide](https://learn.adafruit.com/ultrasonic-sonar-distance-sensors/pinouts) and [Espressif’s hardware FAQ](https://docs.espressif.com/projects/esp-faq/en/latest/hardware-related/hardware-design.html).

Mount the sensors at separate positions facing downward under the lid. Keep the ESP32 outside the waste zone and protected from splashes. Test in a dry, clean container with paper or sealed weights. Set HEIGHT, EMPTY_US and EMPTY_TOF in cm from actual measurements. For a load cell, install a stable platform, calibrate its signed counts per kilogram with a known mass and set USE_SCALE to 1. Power up with the platform empty for tare.

1. Use a trusted private Wi-Fi network with the laptop and ESP32 on the same LAN. Start the server with `Start_ESP32.bat` or `python app.py --lan --open`. The dashboard remains local. Only the sensor POST endpoint is exposed on the LAN.
2. In `firmware/SmartBin/SmartBin.ino`, set SSID, PASS, the server URL with the laptop's LAN IPv4 address and port 5050, and KEY using the device key printed locally. The key changes on restart unless you set the BINFLOW_KEY environment variable. Keep credentials out of submitted copies. HTTP is intended for a private demo network only.
3. Open the sketch in Arduino IDE. In Boards Manager install **esp32 by Espressif Systems** and select **ESP32 Dev Module**. The tested core was 2.0.17. Install ArduinoJson 7.3.1 and VL53L0X by Pololu 1.3.1 through Library Manager. Add HX711 by bogde 0.7.5 if using the scale. Choose the USB port, verify and upload. Open Serial Monitor at 115200 baud.
4. The device sends B01 every 15 seconds. Inspect the source column in **Bins**. Verify that B01 says ESP32. The server timestamps arrivals, retains device uptime and ignores repeated packet IDs. The firmware's status is provisional. Flask computes the final decision from raw distances and trusted history. Avoid injecting lab samples into B01 during a physical trial.
5. If disconnected, the sketch retries queued packets in order. It stops sampling when the RAM queue fills. Power loss clears RAM. Authentication failures require checking the device key, IP address and connection.

## API smoke test

The server accepts JSON arrays of centimetres. Run `python demo_device.py` from the project directory with the LAN server active. Enter the device key at the hidden prompt. This intentionally records a sample on B01 and retries the packet once. The dashboard should show a single new 83% reading labelled **API test**. This distinguishes the test script from a connected ESP32. Verify saves from the Bins screen. Run this before connecting the physical board.

## Verification notes

The software checks covered nine Python tests with SQLite and an additional integration run against PostgreSQL 17 with PostGIS 3.5. They checked the road paths, selection, capacity, sensor handling, persistence and packet retries. The compiled React dashboard was exercised in a simulated browser DOM connected to Flask, including a fault, recovery and threshold change. The 12 simulated sensor checks passed. The device API also accepted one simulated packet, acknowledged its retry and retained a single reading after restart.

Arduino CLI compiled the same sketch for the classic ESP32 Dev Module with both optional features disabled, then with the HX711 and lid input enabled together. The lab models sensor behavior and buffering. It does not execute ESP32 instructions. Check the physical enclosure, power supply, sensor calibration, optional scale, serial output and wireless connection on the assembled bin before reporting hardware results. The Windows launchers were prepared on Linux and need a Windows run.

## Troubleshooting

* **Terminal closes or setup fails** — check that 64-bit Python is installed, the folder is writable and the first run can reach the Python package index. In Command Prompt, open the extracted folder and run `Start_BinFlow.bat` to see the error.
* **Port 5050 is busy** — stop the previous BinFlow terminal first. Keep a single instance running.
* **No ESP32 packet** — confirm you used the LAN launcher. Check the laptop’s Wi-Fi IPv4 address, the device key and the module’s serial output. An HTTP 401 means the key was rejected. HTTP 201 indicates a new packet and HTTP 200 acknowledges a retry.
* **PostGIS startup fails** — confirm the database exists and run `enable_postgis.sql` there. Verify the account’s schema permissions.
