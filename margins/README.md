# Margins · Kathaquill
A private annotation archive for your own Kindle/Libby reading, designed for an
always-on Ubuntu machine such as Hatri Nexus. No subscription, cloud database,
Amazon password in the application, or full book downloads. The web dashboard
works on phones, tablets, and desktops.

## 1. Set up Hatri Nexus
Use a normal user account, not root. Clone or update Kathaquill and enter this directory:
```sh
git clone https://github.com/harshit1969/Kathaquill.git ~/Kathaquill
cd ~/Kathaquill/margins
# If already cloned, first update using git pull --ff-only.
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/playwright install --with-deps chromium
.venv/bin/python server.py init
```
Ubuntu may need `sudo apt install python3-venv` first. Browser installation may
ask for sudo to install system packages. Run the service itself without sudo.
The init command generates a unique archive password (username: **reader**).
Retrieve it locally when needed with `cat ~/.local/share/kathaquill-margins/archive-password`.
Do not paste this password or Amazon session files into chat, Git, or logs.

## 2. Connect your own Amazon account
Check that the annotations you want are visible at https://read.amazon.com/notebook.
From an Ubuntu graphical desktop, run:
```sh
.venv/bin/python server.py login
```
A Chromium window opens. Sign in directly on Amazon, complete any MFA yourself,
then press Enter in the terminal once the Notebook is visible. This saves a private
browser session, not the password.

If Nexus has no graphical desktop, you can perform the login on your own Mac
using this same directory and a Python virtual environment, install Chromium
with `.venv/bin/playwright install chromium`, and use SCP over your own private
Tailscale connection to transfer the **amazon-session.json** into
`~/.local/share/kathaquill-margins/` on Nexus. Run init on Nexus first; use
`chmod 600 ~/.local/share/kathaquill-margins/amazon-session.json`.
This is a sensitive session file: keep it only on devices you control. Amazon
may reject sessions moved between devices; if so, sign in locally on the Ubuntu
desktop instead. Never attempt to bypass MFA, CAPTCHA, or access restrictions.

Verify the first import:
```sh
.venv/bin/python server.py sync
.venv/bin/python server.py serve --no-sync
```
Open http://127.0.0.1:8766 from the same machine, sign in as 'reader' with the
archive password, and verify a known real highlight and note. Stop with Ctrl+C.
If the sync exits with code 1, inspect the dashboard's status. A partial import
does not erase any saved records.

## 3. Run automatically on boot
Create a user systemd unit (commands assume the clone is at ~/Kathaquill):
```sh
mkdir -p ~/.config/systemd/user
cat > ~/.config/systemd/user/kathaquill-margins.service <<'UNIT'
[Unit]
Description=Kathaquill Margins private Kindle archive
After=network-online.target

[Service]
Type=simple
WorkingDirectory=%h/Kathaquill/margins
ExecStart=%h/Kathaquill/margins/.venv/bin/python server.py serve
Restart=on-failure
RestartSec=30
UMask=0077

[Install]
WantedBy=default.target
UNIT
systemctl --user daemon-reload
systemctl --user enable --now kathaquill-margins.service
sudo loginctl enable-linger "$USER"
systemctl --user status kathaquill-margins.service
```
The default interval is 900 seconds after a successful scan, with a minimum
one-hour delay after a failure; scans themselves also take time. Only one service
should be running. If Amazon requests another login, stop the service, perform
step 2 again, then restart it. Avoid frequent repeated requests.

## 4. Open it on your tablet or phone
The service binds only to 127.0.0.1:8766. Use private Tailscale Serve, not Funnel
or a public Cloudflare tunnel. Inspect existing services first so you don't
replace one of them:
```sh
tailscale serve status
sudo tailscale serve --bg --https=8443 http://127.0.0.1:8766
```
Choose another unused HTTPS port if necessary. Enable Tailscale on your tablet,
open the HTTPS URL printed by Serve and use your archive credentials. Enter the
same root HTTPS URL once in **Kathaquill → Journal → Margins**.
You can bookmark the archive or add it to the tablet's home screen.

## What it saves
- Book title, author, Kindle book ID (ASIN), highlighted passage, note, location,
  highlight color when available, and local first-seen/update timestamps.
- A durable SQLite database with duplicate detection and retention across loan
  returns; imported text is never deleted because it's absent from a later scan.
- Search, book filters, annotation-type filters, sync status and JSON export.

The worker reads the rendered Kindle Notebook interface, not an official Kindle
API. The UI selectors and pagination behavior can change. It stops when blocked
and reports partial/unavailable results instead of claiming perfect synchronization.
It cannot retrieve highlights that never reached the Notebook, text Amazon
truncated, or data already removed before it was imported. Sync is periodic,
not instant; the archive dashboard requires connectivity to Nexus. Export JSON
to keep an additional offline copy. Retain data privately and do not redistribute
copyrighted passages.

## Backup and privacy
Data is stored outside the repository in `~/.local/share/kathaquill-margins/`
(or `MARGINS_DATA_DIR`). Back up the SQLite database with SQLite's backup tool
or stop the service before copying the database and its sidecar files. A JSON
export is another readable backup; never upload the session file to a cloud
drive. Server returns no cacheable private content and requires generated HTTP
Basic credentials even on the tailnet. Use HTTPS outside the same device.
