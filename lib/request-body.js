function parseJson(value) {
  if (value == null) return {};
  if (Buffer.isBuffer(value)) value = value.toString('utf8');
  if (typeof value === 'string') {
    if (!value.trim()) return {};
    return JSON.parse(value);
  }
  return typeof value === 'object' ? value : {};
}

async function readJsonBody(req) {
  // Vercel may provide an already-parsed object, a raw string, or rawBody.
  if (req.body !== undefined && req.body !== null) return parseJson(req.body);
  if (req.rawBody !== undefined && req.rawBody !== null) return parseJson(req.rawBody);

  // Local Node/serverless adapters may leave the request as a readable stream.
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  if (!chunks.length) return {};
  return parseJson(Buffer.concat(chunks));
}

module.exports = { readJsonBody };
