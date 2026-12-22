import { expect, test } from 'bun:test';
import { signupReceipt, receiptUser } from './confirmation';
test('signup status checks bind the account, key and expiry', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const receipt = signupReceipt(id, 'fixture', 100);
  expect(receiptUser(receipt, 'fixture', 101)).toBe(id);
  expect(receiptUser(receipt, 'fixture', 600100)).toBeNull();
  expect(receiptUser(receipt.replace(/^1/, '2'), 'fixture', 101)).toBeNull();
  expect(receiptUser(receipt, 'different', 101)).toBeNull();
  expect(receiptUser(receipt + '.extra', 'fixture', 101)).toBeNull();
});
