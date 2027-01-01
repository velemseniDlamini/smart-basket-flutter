import { parseScanResponse, type ScanResult } from '../lib/scan.ts';

const endpoint =
  process.env.EXPO_PUBLIC_ANALYSIS_URL ||
  'https://smart-basket-gemini-proxy.onrender.com/analyze';

/** Sends a JPEG to the analysis server and returns the products it read. */
export async function analyzeImage(base64: string, signal: AbortSignal): Promise<ScanResult> {
  const timeout = new AbortController();
  const abort = () => timeout.abort();
  signal.addEventListener('abort', abort);
  // The free server sleeps when idle, so the first read can take a while.
  const timer = setTimeout(abort, 75_000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image_base64: base64, mime_type: 'image/jpeg', brief: true }),
      signal: timeout.signal,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(body?.error ?? `Image analysis failed (${response.status}).`);
    }
    return parseScanResponse(body);
  } catch (error) {
    if (timeout.signal.aborted && !signal.aborted) {
      throw new Error('The price reader took too long to answer.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}
