import { strict as assert } from 'node:assert'
import { validation } from '../lib/validation'
import { safeEquals } from '../supabase/functions/_shared/crypto'
import { buildStkPassword } from '../supabase/functions/_shared/mpesa'

function run() {
  // Validation: should not flag normal JSON
  assert.equal(validation.hasXssPattern('{"name":"Jane Doe","note":"ok"}'), false)
  assert.equal(validation.hasXssPattern("Hello world"), false)
  assert.equal(validation.hasXssPattern("<script>alert(1)</script>"), true)
  assert.equal(validation.hasXssPattern("javascript:alert(1)"), true)

  // Safe equals
  assert.equal(safeEquals('abc', 'abc'), true)
  assert.equal(safeEquals('abc', 'abd'), false)
  assert.equal(safeEquals('abc', 'ab'), false)

  // M-Pesa password deterministic
  const password = buildStkPassword('123456', 'passkey', '20250101010101')
  assert.equal(password, Buffer.from('123456passkey20250101010101').toString('base64'))
}

try {
  run()
  console.log('All tests passed')
} catch (err) {
  console.error('Tests failed:', err)
  process.exit(1)
}
