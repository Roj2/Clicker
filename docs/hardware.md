# Hardware

![Clicker's Raspberry Pi 3B in a clear case with the relay module on top](images/hardware-case.webp)

## Parts

- Raspberry Pi 3B (1 GB), Raspberry Pi OS 32-bit, on its **own 5.1 V / 2.5 A supply** plugged
  into a wall socket that stays on. Not a PC USB port: it is under-powered (Wi-Fi drops, the Pi
  throttles) and goes dead when the PC is off, which is exactly when Clicker is needed.
  Check with `vcgencmd get_throttled` — it should print `throttled=0x0`.
- Relay module **HFD4/3-S** (Vhddy): 3.3–6 V supply, high-level trigger (≥ 1.3 V on the IN pin
  switches it on), onboard driver transistor, ~40 mA coil, contacts rated 2 A / 30 V DC.
- Female–female jumper wires, and a front-panel **Y-splitter** for the PC's power-switch pins.
- A case fan on **pin 4 (5 V) and pin 6 (ground)** — leave it there; the relay uses other pins.

## This Raspberry Pi

Read from the board itself (`pinout`, `/proc/cpuinfo`, `vcgencmd`, `lscpu`) on 2026-12-06.

| | |
|---|---|
| Model | Raspberry Pi 3 Model B, **Rev 1.2** (revision code `a22082`) |
| SoC | Broadcom **BCM2837**, 4 × ARM Cortex-A53, 600–1200 MHz (64-bit CPU, running a 32-bit OS) |
| GPU | VideoCore IV (76 MB of RAM reserved for it) |
| RAM | **1 GB** LPDDR2 (≈ 920 MB usable by Linux, plus 920 MB compressed zram swap) |
| Storage | microSD, **16 GB** card (15 GB root partition, 34% used; 512 MB boot partition) |
| OS | Raspberry Pi OS 13 "Trixie", **32-bit** (armv7l), kernel 6.18 |
| Python | 3.13.5 (Clicker runs in `/opt/clicker/venv`, with the system `lgpio`) |
| Network | Wi-Fi 802.11n **2.4 GHz only** (in use, strong signal); Ethernet 100 Mbit/s (unused) |
| Bluetooth | 4.1 + BLE (unused) |
| USB | 4 × USB 2.0 |
| Video | full-size HDMI, DSI display port, CSI camera port (all unused) |
| GPIO | 40-pin header **J8** (layout below) |
| Power | micro-USB, needs **5.1 V / 2.5 A** |

Health at the time of reading: 48 °C, CPU at 1200 MHz, core 1.325 V, Clicker service active.

### Power warning

`vcgencmd get_throttled` reads the power history since boot:

| Value | Meaning |
|---|---|
| `0x0` | Healthy: never short of power since boot. |
| `0x50000` | Was short of power **at some point since boot** (seen here, during start-up), fine right now. |
| `0x50005` | Short of power **right now** and slowing itself down. |

This Pi showed `0x50005` on the PC's USB port and on a spare brick, and `0x50000` after the
latest boot. A proper **5.1 V / 2.5 A** supply (the official one, or a 2.4 A+ charger with a short,
thick cable) should bring it to `0x0`. Under-powered Pis drop Wi-Fi and can freeze — and a frozen
Pi cannot turn the PC on.

### Header layout as reported by the Pi

```
   3V3  (1) (2)  5V        ← relay VCC on pin 1
 GPIO2  (3) (4)  5V        ← fan
 GPIO3  (5) (6)  GND       ← fan
 GPIO4  (7) (8)  GPIO14
   GND  (9) (10) GPIO15    ← relay GND on pin 9
GPIO17 (11) (12) GPIO18    ← relay IN on pin 11
GPIO27 (13) (14) GND
GPIO22 (15) (16) GPIO23
   3V3 (17) (18) GPIO24
GPIO10 (19) (20) GND
 GPIO9 (21) (22) GPIO25
GPIO11 (23) (24) GPIO8
   GND (25) (26) GPIO7
 GPIO0 (27) (28) GPIO1
 GPIO5 (29) (30) GND
 GPIO6 (31) (32) GPIO12
GPIO13 (33) (34) GND
GPIO19 (35) (36) GPIO16
GPIO26 (37) (38) GPIO20
   GND (39) (40) GPIO21
```

After boot with the relay wired, `pinctrl get 17` reports `GPIO17 = output, lo`: the relay is
held off, as intended.

## Wiring

![Raspberry Pi 3B to relay wiring](images/relay-wiring.svg)

![The Pi's GPIO header with the three relay wires and the case fan plugged in](images/hardware-pi-wiring.webp)

*The finished Pi side: the three wires to the relay's IN, VCC and GND, next to the case fan's plug.*

### Finding pin 1

Hold the Pi so the **USB and Ethernet ports point to your right**. The 40-pin header then runs
along the top edge, in two rows of 20:

- **Pin 1** is the pin at the **left end of the inner row** (the row nearer the middle of the
  board). Its solder pad on the underside is **square**; every other pad is round.
- Odd pins (1, 3, 5 … 39) are the inner row; even pins (2, 4, 6 … 40) are the outer row, along
  the board edge.
- Count in pairs from the left: column 1 = pins 1/2, column 2 = pins 3/4, column 3 = pins 5/6,
  and so on.

```
                outer row (board edge)
           col:  1     2     3     4     5     6
              ┌─────┬─────┬─────┬─────┬─────┬─────┬──── … ──┐
              │  2  │  4  │  6  │  8  │ 10  │ 12  │         │
              │ 5V! │ fan │ fan │GP14 │GP15 │GP18 │         │
              ├─────┼─────┼─────┼─────┼─────┼─────┼──── … ──┤
              │ [1] │  3  │  5  │  7  │ [9] │[11] │         │
              │3.3V │ GP2 │ GP3 │ GP4 │ GND │GP17 │         │
              └─────┴─────┴─────┴─────┴─────┴─────┴──── … ──┘
                inner row                         USB / Ethernet →

              [1]  → relay VCC   (3.3 V)
              [9]  → relay GND   (ground)
              [11] → relay IN    (GPIO17, the signal)        GP = GPIO
```

| Relay pin | Raspberry Pi pin | Where it is | Suggested wire colour |
|---|---|---|---|
| **VCC** | **Pin 1** — 3.3 V | inner row, column 1 | orange / red |
| **GND** | **Pin 9** — ground | inner row, column 5 | black / brown |
| **IN** | **Pin 11** — GPIO17 | inner row, column 6 | green / any other |
| NO + COM | — | screw terminals on the relay | to the PC's PWR_SW pins, **after** the bench test |
| NC | — | screw terminal | unused |

The relay's own header is labelled **IN · VCC · GND** (left to right on the module), so the three
jumpers run straight across.

### Step by step

1. **Power the Pi off** and unplug it. Never wire a live header.
2. Find pin 1 as above. Put a female–female jumper on **pin 1** and the other end on the relay's
   **VCC**.
3. Count to column 5 on the inner row: **pin 9**. Jumper it to the relay's **GND**.
4. Count to column 6 on the inner row: **pin 11**. Jumper it to the relay's **IN**.
5. Double-check: the fan is still on **pins 4 and 6** as before, nothing new on **pin 2** (5 V),
   no jumper bridging two pins, and the relay's NO/COM terminals not yet connected to anything.
6. Power the Pi on. On the Pi, `pinout` prints the same layout for this exact board if you want
   to confirm, and the relay's LED should stay **off**.

### Why these pins

- **3.3 V, not 5 V:** the relay coil is a 3 V part, and the module triggers from the Pi's 3.3 V
  logic.
- **Pin 9 for ground:** the case fan already uses pin 4 (5 V) and pin 6 (ground). Pin 9 is
  another ground, and it keeps all three relay wires together on the inner row (1, 9, 11).
  Other grounds, if ever needed: 14, 20, 25, 30, 34, 39.
- **GPIO17 on purpose:** it is pulled low through boot. Do **not** move the relay to GPIO0–8 —
  those default high while the Pi boots, which would press the PC's power button on every Pi
  restart.
- The PC power switch is a low-voltage signal that the button shorts briefly; the relay simply
  does the same. Nothing here touches mains power.
- The case button keeps working because the relay is wired in parallel with it.

Pinout references: physical pin 1 = 3.3 V, pins 6 and 9 = ground, pin 11 = GPIO17 on the standard
40-pin header (same on every 40-pin Raspberry Pi). Sources:
[gpiozero `pinout`](https://gpiozero.readthedocs.io/en/master/cli_pinout.html),
[SparkFun GPIO pinout](https://learn.sparkfun.com/tutorials/raspberry-gpio/gpio-pinout),
[Pi4J Raspberry Pi 3B pin numbering](https://pi4j.com/1.4/pins/rpi-3b.html).

## Bench test — before connecting to the PC

With the relay **not** connected to the PC, a multimeter on continuity (beep) mode across
**NO** and **COM**:

| Step | Expected |
|---|---|
| Pi powered, service running, nothing pressed | Silent. Relay LED off. |
| Press Power on in the app | One click and a short beep (½ s). |
| Force off in the app | Click, then a continuous beep for 6 s, then a click. |
| `sudo reboot` the Pi, watch through the whole boot | **Silent the whole time.** |
| `sudo systemctl restart clicker` | Silent. |
| Pull the Pi's power mid-press, power it back | Silent after power returns. |

Any beep during a reboot or restart means the relay would press the PC's button: stop and check
the IN wire is on pin 11 (GPIO17).

### Bench test results — 2026-12-06

Relay wired to pins 1 / 9 / 11, not connected to the PC, multimeter in continuity mode on NO–COM.
GPIO17 was sampled on the Pi every 50 ms during the test.

| Check | Pi side (GPIO17) | Meter / relay | Result |
|---|---|---|---|
| Power on | one high pulse, 0.48 s | one click, one short beep | pass |
| Force off | one high pulse, 5.94 s, unbroken | click, continuous beep, click | pass |
| Shut down (press while on) | one high pulse, 0.46 s | one short beep | pass |
| 3 × `systemctl restart clicker` | stayed output, low | silent | pass |
| Full reboot | input pulled low during boot, then output low | silent | pass |

During the force-off checks the meter beeped "tit … tiiiit" although the Pi's pulse was one
unbroken hold; touching the probes together gave the same stutter, so it was the **meter's low
battery**, not the relay. A weak meter battery is the first thing to rule out if this happens.

**Retest with a new meter (UNI-T UT890C):** every check beeped without a break, which confirms the
stutter came from the old meter.

## Connecting to the PC

![Relay and case button sharing the motherboard power switch](images/pc-power-splitter.svg)

![The finished splitter: the case's POWER SW plug, two leads to the motherboard, and the black wire to the relay](images/hardware-power-switch.webp)

*The finished splitter: the case's **POWER SW** plug sits on the two male halves, the female
halves go on the motherboard's PWR_SW pins, and the black cable runs to the relay.*

The relay is wired **in parallel** with the case's power button, so both keep working: the button
as before, the relay from the app. Nothing on the case cable is cut.

**Make two leads:** take two **female–male Dupont jumpers** and cut each one in the middle. Each
jumper gives a **female half** (goes on a motherboard pin) and a **male half** (goes into the
case's plug). Strip about 5 mm from both cut ends.

| Lead | Female half | Male half | Both cut ends |
|---|---|---|---|
| A | on one **PWR_SW** pin of F_PANEL (the header pins are male) | into one of the case's **POWER SW** female Dupont connectors | under the relay's **NO** screw |
| B | on the other **PWR_SW** pin | into the other POWER SW female connector | under the relay's **COM** screw |

Polarity does not matter: PWR_SW is just two pins that the button shorts together. **NC** stays
unused. Front-panel leads use 2.54 mm Dupont-style female housings (often two single-pin ones
labelled POWER SW), the same pitch as the motherboard header, so standard Dupont jumpers fit both.

1. Shut the PC down, switch the PSU off at the back and unplug it.
2. Find the front-panel header's `PWR_SW` (or `PWRBTN`) pair in the motherboard manual and pull
   the case's "POWER SW" plug off it.
3. Push the two female Dupont ends onto the PWR_SW pins.
4. Under each screw clamp both cut ends of one lead (lead A under NO, lead B under COM). Twist
   the strands, tighten, and give each wire a gentle tug.
5. Push the case's own **POWER SW** female Dupont connectors onto the two male Duponts. Insulate the male pins (heat
   shrink or tape) so they cannot touch anything metal.
6. Plug the PSU back in and switch it on. Press the **case button** once: the PC should start as
   usual. Shut it down from Windows.
7. Then one supervised **Power on** from the app.

### First weeks on the PC — 2026-12-12 to 2026-12-15

Every press from the phone was compared with Windows' System event log:

| Press | Windows | Result |
|---|---|---|
| Power on (7 times) | started 15–20 s later | pass |
| Shut down (4 times) | clean shutdown started by the power button within 5 s | pass |
| Force off | stopped without shutting down (Kernel-Power 41, as expected) | pass |

Windows also logged five unexpected shutdowns with no press near them, and the Pi restarted at the
same times: house power cuts, not Clicker. The Pi lost power too, so the activity log shows a cut
like this only as **Clicker started** when the power comes back.

