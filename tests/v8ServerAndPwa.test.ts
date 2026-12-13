// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../server';
import { LANGUAGE_CATALOG } from '../src/data/languages';

describe('LinguaMaster V8 Server Compression, Level Packs & Service Worker', () => {
  it('ships valid, non-empty level-sliced vocab packs for all 15 languages across A1-B2', () => {
    const levels = ['a1', 'a2', 'b1', 'b2'] as const;
    let totalPackFiles = 0;

    for (const lang of LANGUAGE_CATALOG) {
      for (const lvl of levels) {
        const packPath = path.resolve(process.cwd(), 'public', 'data', 'packs', lang.id, `${lvl}.json`);
        expect(fs.existsSync(packPath), `Missing ${packPath}`).toBe(true);
        const raw = fs.readFileSync(packPath, 'utf8');
        const parsed = JSON.parse(raw) as {
          schemaVersion: number;
          languageId: string;
          cefrLevel: string;
          count: number;
          vocabulary: Array<{
            id: string;
            languageId: string;
            word: string;
            meaningEn: string;
            meaningUr: string;
            cefrLevel: string;
          }>;
        };
        expect(parsed.languageId).toBe(lang.id);
        expect(parsed.cefrLevel).toBe(lvl.toUpperCase());
        expect(Array.isArray(parsed.vocabulary)).toBe(true);
        expect(parsed.vocabulary.length).toBeGreaterThan(0);
        expect(parsed.vocabulary[0].languageId).toBe(lang.id);
        expect(parsed.vocabulary[0].cefrLevel).toBe(lvl.toUpperCase());
        expect(parsed.vocabulary[0].word.length).toBeGreaterThan(0);
        expect(parsed.vocabulary[0].meaningEn.length).toBeGreaterThan(0);
        expect(parsed.vocabulary[0].meaningUr.length).toBeGreaterThan(0);
        totalPackFiles += 1;
      }
    }

    expect(totalPackFiles).toBe(60);
  });

  it('parses public/sw.js cleanly as pure ES JavaScript with V8 caches, offline fallback, and /api bypass', () => {
    const swPath = path.resolve(process.cwd(), 'public', 'sw.js');
    const swSource = fs.readFileSync(swPath, 'utf8');

    // Must compile with zero syntax or TypeScript-annotation errors inside Node vm
    expect(() => new vm.Script(swSource, { filename: 'public/sw.js' })).not.toThrow();
    expect(swSource).toContain('lm-static-v8');
    expect(swSource).toContain('lm-packs-v8');
    expect(swSource).toContain('/offline.html');
    expect(swSource).toContain("url.pathname.startsWith('/api/')");
    expect(swSource).toContain('SKIP_WAITING');

    const offlinePath = path.resolve(process.cwd(), 'public', 'offline.html');
    expect(fs.existsSync(offlinePath)).toBe(true);
    const offlineHtml = fs.readFileSync(offlinePath, 'utf8');
    expect(offlineHtml).toContain('LinguaMaster');
    expect(offlineHtml).toContain('Offline Mode');
  });

  it('serves API health & security headers cleanly and preserves Brotli/Gzip compression support in server.ts', async () => {
    const app = createApp({ nodeEnv: 'production' });
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.headers['x-request-id']).toBeDefined();
    expect(res.headers['content-security-policy']).toBeDefined();

    // Verify server.ts defines immutable caching for /assets and no-cache for index.html & sw.js
    const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    expect(serverSource).toContain('zlib.brotliCompressSync');
    expect(serverSource).toContain('zlib.gzipSync');
    expect(serverSource).toContain('immutable: true');
    expect(serverSource).toContain("res.setHeader('Cache-Control', 'no-cache')");

    // Verify Node zlib Brotli compression ratio on sample JSON vocab pack
    const samplePack = fs.readFileSync(
      path.resolve(process.cwd(), 'public', 'data', 'packs', 'de', 'a1.json')
    );
    const br = zlib.brotliCompressSync(samplePack, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 },
    });
    expect(br.byteLength).toBeLessThan(samplePack.byteLength * 0.5);
  });
});
