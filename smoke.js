// Run only inside gnome-shell-test-tool's isolated session.
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Scripting from 'resource:///org/gnome/shell/ui/scripting.js';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

export const METRICS = {};

function check(condition, message) {
    if (!condition)
        throw new Error(message);
    print('Pulse test:', message, 'OK');
}

export async function run() {
    check(GLib.getenv('GSETTINGS_BACKEND') === 'keyfile', 'isolated settings');
    Main.overview.hide();
    const settings = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
    settings.set_string('color-scheme', 'prefer-dark');
    new Gio.Settings({schema_id: 'org.gnome.desktop.wm.preferences'})
        .set_string('button-layout', ':minimize,maximize,close');
    await Scripting.createTestWindow({width: 1140, height: 490, redraws: true});
    await Scripting.waitTestWindows();
    await Scripting.sleep(4700);
    const ext = Main.extensionManager.lookup('window-pulse@desk-pulse.local');
    const entries = ext.stateObj._entries;
    check(entries.size === 1, 'one normal window');
    const [entry] = entries.values();
    const {win, box} = entry;
    const frame = win.get_frame_rect();
    const [x, y] = box.get_transformed_position();
    check(box.mapped && !box.reactive, 'visible and click-through');
    check(Math.abs(frame.x + frame.width - x - box.width/2 - 276) <= 1 &&
        Math.abs(y + box.height/2 - frame.y - 20) <= 1, 'requested center');
    check(box.width <= 206 && box.height <= 30, 'fits marked area');
    print('Stats', entry.cpu.text, entry.ram.text, box.width, box.height);
    check(entry.cpu.text.includes('%') && entry.ram.text.includes('iB'), 'live values');
    async function capture(path) {
        const stream = Gio.File.new_for_path(path).replace(null, false,
            Gio.FileCreateFlags.NONE, null);
        const shot = new Shell.Screenshot();
        await shot.screenshot_area(frame.x+frame.width-427, frame.y, 427, 37, stream);
        stream.close(null);
    }
    const preview = GLib.getenv('PULSE_SHOT');
    await capture(preview);
    const width = box.width;
    const samples = [[1572864, 2], [999 * 1024, 100], [15 * 1048576, 93], [65536, 0.5]];
    for (const [kib, cpu] of samples) {
        entry.update([kib, cpu]);
        await Scripting.sleep(120);
        check(box.width === width, 'stable width for ' + cpu + '% CPU');
        if (cpu === 2 || cpu === 100)
            await capture(preview + '.' + cpu + '.png');
    }
    settings.set_string('color-scheme', 'prefer-light');
    await Scripting.sleep(500);
    await capture(preview + '.light.png');
    check(box.has_style_class_name('window-pulse-light'), 'light appearance');
    settings.set_string('color-scheme', 'prefer-dark');
    await Scripting.sleep(300);
    check(!box.has_style_class_name('window-pulse-light'), 'dark appearance');
    entry.revealControls(x + 20, y + 10);
    check(box.opacity === 0, 'reveal covered tabs');
    entry.revealControls(0, 0);
    await Scripting.sleep(220);
    check(box.opacity === 255, 'restore overlay');
    win.maximize();
    await Scripting.sleep(700);
    check(box.visible && win.is_maximized(), 'maximized');
    win.make_fullscreen();
    await Scripting.sleep(700);
    check(!box.visible, 'hidden in fullscreen');
    win.unmake_fullscreen();
    await Scripting.sleep(600);
    check(box.visible, 'restore from fullscreen');
    await Scripting.createTestWindow({width: 700, height: 350});
    await Scripting.waitTestWindows();
    await Scripting.sleep(900);
    check(entries.size === 2, 'second window');
    await Scripting.destroyTestWindows();
    await Scripting.sleep(700);
    check(entries.size === 0, 'window cleanup');
}
