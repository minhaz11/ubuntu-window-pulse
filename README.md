# Window Pulse for Ubuntu

Window Pulse adds a click-through CPU and RAM readout to each normal application window on GNOME Shell 50. It runs independently of the Desk Pulse desktop widget.

![GNOME test window with Window Pulse](preview.png)

The readout is centered 276 logical pixels from the right and 20 from the top on wide windows. It moves closer to the controls on smaller windows, hides in fullscreen and very narrow windows, and disappears under the pointer to reveal tabs and buttons. Applications draw their own title bars, so exact alignment varies.

CPU measures the share of total system CPU across a window's process and its descendants. A second sample is needed to show the percentage. RAM uses proportional set size (PSS), with resident set size as a fallback if access is restricted. CPU updates about every two seconds and RAM about every six to eight seconds. Memory is an estimate. Shared processes across multiple windows have the same totals. Separate processes with their own normal windows are counted independently. Detached services may be excluded. Everything is collected locally.

## Install on Ubuntu

Check your version with `gnome-shell --version`. Window Pulse targets GNOME Shell 50 and uses the Python 3 standard library. Run these commands as your normal desktop user.

```sh
git clone https://github.com/minhaz11/ubuntu-window-pulse.git
cd ubuntu-window-pulse
gnome-extensions pack --extra-source=collector.py window-pulse@desk-pulse.local
gnome-extensions install ./window-pulse@desk-pulse.local.shell-extension.zip
```

To install on another GNOME 50 computer, copy the generated ZIP there and run the last command from the folder containing it.

Log out and back in, then enable **Window Pulse** in Extensions or run `gnome-extensions enable window-pulse@desk-pulse.local`. To switch it off, run `gnome-extensions disable window-pulse@desk-pulse.local`.

## Development

Run `/usr/bin/python3 -B -m unittest` in this folder. Rebuild with `gnome-extensions pack -f --extra-source=collector.py window-pulse@desk-pulse.local`. The GNOME Shell 50 test tool can exercise the extension in a separate session.

```sh
test_dir="$(mktemp -d)"
XDG_RUNTIME_DIR="$test_dir" PULSE_SHOT="$test_dir/preview.png" \
  dbus-run-session -- gnome-shell-test-tool --headless \
  --extension "$PWD/window-pulse@desk-pulse.local.shell-extension.zip" "$PWD/smoke.js"
```
