import CODE128 from 'jsbarcode/bin/barcodes/CODE128/CODE128_AUTO.js';

// jsbarcode ships CommonJS, so the class can sit under `default`.
const Encoder = ((CODE128 as unknown as { default?: typeof CODE128 }).default ??
  CODE128) as typeof CODE128;

/** Black bars of a Code 128 barcode, in module widths from the left. */
export function code128Bars(value: string) {
  const bits = new Encoder(value, {}).encode().data;
  const bars = [...bits.matchAll(/1+/g)].map((run) => ({ x: run.index, width: run[0].length }));
  return { bars, width: bits.length };
}
