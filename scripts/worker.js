import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, sep } from 'node:path'

const hash = data => createHash('sha256').update(data).digest('base64')

// Lists each built file with its checksum. The empty path is the start page.
export function builtFiles(dir) {
  const names = readdirSync(dir, { recursive: true, withFileTypes: true }).filter(item => item.isFile())
    .map(item => join(item.parentPath, item.name).slice(dir.length + 1).split(sep).join('/'))
    .filter(name => !['sw.js', 'licenses.txt'].includes(name)).sort()
  return Object.fromEntries(names.map(name => [name === 'index.html' ? '' : name, 'sha256-' + hash(readFileSync(join(dir, name)))]))
}

export function serviceWorker(dir) {
  const files = builtFiles(dir)
  const template = readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
  const version = hash(template + JSON.stringify(files)).slice(0, 12)
  return template.replace('__VERSION__', () => JSON.stringify(version)).replace('__FILES__', () => JSON.stringify(files, null, 2))
}
