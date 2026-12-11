const crypto = require('crypto');
const config = require('../config/env');

function getAesKey() {
  return crypto.createHash('sha256').update(config.aiEncryptionSecret).digest();
}

function encryptSecret(plainText) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

function decryptSecret(cipherText) {
  const parts = String(cipherText || '').split(':');
  if (parts.length !== 3) {
    throw new Error('Stored key ciphertext format is invalid');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', getAesKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

function maskApiKey(rawKey) {
  const trimmed = String(rawKey || '').trim();
  if (trimmed.length <= 8) return '****';
  return `${trimmed.slice(0, 5)}...${trimmed.slice(-4)}`;
}

module.exports = {
  encryptSecret,
  decryptSecret,
  maskApiKey,
};
