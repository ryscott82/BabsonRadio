import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseCharges } from './vercelBilling.ts'

test('month-to-date numbers come from the newest billing period only', () => {
  const l = (o: object) => JSON.stringify(o)
  const jsonl = [
    l({ ServiceName: 'Fluid Active CPU', ConsumedQuantity: 1.5, ConsumedUnit: 'Hours', BillingPeriodStart: '2026-12-01T08:00:00Z' }),
    l({ ServiceName: 'Fluid Active CPU', ConsumedQuantity: 1800, ConsumedUnit: 'Seconds', BillingPeriodStart: '2026-12-01T08:00:00Z' }),
    l({ ServiceName: 'Fluid Active CPU', ConsumedQuantity: 3, ConsumedUnit: 'Hours', BillingPeriodStart: '2026-11-01T08:00:00Z' }),
    l({ ServiceName: 'Edge Requests', ConsumedQuantity: '6250', ConsumedUnit: 'Requests', BillingPeriodStart: '2026-12-01T08:00:00Z' }),
    'not json',
  ].join('\n')
  const r = parseCharges(jsonl)!
  assert.equal(r.activeCpuHours, 2); assert.equal(r.edgeRequests, 6250); assert.equal(r.functionInvocations, null)
  assert.equal(parseCharges(''), null)
})
