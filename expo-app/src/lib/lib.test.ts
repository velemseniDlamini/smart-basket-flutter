import assert from 'node:assert/strict';
import { test } from 'node:test';
import { code128Bars } from './barcode.ts';
import { addToBasket, basketTotal, parsePrice, setQuantity } from './basket.ts';
import { catalog, categories, formatCardNumber, productUrl, storeById } from './data.ts';
import { toLiveProduct } from './liveProducts.ts';
import { receiptHtml, SLIP_NOTICE, slipFileName } from './receipt.ts';
import { parseScanResponse } from './scan.ts';

test('the same product and price raises the quantity, a new price is a new line', () => {
  let items = addToBasket([], 'White bread', 18.99);
  items = addToBasket(items, 'white BREAD', 18.99);
  items = addToBasket(items, 'White bread', 15.99);
  assert.deepEqual(items.map((i) => i.quantity), [2, 1]);
  assert.equal(basketTotal(items), 53.97);
  assert.equal(setQuantity(items, 0, 0).length, 1);
});

test('totals do not pick up floating point errors', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ name: `${i}`, price: 0.1, quantity: 3 }));
  assert.equal(basketTotal(items), 3);
});

test('typed prices', () => {
  assert.equal(parsePrice('18.99'), 18.99);
  assert.equal(parsePrice('R 18,99'), 18.99);
  for (const bad of ['', '0', 'abc', '1.234', '-5']) assert.equal(parsePrice(bad), null);
});

test('scan results drop savings, old prices, unit prices and unpriced items', () => {
  const { products } = parseScanResponse({
    products: [
      { name: '# CLOVER MILK 2L', price: 34.99 },
      { name: 'SAVE', price: 5 },
      { name: 'WAS', price: 39.99 },
      { name: 'per litre', price: 17.5 },
      { name: 'Price per kg', price: 12 },
      { name: 'Savoury biscuits', price: 20 },
      { name: 'Now Foods honey', price: 80 },
      { name: 'Rice', price: null },
      { name: 'clover milk 2l', price: 34.99 },
    ],
  });
  assert.deepEqual(products.map((p) => p.name), [
    'CLOVER MILK 2L',
    'Savoury biscuits',
    'Now Foods honey',
  ]);
  assert.throws(() => parseScanResponse({ error: 'x' }));
});

test('live products need a name and price, and only https images', () => {
  assert.equal(toLiveProduct({ name: 'Milk', price: '' }), null);
  assert.equal(
    toLiveProduct({ name: 'Milk', price: 'R1', imageUrl: 'javascript:1' })?.imageUrl,
    undefined,
  );
});

test('receipt text from a label cannot inject HTML', () => {
  const html = receiptHtml({
    id: '1',
    created_at: '2027-01-01T16:00:00Z',
    store_name: 'SPAR',
    items: [{ name: '<img src=x>', quantity: 1, unit_price: 1, line_total: 1 }],
    total: 1,
  });
  assert.ok(!html.includes('<img'));
});

test('slips carry the logo of their store and a readable file name', () => {
  const slip = (store_name: string) => ({
    id: '1',
    created_at: '2027-01-01T18:44:00',
    store_name,
    items: [],
    total: 0,
  });
  assert.ok(receiptHtml(slip('Shoprite')).includes('>SHOPRITE</text>'));
  assert.ok(receiptHtml(slip('SPAR')).includes('>SPAR</text>'));
  assert.ok(!receiptHtml(slip('Corner shop')).includes('<svg'));
  assert.ok(receiptHtml(slip('SPAR')).includes(SLIP_NOTICE));
  assert.equal(slipFileName(slip('SPAR')), 'SPAR-slip-2027-01-01-1844.pdf');
});

test('store links, categories and card numbers', () => {
  assert.equal(
    productUrl(storeById('shoprite'), 'Bread & milk'),
    'https://www.shoprite.co.za/search?Search=Bread%20%26%20milk',
  );
  assert.ok(catalog.every((p) => categories.some((c) => c.name === p.category)));
  assert.equal(formatCardNumber('123456789'), '1234 5678 9');
});

test('code 128 barcode is well formed', () => {
  // Start C + 3 digit pairs + checksum at 11 modules each, plus a 13 module stop.
  assert.equal(code128Bars('123456').width, 5 * 11 + 13);
});
