import test from 'node:test'
import assert from 'node:assert/strict'
import { planRelease } from '../scripts/version.js'

const plan = (version, tags, locked = version) =>
  planRelease(version, { version: locked, packages: { '': {version: locked} } }, tags)

test('release the initial version and skip an already published version', () => {
  assert.deepEqual(plan('0.1.0', []), {tag: 'v0.1.0', publish: true, prerelease: false})
  assert.equal(plan('0.1.0', ['v0.1.0']).publish, false)
})

test('compare versions numerically and reject regressions and inconsistent files', () => {
  assert.equal(plan('1.10.0', ['v1.9.9', 'other']).publish, true)
  assert.throws(() => plan('1.9.9', ['v1.10.0']), /older/)
  assert.throws(() => plan('v1.2.3', []), /SemVer/)
  assert.throws(() => plan('1.2.3', [], '1.2.2'), /package-lock/)
})

test('mark prereleases separately and allow the subsequent stable version', () => {
  assert.equal(plan('1.2.0-rc.2', ['v1.2.0-rc.1']).prerelease, true)
  assert.equal(plan('1.2.0', ['v1.2.0-rc.2']).publish, true)
})
