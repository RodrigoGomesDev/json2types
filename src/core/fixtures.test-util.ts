import { infer } from './infer.ts';
import type { Model } from './model.ts';

/** Small model that exercises every emitter construct. */
export const orderSamples: unknown[] = [
  {
    id: '6f1c2a8e-3b4d-4c5e-9f60-718293a4b5c6',
    status: 'paid',
    total: 10.5,
    placed_at: '2026-12-01T10:00:00Z',
    customer: { email: 'ana@example.com', name: 'Ana' },
    items: [{ sku: 'A', qty: 1 }],
    tags: [],
    'x-trace': 'abc',
    note: null,
  },
  {
    id: '0b9e7d6c-5a4f-4e3d-8c2b-1a0f9e8d7c6b',
    status: 'pending',
    total: 3,
    placed_at: '2026-12-02T11:30:00Z',
    customer: { email: 'lu@example.org', name: 'Lu' },
    items: [{ sku: 'B', qty: 2, gift: true }],
    tags: [],
    'x-trace': 'def',
    note: 'leave at door',
    coupon: 'XMAS',
  },
  {
    id: 'c4d5e6f7-a8b9-4c0d-a1e2-f3a4b5c6d7e8',
    status: 'paid',
    total: 7,
    placed_at: '2026-12-03T09:15:00Z',
    customer: { email: 'bia@example.com', name: 'Bia' },
    items: [],
    tags: [],
    'x-trace': 'ghi',
    note: null,
  },
];

export const orderModel = (): Model => infer(orderSamples, { rootName: 'Order' });
