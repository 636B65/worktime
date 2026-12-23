import { readFileSync } from 'node:fs'

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')
const lock = JSON.parse(read('package-lock.json'))
const pkg = lock.packages['']

// Include optional binaries for every platform, even on a single-platform build.
export const packages = Object.entries(lock.packages).filter(([path]) => path).map(([path, item]) => {
  const name = path.split('node_modules/').at(-1)
  if (!item.license) throw Error('Review the license for ' + name)
  return { name, version: item.version, license: item.license, dev: Boolean(item.dev) }
})

const workflows = ['ci.yml', 'scorecard.yml'].map(file => read('.github/workflows/' + file)).join('\n')
const actionLicenses = { actions: 'MIT', ossf: 'Apache-2.0' }
const actions = [...new Set([...workflows.matchAll(/uses: ([\w-]+\/[\w-]+)@([0-9a-f]{40})/g)]
  .map(([, repo, ref]) => {
    const license = actionLicenses[repo.split('/')[0]]
    if (!license) throw Error('Review the license for ' + repo)
    return 'https://github.com/' + repo + '/tree/' + ref + ' (' + license + ')'
  }))]

export function licenseText() {
  const parts = ['Worktime ' + pkg.version, read('LICENSE.md').trim()]
  for (const [dev, heading] of [[false, 'Browser components'], [true, 'Build and test packages']]) {
    const rows = packages.filter(p => p.dev === dev).map(p =>
      p.name + ' ' + p.version + ' | ' + p.license + ' | https://www.npmjs.com/package/' + p.name + '/v/' + p.version)
    parts.push(heading + '\n' + rows.join('\n'))
  }
  parts.push('GitHub Actions (CI only)\n' + actions.join('\n'))
  parts.push('Third-party notices for the distributed application\nLucide includes icons derived from Feather under MIT.')
  for (const name of Object.keys(pkg.dependencies)) {
    const folder = 'node_modules/' + name
    parts.push(name + ' ' + lock.packages[folder].version + '\n\n' + read(folder + '/LICENSE').trim())
  }
  // Vite includes its dependencies' notices after its own MIT text.
  const vite = read('node_modules/vite/LICENSE.md').split('# Licenses of bundled dependencies')[0]
  parts.push(vite.trim())
  return parts.join('\n\n----------------------------------------\n\n') + '\n'
}

function escape(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

export function licenseHtml() {
  const component = ({ name, version, license }) =>
    `<li><div><b>${escape(name)}</b><small>v${escape(version)}</small></div><span>${escape(license)}</span></li>`
  const group = (name, body) => `<details class="panel"><summary>${escape(name)}</summary>${body}</details>`
  const notice = (name, text) => group(name, `<pre>${escape(text.trim())}</pre>`)
  const list = dev => '<ul class="components">' + packages.filter(p => p.dev === dev).map(component).join('') + '</ul>'
  return [
    notice('Worktime ' + pkg.version + ' · MIT', read('LICENSE.md')),
    '<h2>Browser components</h2>',
    '<div class="panel">' + list(false) + '</div>',
    ...Object.keys(pkg.dependencies).map(name =>
      notice(name === 'lucide' ? 'Lucide and Feather' : name, read('node_modules/' + name + '/LICENSE'))),
    '<h2>Build and delivery</h2>',
    group('Build and test packages', list(true)),
    notice('Vite core', read('node_modules/vite/LICENSE.md').split('# Licenses of bundled dependencies')[0]),
    group('GitHub Actions', '<ul class="components">' + actions.map(action => {
      const [url, license] = action.split(' ')
      const repo = url.split('/tree/')[0].split('github.com/')[1]
      return `<li><a class="text-link" href="${escape(url)}">${escape(repo)}</a><span>${escape(license.slice(1, -1))}</span></li>`
    }).join('') + '</ul>'),
  ].join('\n')
}
