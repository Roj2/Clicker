# Security

Anyone who can use Clicker can turn the PC off, so it is built in layers. Each layer works on its
own if another one fails.

## 1. Cloudflare Access (outside the house)

- The public hostname (e.g. `clicker.example.com`) is a Cloudflare Access application. Only the owner's email can sign in,
  using a one-time code sent by email. The session lasts as long as the
  application is set to allow (1 month here).
- The Pi is reached through a Cloudflare Tunnel that the Pi opens itself. No router port is
  forwarded, so the Pi cannot be found by scanning the internet.
- The tunnel token is readable by root only, and `cloudflared` runs as a throwaway user with no
  special rights (`deploy/cloudflared.service`).
- The service also checks the `Cf-Access-Jwt-Assertion` header itself (signature, audience,
  issuer, expiry). A request that somehow reaches the Pi without Access is refused with 403 and
  logged as `access_rejected`.
- The service only listens on `127.0.0.1`, so other machines on the home network cannot call it.

## 2. Device pairing (which phone)

- `clicker pair` on the Pi prints an 8-character code. It lasts 10 minutes and works once.
- The phone trades the code for a random 32-byte device token. The Pi stores only the token's
  SHA-256, so a copy of the database does not contain working tokens.
- Five wrong codes in a row cancel every open code.
- Devices can be removed from Settings (needs the PIN) or with `clicker devices revoke <id>`.
  Removal takes effect on the next request.

## 3. PIN (every power action and change)

- A 6-digit PIN, stored with argon2, is required for every press, hold, PIN change and
  device removal.
- Five wrong PINs lock all of these for 15 minutes. Wrong PINs and the lock are logged.
- The lockout lives in memory: a restart of the service clears it. Restarts are logged as
  `service_started`, so a lockout that ends early is visible in the activity log.
- Forgotten PIN: `clicker pin reset` on the Pi (needs physical or SSH access).

## 4. The relay itself

- The pulse length is decided by the Pi, never by the request: 500 ms press, 6 s hold, and
  anything above 8 s is refused.
- Only one press runs at a time, with a 10 s cooldown, so a double tap cannot switch the PC
  on and straight back off.
- Power on is refused while the PC shows as on, and Shut down while it shows as off. Both press the
  same button, so this stops a late press from doing the opposite.
- The GPIO pin starts low at boot and is forced low on shutdown or error.

## What is logged

Every pairing, power action, wrong PIN, lockout, PIN change, device removal, rejected request
and service start, with the device, time, IP, country and browser. The log cannot be edited
through the API and is kept for one year (at most 50,000 entries).

## Browser protections

- Every response carries a Content-Security-Policy that only allows the app's own scripts,
  styles and API (`script-src 'self'`, `connect-src 'self'`, no plugins), plus
  `frame-ancestors 'none'` / `X-Frame-Options: DENY` so no other site can embed Clicker and trick
  a tap, `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`.
- The device token is sent as an `Authorization: Bearer` header, never in a URL or a cookie.
  Header tokens cannot be sent by another website on the user's behalf (no cross-site request
  forgery). In the browser the token lives in `localStorage`; the Android app
  keeps it in secure storage (below). A stolen token alone still cannot press the button: Cloudflare
  Access and the PIN are separate layers.

## Android app

- The pairing token is encrypted with a key held in the phone's Keystore, which other apps can't read
  and which can't be copied off the phone. Backups and phone-to-phone transfer are off.
- The page reaches that storage through a message channel that exists only on the saved address. The
  Cloudflare login page and any other site don't have it.
- Only the saved address and the Cloudflare login can open inside the app, over https.
- The update check reads GitHub's public release list from the app itself, so the page's
  Content-Security-Policy still allows nothing but the Pi. The page can only ask the app to download
  a version number: the app builds the link to this project's release APK and hands it to the
  phone's browser, so a page can't make it open anything else. Android installs the APK only if it
  is signed with the same key and has a higher version, so a tampered or older APK is refused.
- Each time the app opens it asks `api.github.com` for the latest release, so GitHub sees the
  phone's IP address. Nothing else is sent: no account, address, token or device name.
- Updates must be signed with the project's permanent key. GitHub holds it as encrypted secrets that
  only the signing step and the check before it can read.
- The app adds no way around the rules above: the Pi still checks the login, the pairing and the PIN.

## The Raspberry Pi itself

`deploy/harden-pi.sh` (run once with sudo, after `install-pi.sh`) locks the Pi down:

| Area | Setting | Why |
|---|---|---|
| SSH | Keys only, no passwords, no root login, 3 tries per connection | A leaked or guessed password no longer opens the Pi. |
| Firewall (nftables) | Inbound dropped except SSH and mDNS **from the Pi's own LAN**, DHCP, ping and IPv6 neighbour discovery | Clicker needs no inbound port: it listens on 127.0.0.1 and the Cloudflare tunnel connects outwards. |
| rpcbind | Disabled | An NFS helper listening on every interface that Clicker never uses. |
| Updates | `unattended-upgrades` installs security updates daily | An always-on box should not wait for someone to patch it. |

The script refuses to run if the deploy user has no SSH key (it would lock you out) or if it
cannot work out the LAN. Only devices holding a private key listed in `~/.ssh/authorized_keys`
can log in, and only from the home network; SSH is never exposed to the internet.

**Recovery if locked out:** connect a keyboard and screen to the Pi and log in at the console
(console logins still use the password), then remove
`/etc/ssh/sshd_config.d/10-clicker-hardening.conf` and run `sudo systemctl reload ssh`.

**Back up the private key** that deploys use. Losing it with password logins off means using
the console to get back in.

## The PC

Windows Firewall blocks ping by default, so the Pi could not tell whether the PC is on. One
inbound rule allows **ICMP echo (ping) only, only from the Pi's address**:

```powershell
New-NetFirewallRule -DisplayName "Clicker ping" -Protocol ICMPv4 -IcmpType 8 -RemoteAddress <pi-ip> -Action Allow
```

Step-by-step setup, the no-PowerShell route and how to undo it are in
[deployment.md](deployment.md#let-the-pi-see-the-pc-windows-firewall). The most it reveals is
that the PC is switched on, and only to whatever device holds the Pi's
address, which a DHCP reservation for the Pi keeps fixed. No file sharing or remote desktop is
opened. The PC's network can stay on Windows' stricter "Public" profile.
