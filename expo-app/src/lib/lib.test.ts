import assert from 'node:assert/strict';
import { test } from 'node:test';
import { code128Bars } from './barcode.ts';
import { addToBasket, basketTotal, parsePrice, setQuantity } from './basket.ts';
import { labelPrice } from './cardDeal.ts';
import { feel, isSettled, sameLabel, waitFor, type Steady } from './autoscan.ts';
import { budgetState, tillDifference } from './budget.ts';
import { answerText, EMPTY_CALC, insertNumber, press, type CalcKey } from './calculator.ts';
import { cropToFrame } from './crop.ts';
import { acceptsCard, addShop, catalog, categories, formatCardNumber, stores } from './data.ts';
import { analyse } from './insights.ts';
import { productKey, remember } from './known.ts';
import { addToList } from './list.ts';
import { cardSavings, receiptHtml, SLIP_NOTICE, slipFileName, type Receipt } from './receipt.ts';
import { parseScanResponse } from './scan.ts';

test('the same product and price raises the quantity, a new price is a new line', () => {
  let items = addToBasket([], 'White bread', 18.99);
  items = addToBasket(items, 'white BREAD', 18.99);
  items = addToBasket(items, 'White bread', 15.99);
  assert.deepEqual(items.map((i) => i.quantity), [2, 1]);
  assert.equal(basketTotal(items, false), 53.97);
  assert.equal(setQuantity(items, 0, 0).length, 1);
});

test('totals do not pick up floating point errors', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ name: `${i}`, price: 0.1, quantity: 3 }));
  assert.equal(basketTotal(items, false), 3);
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

test('slips have a notice, no shop logo and a readable file name', () => {
  const slip = { ...receipt('2027-01-01T18:44:00', 1), store_name: 'SPAR' };
  assert.ok(receiptHtml(slip).includes(SLIP_NOTICE));
  assert.ok(!receiptHtml(slip).includes('<svg'));
  assert.equal(slipFileName(slip), 'SPAR-slip-2027-01-01-1844.pdf');
});

test('categories and card numbers', () => {
  assert.ok(catalog.every((p) => categories.some((c) => c.name === p.category)));
  assert.equal(formatCardNumber('123456789'), '1234 5678 9');
});

test('code 128 barcode is well formed', () => {
  // Start C + 3 digit pairs + checksum at 11 modules each, plus a 13 module stop.
  assert.equal(code128Bars('123456').width, 5 * 11 + 13);
});

test('card labels give the price with and without the card', () => {
  const both = (shown: number, text: string) => {
    const { price, cardPrice } = labelPrice(shown, text);
    return [price, cardPrice];
  };
  const koo = 'SAVE R7\nSWIPE & SAVE\nNOW 22.99\nWITH CARD\nNORMAL PRICE: 29.99\nKOO 410G';
  // The large price already has the saving off, so it isn't taken off twice.
  assert.deepEqual(both(22.99, koo), [29.99, 22.99]);
  assert.deepEqual(both(29.99, koo), [29.99, 22.99]);
  assert.deepEqual(both(34.99, 'SAVE R5\nNOW 34^99\nWITH CARD\nNORMAL PRICE: 39^99'), [39.99, 34.99]);
  assert.deepEqual(both(34.99, 'SAVE R5\nNORMAL PRICE: 39 99'), [39.99, 34.99]);
  assert.deepEqual(both(34.99, 'SAVE R5\n34.99 WITH XTRA SAVINGS CARD'), [39.99, 34.99]);
  // A plain shelf price with a saving beside it.
  assert.deepEqual(both(39.99, 'MILK 2L\n39.99\nSAVE R5'), [39.99, 34.99]);
  assert.deepEqual(both(39.99, 'SAVE R5 39.99'), [39.99, 34.99]);
});

test('labels without a card saving keep one price', () => {
  for (const text of [
    'TROPIKA 450G 21.99 4.89 PER 100G',
    'WAS 29.99 NOW 21.99',
    'SAVE 20%',
    'BUY 2 SAVE R10',
    'ANY 3 FOR R50 SAVE R10',
    'SAVE R50',
  ]) {
    assert.deepEqual(labelPrice(21.99, text), { price: 21.99, cardPrice: null }, text);
  }
});

test('prices read per product win, and a shared saving is never guessed', () => {
  const milk = { name: 'Milk', price: 34.99 };
  const bread = { name: 'Bread', price: 18.99 };
  const read = (products: object[]) =>
    parseScanResponse({ products, recognized_text: 'SAVE R5 WITH CARD' });
  const perProduct = read([{ ...milk, normal_price: 39.99, card_price: 34.99 }, bread]);
  assert.deepEqual(perProduct.products.map((p) => [p.price, p.cardPrice]), [[39.99, 34.99], [18.99, null]]);
  assert.equal(perProduct.unclearSaving, false);
  const shared = read([milk, bread]);
  assert.deepEqual(shared.products.map((p) => p.cardPrice), [null, null]);
  assert.equal(shared.unclearSaving, true);
});

test('basket totals with and without the card', () => {
  let items = addToBasket([], 'Koo', 29.99, 22.99);
  items = addToBasket(items, 'Koo', 29.99, 22.99);
  items = addToBasket(items, 'Koo', 29.99);
  items = addToBasket(items, 'Bread', 18.99);
  assert.deepEqual(items.map((i) => i.quantity), [2, 1, 1]);
  assert.equal(basketTotal(items, true), 94.96);
  assert.equal(basketTotal(items, false), 108.96);
});

const receipt = (created_at: string, unit_price: number, more: Partial<Receipt['items'][0]> = {}, store_name = 'Shoprite'): Receipt => ({
  id: created_at,
  created_at,
  store_name,
  items: [{ name: 'Milk', quantity: 2, unit_price, line_total: unit_price * 2, ...more }],
  total: unit_price * 2,
});

test('slips show what the card saved or would have saved', () => {
  const prices = { normal_price: 30, card_price: 25 };
  const withCard = receipt('2027-01-01T10:00:00', 25, prices);
  const without = receipt('2027-01-01T10:00:00', 30, prices);
  assert.deepEqual(cardSavings(withCard.items), { saved: 10, missed: 0 });
  assert.deepEqual(cardSavings(without.items), { saved: 0, missed: 10 });
  assert.match(receiptHtml(withCard), /Without card<\/td><td class="amount">R60\.00/);
  assert.match(receiptHtml(without), /With a savings card<\/td><td class="amount">R50\.00/);
});

test('spending analysis', () => {
  const now = new Date('2027-03-10T12:00:00'); // A Wednesday.
  const result = analyse(
    [
      receipt('2027-03-08T00:10:00', 25, { normal_price: 32, card_price: 25 }), // Monday
      receipt('2027-03-07T23:50:00', 10, { name: 'Bread' }, 'SPAR'), // Sunday
      receipt('2027-02-22T10:00:00', 30), // after the 10th of last month
      receipt('2027-02-08T10:00:00', 30),
      receipt('2026-01-01T10:00:00', 30, { name: 'Rice' }),
    ],
    now,
  );
  assert.deepEqual(result.month, { total: 70, previous: 60 });
  assert.deepEqual(result.weeks.map((w) => w.total), [0, 60, 0, 60, 20, 50]);
  assert.equal(result.weeks[5].label, '8 Mar');
  assert.deepEqual(result.months.map((m) => m.total), [0, 0, 0, 0, 120, 70]);
  assert.equal(result.saved, 14);
  assert.deepEqual(result.stores.map((s) => [s.name, s.total]), [['Shoprite', 230], ['SPAR', 20]]);
  const [milk] = result.products;
  assert.deepEqual([milk.name, milk.trips, milk.everyDays], ['Milk', 3, 14]);
  assert.deepEqual(milk.change, { from: 30, to: 32 });
  assert.equal(analyse([], now).averageTrip, 0);
});

test('the shopping list has each item once', () => {
  let list = addToList([], '  White   bread ');
  list = addToList(list.map((item) => ({ ...item, done: true })), 'white BREAD');
  assert.deepEqual(list, [{ name: 'White bread', done: false }]);
  assert.equal(addToList(list, '  '), list);
});

test('products are remembered per shop, and the oldest are dropped', () => {
  const at = (seen: string) => ({ name: 'Milk', price: 30, cardPrice: null, seen });
  let known = remember({}, productKey('spar', '600'), at('2027-01-02'), 2);
  known = remember(known, productKey('shoprite', '600'), at('2027-01-01'), 2);
  known = remember(known, productKey('spar', '601'), at('2027-01-03'), 2);
  assert.deepEqual(Object.keys(known).sort(), ['spar:600', 'spar:601']);
});

test('photos are cropped to what was inside the frame', () => {
  // A 3:4 photo fills a tall screen by height, so its sides are hidden.
  const photo = { width: 3000, height: 4000 };
  const view = { width: 400, height: 800 };
  const crop = cropToFrame(photo, view, { x: 100, y: 300, width: 200, height: 100 })!;
  // 5 photo pixels per point, 100 points hidden on each side, 20% margin.
  assert.deepEqual(crop, { originX: 800, originY: 1400, width: 1400, height: 700 });
  const wide = cropToFrame(photo, view, { x: 0, y: 0, width: 800, height: 900 })!;
  assert.ok(wide.originX >= 0 && wide.originX + wide.width <= photo.width);
  assert.ok(wide.originY >= 0 && wide.originY + wide.height <= photo.height);
  assert.equal(cropToFrame({ width: 4000, height: 3000 }, view, { x: 1, y: 1, width: 9, height: 9 }), null);
  assert.equal(cropToFrame(photo, view, null), null);
});

test('the budget warns near the limit and when it is passed', () => {
  assert.deepEqual(budgetState(100, 500), { left: 400, used: 0.2, level: 'ok' });
  assert.equal(budgetState(450, 500).level, 'near');
  assert.deepEqual(budgetState(500, 500), { left: 0, used: 1, level: 'near' });
  assert.deepEqual(budgetState(500.01, 500), { left: -0.01, used: 1, level: 'over' });
  assert.equal(tillDifference(0.1 + 0.2, 0.3), 0);
  assert.equal(tillDifference(45.98, 59.98), 14);
});

test('a shopper can add a shop once, with or without its card', () => {
  const shops = addShop([], "  Sam's   Butchery ", false, 'shop-1');
  assert.equal(shops[0].name, "Sam's Butchery");
  assert.equal(addShop(shops, "sam's butchery", true, 'shop-2'), shops);
  assert.equal(addShop(shops, 'Spar', true, 'shop-3'), shops);
  const card = { id: '1', program: 'other' as const, number: '123456', nickname: '' };
  assert.equal(acceptsCard(shops[0], [card]), false);
  assert.equal(acceptsCard({ ...shops[0], hasCard: true }, []), true);
  assert.equal(acceptsCard(stores[1], [{ ...card, program: 'sparRewards' }]), true);
});

test('the calculator works out sums the way a phone does', () => {
  const run = (keys: string, from = EMPTY_CALC) =>
    keys.split(' ').reduce((calc, key) => press(calc, key as CalcKey), from);
  const answer = (keys: string) => answerText(run(keys));
  assert.equal(answer('2 + 3 × 4'), '14');
  assert.equal(answer('2 0 − 6 ÷ 3 + 1'), '19');
  assert.equal(answer('. 1 + . 2'), '0.3');
  assert.equal(answer('1 0 0 − 2 0 %'), '80');
  assert.equal(answer('1 0 0 × 2 0 %'), '20');
  assert.equal(answer('5 − 9 ='), '−4');
  assert.equal(answer('5 − 9 = + 1 0'), '6');
  assert.equal(answer('5 ÷ 0'), "Can't divide by 0");
  assert.equal(answer('5 + ×  3'.replace('  ', ' ')), '15');
  assert.equal(answer('5 + 3 = 7'), '7');
  assert.equal(answer('1 2 ⌫ ⌫ ⌫'), '0');
  assert.equal(answer('1 . . 5'), '1.5');
  assert.equal(answer('5 − 8 = + ⌫ ⌫'), '0');
  assert.equal(answerText(insertNumber(run('5 0 0 −'), 124.97)), '375.03');
});

test('the scanner waits until the phone is moved to a label and held still', () => {
  let steady: Steady | null = null;
  let time = 0;
  const hold = (ms: number, shake: number) => {
    for (const end = time + ms; time < end; time += 150) {
      steady = feel(steady, { x: 0, y: (time / 150) % 2 ? shake : -shake, z: -1 }, time);
    }
    return isSettled(steady!, time);
  };
  assert.equal(hold(300, 0.01), false);
  assert.equal(hold(900, 0.01), true);
  steady = { ...steady!, moved: false }; // a photo was taken
  assert.equal(hold(3000, 0.01), false);
  assert.equal(hold(600, 0.2), false);
  assert.equal(hold(1500, 0.01), true);
});

test('automatic scans stay within the server limit and skip a repeated label', () => {
  assert.equal(waitFor([], 0), 0);
  const sent = Array.from({ length: 9 }, (_, i) => i * 1000);
  assert.equal(waitFor(sent, 10_000), 50_000);
  assert.equal(waitFor(sent, 60_000), 0);
  const veg = { name: 'FRZ VEG S/FRY FRENCH MCAIN HRVSTM 250G PACK', price: 21.99 };
  assert.equal(sameLabel(veg, { name: 'Frz Veg S/Fry French McCain Hrvstm 250g Pack', price: 21.99 }), true);
  assert.equal(sameLabel(veg, { ...veg, price: 24.99 }), false);
  assert.equal(sameLabel(veg, { name: 'DRINK STRAWBERRY TROPIKA 450G', price: 21.99 }), false);
});
