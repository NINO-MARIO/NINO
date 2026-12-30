(function (root) {
  'use strict';
  var VERSION = 1;
  var KEY_BITS = 256;
  var PBKDF2_ITERATIONS = 600000;
  var NONCE_BYTES = 12;
  var MAX_PLAINTEXT_BYTES = 196608;
  var MAX_CIPHERTEXT_BYTES = 262144;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  var NAME = /^[a-z][a-z0-9_-]{0,31}$/;
  var encoder = new TextEncoder();
  var decoder = new TextDecoder('utf-8', { fatal: true });

  function cryptoApi(candidate) {
    var api = candidate || root.crypto;
    if (!api || !api.subtle || typeof api.getRandomValues !== 'function') throw new Error('Web Crypto requires a secure context');
    return api;
  }
  function metadata(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('Sync metadata is required');
    var userId = String(value.userId || '').toLowerCase();
    var namespace = value.namespace;
    var recordType = value.recordType;
    var recordId = value.recordId;
    var keyVersion = value.keyVersion === undefined ? VERSION : value.keyVersion;
    if (!UUID.test(userId) || typeof namespace !== 'string' || !NAME.test(namespace) || typeof recordType !== 'string' || !NAME.test(recordType)) throw new TypeError('Invalid sync identity or namespace');
    if (typeof recordId !== 'string' || !recordId.length || recordId.length > 200 || /[\u0000-\u001f\u007f]/.test(recordId)) throw new TypeError('Invalid record ID');
    if (!Number.isInteger(keyVersion) || keyVersion < 1 || keyVersion > 32767) throw new TypeError('Invalid key version');
    return { userId: userId, namespace: namespace, recordType: recordType, recordId: recordId, keyVersion: keyVersion };
  }
  function aad(meta) {
    return encoder.encode(JSON.stringify(['NINO-NEON-SYNC', VERSION, meta.userId, meta.namespace, meta.recordType, meta.recordId, meta.keyVersion]));
  }
  function toBase64(bytes) {
    var binary = '';
    for (var i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + 0x8000, bytes.length)));
    return btoa(binary);
  }
  function fromBase64(value, max, exact, min) {
    if (typeof value !== 'string' || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) throw new TypeError('Invalid base64 envelope');
    var binary = atob(value);
    if (binary.length > max || (exact !== undefined && binary.length !== exact) || (min !== undefined && binary.length < min)) throw new RangeError('Envelope size is invalid');
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    if (toBase64(bytes) !== value) throw new TypeError('Non-canonical base64 envelope');
    return bytes;
  }
  async function deriveKey(passphrase, userId, candidate) {
    var api = cryptoApi(candidate);
    var id = String(userId || '').toLowerCase();
    var phrase = typeof passphrase === 'string' ? passphrase.normalize('NFC') : '';
    if (!UUID.test(id)) throw new TypeError('A verified account UUID is required');
    if ([...phrase].length < 16 || encoder.encode(phrase).length > 1024) throw new TypeError('Sync passphrase must contain at least 16 characters');
    var material = await api.subtle.importKey('raw', encoder.encode(phrase), 'PBKDF2', false, ['deriveKey']);
    return api.subtle.deriveKey(
      { name: 'PBKDF2', salt: encoder.encode('NINO-NEON-SYNC-v1:' + id), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: KEY_BITS },
      false,
      ['encrypt', 'decrypt']
    );
  }
  async function encryptJson(value, key, identity, candidate) {
    var api = cryptoApi(candidate);
    var meta = metadata(identity);
    if (!key || !key.algorithm || key.algorithm.name !== 'AES-GCM' || key.algorithm.length !== KEY_BITS || key.extractable !== false || !key.usages.includes('encrypt')) throw new TypeError('A non-extractable NINO sync key is required');
    var text = JSON.stringify(value);
    if (typeof text !== 'string') throw new TypeError('Value must be JSON serializable');
    var plain = encoder.encode(text);
    if (!plain.length || plain.length > MAX_PLAINTEXT_BYTES) throw new RangeError('Plaintext size is outside the sync limit');
    var nonce = api.getRandomValues(new Uint8Array(NONCE_BYTES));
    var encrypted = new Uint8Array(await api.subtle.encrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad(meta), tagLength: 128 }, key, plain));
    if (encrypted.length > MAX_CIPHERTEXT_BYTES) throw new RangeError('Ciphertext size is outside the sync limit');
    return {
      namespace: meta.namespace,
      recordType: meta.recordType,
      recordId: meta.recordId,
      ciphertext: toBase64(encrypted),
      nonce: toBase64(nonce),
      keyVersion: meta.keyVersion
    };
  }
  async function decryptJson(envelope, key, identity, candidate) {
    var api = cryptoApi(candidate);
    var meta = metadata(identity);
    if (!key || !key.algorithm || key.algorithm.name !== 'AES-GCM' || key.algorithm.length !== KEY_BITS || key.extractable !== false || !key.usages.includes('decrypt')) throw new TypeError('A non-extractable NINO sync key is required');
    if (!envelope || envelope.namespace !== meta.namespace || envelope.recordType !== meta.recordType || envelope.recordId !== meta.recordId || envelope.keyVersion !== meta.keyVersion) throw new TypeError('Envelope metadata does not match the requested record');
    var nonce = fromBase64(envelope.nonce, NONCE_BYTES, NONCE_BYTES);
    var ciphertext = fromBase64(envelope.ciphertext, MAX_CIPHERTEXT_BYTES, undefined, 17);
    var plain = await api.subtle.decrypt({ name: 'AES-GCM', iv: nonce, additionalData: aad(meta), tagLength: 128 }, key, ciphertext);
    return JSON.parse(decoder.decode(plain));
  }
  var api = {
    VERSION: VERSION,
    PBKDF2_ITERATIONS: PBKDF2_ITERATIONS,
    deriveKey: deriveKey,
    encryptJson: encryptJson,
    decryptJson: decryptJson
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ninoNeonSyncCrypto = api;
})(typeof window !== 'undefined' ? window : globalThis);
