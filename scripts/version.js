import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import semver from 'semver'

export function planRelease(version, lock, tags) {
  if (!semver.valid(version) || semver.valid(version) !== version) {
    throw Error('Use a canonical SemVer version without a v prefix or build metadata.')
  }
  if (lock.version !== version || lock.packages[''].version !== version) {
    throw Error('package.json and package-lock.json must have the same version.')
  }
  const versions = tags.filter(tag => tag.startsWith('v')).map(tag => tag.slice(1)).filter(v => semver.valid(v))
  const latest = versions.sort(semver.rcompare)[0]
  if (latest && semver.lt(version, latest)) {
    throw Error('Version ' + version + ' is older than the latest tag v' + latest + '.')
  }
  return {
    tag: 'v' + version,
    publish: !versions.some(v => semver.eq(v, version)),
    prerelease: Boolean(semver.prerelease(version)),
  }
}

if (import.meta.main) {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  const tags = execFileSync('git', ['tag', '--list', 'v*'], { encoding: 'utf8' }).split('\n')
  for (const [key, value] of Object.entries(planRelease(pkg.version, lock, tags))) {
    console.log(key + '=' + value)
  }
}
