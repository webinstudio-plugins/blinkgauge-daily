import test from 'node:test';
import assert from 'node:assert/strict';
import {
  daily,
  dateOf,
  editionAt,
  editionLabel,
  targetRadius,
} from './daily.ts';
import { deltaE, fromRgb8, toRgb8, type Rgb } from './oklab.ts';

void test('edition changes at midnight UTC, independent of the observer time zone', () => {
  assert.equal(editionAt(Date.parse('2026-12-05T08:59:59.999+09:00')), 0);
  assert.equal(editionAt(Date.parse('2026-12-05T09:00:00+09:00')), 1);
  assert.equal(editionAt(Date.parse('2026-12-05T23:59:59.999Z')), 1);
  assert.equal(editionAt(Date.parse('2026-12-06T00:00:00Z')), 2);
  assert.equal(dateOf(30), '2027-01-03');
  assert.equal(editionLabel(1), '#001');
  assert.equal(editionAt(Date.parse(dateOf(366))), 366);
});

void test('edition one has a stable seed vector and daily play continues beyond the practice archive', () => {
  const first = daily(1);
  assert.deepEqual(first.holds, [1920, 1789, 1470]);
  assert.deepEqual(
    first.grids.map((g) => g.index),
    [4, 7, 6, 34]
  );
  assert.deepEqual(first.sequences[0], [3, 4, 8, 2]);
  assert.deepEqual(first.targets[7], { x: 0.54, y: 0.52 });
  assert.deepEqual(first, daily(1));
  assert.notDeepEqual(daily(31).holds, first.holds);
});

void test('a year of courses stays playable with increasing grid sizes and perceptual difficulty', () => {
  for (let day = 1; day <= 366; day++) {
    const c = daily(day);
    assert.ok(
      c.holds.every((n) => Number.isInteger(n) && n >= 1100 && n <= 2600)
    );
    assert.deepEqual(
      c.grids.map((g) => g.size),
      [3, 4, 5, 6]
    );
    for (const [i, g] of c.grids.entries()) {
      assert.ok(g.index >= 0 && g.index < g.size ** 2);
      assert.ok(Math.abs(g.dE - 0.16 * 0.85 ** (g.level - 1)) < 0.006);
      assert.equal(g.dE, deltaE(fromRgb8(g.base), fromRgb8(g.odd)));
      if (i) assert.ok(g.dE < c.grids[i - 1]!.dE);
    }
    assert.deepEqual(
      c.sequences.map((s) => s.length),
      [4, 5, 6]
    );
    assert.ok(
      c.sequences.flat().every((p) => Number.isInteger(p) && p >= 0 && p < 9)
    );
    assert.equal(c.targets.length, 8);
    for (const [i, p] of c.targets.entries()) {
      assert.ok(
        [p.x, p.y].every((n) => n >= targetRadius && n <= 1 - targetRadius)
      );
      const prev = c.targets[i - 1];
      if (prev) assert.ok(Math.hypot(p.x - prev.x, p.y - prev.y) >= 0.28);
    }
  }
});

void test('OKLab matrices agree with the red primary, preserve 8-bit RGB and reject out-of-gamut colours', () => {
  assert.ok(
    deltaE(fromRgb8([255, 0, 0]), [0.627955, 0.224863, 0.125846]) < 0.000002
  );
  const samples: Rgb[] = [
    [0, 0, 0],
    [255, 255, 255],
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [10, 20, 30],
    [235, 89, 33],
  ];
  for (const rgb of samples) assert.deepEqual(toRgb8(fromRgb8(rgb)), rgb);
  assert.equal(toRgb8([0.55, 1, 0.8]), null);
  assert.ok(Math.abs(deltaE([0.5, 0.1, 0], [0.5, 0.13, 0.04]) - 0.05) < 1e-10);
});
