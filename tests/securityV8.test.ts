// @vitest-environment node
import JSZip from 'jszip';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../server';
import { extractDocumentFromBuffer } from '../server/documents/extractor';
import { validateStrictSecurityConfig } from '../server/security/envCheck';
import {
  buildSecurityLogEntry,
  generateCorrelationId,
  redactSensitiveData,
} from '../server/security/logger';
import {
  escapeHtml,
  sanitizeParsedJson,
  sanitizeRichTextHtml,
} from '../server/security/sanitizer';
import {
  assertAndPinOutboundUrl,
  isPrivateOrReservedIp,
} from '../server/security/ssrfGuard';

async function buildDocxWithEntries(entries: Record<string, string>): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>'
  );
  for (const [name, content] of Object.entries(entries)) {
    zip.file(name, content);
  }
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('LinguaMaster V8 Security Hardening Regression Suite', () => {
  it('1. validates strict production config and rejects weak/missing/identical secrets and insecure origins', () => {
    expect(() =>
      validateStrictSecurityConfig({
        NODE_ENV: 'production',
        SESSION_SECRET: 'short',
        ALLOWED_ORIGINS: 'https://linguamaster.example',
      })
    ).toThrow(/SESSION_SECRET/i);

    expect(() =>
      validateStrictSecurityConfig({
        NODE_ENV: 'production',
        SESSION_SECRET: 'linguamaster-secret-default-1234567890',
        ALLOWED_ORIGINS: 'https://linguamaster.example',
      })
    ).toThrow(/weak or predictable/i);

    expect(() =>
      validateStrictSecurityConfig({
        NODE_ENV: 'production',
        SESSION_SECRET: 'xK9#vP2$mN7!qL4@rT8^wZ3&yB6*cD1(',
        CSRF_SECRET: 'xK9#vP2$mN7!qL4@rT8^wZ3&yB6*cD1(',
        ALLOWED_ORIGINS: 'https://linguamaster.example',
      })
    ).toThrow(/distinct/i);

    expect(() =>
      validateStrictSecurityConfig({
        NODE_ENV: 'production',
        SESSION_SECRET: 'xK9#vP2$mN7!qL4@rT8^wZ3&yB6*cD1(',
        ALLOWED_ORIGINS: 'http://insecure.example.com',
      })
    ).toThrow(/ALLOWED_ORIGINS/i);

    expect(() =>
      validateStrictSecurityConfig({
        NODE_ENV: 'production',
        SESSION_SECRET: 'xK9#vP2$mN7!qL4@rT8^wZ3&yB6*cD1(',
        ALLOWED_ORIGINS: '*',
      })
    ).toThrow(/ALLOWED_ORIGINS/i);

    const ok = validateStrictSecurityConfig({
      NODE_ENV: 'production',
      SESSION_SECRET: 'xK9#vP2$mN7!qL4@rT8^wZ3&yB6*cD1(',
      CSRF_SECRET: 'aB3!cD6@eF9#gH2$iJ5%kL8^mN1&oP4*',
      ALLOWED_ORIGINS: 'https://linguamaster.example',
    });
    expect(ok.allowedOrigins).toEqual(['https://linguamaster.example']);
  });

  it('2. rotates session identifiers on POST /api/session and revokes prior cookies & stored documents on logout', async () => {
    const app = createApp({ rateLimitMax: 30, sessionCreateLimitMax: 20 });
    const agent = request.agent(app);

    const initial = await agent.get('/api/session');
    expect(initial.status).toBe(200);
    expect(initial.headers['cache-control']).toBe('no-store, private');
    const cookie1 = initial.headers['set-cookie'] as unknown as string[];
    const csrf1 = initial.body.csrfToken as string;

    // Upload a document tied to session 1
    const docx = await buildDocxWithEntries({
      'word/document.xml':
        '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Das Buch liegt auf dem Tisch.</w:t></w:r></w:p></w:body></w:document>',
    });
    const uploaded = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', csrf1)
      .attach('file', docx, 'notes.docx');
    expect(uploaded.status).toBe(200);
    expect(uploaded.headers['cache-control']).toBe('no-store, private');
    const docId = uploaded.body.document.metadata.id as string;

    // Rotate session via POST /api/session -> issues new token & revokes cookie1
    const rotated = await agent.post('/api/session');
    expect(rotated.status).toBe(200);
    const csrf2 = rotated.body.csrfToken as string;
    expect(csrf2).not.toBe(csrf1);

    // Replaying revoked cookie1 MUST fail with 401 SESSION_REQUIRED
    const replayOld = await request(app)
      .post('/api/documents/ask')
      .set('Cookie', cookie1)
      .set('X-CSRF-Token', csrf1)
      .send({ documentId: docId, question: 'What is in the notes?' });
    expect(replayOld.status).toBe(401);

    // Explicit logout/revocation without CSRF MUST fail (403 logout-CSRF guard)
    const badRevoke = await agent.post('/api/session/revoke');
    expect(badRevoke.status).toBe(403);

    // Valid revocation succeeds, clears cookies, revokes session 2, and removes stored document
    const revoked = await agent.post('/api/session/revoke').set('X-CSRF-Token', csrf2);
    expect(revoked.status).toBe(200);
    expect(revoked.body.revoked).toBe(true);
    const clearedCookies = (revoked.headers['set-cookie'] as unknown as string[]) ?? [];
    expect(clearedCookies.some((c) => c.includes('Max-Age=0'))).toBe(true);

    // Using csrf2 after revocation fails with 401
    const afterRevoke = await agent
      .post('/api/documents/ask')
      .set('X-CSRF-Token', csrf2)
      .send({ documentId: docId, question: 'Still accessible?' });
    expect(afterRevoke.status).toBe(401);
  });

  it('3. enforces Origin & Referer checks on mutating routes and tightens Permissions-Policy', async () => {
    const app = createApp({ rateLimitMax: 30, sessionCreateLimitMax: 20 });

    const health = await request(app).get('/api/health');
    expect(health.headers['permissions-policy']).toContain('payment=()');
    expect(health.headers['permissions-policy']).toContain('usb=()');
    expect(health.headers['permissions-policy']).toContain('microphone=(self)');

    // Untrusted Origin blocked
    const evilOrigin = await request(app)
      .post('/api/session')
      .set('Origin', 'https://attacker.evil.example');
    expect(evilOrigin.status).toBe(403);

    // Untrusted Referer without Origin blocked on mutating route
    const evilReferer = await request(app)
      .post('/api/session')
      .set('Referer', 'https://phishing.evil.example/form.html');
    expect(evilReferer.status).toBe(403);
  });

  it('4. blocks extended IANA, TEST-NET, and Benchmarking CIDRs alongside metadata/IPv6-mapped ranges in SSRF guard', async () => {
    for (const ip of [
      '192.0.0.1',
      '192.0.2.10',
      '198.18.0.1',
      '198.19.255.254',
      '198.51.100.42',
      '203.0.113.99',
      '169.254.169.254',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
    ]) {
      expect(isPrivateOrReservedIp(ip)).toBe(true);
    }

    await expect(assertAndPinOutboundUrl('https://198.18.0.1/api')).rejects.toThrow(/blocked/i);
    await expect(assertAndPinOutboundUrl('https://203.0.113.5/api')).rejects.toThrow(/blocked/i);
    await expect(assertAndPinOutboundUrl('https://192.0.2.1/api')).rejects.toThrow(/blocked/i);
  });

  it('5. blocks OOXML VBA macros, executable archive payloads, and XXE DOCTYPE/ENTITY declarations', async () => {
    const macroDocx = await buildDocxWithEntries({
      'word/document.xml':
        '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p></w:body></w:document>',
      'word/vbaProject.bin': 'FAKE_VBA_MACRO_PAYLOAD',
    });
    await expect(extractDocumentFromBuffer(macroDocx, 'macro.docx', 'docx')).rejects.toThrow(
      /macro|executable/i
    );

    const exeZipDocx = await buildDocxWithEntries({
      'word/document.xml':
        '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p></w:body></w:document>',
      'word/embeddings/payload.ps1': 'Write-Host pwn',
    });
    await expect(extractDocumentFromBuffer(exeZipDocx, 'script.docx', 'docx')).rejects.toThrow(
      /macro|executable/i
    );

    const xxeDocx = await buildDocxWithEntries({
      'word/document.xml':
        '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>&xxe;</w:t></w:r></w:p></w:body></w:document>',
    });
    await expect(extractDocumentFromBuffer(xxeDocx, 'xxe.docx', 'docx')).rejects.toThrow(/xxe|doctype/i);

    // End-to-end API upload rejection for XXE DOCX
    const app = createApp({ rateLimitMax: 20 });
    const agent = request.agent(app);
    const sess = await agent.get('/api/session');
    const uploadRes = await agent
      .post('/api/documents/analyze')
      .set('X-CSRF-Token', sess.body.csrfToken)
      .attach('file', xxeDocx, 'xxe.docx');
    expect(uploadRes.status).toBe(422);
    expect(uploadRes.body.error).toMatch(/xxe|doctype/i);
  });

  it('6. neutralizes HTML/SVG XSS payloads and strips prototype-pollution keys from API JSON bodies', async () => {
    expect(escapeHtml(`<img src=x onerror="alert('x')">`)).toBe(
      '&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt;'
    );

    const xss = `<p>Hallo</p><script>alert(1)</script><svg onload="alert(2)"><circle/></svg><img src="x" onerror="alert(3)"><a href="javascript:alert(4)">link</a>`;
    const clean = sanitizeRichTextHtml(xss);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('<svg');
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('<p>Hallo</p>');

    const polluted = JSON.parse(
      `{"word":"das Fenster","__proto__":{"pollutedAdmin":true},"constructor":{"prototype":{"pwned":1}}}`
    );
    const sanitized = sanitizeParsedJson(polluted) as Record<string, unknown>;
    expect(sanitized.word).toBe('das Fenster');
    expect(Object.prototype.hasOwnProperty.call(sanitized, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(sanitized, 'constructor')).toBe(false);
    expect(({} as Record<string, unknown>).pollutedAdmin).toBeUndefined();

    // Verify Express JSON sanitization middleware protects live endpoints
    const app = createApp({ rateLimitMax: 20 });
    const agent = request.agent(app);
    const sess = await agent.get('/api/session');
    const res = await agent
      .post('/api/documents/ask')
      .set('X-CSRF-Token', sess.body.csrfToken)
      .set('Content-Type', 'application/json')
      .send('{"documentId":"missing-doc-1234","question":"Hi","__proto__":{"isAdmin":true}}');
    expect(res.status).toBe(404);
    expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
  });

  it('7. redacts Bearer tokens, JWTs, cookies, and extracted text in structured security log entries', () => {
    const corrId = generateCorrelationId('corr-req-12345');
    expect(corrId).toBe('corr-req-12345');
    expect(generateCorrelationId('bad header!!')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );

    const redacted = redactSensitiveData({
      authorization: 'Bearer topsecret-value',
      cookie: 'lm_sid=secretcookie',
      csrfToken: 'csrf-secret',
      extractedText: 'Private contract text',
      note: 'Saw token Bearer abc.def.ghi and eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U',
    }) as Record<string, unknown>;

    expect(redacted.authorization).toBe('[REDACTED]');
    expect(redacted.cookie).toBe('[REDACTED]');
    expect(redacted.csrfToken).toBe('[REDACTED]');
    expect(redacted.extractedText).toBe('[REDACTED]');
    expect(String(redacted.note)).toContain('Bearer [REDACTED]');
    expect(String(redacted.note)).toContain('[REDACTED_JWT]');

    const entry = buildSecurityLogEntry('warn', 'CSRF_VIOLATION', corrId, {
      path: '/api/documents/ask',
      token: 'secret123',
    });
    expect(entry.category).toBe('SECURITY_AUDIT');
    expect(entry.event).toBe('CSRF_VIOLATION');
    expect(entry.correlationId).toBe(corrId);
    expect((entry.details as Record<string, unknown>).token).toBe('[REDACTED]');
  });
});
