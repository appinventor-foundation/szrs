// Copyright 2026 appinventor.org
// Released under the Apache License, Version 2.0
// http://www.apache.org/licenses/LICENSE-2.0

import { describe, expect, it } from 'vitest';
import { toCsv } from './csv.js';

describe('toCsv', () => {
	it('writes a header and one line per row, in column order', () => {
		expect(
			toCsv(
				['a', 'b'],
				[
					{ b: 2, a: 'x' },
					{ a: true, b: null }
				]
			)
		).toBe('a,b\r\nx,2\r\ntrue,\r\n');
	});

	it('quotes cells with commas, quotes and line breaks', () => {
		expect(toCsv(['c'], [{ c: 'one, "two"\nthree' }])).toBe('c\r\n"one, ""two""\nthree"\r\n');
	});

	it('never lets a text cell start a formula', () => {
		const csv = toCsv(['c'], [{ c: '=HYPERLINK("x")' }, { c: '+1' }, { c: '-2' }, { c: '@a' }]);
		expect(csv.split('\r\n').slice(1, 5)).toEqual(['"\'=HYPERLINK(""x"")"', "'+1", "'-2", "'@a"]);
	});

	it('leaves numbers alone, negative ones included, and writes dates as ISO', () => {
		expect(toCsv(['n', 'd'], [{ n: -3, d: new Date('2026-12-07T10:00:00Z') }])).toBe(
			'n,d\r\n-3,2026-12-07T10:00:00.000Z\r\n'
		);
	});
});
