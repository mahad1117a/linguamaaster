import { parentPort, workerData } from 'node:worker_threads';
import { extractDocumentCore } from './extractorCore.ts';

interface WorkerJobData {
  bytes: Uint8Array;
  fileName: string;
  fileType: 'pdf' | 'docx' | 'xlsx' | 'pptx';
  simulateHangMs?: number;
}

const controller = new AbortController();

if (parentPort) {
  parentPort.on('message', (msg: unknown) => {
    if (
      msg &&
      typeof msg === 'object' &&
      'type' in msg &&
      (msg as { type: unknown }).type === 'abort'
    ) {
      controller.abort(new Error('Document parsing timed out. Please try a smaller or simpler file.'));
    }
  });
}

async function run(): Promise<void> {
  const data = workerData as WorkerJobData;
  try {
    if (typeof data.simulateHangMs === 'number' && data.simulateHangMs > 0) {
      const deadline = Date.now() + data.simulateHangMs;
      // Intentional synchronous CPU spin used only in deterministic cancellation tests
      while (Date.now() < deadline && !controller.signal.aborted) {
        // spin until terminated by parent worker.terminate()
      }
      if (controller.signal.aborted) {
        throw new Error('Document parsing timed out. Please try a smaller or simpler file.');
      }
    }

    const buf = Buffer.from(
      data.bytes.buffer,
      data.bytes.byteOffset,
      data.bytes.byteLength
    );
    const document = await extractDocumentCore(buf, data.fileName, data.fileType, {
      signal: controller.signal,
    });
    parentPort?.postMessage({ ok: true, document });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Document extraction failed. Please verify the file is valid and unencrypted.';
    parentPort?.postMessage({ ok: false, error: message });
  }
}

void run();
