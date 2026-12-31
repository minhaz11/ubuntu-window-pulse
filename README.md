# Window Pulse for Ubuntu

Window Pulse shows live CPU and RAM usage beside each application's window controls. It runs independently of [Desk Pulse](https://github.com/minhaz11/ubuntu-desk-pulse), which shows system-wide usage on the desktop and in the top bar.

![GNOME test window with Window Pulse](preview.png)

The readout follows your GNOME light or dark appearance. The chip and memory icons distinguish the metrics, and the divider stays in place as the numbers change.

## Installation guide

### 1. Check compatibility

Open Terminal in your Ubuntu desktop session and run the following commands.

```sh
gnome-shell --version
/usr/bin/python3 --version
```

This extension targets **GNOME Shell 50.x**. Check the Shell version even if you know your Ubuntu version. The collector uses the Python 3 standard library and needs no pip packages. Run all `gnome-extensions` commands as your desktop user without `sudo`.

### 2. Get the extension ZIP

**Already have `window-pulse@desk-pulse.local.shell-extension.zip`?** Copy it to the target PC's **Downloads** folder and [skip to installation](#3-install-the-extension). That PC needs no GitHub access.

**Building from source?** Use a GitHub account with access to this private repository. If Git or Python 3 is missing, install it first.

```sh
sudo apt update
sudo apt install git python3
```

Clone the repository and build the extension. If you already have the source, open a terminal in the folder containing `smoke.js` and run only the pack command.

```sh
git clone https://github.com/minhaz11/ubuntu-window-pulse.git
cd ubuntu-window-pulse
gnome-extensions pack --extra-source=collector.py --extra-source=icons window-pulse@desk-pulse.local
```

The command creates **`window-pulse@desk-pulse.local.shell-extension.zip`** in the current folder. The GitHub **Download ZIP** contains the source tree. If you downloaded that archive, extract it and run the pack command inside the extracted folder to create the installable ZIP.

### 3. Install the extension

Open a terminal in the folder containing the extension ZIP. If you copied it to Downloads, run `cd ~/Downloads` first. Leave the extension ZIP compressed.

```sh
gnome-extensions install ./window-pulse@desk-pulse.local.shell-extension.zip
```

**Save your work, log out of Ubuntu and log back in.** This lets GNOME discover the new extension. Locking the screen keeps the current session running.

### 4. Enable and verify

Open a new terminal after signing back in.

```sh
gnome-extensions enable window-pulse@desk-pulse.local
gnome-extensions info window-pulse@desk-pulse.local
```

Look for **Enabled: Yes** and **State: ACTIVE**. You can also turn on **Window Pulse** in the Extensions app. Open a wide, non-fullscreen application window and move the pointer away from its controls. Allow a few seconds for the first CPU reading.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Extension doesn't exist | Confirm you installed the generated extension ZIP as your desktop user, then log out and back in. |
| Extension is already installed | Follow the [update steps](#update) to replace the installed copy. |
| Enabled but no readout | Check that the global Extensions switch is on. Try a wider window, leave fullscreen and move the pointer away from the readout. |
| Unsupported version | Check `gnome-shell --version`. This build declares support for GNOME Shell 50 only. |
| CPU briefly shows an ellipsis | The collector needs two samples to calculate CPU usage. |
| Several windows show identical values | Windows owned by the same process share one set of readings. |

To inspect recent extension errors, run `journalctl --user -b --no-pager | grep -i 'window-pulse'`.

## Update

From your existing Git clone, fetch changes and rebuild the ZIP.

```sh
git pull --ff-only
gnome-extensions pack --force --extra-source=collector.py --extra-source=icons window-pulse@desk-pulse.local
```

If someone sent you an updated extension ZIP, skip the build. From the folder with the new ZIP, replace the installed copy.

```sh
gnome-extensions install --force ./window-pulse@desk-pulse.local.shell-extension.zip
```

Save your work, log out and back in, then [enable and verify](#4-enable-and-verify) the updated extension.

## Disable or uninstall

To hide the readout while keeping Window Pulse installed, run the first command. To remove it entirely, run both.

```sh
gnome-extensions disable window-pulse@desk-pulse.local
gnome-extensions uninstall window-pulse@desk-pulse.local
```

## How the readings work

The readout is centered 276 logical pixels from the right and 20 from the top on wide windows. It moves closer to the controls on smaller windows and hides in fullscreen or very narrow windows. It lets clicks pass through and disappears under the pointer to reveal tabs and buttons. Exact alignment varies with custom title bars.

CPU is the share of total system capacity used by the window's process and its descendants. Processes with their own normal windows are counted separately. Detached services may be excluded. RAM estimates proportional set size (PSS) and falls back to resident set size (RSS) when access is restricted. CPU updates about every two seconds and RAM about every six to eight seconds. Everything is collected locally.

## Tests

Run `/usr/bin/python3 -B -m unittest -v` from the repository folder. After building the ZIP, you can also test window behavior in a separate GNOME Shell 50 session.

```sh
test_dir="$(mktemp -d)"
XDG_RUNTIME_DIR="$test_dir" PULSE_SHOT="$test_dir/preview.png" \
  dbus-run-session -- gnome-shell-test-tool --headless \
  --extension "$PWD/window-pulse@desk-pulse.local.shell-extension.zip" "$PWD/smoke.js"
```
