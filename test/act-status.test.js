import test from 'node:test'
import assert from 'node:assert/strict'
import { isUnconfirmedStatus, UNCONFIRMED_STATUS_SQL, UNCONFIRMED_STATUSES } from '../public/act-status.js'

test('gerucht en speculatie zijn de enige niet-bevestigde statussen', () => {
  assert.deepEqual(UNCONFIRMED_STATUSES, ['rumor', 'rumour', 'speculation', 'gerucht', 'speculatie'])
  for (const status of UNCONFIRMED_STATUSES) assert.equal(isUnconfirmedStatus(status), true, status)
})

test('de status wordt genormaliseerd voordat hij vergeleken wordt', () => {
  assert.equal(isUnconfirmedStatus('RUMOR'), true)
  assert.equal(isUnconfirmedStatus('  Gerucht '), true)
  assert.equal(isUnconfirmedStatus('Speculation'), true)
  assert.equal(isUnconfirmedStatus(null), false)
  assert.equal(isUnconfirmedStatus(undefined), false)
  assert.equal(isUnconfirmedStatus(''), false)
  assert.equal(isUnconfirmedStatus('confirmed'), false)
  assert.equal(isUnconfirmedStatus('cancelled'), false)
  assert.equal(isUnconfirmedStatus('kandidaat'), false, 'kandidaat is geen geruchtstatus in de telling')
})

test('de SQL-lijst komt uit dezelfde statussen', () => {
  assert.equal(UNCONFIRMED_STATUS_SQL, "'rumor', 'rumour', 'speculation', 'gerucht', 'speculatie'")
  for (const status of UNCONFIRMED_STATUSES) {
    assert.ok(UNCONFIRMED_STATUS_SQL.includes(`'${status}'`), status + ' hoort in de SQL-lijst')
    assert.equal(isUnconfirmedStatus(status), true, status + ' hoort ook in de app-lijst')
  }
})
