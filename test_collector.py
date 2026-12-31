from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).parent / 'window-pulse@desk-pulse.local'))
import collector


class CollectorTests(unittest.TestCase):
    def test_separate_window_owners(self):
        table = {5: (1,), 6: (5,), 7: (5,), 8: (6,), 9: (7,)}
        groups = dict(collector.group_processes(table, {5, 6, 99}))
        self.assertEqual(groups, {5: [5, 7, 9], 6: [6, 8]})

    def test_cpu_and_memory(self):
        sample = collector.Collector().sample
        table = {10: (1, 101, 50, 0), 11: (10, 102, 10, 0)}
        with patch.object(collector, 'processes', return_value=table), \
                patch.object(collector.time, 'monotonic', side_effect=(10, 12, 14)), \
                patch.object(collector, 'CORES', 4), patch.object(collector, 'HZ', 100), \
                patch.object(collector, 'memory_kib', side_effect=(1024, 512, 900)):
            self.assertEqual(sample({10}), {10: [1536, None]})
            table[11] = (10, 102, 210, 0)
            self.assertEqual(sample({10}), {10: [1536, 25]})
            # Reusing the same PID after exit must discard old CPU and memory.
            table.clear()
            table[10] = (1, 103, 500, 0)
            self.assertEqual(sample({10}), {10: [900, None]})


if __name__ == '__main__':
    unittest.main()
