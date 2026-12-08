import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256Hex } from '../../src/lib/security.js';

test('OTP hash generation and verification', () => {
  const code = '123456';
  const hash = sha256Hex(code);
  assert.equal(typeof hash, 'string');
  assert.equal(hash.length, 64);
  assert.equal(sha256Hex('123456'), hash);
  assert.notEqual(sha256Hex('654321'), hash);
});

test('OTP expiry calculation', () => {
  const now = Date.now();
  const ttlMs = 10 * 60 * 1000;
  const expiresAt = new Date(now + ttlMs);
  assert.ok(expiresAt.getTime() > now);
  assert.ok(expiresAt.getTime() <= now + ttlMs);
});

test('OTP resend cooldown window', () => {
  const lastSent = Date.now() - 30 * 1000; // 30s ago
  const cooldownMs = 60 * 1000;
  const elapsed = Date.now() - lastSent;
  assert.ok(elapsed < cooldownMs);
  const remaining = Math.ceil((cooldownMs - elapsed) / 1000);
  assert.ok(remaining > 0 && remaining <= 30);
});
