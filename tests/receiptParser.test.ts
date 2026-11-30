import test from 'node:test';
import assert from 'node:assert/strict';
import { parseItemizedReceiptText, parseReceiptText } from '../src/receiptParser';

test('parseReceiptText skips invoice noise lines and picks merchant, total, and ISO date', () => {
  const sample = [
    'TAX INVOICE',
    'GSTIN: 29ABCDE1234F1Z5',
    'Green Valley Supermarket',
    'Date: 2026-11-18',
    'Subtotal 420.00',
    'Grand Total Rs. 450.50',
  ].join('\n');

  const parsed = parseReceiptText(sample);
  assert.equal(parsed.title, 'Green Valley Supermarket');
  assert.equal(parsed.amount, '450.50');
  assert.equal(parsed.date, '2026-11-18');
  assert.equal(parsed.category, 'Groceries');
});

test('parseReceiptText handles MM/DD/YYYY when day > 12', () => {
  const sample = [
    'Blue Bottle Cafe',
    '11/24/2026',
    'Total $14.25',
  ].join('\n');

  const parsed = parseReceiptText(sample);
  assert.equal(parsed.date, '2026-11-24');
  assert.equal(parsed.amount, '14.25');
  assert.equal(parsed.category, 'Food');
});

test('parseItemizedReceiptText extracts multiple bill items with per-item categories and measures', () => {
  const sample = [
    'Fresh Mart',
    'Date: 14-Nov-2026',
    'Item Qty Rate Amount',
    '1 Organic Milk 1 L 60.00 60.00',
    '2 Paracetamol Pharmacy 2 25.00 50.00',
    '3 Apples 500 g 120.00 120.00',
    'Grand Total 230.00',
  ].join('\n');

  const items = parseItemizedReceiptText(sample);
  assert.equal(items.length, 3);
  assert.deepEqual(items[0], {
    title: 'Organic Milk',
    quantity: 1,
    unit: 'L',
    amount: '60.00',
    date: '2026-11-14',
    category: 'Groceries',
    shop: 'Fresh Mart',
  });
  assert.equal(items[1].title, 'Paracetamol Pharmacy');
  assert.equal(items[1].category, 'Health');
  assert.equal(items[2].quantity, 500);
  assert.equal(items[2].unit, 'g');
  assert.equal(items[2].category, 'Groceries');
});


test('parseItemizedReceiptText parses multi-column GST/HSN/MRP supermarket invoices like Lulu Hypermarket', () => {
  const sample = [
    'Lulu Hypermarket ( Div. Lulu International shopping malls Private Limited )',
    'GSTIN No: 36AABCL0212H1Z3',
    'Invoice/Bill of Supply',
    'Invoice NO.: 393503',
    'Invoice Date: 29-11-2026',
    'SN ITEM CODE/NAME HSN MRP/LRP QTY /UOM DISC CGST % CGST AMT SGST % SGST AMT CESS % CESS NET AMT',
    '1 8901058020281/Nestle Munch Brownie 37.5g 19053211 25.00/22.50 1.000 /EA 0.0 2.50 0.54 2.50 0.54 22.50',
    '2 2100019050008/Coconut 08011210 39.00/39.00 5.000 /EA 0.0 0.00 0.00 0.00 0.00 195.00',
    '3 2108869008781/Sambar Tomato 07020000 35.00/35.00 0.878 /KG 0.0 0.00 0.00 0.00 0.00 30.73',
    '12 2150496004544/Chicken Liver 02071300 159.00/159.00 0.454 /KG 0.0 0.00 0.00 0.00 0.00 72.19',
    'Total Amount 0.00 13.02 13.02 0.00 1636.21',
  ].join('\n');

  const items = parseItemizedReceiptText(sample);
  assert.equal(items.length, 4);

  assert.equal(items[0].title, 'Nestle Munch Brownie 37.5g');
  assert.equal(items[0].quantity, 1);
  assert.equal(items[0].unit, 'pc');
  assert.equal(items[0].amount, '22.50');
  assert.equal(items[0].date, '2026-11-29');
  assert.equal(items[0].shop, 'Lulu Hypermarket');

  assert.equal(items[1].title, 'Coconut');
  assert.equal(items[1].quantity, 5);
  assert.equal(items[1].unit, 'pc');
  assert.equal(items[1].amount, '195.00');

  assert.equal(items[2].title, 'Sambar Tomato');
  assert.equal(items[2].quantity, 0.878);
  assert.equal(items[2].unit, 'kg');
  assert.equal(items[2].amount, '30.73');

  assert.equal(items[3].title, 'Chicken Liver');
  assert.equal(items[3].quantity, 0.454);
  assert.equal(items[3].unit, 'kg');
  assert.equal(items[3].amount, '72.19');
});
