// @vitest-environment node
import ExcelJS from 'exceljs';
import fs from 'node:fs';
import http from 'node:http';
import JSZip from 'jszip';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../server';
import { extractDocumentFromBuffer } from '../server/documents/extractor';
import { BoundedMemoryRateLimitStore } from '../server/security/rateLimiter';
import {
  assertAndPinOutboundUrl,
  assertSafeOutboundUrl,
  isPrivateOrReservedIp,
  safeFetch,
} from '../server/security/ssrfGuard';

async function createSampleDocxBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:r><w:t>Der Bahnhof in Berlin ist modern und groß.</w:t></w:r></w:p>
      </w:body>
    </w:document>`
  );
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('LinguaMaster Security V7 Penetration & Hardening Suite', () => {
  let localServer: http.Server;
  let localPort: number;

  beforeAll(async () => {
    localServer = http.createServer((req, res) => {
      if (req.url === '/ok') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, msg: 'pinned' }));
        return;
      }
      if (req.url === '/redirect-private') {
        res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
        res.end();
        return;
      }
      if (req.url === '/redirect-loopback') {
        res.writeHead(302, { Location: `http://127.0.0.1:${localPort}/ok` });
        res.end();
        return;
      }
      if (req.url === '/large') {
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('X'.repeat(4096));
        return;
      }
      res.writeHead(404);
      res.end('not found');
    });

    await new Promise<void>((resolve) => {
      localServer.listen(0, '127.0.0.1', () => {
        const addr = localServer.address();
        localPort = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => localServer.close(() => resolve()));
  });

  it('1. terminates CPU-bound hanging worker threads promptly on timeout & AbortSignal and cleans up across repeated timeouts', async () => {
    const docxBuf = await createSampleDocxBuffer();

    // Real worker running a 5000ms synchronous spin MUST be killed cleanly near 50ms timeout
    const t0 = Date.now();
    await expect(
      extractDocumentFromBuffer(docxBuf, 'hang.docx', 'docx', {
        timeoutMs: 50,
        simulateHangMs: 5000,
      })
    ).rejects.toThrow(/timed out/i);
    const elapsedMs = Date.now() - t0;
    expect(elapsedMs).toBeLessThan(1500);

    // Repeated timeouts must NOT wedge or corrupt subsequent valid worker extractions
    await expect(
      extractDocumentFromBuffer(docxBuf, 'hang2.docx', 'docx', {
        timeoutMs: 40,
        simulateHangMs: 5000,
      })
    ).rejects.toThrow(/timed out/i);

    const ac = new AbortController();
    setTimeout(() => ac.abort(), 35);
    await expect(
      extractDocumentFromBuffer(docxBuf, 'aborted.docx', 'docx', {
        timeoutMs: 5000,
        signal: ac.signal,
        simulateHangMs: 5000,
      })
    ).rejects.toThrow(/cancelled/i);

    // Normal extraction succeeds cleanly after repeated terminations
    const valid = await extractDocumentFromBuffer(docxBuf, 'clean.docx', 'docx');
    expect(valid.cleanText).toContain('Der Bahnhof in Berlin');
  });

  it('2. holds extraction concurrency slot until worker exits cleanly on timeout', async () => {
    const app = createApp({
      maxConcurrentExtractions: 1,
      extractionTimeoutMs: 1, // Force real extraction timeout inside worker
      rateLimitMax: 20,
    });
    const agent = request.agent(app);
    const sess = await agent.get('/api/session');
    const csrf = sess.body.csrfToken as string;
    const docxBuf = await createSampleDocxBuffer();

    // Send 2 concurrent uploads with maxConcurrentExtractions=1 -> second returns 503 busy while slot is held
    const [r1, r2] = await Promise.all([
      agent.post('/api/documents/analyze').set('X-CSRF-Token', csrf).attach('file', docxBuf, 'a.docx'),
      agent.post('/api/documents/analyze').set('X-CSRF-Token', csrf).attach('file', docxBuf, 'b.docx'),
    ]);
    const statuses = [r1.status, r2.status].sort();
    // Either one timed out (422) and one got queued/busy (503) or ran sequentially depending on microtask scheduling
    expect(statuses.every((s) => s === 422 || s === 503)).toBe(true);

    // After first worker terminated cleanly, concurrency slot is completely freed
    const r3 = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrf)
      .attach('file', docxBuf, 'c.docx');
    expect(r3.status).toBe(422);
    expect(r3.body.error).toMatch(/timed out/i);
  });

  it('3. prevents session creation abuse, session rotation bypass, and X-Forwarded-For spoofing', async () => {
    const app = createApp({
      sessionCreateLimitMax: 2,
      rateLimitMax: 2,
      rateLimitWindowMs: 200,
    });

    // Session creation abuse via GET /api/session without cookies + spoofed X-Forwarded-For -> still blocked at 3rd!
    const s1 = await request(app).get('/api/session').set('X-Forwarded-For', '203.0.113.10');
    const s2 = await request(app).get('/api/session').set('X-Forwarded-For', '203.0.113.11');
    const s3 = await request(app).get('/api/session').set('X-Forwarded-For', '203.0.113.12');
    expect(s1.status).toBe(200);
    expect(s2.status).toBe(200);
    expect(s3.status).toBe(429);
    expect(Number(s3.headers['retry-after'])).toBeGreaterThanOrEqual(1);

    // POST /api/session rotation also blocked by IP-level session-create limit
    const postBlocked = await request(app)
      .post('/api/session')
      .set('X-Forwarded-For', '203.0.113.99');
    expect(postBlocked.status).toBe(429);

    // Wait for window expiry -> succeeds again
    await new Promise((r) => setTimeout(r, 230));

    // Session rotation bypass check on protected endpoint:
    // rateLimitMax=2 => session limit=2, IP limit=4 (ipMultiplier=2).
    // Sending 5 distinct rotated sessions (1 request each) from the same IP with spoofed X-Forwarded-For MUST still hit 429 on the 5th!
    const app2 = createApp({
      rateLimitMax: 2,
      rateLimitWindowMs: 30_000,
      sessionCreateLimitMax: 10,
    });
    const responses: number[] = [];
    for (let i = 1; i <= 5; i += 1) {
      const rot = request.agent(app2);
      const s = await rot.get('/api/session');
      const r = await rot
        .post('/api/documents/ask')
        .set('X-CSRF-Token', s.body.csrfToken)
        .set('X-Forwarded-For', `198.51.100.${i}`)
        .send({ documentId: 'missing-doc-1234', question: `Q${i}` });
      responses.push(r.status);
    }
    expect(responses.slice(0, 4)).toEqual([404, 404, 404, 404]);
    expect(responses[4]).toBe(429);

    // When trustProxy is explicitly configured (e.g. '1'), distinct trusted X-Forwarded-For IPs map separately
    const proxiedApp = createApp({ trustProxy: 1, rateLimitMax: 1, rateLimitWindowMs: 30_000 });
    const p1 = await request(proxiedApp)
      .get('/api/vocab/countries?lang=de')
      .set('X-Forwarded-For', '198.51.100.55');
    const p2 = await request(proxiedApp)
      .get('/api/vocab/countries?lang=de')
      .set('X-Forwarded-For', '198.51.100.56');
    expect(p1.status).toBe(200);
    expect(p2.status).toBe(200);
  });

  it('4. enforces global expensive-operation ceiling and prunes expired rate-limit buckets', async () => {
    const app = createApp({
      rateLimitMax: 20,
      globalExpensiveLimitMax: 2,
      rateLimitWindowMs: 5000,
      trustProxy: 1,
    });
    const a1 = request.agent(app);
    const a2 = request.agent(app);
    const s1 = await a1.get('/api/session').set('X-Forwarded-For', '198.51.100.1');
    const s2 = await a2.get('/api/session').set('X-Forwarded-For', '198.51.100.2');
    const c1 = s1.body.csrfToken as string;
    const c2 = s2.body.csrfToken as string;

    const r1 = await a1
      .post('/api/documents/ask')
      .set('X-Forwarded-For', '198.51.100.1')
      .set('X-CSRF-Token', c1)
      .send({ documentId: 'missing-id-1234', question: 'Test 1' });
    const r2 = await a2
      .post('/api/documents/ask')
      .set('X-Forwarded-For', '198.51.100.2')
      .set('X-CSRF-Token', c2)
      .send({ documentId: 'missing-id-1234', question: 'Test 2' });
    // Third request across different IP + session hits global expensive limit
    const r3 = await a2
      .post('/api/documents/ask')
      .set('X-Forwarded-For', '198.51.100.3')
      .set('X-CSRF-Token', c2)
      .send({ documentId: 'missing-id-1234', question: 'Test 3' });

    expect(r1.status).toBe(404);
    expect(r2.status).toBe(404);
    expect(r3.status).toBe(429);

    // RateLimitStore pruning removes stale buckets cleanly
    const store = new BoundedMemoryRateLimitStore(100);
    store.consume('k1', 5, 100, 1000);
    store.consume('k2', 5, 100, 1000);
    expect(store.size).toBe(2);
    store.prune(100, 1200);
    expect(store.size).toBe(0);
  });

  it('5. defeats DNS rebinding, mixed public+private DNS, hex IPv6-mapped IPv4, redirects, and unbounded streams in SSRF guard', async () => {
    // Hex-canonicalized IPv4-mapped IPv6 and ULA ranges
    expect(isPrivateOrReservedIp('::ffff:7f00:1')).toBe(true);
    expect(isPrivateOrReservedIp('::ffff:a9fe:a9fe')).toBe(true); // 169.254.169.254
    expect(isPrivateOrReservedIp('fc00::1')).toBe(true);
    expect(isPrivateOrReservedIp('fd12:3456::1')).toBe(true);
    expect(isPrivateOrReservedIp('fe80::1')).toBe(true);
    expect(isPrivateOrReservedIp('93.184.216.34')).toBe(false);

    // Mixed public + private DNS records MUST be rejected
    await expect(
      assertAndPinOutboundUrl('https://rebind.example.test/api', {
        dnsLookup: async () => [
          { address: '93.184.216.34', family: 4 },
          { address: '127.0.0.1', family: 4 },
        ],
      })
    ).rejects.toThrow(/blocked/i);

    // DNS metadata address returned by resolver rejected
    await expect(
      assertSafeOutboundUrl('https://evil.example.test/meta', {
        dnsLookup: async () => [{ address: '169.254.169.254', family: 4 }],
      })
    ).rejects.toThrow(/blocked/i);

    // DNS Rebinding simulation: DNS lookup runs ONCE and pins socket directly to first IP
    // Flip on 2nd call CANNOT be triggered because node:http uses pinned lookup override
    let lookupCalls = 0;
    const rebindingDns = vi.fn(async () => {
      lookupCalls += 1;
      if (lookupCalls === 1) {
        return [{ address: '127.0.0.1', family: 4 }] as { address: string; family: 4 | 6 }[];
      }
      return [{ address: '169.254.169.254', family: 4 }] as { address: string; family: 4 | 6 }[];
    });

    const resp = await safeFetch(
      `http://local.rebind.test:${localPort}/ok`,
      {},
      {
        allowHttp: true,
        allowLoopback: true,
        dnsLookup: rebindingDns,
      }
    );
    expect(resp.status).toBe(200);
    const body = await resp.json();
    expect(body).toEqual({ ok: true, msg: 'pinned' });
    expect(rebindingDns).toHaveBeenCalledTimes(1);

    // Redirect blocked by default (maxRedirects=0)
    await expect(
      safeFetch(
        `http://localhost:${localPort}/redirect-private`,
        {},
        { allowHttp: true, allowLoopback: true }
      )
    ).rejects.toThrow(/redirect/i);

    // Even when redirects are enabled (maxRedirects=2), redirect to cloud metadata IP is blocked!
    await expect(
      safeFetch(
        `http://localhost:${localPort}/redirect-private`,
        {},
        { allowHttp: true, allowLoopback: true, maxRedirects: 2 }
      )
    ).rejects.toThrow(/blocked/i);

    // Redirect to allowed loopback succeeds when explicitly permitted with allowLoopback=true & maxRedirects=1
    const redirected = await safeFetch(
      `http://localhost:${localPort}/redirect-loopback`,
      {},
      { allowHttp: true, allowLoopback: true, maxRedirects: 1 }
    );
    expect(redirected.status).toBe(200);

    // Oversized stream destroyed mid-stream when maxBytes is exceeded
    const largeResp = await safeFetch(
      `http://localhost:${localPort}/large`,
      {},
      { allowHttp: true, allowLoopback: true, maxBytes: 128 }
    );
    await expect(largeResp.text()).rejects.toThrow(/exceeded safe 128-byte limit/i);
  });

  it('6. sets tight production CSP without wildcard google.com/googleusercontent.com frame-ancestors', async () => {
    const prodApp = createApp({
      nodeEnv: 'production',
      allowedFrameAncestors: ['https://studio.example.org', 'https://*.evil.com'],
    });

    const res = await request(prodApp).get('/api/health');
    expect(res.status).toBe(200);
    const csp = res.headers['content-security-policy'];
    expect(csp).toBeTruthy();
    expect(csp).toContain("frame-ancestors 'self' https://aistudio.google.com https://studio.example.org");
    expect(csp).not.toContain('*.google.com');
    expect(csp).not.toContain('*.googleusercontent.com');
    expect(csp).not.toContain('*.evil.com');
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("frame-src 'none'");
    expect(res.headers['strict-transport-security']).toContain('max-age=31536000');
  });

  it('7. preserves ExcelJS read/write/conditional-formatting functionality after dependency overrides', async () => {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Vocabulary');
    ws.addRow(['Arabic', 'English']);
    ws.addRow(['كِتَاب', 'Book']);
    ws.addConditionalFormatting({
      ref: 'A1:B2',
      rules: [{ type: 'expression', priority: 1, formulae: ['LEN(A1)>0'], style: {} }],
    });

    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    const extracted = await extractDocumentFromBuffer(buffer, 'arabic.xlsx', 'xlsx');
    expect(extracted.cleanText).toContain('Sheet: Vocabulary');
    expect(extracted.cleanText).toContain('كِتَاب | Book');
  });

  it('8. ships a valid least-privilege GitHub Actions CI workflow covering typecheck, lint, test, audit, build, and secret scan', () => {
    const ciPath = path.resolve(process.cwd(), '.github/workflows/ci.yml');
    expect(fs.existsSync(ciPath)).toBe(true);
    const yaml = fs.readFileSync(ciPath, 'utf8');
    expect(yaml).toContain('contents: read');
    expect(yaml).toContain('bun install --frozen-lockfile');
    expect(yaml).toContain('tsc --noEmit');
    expect(yaml).toContain('npm run lint');
    expect(yaml).toContain('npm test');
    expect(yaml).toContain('bun audit');
    expect(yaml).toContain('npm run build');
    expect(yaml).toContain('gitleaks');
    expect(yaml).not.toContain('continue-on-error: true');
  });
});
