import { Worker } from 'node:worker_threads';
import type { ExtractedDocument } from '../ai/AIProvider.ts';
import { MAX_EXTRACTION_MS, sanitizeFileName } from './extractorCore.ts';

export { sanitizeFileName, cleanExtractedText } from './extractorCore.ts';

export interface ExtractDocumentOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Internal test seam to verify real Worker cancellation under synchronous CPU hang */
  simulateHangMs?: number;
}

type WorkerResponse =
  | { ok: true; document: ExtractedDocument }
  | { ok: false; error: string };

const WORKER_SCRIPT_URL = new URL('./extractionWorker.ts', import.meta.url);

export async function extractDocumentFromBuffer(
  buffer: Buffer,
  rawFileName: string,
  fileType: 'pdf' | 'docx' | 'xlsx' | 'pptx',
  timeoutOrOptions: number | ExtractDocumentOptions = MAX_EXTRACTION_MS
): Promise<ExtractedDocument> {
  const opts: ExtractDocumentOptions =
    typeof timeoutOrOptions === 'number' ? { timeoutMs: timeoutOrOptions } : timeoutOrOptions;

  const timeoutMs = opts.timeoutMs ?? MAX_EXTRACTION_MS;
  const fileName = sanitizeFileName(rawFileName);

  if (opts.signal?.aborted) {
    throw new Error('Document parsing was aborted before execution started.');
  }

  // Pass a dedicated copy of the uploaded bytes so caller memory is never detached or mutated
  const workerBytes = new Uint8Array(buffer.byteLength);
  workerBytes.set(buffer);

  return new Promise<ExtractedDocument>((resolve, reject) => {
    const worker = new Worker(WORKER_SCRIPT_URL, {
      workerData: {
        bytes: workerBytes,
        fileName,
        fileType,
        simulateHangMs: opts.simulateHangMs,
      },
      resourceLimits: {
        maxOldGenerationSizeMb: 256,
        maxYoungGenerationSizeMb: 64,
      },
    });

    let settled = false;
    let cancelling = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
      if (opts.signal) {
        opts.signal.removeEventListener('abort', onExternalAbort);
      }
      worker.removeAllListeners('message');
      worker.removeAllListeners('error');
      worker.removeAllListeners('exit');
    };

    const forceTerminateAndReject = (reasonMessage: string) => {
      if (settled || cancelling) return;
      cancelling = true;
      try {
        worker.postMessage({ type: 'abort' });
      } catch {
        // Ignore if channel already closed
      }
      worker
        .terminate()
        .catch(() => 0)
        .finally(() => {
          if (settled) return;
          settled = true;
          cleanup();
          reject(new Error(reasonMessage));
        });
    };

    const onExternalAbort = () => {
      forceTerminateAndReject('Document parsing was cancelled.');
    };

    if (opts.signal) {
      opts.signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    timer = setTimeout(() => {
      forceTerminateAndReject('Document parsing timed out. Please try a smaller or simpler file.');
    }, timeoutMs);

    worker.once('message', (msg: WorkerResponse) => {
      if (settled || cancelling) return;
      settled = true;
      cleanup();
      void worker.terminate().catch(() => 0);
      if (msg.ok) {
        resolve(msg.document);
      } else {
        reject(new Error(msg.error));
      }
    });

    worker.once('error', (err) => {
      if (settled || cancelling) return;
      settled = true;
      cleanup();
      void worker.terminate().catch(() => 0);
      reject(
        new Error(
          err instanceof Error
            ? err.message
            : 'Document extraction worker failed unexpectedly.'
        )
      );
    });

    worker.once('exit', (code) => {
      if (settled || cancelling) return;
      settled = true;
      cleanup();
      reject(
        new Error(
          code === 0
            ? 'Document extraction worker exited without producing output.'
            : 'Document extraction stopped due to memory or parser limits.'
        )
      );
    });
  });
}
