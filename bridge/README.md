# The Aulensia camera bridge

A small program that runs **on a machine inside the school** and watches the school's own cameras for a possible
accident. When it thinks something is worth a person's attention, it sends Aulensia one short sentence: what kind of
thing it saw, how sure it is, and the name of the clip it saved on that same machine.

**No video, still picture, face or name ever leaves the school.** The server refuses them even if a modified bridge
tried to send one.

---

## Why a program here at all

A school's cameras sit on the school's own network, behind the school's own router. Aulensia runs in a data centre and
cannot reach them — and should not be able to. So the watching happens on a machine the school owns, can see, and can
unplug. Only the conclusion travels.

This also means the one thing you cannot do is skip the machine. There is no cloud-only version of this feature.

---

## What you need

| | |
|---|---|
| A machine inside the school | A mini-PC is plenty — an Intel N100 or similar, 8 GB of memory. It must be on the same network as the cameras and left switched on. |
| Node 18 or newer | `node --version` |
| ffmpeg | `ffmpeg -version` |
| The camera's address, username and password | From whoever installed the cameras. |

Rough capacity on an N100-class machine: **8 to 12 cameras**. The bridge looks at four small grey frames a second per
camera, which is deliberately cheap. If you have more cameras than that, run a second bridge.

A recorder (DVR/NVR) is usually **not** a good machine to run this on — most will not let you install anything.

### Installing

```bash
# Debian, Ubuntu, Raspberry Pi OS
sudo apt update && sudo apt install -y ffmpeg nodejs

# Windows: install Node from nodejs.org and ffmpeg from ffmpeg.org, then use PowerShell
```

```bash
node bridge/index.js --check        # says whether Node and ffmpeg are ready
```

---

## Setting it up

1. In Aulensia, go to **Security devices → Cameras**. Write the camera-watching plan and have it approved — a camera
   cannot watch under a plan nobody approved. That is deliberate.
2. Add each camera. Aulensia shows a key **once** for each one. Copy it.
3. Choose **Get the bridge settings** and save the file next to the bridge as `bridge.config.json`.
4. Open that file and fill in, for each camera, the `deviceKey` you copied and the camera's own `username` and
   `password`.
5. Start it:

```bash
node bridge/index.js --config bridge.config.json
```

Try it first with `--dry-run`, which watches and prints but sends nothing.

### Leaving it running

```bash
# Linux, as a service
sudo tee /etc/systemd/system/aulensia-bridge.service >/dev/null <<'EOF'
[Unit]
Description=Aulensia camera bridge
After=network-online.target

[Service]
WorkingDirectory=/opt/aulensia
ExecStart=/usr/bin/node /opt/aulensia/bridge/index.js --config /opt/aulensia/bridge.config.json
Restart=always
RestartSec=10
User=aulensia

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl enable --now aulensia-bridge
```

---

## Which cameras work

**Anything that speaks RTSP** — which is nearly everything, including old analog cameras, as long as they go through a
recorder. Aulensia fills in the address for these makes:

| Make | Also covers |
|---|---|
| Hikvision | Most re-badged Hikvision recorders |
| Dahua | CP Plus, Imou — same firmware, same address |
| Uniview (UNV) | |
| TP-Link VIGI | |
| Reolink | Mains-powered models |
| Hanwha / Samsung Wisenet | |
| Axis, Vivotek, Bosch | |
| Anything ONVIF | Most cameras made since about 2014; the bridge asks the camera for its own address |
| Paste it yourself | Always works, for anything not listed |

### Old analog cameras

An analog camera has no network connection of its own. It reaches the world only through the **DVR** it is wired into.
So you add it in Aulensia as the **DVR's** address, with the **channel number** of the socket the camera is plugged
into. A camera on socket 5 of a Hikvision DVR at `192.168.1.10` becomes
`rtsp://…@192.168.1.10:554/Streaming/Channels/501` — Aulensia works that out for you. Most DVRs sold in the last
twelve years or so can do this.

### What genuinely cannot work

Said plainly, so nobody buys a machine and then finds out:

- **A camera that only works through its maker's phone app**, with no RTSP setting. Some Tapo, Ring, Blink and Nest
  models are like this. There is no way around it from outside the camera.
- **A camera whose admin password nobody still has.** It cannot be recovered from outside the camera; it has to be
  reset on the device.
- **A fully analog camera with no recorder.** It has to be plugged into something that can put the picture on the
  network.
- **A camera on a different network from the bridge** with no route between them.

### If a camera will not connect

```bash
ffplay "rtsp://user:password@192.168.1.64:554/Streaming/Channels/102"
```

If `ffplay` cannot open it, neither can the bridge, and the problem is the address, the password or the network — not
Aulensia. Things worth trying: the second (lighter) stream rather than the main one; `udp` instead of `tcp`; and for
Uniview, `/unicast/c1/s0/live` instead of `/media/video1`.

---

## What it watches for, and how well

It works on 160×120 grey frames, four a second. That is enough to see a shape move and nowhere near enough to see a
face — which is the point.

| | How it decides | Honest limits |
|---|---|---|
| **A possible fall** | A sizeable moving region drops quickly down the frame, then stops and stays still for about three seconds | A dropped bag or a coat falling off a hook can look similar. Somebody who falls and gets straight up is not reported. |
| **An unusual crowd** | Much more movement than is normal **for that camera**, averaged over four seconds | A PE lesson or a fire drill will set this off. It learns each camera's own normal slowly. |
| **The camera moved or was covered** | The whole picture changes at once, goes dark, or loses all detail | Lights being switched off at night looks the same. |

**It will sometimes be wrong, in both directions.** It is a prompt for a person, never a verdict. Every report waits
for somebody to look and close it — the server will not let it be otherwise. Please do not tell parents or staff that
the cameras will catch accidents; tell them the cameras may notice something sooner, and a person always checks.

### Tuning it

- **Sensitivity**, per camera in Aulensia. Lower reports more and cries wolf more.
- **Point it well.** A camera looking along a corridor sees a fall far better than one looking down from a corner.
- **Choose what each camera watches.** A playground camera set to watch for crowds will alert all through break.

### Doing better than this

If a school wants real accuracy, a pose model is the way: drop an ONNX pose model into `bridge/models/` and set
`detector: "pose"` on a camera. This keeps everything else exactly as it is — still on your machine, still a person
deciding, still nothing leaving the school. **This is not written yet**; the built-in watcher above is what ships
today, and it needs no download and no subscription.

---

## What it keeps, and where

| | |
|---|---|
| **Clips** | On this machine, in `clips/`, for `keepClipsForDays` (14 by default), then deleted automatically. |
| **Frames** | Held in memory for a moment and discarded. Never written down. |
| **What is sent** | A kind, a confidence from 0 to 1, a note, the camera's area name, and the clip's filename on this machine. That is all. |
| **What is never sent** | Video, still pictures, faces, identities, names, numbers. The server rejects any attempt. |

A reviewer who wants to see the clip opens it on this machine, where it already is.

---

## Files

| | |
|---|---|
| `index.js` | Reads the settings, runs ffmpeg per camera, reports, keeps the clips tidy |
| `detect.js` | Decides what is worth reporting. Pure functions — no camera needed to test it |
| `detect.test.js` | `node bridge/detect.test.js` — checks the behaviour against made-up frames |
| `onvif.js` | Asks a camera for its own stream address |
| `bridge.config.example.json` | What the settings file looks like |

---

## A note on faces

This bridge does not recognise anybody, and Aulensia will not accept it if you make it try: the server refuses any
field that looks like an image, a face or an embedding, and a camera that sends one has that event thrown away.

Recognising children's faces is a decision with real consequences — a Swedish school was fined for exactly this use of
attendance cameras — and it is not a decision a program should make quietly on a school's behalf. If a school wants
attendance to fill itself, Aulensia already does that with a card or a QR code at the door, with the parents' consent
and no biometrics.
