'use strict';

const crypto = require('node:crypto');
const net = require('node:net');
const { Pool } = require('pg');

const PLATFORM_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAw9Z3B6q8jsaNu3KmswGF
Kl/8Rc3dWV2yFCq61VIbuPVEQPI6S1S2gbFeWpXz6KzrdAJxTDyMqfSDnSStoesn
t6FCMjgc0SBflQOjxsM2ahNDJO4JmJGj7Mca/nFCMrvVTy4tLxFkxMUxOcXhn4LU
QPCvpoIc7Y10xHBrqVizrHwMWNPxteWsOG4ZQUbXDrYddsceTcZ3a46cBhBUyqas
lNkWwzjaw9KmrdcXWOjDT3YCyMAXkcjLBh/7gr+sb11P4PUCjeQl2F6dDASIjZmO
EXFRSQJtXSRlna+WHWgVSFtrWBdyq+Gf+5pwjXMk1PrSWIG56QKhCXKCylNz8Kwn
TQIDAQAB
-----END PUBLIC KEY-----`;

let pool;
function required(name) {
  const value = process.env[name];
  if (!value || !String(value).trim()) {
    const error = new Error(`Missing environment variable: ${name}`);
    error.code = 'CONFIG_MISSING';
    throw error;
  }
  return String(value).replace(/\\n/g, '\n').trim();
}
function config() {
  const base = required('XD_BASE_URL');
  const parsed = new URL(base);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('XD_BASE_URL must be an HTTPS base URL without credentials, query or fragment');
  }
  return {
    baseUrl: base.replace(/\/+$/, ''),
    appId: required('XD_APP_ID'),
    keyId: required('XD_KEY_ID'),
    privateKey: required('XD_PRIVATE_KEY_PEM'),
    platformPublicKey: process.env.XD_PLATFORM_PUBLIC_KEY_PEM
      ? process.env.XD_PLATFORM_PUBLIC_KEY_PEM.replace(/\\n/g, '\n').trim()
      : PLATFORM_PUBLIC_KEY,
    platformKeyId: process.env.XD_PLATFORM_KEY_ID || 'xdpk-2026-09'
  };
}
function sha256Hex(value) {
  return crypto.createHash('sha256').update(value || Buffer.alloc(0)).digest('hex');
}
function rfc3986(value) {
  return encodeURIComponent(String(value)).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}
function canonicalPath(path) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.includes('\\') || path.includes('..')) {
    throw new Error('Invalid request path');
  }
  const decoded = decodeURIComponent(path);
  if (decoded.includes('\\') || decoded.includes('..') || decoded.includes('//') || /[\u0000-\u001f\u007f]/.test(decoded)) {
    throw new Error('Invalid canonical path');
  }
  return decoded;
}
function canonicalQuery(query) {
  if (!query) return '';
  const pairs = query.split('&').map(part => {
    const index = part.indexOf('=');
    const k = index < 0 ? part : part.slice(0, index);
    const v = index < 0 ? '' : part.slice(index + 1);
    return { key: rfc3986(decodeURIComponent(k.replace(/\+/g, '%20'))), value: rfc3986(decodeURIComponent(v.replace(/\+/g, '%20'))) };
  });
  pairs.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  return pairs.map(p => p.key + '=' + p.value).join('&');
}
function signedHeaders({ method, path, rawBody, requestId, contentType = 'application/json' }) {
  const c = config();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomBytes(12).toString('hex');
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody || '');
  const url = new URL(path, c.baseUrl);
  const pathname = canonicalPath(url.pathname);
  const query = canonicalQuery(url.search.slice(1));
  const normalizedType = contentType ? contentType.split(';', 1)[0].trim().toLowerCase() : '';
  const canonical = [
    'XD-Signature-v1', method.toUpperCase(), pathname, query, timestamp, nonce,
    c.appId, c.keyId, requestId, normalizedType, sha256Hex(body)
  ].join('\n');
  const signature = crypto.createSign('RSA-SHA256').update(canonical, 'utf8').sign(c.privateKey, 'base64');
  return {
    'X-XD-App-Id': c.appId,
    'X-XD-Timestamp': timestamp,
    'X-XD-Nonce': nonce,
    'X-XD-Key-Id': c.keyId,
    'X-XD-Request-Id': requestId,
    'X-XD-Sign': signature,
    ...(contentType ? { 'Content-Type': contentType } : {})
  };
}
function verifyResponse(status, headers, rawBody, requestId) {
  const names = ['x-xd-response-sign', 'x-xd-response-key-id', 'x-xd-response-timestamp', 'x-xd-response-nonce'];
  const values = Object.fromEntries(names.map(name => [name, headers.get(name) || '']));
  const present = names.filter(name => values[name]);
  if (present.length === 0) return { signed: false };
  if (present.length !== names.length) throw new Error('Incomplete Xiaodou response signature headers');
  if (values['x-xd-response-key-id'] !== config().platformKeyId) throw new Error('Unknown Xiaodou response signing key id');
  const contentType = (headers.get('content-type') || '').split(';', 1)[0].trim().toLowerCase();
  const canonical = [
    'XD-Response-v1', String(status), contentType, requestId,
    values['x-xd-response-timestamp'], values['x-xd-response-nonce'],
    values['x-xd-response-key-id'], sha256Hex(rawBody)
  ].join('\n');
  const ok = crypto.createVerify('RSA-SHA256').update(canonical, 'utf8')
    .verify(config().platformPublicKey, values['x-xd-response-sign'], 'base64');
  if (!ok) throw new Error('Xiaodou response signature verification failed');
  return { signed: true };
}
async function callPlatform(method, path, body, requestId = crypto.randomUUID()) {
  const c = config();
  const rawBody = body === undefined ? Buffer.alloc(0) : Buffer.from(JSON.stringify(body), 'utf8');
  const contentType = method.toUpperCase() === 'GET' ? '' : 'application/json';
  let response;
  let raw;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const headers = signedHeaders({ method, path, rawBody, requestId, contentType });
    try {
      response = await fetch(c.baseUrl + path, {
        method,
        headers,
        ...(method.toUpperCase() === 'GET' ? {} : { body: rawBody }),
        signal: AbortSignal.timeout(10000),
        cache: 'no-store'
      });
      raw = Buffer.from(await response.arrayBuffer());
      break;
    } catch (error) {
      if (attempt === 1) throw error;
    }
  }
  verifyResponse(response.status, response.headers, raw, requestId);
  let data = {};
  try { data = raw.length ? JSON.parse(raw.toString('utf8')) : {}; } catch { throw new Error('Invalid JSON response from Xiaodou'); }
  if (!response.ok) {
    const error = new Error(data.message || data.error || 'Xiaodou API request failed');
    error.status = response.status;
    error.code = data.code || 'XD_API_ERROR';
    error.requestId = data.requestId || requestId;
    throw error;
  }
  return data;
}
function getPool() {
  if (!pool) pool = new Pool({ connectionString: required('XD_DATABASE_URL'), max: 2, idleTimeoutMillis: 5000, connectionTimeoutMillis: 5000 });
  return pool;
}
function publicClientIp(req) {
  const candidate = String(req.headers['x-real-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0] || '').trim();
  if (!candidate || net.isIP(candidate) === 0) return null;
  const ip = candidate.toLowerCase();
  if (net.isIP(ip) === 4) {
    const octets = ip.split('.').map(Number);
    const [a, b] = octets;
    if (a === 0 || a === 10 || a === 127 || a >= 224 ||
        (a === 100 && b >= 64 && b <= 127) ||
        (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
        (a === 192 && (b === 168 || (b === 0 && octets[2] === 0))) ||
        (a === 198 && (b === 18 || b === 19 || (b === 51 && octets[2] === 100))) ||
        (a === 203 && b === 0 && octets[2] === 113)) return null;
  } else if (ip === '::' || ip === '::1' || ip.startsWith('fc') || ip.startsWith('fd') ||
      ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb') ||
      ip.startsWith('ff') || ip.startsWith('2001:db8')) return null;
  return candidate;
}
function amountToFen(value) {
  const raw = String(value ?? '').trim();
  if (!/^\d{1,6}(?:\.\d{1,2})?$/.test(raw)) return null;
  const [yuan, fraction = ''] = raw.split('.');
  const fen = Number(yuan) * 100 + Number((fraction + '00').slice(0, 2));
  return Number.isSafeInteger(fen) && fen >= 1 && fen <= 10000000 ? fen : null;
}
function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}
function webhookHeaders(headers) {
  const get = name => String(headers[name] || '').trim();
  return {
    signature: get('x-xd-webhook-signature'),
    keyId: get('x-xd-webhook-key-id'),
    timestamp: get('x-xd-webhook-timestamp'),
    nonce: get('x-xd-webhook-nonce'),
    eventId: get('x-xd-webhook-event-id'),
    eventType: get('x-xd-webhook-event-type')
  };
}
function verifyWebhook(headers, rawBody) {
  const h = webhookHeaders(headers);
  if (!h.signature || !h.keyId || !h.timestamp || !h.nonce || !h.eventId || !h.eventType) return false;
  if (h.keyId !== config().platformKeyId) return false;
  const canonical = ['XD-Webhook-v1', h.eventId, h.eventType, h.timestamp, h.nonce, h.keyId, sha256Hex(rawBody)].join('\n');
  return crypto.createVerify('RSA-SHA256').update(canonical, 'utf8')
    .verify(config().platformPublicKey, h.signature, 'base64');
}
async function readRawBody(req, maxBytes = 262144) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('Request body too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
module.exports = {
  config, required, callPlatform, getPool, publicClientIp, amountToFen, sendJson,
  verifyWebhook, webhookHeaders, readRawBody, sha256Hex
};
