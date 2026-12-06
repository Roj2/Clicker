# Deployment

The Pi runs the service; this PC builds and ships it. Day-to-day deploys need no password.

In the commands below, replace `<user>` with the Pi's login name, `<pi-ip>` with the Pi's address
on your home network and `<pc-ip>` with the PC's. On Windows, run the `bash` blocks in **Git Bash**.

## Before you start

**You need:** a Raspberry Pi with the 40-pin header (built and tested on a Pi 3B), a 5.1 V / 2.5 A
supply plugged into the wall, a 3.3 V high-level-trigger relay module, and a PC with Git, an
SSH client and **Node.js 24 or newer**. Wiring is in [hardware.md](hardware.md).

1. **Get the code** on the PC: `git clone` this repository and open a terminal in its folder.
2. **Write the SD card** with [Raspberry Pi Imager](https://www.raspberrypi.com/software/): choose
   Raspberry Pi OS and, under *Customisation*, set a hostname, a username and a strong password,
   your Wi-Fi (a Pi 3B only sees **2.4 GHz** networks), and turn **SSH on**.
3. **Boot the Pi** and find its address in your router's device list. Give it a DHCP reservation
   so the address never changes.
4. **Create an SSH key on the PC.** Deploys log in with it instead of a password:

   ```bash
   ssh-keygen -t ed25519 -C "clicker-deploy" -f ~/.ssh/id_ed25519_clicker
   ```

   Press Enter for no passphrase if `scripts/deploy.sh` should run unattended, and keep a backup
   of the private key (the file without `.pub`).
5. **Copy the public half to the Pi** (asks for the Pi password):

   ```bash
   cat ~/.ssh/id_ed25519_clicker.pub | ssh <user>@<pi-ip> "mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys"
   ```

6. **Check it works.** This must print `ok` without asking for a password:

   ```bash
   ssh -i ~/.ssh/id_ed25519_clicker -o BatchMode=yes <user>@<pi-ip> echo ok
   ```

The key has its own file name, so every `ssh` command needs `-i ~/.ssh/id_ed25519_clicker`. After
hardening, a command without it is refused (`Permission denied (publickey)`).

Then work down this page in order: set up the Pi, deploy, let the Pi see the PC, harden the Pi,
then put it online with Cloudflare.

## One-time setup on the Pi

From the PC, in the repository folder. This copies the setup files, then runs them (asks for the Pi
password once, for `sudo`):

```bash
scp -i ~/.ssh/id_ed25519_clicker -r deploy <user>@<pi-ip>:~/clicker-deploy
ssh -i ~/.ssh/id_ed25519_clicker -t <user>@<pi-ip> "sudo bash ~/clicker-deploy/install-pi.sh <user>"
```

It installs `python3-venv` and `python3-lgpio`, creates a locked-down `clicker` service user in
the `gpio` group, and sets up:

| Path | Owner | Contents |
|---|---|---|
| `/opt/clicker/` | `<user>` | `venv/` and the deployed `app/` |
| `/var/lib/clicker/` | `clicker` (2770) | the SQLite database |
| `/etc/clicker/config.toml` | `root:clicker` (640) | settings (see `deploy/config.toml.example`) |
| `/etc/systemd/system/clicker.service` | root | the service (listens on 127.0.0.1:8080 only) |
| `/etc/sudoers.d/clicker` | root | `<user>` may restart the service and run the CLI as `clicker` — nothing else |
| `/usr/local/bin/clicker` | root | the `clicker` command |

## Deploy

```bash
npm --prefix frontend install                              # once
echo 'CLICKER_PI=<user>@<pi-ip>' > scripts/deploy.local   # once; gitignored
scripts/deploy.sh
```

Builds the web UI, copies the backend and build to `/opt/clicker/app.new`, installs it into the
venv, swaps it in (keeping `app.old`), restarts the service and waits for `/api/health`.

## Let the Pi see the PC (Windows Firewall)

Clicker shows whether the PC is on by pinging it from the Pi. Windows blocks ping by default, so
without this step the app shows **Unknown** (presses still work, but cannot be confirmed). The
rule below allows **ping only, and only from the Pi's address**: no file sharing, no remote
desktop, nothing else is opened.

1. Give the PC and the Pi fixed addresses (a DHCP reservation on the router) so the rule and the
   Pi's `pc-ip` setting stay valid.
2. Open PowerShell **as administrator**: press **Win + X** → **Terminal (Admin)** (or Start →
   type `powershell` → right-click → **Run as administrator**). The window title must say
   *Administrator*, otherwise the command fails with "Access is denied".
3. Paste **only** this line (no `PS C:\>` prompt in front), with the Pi's address:

   ```powershell
   New-NetFirewallRule -DisplayName "Clicker ping" -Protocol ICMPv4 -IcmpType 8 -RemoteAddress <pi-ip> -Action Allow
   ```

   It prints the new rule, including `Enabled : True` and `Action : Allow`.
4. Check it from the Pi, then tell Clicker the PC's address:

   ```bash
   ssh -i ~/.ssh/id_ed25519_clicker <user>@<pi-ip> "ping -c 2 <pc-ip> && clicker config set pc-ip <pc-ip>"
   ```

   Within 10 seconds the app shows **On**.

**Without PowerShell:** Windows Security → Firewall & network protection → Advanced settings →
Inbound Rules → New Rule… → Custom → All programs → Protocol type **ICMPv4** → Customize →
**Echo Request** → remote IP addresses: **These IP addresses** → add the Pi's address → Allow →
all profiles → name it *Clicker ping*.

**Undo:** `Remove-NetFirewallRule -DisplayName "Clicker ping"` (admin PowerShell).

**Check it exists:** `Get-NetFirewallRule -DisplayName "Clicker ping"` (no admin needed).

The PC's network can stay on Windows' stricter **Public** profile; the rule applies to every
profile. On a Linux or macOS PC, ping is normally answered already and nothing needs changing.

## Harden the Pi (once, after setup)

1. Change the Pi password first (it still guards console logins): `ssh -i ~/.ssh/id_ed25519_clicker -t <user>@<pi-ip> passwd`
2. Copy and run the hardening script:

   ```bash
   scp -i ~/.ssh/id_ed25519_clicker deploy/harden-pi.sh <user>@<pi-ip>:~/clicker-deploy/
   ssh -i ~/.ssh/id_ed25519_clicker -t <user>@<pi-ip> "sudo bash ~/clicker-deploy/harden-pi.sh <user>"
   ```

3. **Keep that session open** and, from a new terminal, check a fresh key login still works:
   `ssh -i ~/.ssh/id_ed25519_clicker <user>@<pi-ip> echo ok`. Details in `docs/security.md`.

## Cloudflare Tunnel and Access

This makes the app reachable from anywhere at `https://clicker.example.com`, behind an email login.
You need a domain whose DNS is on Cloudflare and the free Zero Trust plan. Replace
`clicker.example.com` with your own address. Cloudflare moves its menus around, so names may differ
slightly.

Follow the order below. The login exists and the Pi enforces it **before** the address goes online,
so the app is never public without it.

### 1. Create the login (Access)

In the Cloudflare dashboard, open **Zero Trust**:

1. **Integrations → Identity providers**: add **One-time PIN**. New accounts may not have it.
2. **Access → Applications**: add a **self-hosted** application for `clicker.example.com`, with the
   path left empty so it covers everything.
3. Give it one policy: action **Allow**, include **Emails**, and only your own address.
4. Under login methods, turn off "Accept all", select only **One-time PIN**, and turn on instant
   authentication. The session duration (24 hours here) is how often you log in again.
5. Save, then note two values. Neither is a secret:
   - the **AUD tag**, in the application's *Additional settings*
   - your **team domain**, `<team>.cloudflareaccess.com`, in Zero Trust **Settings**

### 2. Make the Pi require that login

From here on, the app answers only requests that came through the login, so the SSH forward under
[Open the app without Cloudflare](#open-the-app-without-cloudflare) stops working.

```bash
ssh -i ~/.ssh/id_ed25519_clicker -t <user>@<pi-ip> "sudo nano /etc/clicker/config.toml"
```

Change these three lines (no `https://` in the team domain):

```toml
access_enabled = true
access_team_domain = "<team>.cloudflareaccess.com"
access_aud = "<AUD tag>"
```

Restart, then check that a request without a login is refused. This must print `403`:

```bash
ssh -i ~/.ssh/id_ed25519_clicker <user>@<pi-ip> "sudo systemctl restart clicker && sleep 5 && curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/api/status"
```

### 3. Connect the tunnel

1. In the dashboard, open **Networking → Tunnels** and create a **Cloudflared** tunnel named
   `clicker`. Copy the install command it shows, but don't run it. The long `eyJ…` text in it is the
   tunnel **token**. Treat it like a password: anyone who has it can run your tunnel.
2. Download `cloudflared` from its
   [releases page](https://github.com/cloudflare/cloudflared/releases) and compare its SHA-256
   with the one listed there. Use `cloudflared-linux-armhf.deb` for 32-bit Raspberry Pi OS and
   `cloudflared-linux-arm64.deb` for 64-bit (`dpkg --print-architecture` on the Pi tells you which).
3. Copy it to the Pi with the setup files and run the installer. Paste the copied command when it
   asks for the token; nothing shows as you paste.

   ```bash
   scp -i ~/.ssh/id_ed25519_clicker cloudflared-linux-armhf.deb deploy/install-tunnel.sh deploy/cloudflared.service <user>@<pi-ip>:~/clicker-deploy/
   ssh -i ~/.ssh/id_ed25519_clicker -t <user>@<pi-ip> "sudo bash ~/clicker-deploy/install-tunnel.sh ~/clicker-deploy/cloudflared-linux-armhf.deb"
   ```

   It ends with `Tunnel connected: active`. The installer refuses to run if step 2 was skipped.

### 4. Publish the address

In the tunnel's **Routes**, add a **Published application**: subdomain `clicker`, your domain, an
empty path, and the service URL `http://127.0.0.1:8080`. Cloudflare creates the DNS record.

### 5. Check it

```bash
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://clicker.example.com/api/status
```

This must print `302` and an address on `<team>.cloudflareaccess.com`. Then, on the phone with Wi-Fi
off, open the site, log in with the emailed code, and pair with a code from `clicker pair`.

If the address "can't be found", something may have looked it up before it existed. DNS servers can
remember that for up to 30 minutes.

### Looking after the tunnel

- **Logs:** `sudo journalctl -u cloudflared -n 30`
- **Update:** `cloudflared` does not update itself here. Copy a newer `.deb` to the Pi, then run
  `sudo dpkg -i <file>.deb && sudo systemctl restart cloudflared`.
- **Token leaked:** refresh the token in the tunnel's settings, then run `install-tunnel.sh` again
  with the new one.
- **Take it offline:** `sudo systemctl disable --now cloudflared`

### Open the app without Cloudflare

While `access_enabled` is `false`, you can reach the app from the PC by forwarding it over SSH:

```bash
ssh -i ~/.ssh/id_ed25519_clicker -N -L 127.0.0.1:8081:127.0.0.1:8080 <user>@<pi-ip>
# then open http://127.0.0.1:8081
```

## On the Pi

```bash
clicker pair                       # one-time code for a new phone or browser
clicker devices list | revoke <id>
clicker pin reset                  # forgotten PIN
clicker audit tail -n 20
clicker config set pc-ip 192.168.1.20
journalctl -u clicker -n 50        # service logs
```
