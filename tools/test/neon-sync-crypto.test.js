'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { webcrypto } = require('node:crypto');
const syncCrypto = require('../../js/neon-sync-crypto.js');

const userId = '860dc360-609f-4b7d-9e70-ec93fe6414d3';
const identity = { userId, namespace: 'personal', recordType: 'note', recordId: 'note-001', keyVersion: 1 };
const phrase = 'a separate sync phrase with enough length';

test('derives a non-extractable AES-256 key without any network or LLM dependency', async () => {
  const key = await syncCrypto.deriveKey(phrase, userId, webcrypto);
  assert.equal(key.algorithm.name, 'AES-GCM');
  assert.equal(key.algorithm.length, 256);
  assert.equal(key.extractable, false);
  assert.deepEqual(key.usages, ['encrypt', 'decrypt']);
  assert.equal(syncCrypto.PBKDF2_ITERATIONS, 600000);
});

test('encrypts JSON locally and decrypts it on another derived session key', async () => {
  const firstKey = await syncCrypto.deriveKey(phrase, userId, webcrypto);
  const secondKey = await syncCrypto.deriveKey(phrase, userId, webcrypto);
  const value = { title: 'NINO offline', note: 'ข้อความส่วนตัว', flags: [true, 3] };
  const envelope = await syncCrypto.encryptJson(value, firstKey, identity, webcrypto);
  assert.equal(envelope.namespace, identity.namespace);
  assert.equal(envelope.recordType, identity.recordType);
  assert.deepEqual(await syncCrypto.decryptJson(envelope, secondKey, identity, webcrypto), value);
  assert.equal(JSON.stringify(envelope).includes('ข้อความส่วนตัว'), false);
});

test('uses a fresh 96-bit nonce for every encryption', async () => {
  const key = await syncCrypto.deriveKey(phrase, userId, webcrypto);
  const a = await syncCrypto.encryptJson({ n: 1 }, key, identity, webcrypto);
  const b = await syncCrypto.encryptJson({ n: 1 }, key, identity, webcrypto);
  assert.equal(Buffer.from(a.nonce, 'base64').length, 12);
  assert.notEqual(a.nonce, b.nonce);
});

test('rejects wrong phrase, account, namespace, record identity and tampered ciphertext', async () => {
  const key = await syncCrypto.deriveKey(phrase, userId, webcrypto);
  const wrongPhrase = await syncCrypto.deriveKey('a different sync phrase long enough', userId, webcrypto);
  const envelope = await syncCrypto.encryptJson({ secret: 'not on server' }, key, identity, webcrypto);
  await assert.rejects(syncCrypto.decryptJson(envelope, wrongPhrase, identity, webcrypto));
  await assert.rejects(syncCrypto.decryptJson(envelope, key, { ...identity, recordId: 'other' }, webcrypto));
  await assert.rejects(syncCrypto.decryptJson(envelope, key, { ...identity, namespace: 'mim' }, webcrypto));
  const bytes = Buffer.from(envelope.ciphertext, 'base64');
  bytes[0] ^= 1;
  await assert.rejects(syncCrypto.decryptJson({ ...envelope, ciphertext: bytes.toString('base64') }, key, identity, webcrypto));
});

test('rejects short passphrases, malformed identities, metadata and oversized envelopes', async () => {
  await assert.rejects(syncCrypto.deriveKey('short', userId, webcrypto));
  await assert.rejects(syncCrypto.deriveKey(phrase, 'not-a-user-id', webcrypto));
  const key = await syncCrypto.deriveKey(phrase, userId, webcrypto);
  await assert.rejects(syncCrypto.encryptJson({ ok: true }, key, { ...identity, namespace: 'Personal' }, webcrypto));
  await assert.rejects(syncCrypto.encryptJson({ ok: true }, key, { ...identity, recordId: '' }, webcrypto));
  await assert.rejects(syncCrypto.decryptJson({ ...await syncCrypto.encryptJson({ ok: true }, key, identity, webcrypto), nonce: 'AA==' }, key, identity, webcrypto));
  await assert.rejects(syncCrypto.encryptJson('x'.repeat(200000), key, identity, webcrypto));
});
