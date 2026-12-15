import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heicHead } from '../src/lib/heic.ts';

const head = (brand: string) => new Uint8Array([0, 0, 0, 24, ...'ftyp'.split('').map((c) => c.charCodeAt(0)), ...brand.split('').map((c) => c.charCodeAt(0))]);

test('HEIC/HEIF 상표는 알아본다', () => {
  for (const b of ['heic', 'heix', 'mif1', 'msf1', 'hevc']) assert.equal(heicHead(head(b)), true, b);
});

test('JPEG·MP4·짧은 파일은 아니다', () => {
  assert.equal(heicHead(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), false);
  assert.equal(heicHead(head('isom')), false);
  assert.equal(heicHead(new Uint8Array([0, 0, 0])), false);
});
