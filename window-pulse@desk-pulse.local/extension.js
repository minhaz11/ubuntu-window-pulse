import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const INTERVAL = 2000;
// Logical offsets measured from the top right of the visible window frame.
const CENTER_FROM_RIGHT = 276;
const CENTER_FROM_TOP = 20;
const BUTTON_SPACE = 124;

function memory(kib) {
    // Keep the numeric part within four characters as the app grows.
    const mib = Math.round(kib / 1024);
    if (mib < 1000)
        return mib + ' MiB';
    const gib = kib / 1048576;
    return gib.toFixed(gib < 99.95 ? 1 : 0) + ' GiB';
}

function addMetric(box, name, icon) {
    const group = new St.BoxLayout({
        style_class: 'window-pulse-metric window-pulse-' + name.toLowerCase(),
        y_align: Clutter.ActorAlign.CENTER,
    });
    group.add_child(new St.Icon({
        gicon: icon,
        style_class: 'window-pulse-icon',
        y_align: Clutter.ActorAlign.CENTER,
    }));
    group.add_child(new St.Label({
        style_class: 'window-pulse-caption',
        text: name,
        y_align: Clutter.ActorAlign.CENTER,
    }));
    const value = new St.Label({
        style_class: 'window-pulse-value',
        text: '…',
        x_expand: true,
        y_align: Clutter.ActorAlign.CENTER,
    });
    group.add_child(value);
    box.add_child(group);
    return value;
}

// Keeping each readout inside its own window actor also handles stacking,
// movement, workspace switches and minimize animations.
class Readout {
    constructor(actor, win, pid, icons, settings) {
        this._near = false;
        this.win = win;
        this.pid = pid;
        this.box = new St.BoxLayout({style_class: 'window-pulse', reactive: false});
        this.cpu = addMetric(this.box, 'CPU', icons.cpu);
        this.box.add_child(new St.Widget({
            style_class: 'window-pulse-divider',
            y_align: Clutter.ActorAlign.CENTER,
        }));
        this.ram = addMetric(this.box, 'RAM', icons.ram);
        const syncScheme = () => {
            if (settings.get_string('color-scheme') === 'prefer-dark')
                this.box.remove_style_class_name('window-pulse-light');
            else
                this.box.add_style_class_name('window-pulse-light');
        };
        settings.connectObject('changed::color-scheme', syncScheme, this.box);
        syncScheme();
        actor.add_child(this.box);
        win.connectObject('size-changed', () => this.place(),
            'notify::fullscreen', () => this.place(), this.box);
        this.place();
    }

    place() {
        const frame = this.win.get_frame_rect();
        const buffer = this.win.get_buffer_rect();
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const [, width] = this.box.get_preferred_width(-1);
        const [, height] = this.box.get_preferred_height(width);
        this.box.visible = !this.win.is_fullscreen() &&
            frame.width >= width + (BUTTON_SPACE + 96) * scale;
        if (!this.box.visible)
            return;

        // On small windows give the centered window title some room, while
        // keeping the entire strip clear of the three window controls.
        const offset = Math.min(CENTER_FROM_RIGHT * scale,
            Math.max(BUTTON_SPACE * scale + width / 2,
                frame.width / 2 - width / 2 - 84 * scale));
        this.box.set_position(
            Math.round(frame.x - buffer.x + frame.width - offset - width / 2),
            Math.round(frame.y - buffer.y + CENTER_FROM_TOP * scale - height / 2));
    }

    update([kib, percent]) {
        const cpu = percent === null ? '…' : (percent > 0 && percent < 1 ? '<1%' : Math.round(percent) + '%');
        this.cpu.text = cpu;
        this.ram.text = memory(kib);
        this.place();
    }

    revealControls(x, y) {
        if (!this.box.mapped)
            return;
        const [left, top] = this.box.get_transformed_position();
        const near = x >= left - 10 && x <= left + this.box.width + 10 &&
            y >= top - 6 && y <= top + this.box.height + 6;
        if (near === this._near)
            return;
        this._near = near;
        // Reveal tabs immediately and ease the numbers back in on departure.
        this.box.ease({
            opacity: near ? 0 : 255,
            duration: near ? 0 : 110,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }
}

export default class WindowPulse extends Extension {
    enable() {
        this._settings = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        const dir = this.dir.get_child('icons');
        this._icons = {
            cpu: new Gio.FileIcon({file: dir.get_child('processor-symbolic.svg')}),
            ram: new Gio.FileIcon({file: dir.get_child('memory-symbolic.svg')}),
        };
        this._entries = new Map();
        this._mapId = global.window_manager.connect('map', (_wm, actor) => {
            if (this._track(actor))
                this._schedule();
        });
        this._timer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, INTERVAL, () => {
            this._sample();
            return GLib.SOURCE_CONTINUE;
        });
        this._pointer = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 150, () => {
            const [x, y] = global.get_pointer();
            for (const entry of this._entries.values())
                entry.revealControls(x, y);
            return GLib.SOURCE_CONTINUE;
        });
        this._sample();
    }

    _track(actor) {
        if (this._entries.has(actor) || actor.is_destroyed())
            return;
        const win = actor.meta_window;
        if (!win || win.get_window_type() !== Meta.WindowType.NORMAL ||
            win.is_override_redirect() || win.is_skip_taskbar() || win.get_pid() <= 0)
            return;
        const entry = new Readout(actor, win, win.get_pid(), this._icons, this._settings);
        this._entries.set(actor, entry);
        actor.connectObject('destroy', () => this._entries.delete(actor), entry.box);
        win.connectObject('unmanaged', () => {
            this._entries.delete(actor);
            entry.box.destroy();
        }, entry.box);
        return true;
    }

    _schedule() {
        if (this._pending)
            return;
        this._pending = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => {
            this._pending = 0;
            this._sample();
            return GLib.SOURCE_REMOVE;
        });
    }

    _start() {
        const helper = this.dir.get_child('collector.py').get_path();
        this._process = Gio.Subprocess.new(['/usr/bin/python3', '-I', '-B', helper],
            Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE);
        this._input = new Gio.DataInputStream({base_stream: this._process.get_stdout_pipe()});
    }

    _sample() {
        if (this._busy)
            return;
        for (const actor of global.get_window_actors())
            this._track(actor);
        const pids = new Set([...this._entries.values()].map(entry => entry.pid));
        if (!pids.size)
            return;
        try {
            if (!this._process)
                this._start();
            const proc = this._process;
            const request = new TextEncoder().encode(JSON.stringify([...pids]) + '\n');
            this._busy = true;
            proc.get_stdin_pipe().write_all_async(request, GLib.PRIORITY_DEFAULT, null,
                (stream, res) => {
                    if (proc !== this._process)
                        return;
                    try {
                        stream.write_all_finish(res);
                        this._input.read_line_async(GLib.PRIORITY_DEFAULT, null,
                            (input, result) => this._receive(proc, input, result));
                    } catch (e) {
                        this._failed(e);
                    }
                });
        } catch (e) {
            this._failed(e);
        }
    }

    _receive(proc, input, result) {
        if (proc !== this._process)
            return;
        this._busy = false;
        try {
            const [line] = input.read_line_finish_utf8(result);
            if (!line)
                throw new Error('collector closed');
            const stats = JSON.parse(line);
            for (const entry of this._entries.values()) {
                if (stats[entry.pid])
                    entry.update(stats[entry.pid]);
            }
        } catch (e) {
            this._failed(e);
        }
    }

    _failed(error) {
        console.error('Window Pulse', error);
        this._stop();
    }

    _stop() {
        this._process?.force_exit();
        this._process = null;
        this._input = null;
        this._busy = false;
    }

    disable() {
        global.window_manager.disconnect(this._mapId);
        for (const id of [this._timer, this._pointer, this._pending]) {
            if (id)
                GLib.Source.remove(id);
        }
        this._pending = 0;
        this._stop();
        for (const entry of this._entries.values())
            entry.box.destroy();
        this._entries.clear();
        this._entries = null;
        this._icons = null;
        this._settings = null;
    }
}
