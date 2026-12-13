import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { Readable } from 'node:stream';

export interface ResolvedDnsRecord {
  address: string;
  family: 4 | 6;
}

export type DnsLookupAllFn = (hostname: string) => Promise<ResolvedDnsRecord[]>;

export interface OutboundUrlPolicyOptions {
  allowHttp?: boolean;
  allowLoopback?: boolean;
  allowPrivateNetwork?: boolean;
  allowedHostSuffixes?: string[];
  skipDnsLookup?: boolean;
  maxRedirects?: number;
  maxBytes?: number;
  timeoutMs?: number;
  dnsLookup?: DnsLookupAllFn;
}

export interface PinnedOutboundTarget {
  url: URL;
  pinnedIp: string;
  pinnedFamily: 4 | 6;
  isDirectIp: boolean;
}

const BLOCKED_HOSTNAMES = new Set([
  'metadata.google.internal',
  'metadata',
  '169.254.169.254',
  '0.0.0.0',
  '::',
]);

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;

function extractMappedIpv4FromIpv6(ip: string): string | null {
  const lower = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower.startsWith('::ffff:')) return null;
  const suffix = lower.slice('::ffff:'.length);
  if (net.isIPv4(suffix)) return suffix;

  // Node URL canonicalizes ::ffff:127.0.0.1 into hex form ::ffff:7f00:1
  const hexMatch = suffix.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (!hexMatch) return null;
  const hi = parseInt(hexMatch[1], 16);
  const lo = parseInt(hexMatch[2], 16);
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

export function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (!net.isIP(ip)) return false;

  if (ip === '::1' || ip === '::') return true;

  const mappedV4 = extractMappedIpv4FromIpv6(ip);
  if (mappedV4) {
    return isPrivateOrReservedIp(mappedV4);
  }

  if (net.isIPv6(ip)) {
    // Unique local fc00::/7, link-local fe80::/10, multicast ff00::/8, unspecified/loopback
    const firstWordHex = ip.split(':')[0] || '0';
    const firstWord = parseInt(firstWordHex, 16);
    if (!Number.isNaN(firstWord)) {
      if ((firstWord & 0xfe00) === 0xfc00) return true; // fc00::/7
      if ((firstWord & 0xffc0) === 0xfe80) return true; // fe80::/10
      if ((firstWord & 0xff00) === 0xff00) return true; // ff00::/8
    }
    return (
      ip.startsWith('fc') ||
      ip.startsWith('fd') ||
      ip.startsWith('fe8') ||
      ip.startsWith('fe9') ||
      ip.startsWith('fea') ||
      ip.startsWith('feb') ||
      ip.startsWith('ff')
    );
  }

  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT 100.64.0.0/10
    (a === 169 && b === 254) || // Link-local & cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) || // IETF Protocol Assignments 192.0.0.0/24
    (a === 192 && b === 0 && c === 2) || // TEST-NET-1 192.0.2.0/24
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) || // Benchmarking 198.18.0.0/15
    (a === 198 && b === 51 && c === 100) || // TEST-NET-2 198.51.100.0/24
    (a === 203 && b === 0 && c === 113) || // TEST-NET-3 203.0.113.0/24
    a >= 224 // Multicast / reserved
  );
}

export function isLoopbackIp(ipRaw: string): boolean {
  const ip = ipRaw.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  if (ip === '::1') return true;
  const mappedV4 = extractMappedIpv4FromIpv6(ip);
  if (mappedV4) return isLoopbackIp(mappedV4);
  if (!net.isIPv4(ip)) return false;
  return ip.startsWith('127.');
}

function isLinkLocalMetadataIp(ipRaw: string): boolean {
  const ip = ipRaw.toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const mappedV4 = extractMappedIpv4FromIpv6(ip);
  if (mappedV4) return mappedV4.startsWith('169.254.');
  return ip.startsWith('169.254.') || ip.startsWith('fe80:');
}

function matchesAllowedSuffix(hostname: string, suffixes: string[]): boolean {
  const h = hostname.toLowerCase();
  return suffixes.some((suffix) => {
    const s = suffix.toLowerCase();
    return h === s || h.endsWith(`.${s}`);
  });
}

function isIpAllowedByPolicy(ip: string, options: OutboundUrlPolicyOptions): boolean {
  const loopback = isLoopbackIp(ip);
  if (loopback) {
    return Boolean(options.allowLoopback);
  }
  if (isPrivateOrReservedIp(ip)) {
    if (options.allowPrivateNetwork && !isLinkLocalMetadataIp(ip)) {
      return true;
    }
    return false;
  }
  return true;
}

const defaultDnsLookup: DnsLookupAllFn = async (hostname: string) => {
  const records = await dns.lookup(hostname, { all: true, verbatim: true });
  return records.map((r) => ({
    address: r.address,
    family: r.family === 6 ? 6 : 4,
  }));
};

export async function assertAndPinOutboundUrl(
  rawUrl: string,
  options: OutboundUrlPolicyOptions = {}
): Promise<PinnedOutboundTarget> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid outbound URL format.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Embedded credentials in outbound URLs are not permitted.');
  }

  const allowedProtocols = options.allowHttp ? ['https:', 'http:'] : ['https:'];
  if (!allowedProtocols.includes(parsed.protocol)) {
    throw new Error(`Protocol "${parsed.protocol}" is blocked by outbound security policy.`);
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.internal')) {
    throw new Error(`Destination host "${hostname}" is blocked by outbound security policy.`);
  }

  const isLocalhostName = hostname === 'localhost' || hostname.endsWith('.localhost');
  if (isLocalhostName && !options.allowLoopback) {
    throw new Error('Loopback hostnames are blocked for this outbound request.');
  }

  if (
    options.allowedHostSuffixes &&
    options.allowedHostSuffixes.length > 0 &&
    !matchesAllowedSuffix(hostname, options.allowedHostSuffixes)
  ) {
    throw new Error(`Destination host "${hostname}" is not in the trusted provider allowlist.`);
  }

  const ipVersion = net.isIP(hostname);
  if (ipVersion === 4 || ipVersion === 6) {
    if (!isIpAllowedByPolicy(hostname, options)) {
      throw new Error(`Direct IP address "${hostname}" is blocked by SSRF guard.`);
    }
    return {
      url: parsed,
      pinnedIp: hostname,
      pinnedFamily: ipVersion,
      isDirectIp: true,
    };
  }

  if (isLocalhostName) {
    // allowLoopback was already checked above
    return {
      url: parsed,
      pinnedIp: '127.0.0.1',
      pinnedFamily: 4,
      isDirectIp: false,
    };
  }

  if (options.skipDnsLookup) {
    return {
      url: parsed,
      pinnedIp: '',
      pinnedFamily: 4,
      isDirectIp: false,
    };
  }

  const lookupFn = options.dnsLookup ?? defaultDnsLookup;
  let resolved: ResolvedDnsRecord[];
  try {
    resolved = await lookupFn(hostname);
  } catch {
    throw new Error(`DNS resolution failed for destination host "${hostname}".`);
  }

  if (!Array.isArray(resolved) || resolved.length === 0) {
    throw new Error(`DNS resolution returned no addresses for "${hostname}".`);
  }

  // Reject mixed DNS sets: EVERY returned address MUST satisfy policy
  for (const entry of resolved) {
    if (!isIpAllowedByPolicy(entry.address, options)) {
      throw new Error(
        `Resolved IP "${entry.address}" for "${hostname}" falls inside a blocked private/metadata range.`
      );
    }
  }

  const preferred = resolved.find((r) => r.family === 4) ?? resolved[0];
  return {
    url: parsed,
    pinnedIp: preferred.address,
    pinnedFamily: preferred.family,
    isDirectIp: false,
  };
}

export async function assertSafeOutboundUrl(
  rawUrl: string,
  options: OutboundUrlPolicyOptions = {}
): Promise<URL> {
  const pinned = await assertAndPinOutboundUrl(rawUrl, options);
  return pinned.url;
}

export async function readResponseBufferWithLimit(
  response: Response,
  maxBytes: number
): Promise<Buffer> {
  const declaredLen = response.headers.get('content-length');
  if (declaredLen) {
    const parsedLen = Number(declaredLen);
    if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
      throw new Error(`Upstream response exceeded safe ${maxBytes}-byte limit.`);
    }
  }

  if (!response.body) {
    const arr = await response.arrayBuffer();
    if (arr.byteLength > maxBytes) {
      throw new Error(`Upstream response exceeded safe ${maxBytes}-byte limit.`);
    }
    return Buffer.from(arr);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(`Upstream response exceeded safe ${maxBytes}-byte limit.`);
      }
      chunks.push(value);
    }
  }

  return Buffer.concat(chunks);
}

function normalizeInitHeaders(rawHeaders?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!rawHeaders) return out;
  if (rawHeaders instanceof Headers) {
    rawHeaders.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  if (Array.isArray(rawHeaders)) {
    for (const [k, v] of rawHeaders) {
      out[k] = v;
    }
    return out;
  }
  for (const [k, v] of Object.entries(rawHeaders)) {
    if (typeof v === 'string') {
      out[k] = v;
    }
  }
  return out;
}

async function bodyInitToBuffer(body: BodyInit | null | undefined): Promise<Buffer | undefined> {
  if (body === undefined || body === null) return undefined;
  if (typeof body === 'string') return Buffer.from(body, 'utf8');
  if (body instanceof URLSearchParams) return Buffer.from(body.toString(), 'utf8');
  if (body instanceof ArrayBuffer) return Buffer.from(body);
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  }
  if (body instanceof Blob) {
    return Buffer.from(await body.arrayBuffer());
  }
  throw new Error('Unsupported outbound request body type.');
}

async function executePinnedRequest(
  pinned: PinnedOutboundTarget,
  init: RequestInit,
  timeoutMs: number,
  maxBytes: number
): Promise<Response> {
  const { url, pinnedIp, pinnedFamily, isDirectIp } = pinned;
  const isHttps = url.protocol === 'https:';
  const transport = isHttps ? https : http;
  const rawHostname = url.hostname.replace(/^\[|\]$/g, '');
  const headers = normalizeInitHeaders(init.headers);
  const bodyBuf = await bodyInitToBuffer(init.body);
  if (bodyBuf && !Object.keys(headers).some((k) => k.toLowerCase() === 'content-length')) {
    headers['Content-Length'] = String(bodyBuf.byteLength);
  }

  const controller = new AbortController();
  const externalSignal = init.signal;
  if (externalSignal?.aborted) {
    throw new Error('Outbound request aborted before dispatch.');
  }

  return new Promise<Response>((resolve, reject) => {
    let headersSettled = false;
    let streamClosed = false;
    let activeIncoming: http.IncomingMessage | null = null;
    let activeReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
    let activeStreamController: ReadableStreamDefaultController<Uint8Array> | null = null;
    let streamAbortError: Error | null = null;

    const overallTimer = setTimeout(() => {
      controller.abort(new Error(`Outbound request timed out after ${timeoutMs}ms.`));
    }, timeoutMs);

    const onExternalAbort = () => {
      controller.abort(new Error('Outbound request was aborted.'));
    };
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

    const cleanupTimers = () => {
      clearTimeout(overallTimer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    };

    const fail = (err: unknown) => {
      const error = err instanceof Error ? err : new Error(String(err));
      cleanupTimers();

      if (!headersSettled) {
        headersSettled = true;
        req.destroy(error);
        reject(error);
        return;
      }

      if (!streamClosed) {
        streamClosed = true;
        streamAbortError = error;
        try {
          activeStreamController?.error(error);
        } catch {
          // Stream controller already closed or errored
        }
        activeIncoming?.destroy(error);
        req.destroy(error);
        void activeReader?.cancel(error).catch(() => {});
      }
    };

    const useEnvProxyForRemote =
      process.env.NODE_USE_ENV_PROXY === '1' && !isLoopbackIp(pinnedIp);
    const connectHost = useEnvProxyForRemote ? rawHostname : pinnedIp;
    if (!useEnvProxyForRemote && !Object.keys(headers).some((k) => k.toLowerCase() === 'host')) {
      headers['Host'] = url.host;
    }

    const reqOptions: https.RequestOptions = {
      protocol: url.protocol,
      hostname: connectHost,
      port: url.port ? Number(url.port) : isHttps ? 443 : 80,
      path: `${url.pathname}${url.search}`,
      method: init.method || 'GET',
      headers,
      timeout: timeoutMs,
      // Single-DNS pinning: force socket to connect ONLY to already-verified IP
      lookup: ((
        _host: string,
        opts: unknown,
        cb?: (err: NodeJS.ErrnoException | null, address: string | { address: string; family: number }[], family?: number) => void
      ) => {
        if (typeof opts === 'function') {
          (opts as (err: NodeJS.ErrnoException | null, address: string, family: number) => void)(
            null,
            pinnedIp,
            pinnedFamily
          );
          return;
        }
        if (opts && typeof opts === 'object' && 'all' in opts && (opts as { all?: boolean }).all) {
          cb?.(null, [{ address: pinnedIp, family: pinnedFamily }]);
          return;
        }
        cb?.(null, pinnedIp, pinnedFamily);
      }) as NonNullable<https.RequestOptions['lookup']>,
      ...(isHttps && !isDirectIp ? { servername: rawHostname } : {}),
    };

    const req = transport.request(reqOptions, (incoming) => {
      activeIncoming = incoming;
      incoming.on('error', (err) => {
        fail(err);
      });
      incoming.setTimeout(timeoutMs, () => {
        fail(new Error(`Outbound response body timed out after ${timeoutMs}ms from ${rawHostname}.`));
      });

      const status = incoming.statusCode ?? 500;
      const contentLen = incoming.headers['content-length'];
      if (contentLen) {
        const declared = Number(contentLen);
        if (Number.isFinite(declared) && declared > maxBytes) {
          incoming.destroy();
          fail(new Error(`Upstream response exceeded safe ${maxBytes}-byte limit.`));
          return;
        }
      }

      const respHeaders = new Headers();
      for (const [k, v] of Object.entries(incoming.headers)) {
        if (Array.isArray(v)) {
          for (const item of v) respHeaders.append(k, item);
        } else if (typeof v === 'string') {
          respHeaders.set(k, v);
        }
      }

      // Redirect statuses: resolve cleanly so caller loop handles redirect policy before buffering body
      if (status >= 300 && status < 400) {
        streamClosed = true;
        incoming.resume();
        if (!headersSettled) {
          headersSettled = true;
          cleanupTimers();
          resolve(new Response(null, { status, headers: respHeaders }));
        }
        return;
      }

      let receivedBytes = 0;
      const webStream = Readable.toWeb(incoming) as ReadableStream<Uint8Array>;
      const reader = webStream.getReader();
      activeReader = reader;

      const guardedStream = new ReadableStream<Uint8Array>({
        start(streamController) {
          activeStreamController = streamController;
          if (streamAbortError) {
            streamController.error(streamAbortError);
          }
        },
        async pull(streamController) {
          if (streamAbortError) {
            streamController.error(streamAbortError);
            return;
          }
          try {
            const { done, value } = await reader.read();
            if (streamAbortError) {
              streamController.error(streamAbortError);
              return;
            }
            if (done) {
              if (!streamClosed) {
                streamClosed = true;
                cleanupTimers();
                streamController.close();
              }
              return;
            }
            if (value) {
              receivedBytes += value.byteLength;
              if (receivedBytes > maxBytes) {
                streamClosed = true;
                cleanupTimers();
                await reader.cancel().catch(() => {});
                incoming.destroy();
                req.destroy();
                streamController.error(
                  new Error(`Upstream response exceeded safe ${maxBytes}-byte limit.`)
                );
                return;
              }
              streamController.enqueue(value);
            }
          } catch (err) {
            if (!streamClosed) {
              streamClosed = true;
              cleanupTimers();
              streamController.error(streamAbortError ?? err);
            }
          }
        },
        async cancel() {
          streamClosed = true;
          cleanupTimers();
          await reader.cancel().catch(() => {});
          incoming.destroy();
          req.destroy();
        },
      });

      if (!headersSettled) {
        headersSettled = true;
        // For null-body statuses (204, 304) Web Response disallows body
        const isNullBody = status === 204 || status === 205 || status === 304;
        if (isNullBody) {
          streamClosed = true;
          cleanupTimers();
          incoming.resume();
          resolve(new Response(null, { status, headers: respHeaders }));
          return;
        }
        resolve(
          new Response(guardedStream, {
            status,
            statusText: incoming.statusMessage || '',
            headers: respHeaders,
          })
        );
      }
    });

    req.setTimeout(timeoutMs, () => {
      fail(new Error(`Socket timeout after ${timeoutMs}ms connecting to ${rawHostname}.`));
    });

    controller.signal.addEventListener(
      'abort',
      () => {
        fail(controller.signal.reason || new Error(`Outbound request timed out after ${timeoutMs}ms.`));
      },
      { once: true }
    );

    req.on('error', (err) => {
      fail(err);
    });

    if (bodyBuf && bodyBuf.byteLength > 0) {
      req.write(bodyBuf);
    }
    req.end();
  });
}

export async function safeFetch(
  rawUrl: string,
  init: RequestInit = {},
  policy: OutboundUrlPolicyOptions = {}
): Promise<Response> {
  const timeoutMs = policy.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = policy.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxRedirects = policy.maxRedirects ?? 0;

  let currentUrl = rawUrl;
  let hops = 0;

  while (true) {
    const pinned = await assertAndPinOutboundUrl(currentUrl, {
      ...policy,
      skipDnsLookup: false,
    });

    const response = await executePinnedRequest(pinned, init, timeoutMs, maxBytes);
    const isRedirect = response.status >= 300 && response.status < 400;
    if (!isRedirect) {
      return response;
    }

    if (hops >= maxRedirects) {
      throw new Error(
        `Outbound HTTP redirect (${response.status}) blocked by SSRF security policy.`
      );
    }

    const location = response.headers.get('location');
    if (!location) {
      throw new Error('Redirect response missing Location header.');
    }

    currentUrl = new URL(location, pinned.url).toString();
    hops += 1;
  }
}
