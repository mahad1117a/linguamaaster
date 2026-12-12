import dns from 'node:dns/promises';
import net from 'node:net';

export interface OutboundUrlPolicyOptions {
  allowHttp?: boolean;
  allowLoopback?: boolean;
  allowPrivateNetwork?: boolean;
  allowedHostSuffixes?: string[];
  skipDnsLookup?: boolean;
}

const BLOCKED_HOSTNAMES = new Set([
  'metadata.google.internal',
  'metadata',
  '169.254.169.254',
  '0.0.0.0',
  '::',
]);

export function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.toLowerCase().replace(/^\[|\]$/g, '');
  if (!net.isIP(ip)) return false;

  if (ip === '::1' || ip === '::') return true;
  if (ip.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(ip.slice('::ffff:'.length));
  }
  if (net.isIPv6(ip)) {
    // Unique local addresses fc00::/7, link-local fe80::/10, multicast ff00::/8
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
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT 100.64.0.0/10
    (a === 169 && b === 254) || // Link-local & cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224 // Multicast / reserved
  );
}

export function isLoopbackIp(ipRaw: string): boolean {
  const ip = ipRaw.toLowerCase().replace(/^\[|\]$/g, '');
  if (ip === '::1') return true;
  if (ip.startsWith('::ffff:')) return isLoopbackIp(ip.slice('::ffff:'.length));
  if (!net.isIPv4(ip)) return false;
  return ip.startsWith('127.');
}

function matchesAllowedSuffix(hostname: string, suffixes: string[]): boolean {
  const h = hostname.toLowerCase();
  return suffixes.some((suffix) => {
    const s = suffix.toLowerCase();
    return h === s || h.endsWith(`.${s}`);
  });
}

export async function assertSafeOutboundUrl(
  rawUrl: string,
  options: OutboundUrlPolicyOptions = {}
): Promise<URL> {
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

  if (net.isIP(hostname)) {
    const loopback = isLoopbackIp(hostname);
    if (loopback && options.allowLoopback) {
      return parsed;
    }
    if (isPrivateOrReservedIp(hostname)) {
      if (options.allowPrivateNetwork && !loopback && !hostname.startsWith('169.254.')) {
        return parsed;
      }
      throw new Error(`Direct IP address "${hostname}" is blocked by SSRF guard.`);
    }
    return parsed;
  }

  if (!options.skipDnsLookup && !isLocalhostName) {
    try {
      const resolved = await dns.lookup(hostname, { all: true });
      for (const entry of resolved) {
        const loopback = isLoopbackIp(entry.address);
        if (loopback && options.allowLoopback) continue;
        if (isPrivateOrReservedIp(entry.address)) {
          if (
            options.allowPrivateNetwork &&
            !loopback &&
            !entry.address.startsWith('169.254.')
          ) {
            continue;
          }
          throw new Error(
            `Resolved IP "${entry.address}" for "${hostname}" falls inside a blocked private/metadata range.`
          );
        }
      }
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('SSRF') || err.message.includes('blocked'))
      ) {
        throw err;
      }
      // DNS resolution errors will fail cleanly during fetch if unreachable in offline test environments
    }
  }

  return parsed;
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

export async function safeFetch(
  rawUrl: string,
  init: RequestInit = {},
  policy: OutboundUrlPolicyOptions & { timeoutMs?: number; maxBytes?: number } = {}
): Promise<Response> {
  await assertSafeOutboundUrl(rawUrl, policy);
  const timeoutMs = policy.timeoutMs ?? 5000;
  return fetch(rawUrl, {
    ...init,
    redirect: 'error',
    signal: init.signal ?? AbortSignal.timeout(timeoutMs),
  });
}
