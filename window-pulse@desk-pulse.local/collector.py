"""Local helper. Read window PIDs on stdin and return resource totals on stdout."""
import json
import os
import sys
import time

HZ = os.sysconf('SC_CLK_TCK')
CORES = os.cpu_count() or 1
PAGE_KIB = os.sysconf('SC_PAGE_SIZE') // 1024


def processes():
    # Each stat record has a parenthesized command which can include ')' and spaces.
    for name in os.listdir('/proc'):
        if not name.isdecimal():
            continue
        try:
            with open(f'/proc/{name}/stat', 'rb') as stream:
                fields = stream.read().rsplit(b')', 1)[1].split()
            yield int(name), (int(fields[1]), int(fields[19]),
                              int(fields[11]) + int(fields[12]), int(fields[21]))
        except (OSError, IndexError, ValueError):
            continue


def group_processes(table, roots):
    # Stop at another window owner so separate applications aren't counted twice.
    children = {}
    for pid, (parent, *_) in table.items():
        if pid not in roots:
            children.setdefault(parent, []).append(pid)
    for root in roots:
        if root not in table:
            continue
        group = [root]
        for pid in group:
            group.extend(children.get(pid, ()))
        yield root, group


def memory_kib(pid, resident_pages):
    try:
        with open(f'/proc/{pid}/smaps_rollup', 'rb') as stream:
            for line in stream:
                if line.startswith(b'Pss:'):
                    return int(line.split()[1])
    except (OSError, ValueError):
        pass
    # Restricted /proc or sandboxed process. RSS may include shared mappings.
    return resident_pages * PAGE_KIB


class Collector:
    def __init__(self):
        self.previous = {}
        self.memory = {}

    def sample(self, roots):
        now = time.monotonic()
        table = dict(processes())
        result, current, memory = {}, {}, {}
        for root, group in group_processes(table, roots):
            used, cpu = 0, 0
            for pid in group:
                _, start, ticks, rss = table[pid]
                key = (pid, start)
                current[key] = (now, ticks)
                if key in self.previous:
                    then, old_ticks = self.previous[key]
                    if now > then:
                        cpu += max(0, ticks - old_ticks) / (now - then)
                # PSS divides shared memory among its users. Reading page maps
                # is more expensive than CPU counters, so cache it separately.
                cached = self.memory.get(key)
                if cached is None or now - cached[0] >= 6:
                    cached = now, memory_kib(pid, rss)
                memory[key] = cached
                used += cached[1]
            rate = min(100, cpu * 100 / (HZ * CORES))
            result[root] = [used, rate if (root, table[root][1]) in self.previous else None]
        self.previous = current
        self.memory = memory
        return result


if __name__ == '__main__':
    collector = Collector()
    for request in sys.stdin:
        print(json.dumps(collector.sample(set(json.loads(request)))), flush=True)
