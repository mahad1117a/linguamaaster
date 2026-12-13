// @vitest-environment node
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server';
import { validateStartupEnvironment } from '../server/security/envCheck';
import { SessionManager } from '../server/security/sessionAuth';
import { readResponseBufferWithLimit, safeFetch } from '../server/security/ssrfGuard';

describe('LinguaMaster V9 Security Hardening Verification Suite', () => {
  let stalledServer: http.Server;
  let stalledPort: number;
  let stalledSocketClosed = false;

  beforeAll(async () => {
    stalledServer = http.createServer((req, res) => {
      if (req.url === '/stall-after-headers') {
        stalledSocketClosed = false;
        req.on('close', () => {
          stalledSocketClosed = true;
        });
        res.on('close', () => {
          stalledSocketClosed = true;
        });
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.write('partial-chunk-');
        // Deliberately stall body indefinitely without calling res.end()
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('ok');
    });

    await new Promise<void>((resolve) => {
      stalledServer.listen(0, '127.0.0.1', () => {
        const addr = stalledServer.address();
        stalledPort = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => stalledServer.close(() => resolve()));
  });

  it('1. activates strict startup validation in production while preserving Cloud Run & dev zero-config startup', () => {
    // Development zero-config works without secrets
    const dev = validateStartupEnvironment({ NODE_ENV: 'development' });
    expect(dev.securityConfig.nodeEnv).toBe('development');

    // Managed Cloud Run / zero-config production starts cleanly with ephemeral 256-bit CSPRNG fallback & warning
    const cloudRunProd = validateStartupEnvironment({
      NODE_ENV: 'production',
      PORT: '3000',
      ALLOWED_ORIGINS: 'https://app.linguamaster.example',
    });
    expect(cloudRunProd.securityConfig.nodeEnv).toBe('production');
    expect(cloudRunProd.report.port).toBe(3000);
    expect(
      cloudRunProd.report.warnings.some((w) => w.includes('ephemeral per-process CSPRNG secret'))
    ).toBe(true);

    // Explicit strict mode refuses to start when SESSION_SECRET is missing
    expect(() =>
      validateStartupEnvironment({
        NODE_ENV: 'production',
        REQUIRE_SESSION_SECRET: 'true',
        ALLOWED_ORIGINS: 'https://app.linguamaster.example',
      })
    ).toThrow(/SECURITY_STARTUP_FATAL/i);

    // Production ALWAYS refuses to start when a weak or short SESSION_SECRET is configured
    expect(() =>
      validateStartupEnvironment({
        NODE_ENV: 'production',
        SESSION_SECRET: 'linguamaster-weak-secret-1234567890',
        ALLOWED_ORIGINS: 'https://app.linguamaster.example',
      })
    ).toThrow(/SECURITY_STARTUP_FATAL/i);

    // Production starts cleanly when high-entropy distinct secrets and HTTPS origin are configured
    const prod = validateStartupEnvironment({
      NODE_ENV: 'production',
      SESSION_SECRET: 'xK9#vP2$mN7!qL4@rT8^wZ3&yB6*cD1(',
      CSRF_SECRET: 'aB3!cD6@eF9#gH2$iJ5%kL8^mN1&oP4*',
      ALLOWED_ORIGINS: 'https://app.linguamaster.example',
    });
    expect(prod.securityConfig.nodeEnv).toBe('production');

    // server.ts startup invokes validateStartupEnvironment
    const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    expect(serverSource).toContain('validateStartupEnvironment(process.env)');
  });

  it('2. validates exact CORS scheme, host, and port and blocks scheme downgrades in production', async () => {
    const prodApp = createApp({
      nodeEnv: 'production',
      allowedOrigins: ['https://app.linguamaster.example'],
    });

    // Exact HTTPS origin allowed
    const allowedRes = await request(prodApp)
      .get('/api/health')
      .set('Origin', 'https://app.linguamaster.example');
    expect(allowedRes.status).toBe(200);
    expect(allowedRes.headers['access-control-allow-origin']).toBe('https://app.linguamaster.example');
    expect(allowedRes.headers['access-control-allow-credentials']).toBe('true');

    // Same host over HTTP downgraded scheme MUST be blocked (403) and NOT reflected
    const downgradedHttp = await request(prodApp)
      .get('/api/health')
      .set('Origin', 'http://app.linguamaster.example');
    expect(downgradedHttp.status).toBe(403);
    expect(downgradedHttp.headers['access-control-allow-origin']).toBeUndefined();

    // Same host over non-matching port MUST be blocked (403) and NOT reflected
    const wrongPort = await request(prodApp)
      .get('/api/health')
      .set('Origin', 'https://app.linguamaster.example:8443');
    expect(wrongPort.status).toBe(403);
    expect(wrongPort.headers['access-control-allow-origin']).toBeUndefined();

    // Localhost HTTP is NOT bypassed in production
    const prodLocalhostHttp = await request(prodApp)
      .get('/api/health')
      .set('Origin', 'http://localhost:3000');
    expect(prodLocalhostHttp.status).toBe(403);
    expect(prodLocalhostHttp.headers['access-control-allow-origin']).toBeUndefined();

    // Downgraded HTTP Referer on mutating request without Origin is blocked in production
    const badReferer = await request(prodApp)
      .post('/api/session')
      .set('Referer', 'http://app.linguamaster.example/workspace');
    expect(badReferer.status).toBe(403);
  });

  it('3. enforces distinct CSRF_SECRET key derivation across SessionManager and Express routes', async () => {
    const sharedSessionSecret = 'xK9#vP2$mN7!qL4@rT8^wZ3&yB6*cD1(';
    const mgrA = new SessionManager({
      secret: sharedSessionSecret,
      csrfSecret: 'aB3!cD6@eF9#gH2$iJ5%kL8^mN1&oP4*',
    });
    const mgrB = new SessionManager({
      secret: sharedSessionSecret,
      csrfSecret: 'zZ9!yY8@xX7#wW6$vV5%uU4^tT3&sS2*',
    });

    const tokA = mgrA.createSessionToken();
    // Session token verifies under same SESSION_SECRET, but CSRF tokens differ strictly due to distinct CSRF_SECRET
    const verifiedInB = mgrB.verifySessionToken(tokA.token);
    expect(verifiedInB?.sessionId).toBe(tokA.context.sessionId);
    expect(verifiedInB?.csrfToken).not.toBe(tokA.context.csrfToken);

    // Live Express rejection when CSRF token came from a mismatched CSRF_SECRET
    const appA = createApp({
      sessionSecret: sharedSessionSecret,
      csrfSecret: 'aB3!cD6@eF9#gH2$iJ5%kL8^mN1&oP4*',
    });
    const appB = createApp({
      sessionSecret: sharedSessionSecret,
      csrfSecret: 'zZ9!yY8@xX7#wW6$vV5%uU4^tT3&sS2*',
    });

    const sessA = await request(appA).get('/api/session');
    const cookieA = sessA.headers['set-cookie'] as unknown as string[];
    const csrfA = sessA.body.csrfToken as string;

    const mismatchRes = await request(appB)
      .post('/api/documents/ask')
      .set('Cookie', cookieA)
      .set('X-CSRF-Token', csrfA)
      .send({ documentId: 'missing-doc-1234', question: 'Test CSRF key binding' });
    expect(mismatchRes.status).toBe(403);
    expect(mismatchRes.body.code).toBe('CSRF_INVALID');
  });

  it('4. terminates stalled upstream response bodies cleanly once timeout expires in ssrfGuard', async () => {
    const t0 = Date.now();
    const resp = await safeFetch(
      `http://127.0.0.1:${stalledPort}/stall-after-headers`,
      {},
      { allowHttp: true, allowLoopback: true, timeoutMs: 80 }
    );
    expect(resp.status).toBe(200);

    await expect(readResponseBufferWithLimit(resp, 4096)).rejects.toThrow(/timed out/i);
    const elapsedMs = Date.now() - t0;
    expect(elapsedMs).toBeLessThan(1000);

    // Wait briefly for socket close event propagation
    await new Promise((r) => setTimeout(r, 30));
    expect(stalledSocketClosed).toBe(true);
  });

  it('5. disables PDF.js eval support on server and hardens Vite dev server host/allowlist', () => {
    const extractorCoreSource = fs.readFileSync(
      path.resolve(process.cwd(), 'server', 'documents', 'extractorCore.ts'),
      'utf8'
    );
    expect(extractorCoreSource).toContain('isEvalSupported: false');

    const viteConfigSource = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    expect(viteConfigSource).not.toContain('allowedHosts: true');
    expect(viteConfigSource).not.toContain("host: '0.0.0.0'");
    expect(viteConfigSource).toContain('127.0.0.1');
    expect(viteConfigSource).toContain('getAllowedDevHosts');
  });

  it('6. handles POST /api/tts with private non-stored cache headers and discloses Google TTS transmission', async () => {
    const app = createApp({ rateLimitMax: 30 });

    const emptyPost = await request(app)
      .post('/api/tts')
      .send({ text: '   ', lang: 'ar' });
    expect(emptyPost.status).toBe(400);

    const badLangPost = await request(app)
      .post('/api/tts')
      .send({ text: 'Hallo', lang: 'invalid_xx' });
    expect(badLangPost.status).toBe(400);

    const postRes = await request(app)
      .post('/api/tts')
      .send({ text: 'بَا', lang: 'ar-SA', rate: 0.9 });
    expect([200, 503]).toContain(postRes.status);
    if (postRes.status === 200) {
      expect(postRes.headers['cache-control']).toBe('private, no-store');
      expect(postRes.headers['cache-control']).not.toContain('public');
    }

    const getRes = await request(app).get(`/api/tts?text=${encodeURIComponent('بَا')}&lang=ar-SA`);
    expect([200, 503]).toContain(getRes.status);
    if (getRes.status === 200) {
      expect(getRes.headers['cache-control']).toBe('private, no-store');
    }

    const speechEngineSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src', 'utils', 'speechEngine.ts'),
      'utf8'
    );
    expect(speechEngineSrc).toContain('Google Translate TTS');
    expect(speechEngineSrc).toContain("fetch('/api/tts'");

    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    expect(serverSrc).toContain("res.setHeader('Cache-Control', 'private, no-store')");
    expect(serverSrc).not.toContain("res.setHeader('Cache-Control', 'public, max-age=86400')");
  });
});
