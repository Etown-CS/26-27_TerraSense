# TerraSense: Raspberry Pi Gateway

The Pi is the hub of TerraSense. Each ESP32 sensor node publishes its readings over MQTT. The Pi receives them, saves every reading to a local SQLite database, and pushes a copy to Firebase.

```
ESP32 node1 ─┐
              ├─ WiFi ─> Mosquitto (MQTT broker, port 1883) ─> terrasense_bridge.py ─┬─> SQLite (~/terrasense/readings.db)
ESP32 node2 ─┘                                                                       └─> Firebase Realtime Database
```

If the internet or Firebase is down, readings are still saved locally and re-sent automatically later.

---

## 1. What's on the Pi

| Item | Value |
|---|---|
| Hardware | Raspberry Pi (2 GB) |
| OS | Raspberry Pi OS Lite, 64-bit (no desktop) |
| Hostname | `raspberrypi` |
| Login user | `terrasense` |
| Network | WiFi (`wlan0`) on campus network EC_RESIDENT; Ethernet (`eth0`) not connected yet |
| MQTT broker | Mosquitto, port 1883 |
| Python env | `~/terrasense-venv` (paho-mqtt, firebase-admin) |
| Bridge script | `~/terrasense/terrasense_bridge.py` |
| Local database | `~/terrasense/readings.db` (SQLite) |
| Firebase key | `~/terrasense/serviceAccountKey.json` |

---

## 2. First-time setup

### 2.1 Flash and log in
1. Flash **Raspberry Pi OS Lite (64-bit)** with Raspberry Pi Imager.
2. In the Imager's settings, set the hostname, a username and password, WiFi, and enable SSH.
3. Boot the Pi and connect from your laptop:
   ```
   ssh terrasense@<pi-ip-address>
   ```

### 2.2 Install Mosquitto
```
sudo apt update
sudo apt install -y mosquitto mosquitto-clients
sudo systemctl enable mosquitto
```

For the ESP32s to connect, Mosquitto must accept connections from other devices. Create `/etc/mosquitto/conf.d/terrasense.conf`:
```
listener 1883
allow_anonymous true
```
Then restart it:
```
sudo systemctl restart mosquitto
```
> `allow_anonymous true` is fine for bench testing on a trusted network. Before real deployment, switch to a username and password (`mosquitto_passwd`).

### 2.3 Install Python packages
```
python3 -m venv ~/terrasense-venv
source ~/terrasense-venv/bin/activate
pip install paho-mqtt firebase-admin
```

### 2.4 Copy the Firebase key onto the Pi
Download the service account key from Firebase Console > Project settings > Service accounts > Generate new private key. Then either `scp` it from your laptop or paste it with nano:
```
mkdir -p ~/terrasense
nano ~/terrasense/serviceAccountKey.json
chmod 600 ~/terrasense/serviceAccountKey.json
```
> **Never commit this file to GitHub.** Add `serviceAccountKey.json` to `.gitignore`.

### 2.5 Configure the bridge
Open `~/terrasense/terrasense_bridge.py` and check the CONFIG block:
```python
MQTT_HOST = "localhost"
MQTT_TOPIC = "terrasense/+/telemetry"
DB_PATH = "~/terrasense/readings.db"
FIREBASE_MODE = "rtdb"        # "off" = local only, "rtdb" = Realtime Database, "firestore"
SERVICE_ACCOUNT_FILE = "~/terrasense/serviceAccountKey.json"
RTDB_URL = "https://terrasense-cs401-default-rtdb.firebaseio.com"
```
Tip: start with `FIREBASE_MODE = "off"` to confirm local saving works, then switch to `"rtdb"`.

---

## 3. Running it

```
source ~/terrasense-venv/bin/activate
cd ~/terrasense
python terrasense_bridge.py
```

You should see lines like:
```
Connected to MQTT broker (code: Success). Subscribing to terrasense/+/telemetry
Saved #42: {'ts': '...', 'node_id': 'node1', 'soil_pct': 31, ...}
```

The bridge currently runs in the foreground. **It stops if you close SSH or reboot the Pi**, and you need to start it again. See section 7 to make it start automatically.

### Quick tests
Watch every message arriving at the broker:
```
mosquitto_sub -h localhost -t 'terrasense/#' -v
```
Send a fake reading to confirm the bridge is working:
```
mosquitto_pub -h localhost -t terrasense/test/telemetry -m '{"node_id":"test","soil_raw":2000,"soil_pct":50,"temp_c":22.5,"humidity":60,"lux":300}'
```
Check the latest rows in the database:
```
sqlite3 ~/terrasense/readings.db "select * from readings order by id desc limit 5;"
```

---

## 4. How the ESP32s connect

- Each node publishes JSON to `terrasense/<NODE_ID>/telemetry`.
- Each ESP32 needs the Pi's **current IP** in `MQTT_BROKER_IP` in its sketch (`TerraSense_MQTT_Node.ino`) and a unique `NODE_ID` (`node1`, `node2`).
- ESP32s only work on **2.4 GHz** WiFi.
- **If the Pi's IP changes, the ESP32s stop connecting** (MQTT error `rc=-2`) until you update the IP in the sketch and re-upload. This is the main reason for the fixed-IP request to IT.

Find the Pi's current IP:
```
hostname -I
```
(Use capital `-I`. Lowercase `hostname -i` prints `127.0.1.1`, which is not the network address.)

Find the Pi's MAC addresses (for IT):
```
cat /sys/class/net/wlan0/address
cat /sys/class/net/eth0/address
```

---

## 5. The database

Table `readings` in `~/terrasense/readings.db`:

| Column | Meaning |
|---|---|
| `id` | auto-incrementing row number |
| `ts` | UTC timestamp when the Pi received the reading |
| `node_id` | which ESP32 (`node1`, `node2`) |
| `soil_raw` | raw ADC soil moisture value |
| `soil_pct` | calibrated soil moisture, 0-100% |
| `temp_c` | air temperature in °C (SHT31) |
| `humidity` | relative humidity % (SHT31) |
| `lux` | light level (BH1750) |
| `synced` | `1` = pushed to Firebase, `0` = still waiting to be sent |

Useful queries:
```
# How many readings, and how many are not yet in Firebase?
sqlite3 ~/terrasense/readings.db "select count(*), sum(synced=0) from readings;"

# Latest reading per node
sqlite3 ~/terrasense/readings.db "select node_id, max(ts) from readings group by node_id;"

# Find gaps longer than 60 minutes
sqlite3 ~/terrasense/readings.db "
select node_id, prev as last_before_gap, ts as next_reading,
       round((julianday(ts)-julianday(prev))*1440) as gap_min
from (select node_id, ts, lag(ts) over (partition by node_id order by id) as prev from readings)
where gap_min > 60;"
```
> A gap in the data does not always mean the network was down. If the Pi's IP changed, the ESP32s were pointing at the old address and could not send anything.

Back up the database to your laptop (run this on the laptop, not the Pi):
```
scp terrasense@<pi-ip-address>:~/terrasense/readings.db .
```

---

## 6. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| ESP32 prints `failed, rc=-2` | The sketch has the wrong Pi IP, or the Pi is off the network | Run `hostname -I` on the Pi, update `MQTT_BROKER_IP`, re-upload |
| No new rows in the database | Bridge not running, or ESP32s can't reach the Pi | `pgrep -af terrasense_bridge`; `systemctl status mosquitto`; check the ESP32 Serial Monitor |
| SSH says `No route to host` | The Pi's address changed or it dropped off WiFi | Check `hostname -I` and `nmcli device status` on the Pi itself |
| Pi shows "connected" but nothing can reach it | WiFi power-save, or the network dropped the Pi from its client list | See below |
| `synced` stays 0 | No internet or Firebase problem | Readings are safe locally and re-send later; check the Pi's internet |

### Checking why the Pi dropped off WiFi
```
ip -br addr show wlan0
nmcli device status
journalctl -u NetworkManager --since "3 hours ago" --no-pager | tail -60
dmesg -T | grep -i -E "wlan0|brcm|deauth|disassoc" | tail -30
```

### Reconnecting WiFi without rebooting
```
sudo nmcli device disconnect wlan0
sudo nmcli device connect wlan0
hostname -I
```

### Turning off WiFi power-save
```
iw dev wlan0 get power_save
sudo iw dev wlan0 set power_save off          # until next reboot
nmcli connection show                          # find the exact connection name
sudo nmcli connection modify "EC_RESIDENT" 802-11-wireless.powersave 2
sudo nmcli connection up "EC_RESIDENT"
```

---

## 7. Still to do

- [ ] **Run the bridge as a service** so it starts on boot (not set up yet). Suggested `/etc/systemd/system/terrasense-bridge.service`:
  ```
  [Unit]
  Description=TerraSense MQTT bridge
  After=network-online.target mosquitto.service
  Wants=network-online.target

  [Service]
  User=terrasense
  WorkingDirectory=/home/terrasense/terrasense
  ExecStart=/home/terrasense/terrasense-venv/bin/python terrasense_bridge.py
  Restart=always
  RestartSec=5

  [Install]
  WantedBy=multi-user.target
  ```
  Then:
  ```
  sudo systemctl daemon-reload
  sudo systemctl enable --now terrasense-bridge
  journalctl -u terrasense-bridge -f
  ```
- [ ] **Fixed IP / DHCP reservation** from IT (ticket sent), so the ESP32s never need re-uploading.
- [ ] **Ethernet jack** in the CS Lounge, if IT can provide one.
- [ ] **Timeout on Firebase pushes** in the bridge, so a long outage can't freeze it.
- [ ] **Turn off anonymous MQTT** and use a username and password before real deployment.
- [ ] Ask IT whether a team or department credential can replace the personal Jayweb passphrase.

---

## 8. Security notes

- Do **not** commit `serviceAccountKey.json`, WiFi passphrases, or Firebase secrets to GitHub.
- The campus WiFi passphrase is personal and tied to one student's account. Keep it out of shared code. Use placeholders in anything pushed to GitHub (`YOUR_WIFI_NAME`, `YOUR_WIFI_PASSWORD`).
- Use `chmod 600` on the Firebase key.
