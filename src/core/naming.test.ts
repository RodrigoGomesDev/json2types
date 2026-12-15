import { describe, expect, it } from 'vitest';
import { NameRegistry, isIdentifier, itemName, propertyKey, singularize, toPascalCase } from './naming.ts';

describe('toPascalCase', () => {
  it.each([
    ['shipping_address', 'ShippingAddress'],
    ['billingAddress', 'BillingAddress'],
    ['x-request-id', 'XRequestId'],
    ['HTMLParser', 'HtmlParser'],
    ['user', 'User'],
    ['2fa', 'T2fa'],
    ['$$$', 'Type'],
  ])('%s -> %s', (input, expected) => {
    expect(toPascalCase(input)).toBe(expected);
  });
});

describe('singularize', () => {
  it.each([
    ['items', 'item'],
    ['categories', 'category'],
    ['addresses', 'address'],
    ['statuses', 'status'],
    ['boxes', 'box'],
    ['matches', 'match'],
    ['responses', 'response'],
    ['houses', 'house'],
    ['children', 'child'],
    ['people', 'person'],
    ['line_items', 'line_item'],
    ['lineItems', 'lineItem'],
    ['Orders', 'Order'],
  ])('%s -> %s', (input, expected) => {
    expect(singularize(input)).toBe(expected);
  });

  it.each(['status', 'data', 'address', 'series', 'analysis', 'us'])('leaves %s alone', (word) => {
    expect(singularize(word)).toBeUndefined();
  });
});

describe('itemName', () => {
  it('names array elements after the singular key', () => {
    expect(itemName('line_items')).toBe('LineItem');
    expect(itemName('data')).toBe('DataItem');
    expect(itemName('Root')).toBe('RootItem');
  });
});

describe('property keys', () => {
  it('quotes keys that are not identifiers', () => {
    expect(isIdentifier('valid_name$1')).toBe(true);
    expect(propertyKey('x-request-id')).toBe('"x-request-id"');
    expect(propertyKey('1st')).toBe('"1st"');
    expect(propertyKey('has space')).toBe('"has space"');
    expect(propertyKey('quote"d')).toBe('"quote\\"d"');
    expect(propertyKey('')).toBe('""');
  });
});

describe('NameRegistry', () => {
  it('qualifies a taken name with its parent, then numbers it', () => {
    const names = new NameRegistry();
    expect(names.claim('Item', 'Order')).toBe('Item');
    expect(names.claim('Item', 'Cart')).toBe('CartItem');
    expect(names.claim('Item', 'Cart')).toBe('CartItem2');
  });

  it('never hands out names that shadow globals', () => {
    const names = new NameRegistry();
    expect(names.claim('Date', 'Event')).toBe('EventDate');
    expect(names.claim('Record')).toBe('Record2');
  });
});
