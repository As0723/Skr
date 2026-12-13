const { AlipaySdk } = require('alipay-sdk');

function required(name) {
  const value = process.env[name];
  if (!value || !value.trim()) {
    const error = new Error(`Missing server environment variable: ${name}`);
    error.code = 'CONFIG_MISSING';
    throw error;
  }
  return value.replace(/\\n/g, '\n').trim();
}

function normalizePrivateKey(value) {
  let key = value.trim();
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) key = key.slice(1, -1).trim();
  key = key.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\r/g, '\n');
  const header = key.match(/-----BEGIN ([A-Z ]+PRIVATE KEY)-----/);
  if (!header) {
    if (/-----BEGIN (?:RSA )?PUBLIC KEY-----/.test(key)) throw new Error('ALIPAY_PRIVATE_KEY contains a public key; use the application private key.');
    throw new Error('ALIPAY_PRIVATE_KEY must be a PEM private key beginning with BEGIN PRIVATE KEY or BEGIN RSA PRIVATE KEY.');
  }
  if (header[1] === 'ENCRYPTED PRIVATE KEY') throw new Error('ALIPAY_PRIVATE_KEY is encrypted; provide an unencrypted PEM application private key.');
  return { key, keyType: header[1] === 'RSA PRIVATE KEY' ? 'PKCS1' : 'PKCS8' };
}

function getAlipayClient() {
  const appId = required('ALIPAY_APP_ID');
  const normalized = normalizePrivateKey(required('ALIPAY_PRIVATE_KEY'));
  const alipayPublicKey = required('ALIPAY_PUBLIC_KEY');
  require('crypto').createPrivateKey({ key: normalized.key, format: 'pem' });

  return new AlipaySdk({
    appId,
    privateKey: normalized.key,
    alipayPublicKey,
    signType: 'RSA2',
    keyType: normalized.keyType,
    endpoint: 'https://openapi.alipay.com',
    timeout: 10000
  });
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

module.exports = { getAlipayClient, required, sendJson };
