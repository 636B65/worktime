import { canWrite, createPage, page, wrapText, writePdf } from './pdf.js'
import { clock, dayStart, ledger, minute, signed, summary } from './time.js'

const margin = 48
const right = page.width - margin
const muted = [.38, .44, .53]
const line = [.87, .9, .94]
const columns = { date: margin, start: 158, end: 206, rest: 290, work: 352, project: 372 }
const maxLines = 40

const format = (date, options) => new Date(date).toLocaleDateString('en-GB', options)
const hours = minutes => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`

// Rows are rounded to whole minutes and the total adds up the rounded rows, so a reader can check the sum.
export function reportRows(entries, settings, { from, to }, project) {
  const finished = entries.filter(e => e.end !== null)
  const days = ledger(finished, settings, 0)
  const rows = []
  for (const [d, day] of [...days].sort((a, b) => a[0] - b[0])) {
    if (d < from || d >= to) continue
    for (const { entry, work, rest, lunch } of day.parts) {
      if (project !== null && (entry.project ?? '') !== project) continue
      rows.push({
        date: d, project: entry.project ?? '', note: entry.note,
        start: entry.start < d ? '00:00' : clock(entry.start),
        end: entry.end >= dayStart(d, 1) ? '24:00' : clock(entry.end),
        rest: Math.round((rest + lunch) / minute), work: Math.round(work / minute),
      })
    }
  }
  return { rows, days }
}

// A null project includes every shift. An empty one selects shifts without a project.
export function timeReport({ entries, settings, range, label, name, project, notes, now }) {
  const { rows, days } = reportRows(entries, settings, range, project)
  const total = rows.reduce((sum, row) => sum + row.work, 0)
  const pages = []
  let sheet, y

  function newPage() {
    sheet = createPage()
    pages.push(sheet)
    y = margin
  }
  function head() {
    sheet.fill(margin, y, right - margin, 22, [.95, .965, .985])
    const style = { size: 8.5, font: 'bold', color: muted }
    sheet.text('Date', columns.date + 6, y + 14.5, style)
    sheet.text('Start', columns.start, y + 14.5, style)
    sheet.text('End', columns.end, y + 14.5, style)
    sheet.text('Break', columns.rest, y + 14.5, { ...style, right: true })
    sheet.text('Worked', columns.work, y + 14.5, { ...style, right: true })
    sheet.text(notes ? 'Project and note' : 'Project', columns.project, y + 14.5, style)
    y += 22
  }
  // Leave room for the page number.
  function reserve(height, table) {
    if (y + height <= page.height - margin - 18) return
    newPage()
    if (table) head()
  }

  newPage()
  sheet.text('Time report', margin, y + 20, { size: 22, font: 'bold' })
  sheet.text(label, right, y + 19, { size: 12, right: true })
  y += 42
  const facts = [name && ['Name', name], project !== null && ['Project', project || 'No project'],
    ['Created', format(now, { dateStyle: 'long' })]].filter(Boolean)
  for (const [title, value] of facts) {
    sheet.text(title, margin, y + 10, { color: muted })
    for (const part of wrapText(value, 10, right - margin - 60)) {
      sheet.text(part, margin + 60, y + 10)
      y += 15
    }
  }
  y += 14
  head()
  if (!rows.length) {
    sheet.text('No completed shifts in this period.', margin + 6, y + 20, { color: muted })
    y += 34
  }
  let previous
  for (const row of rows) {
    const details = [...wrapText(row.project, 9.5, right - columns.project - 4).map(text => ({ text })),
      ...(notes ? wrapText(row.note, 9, right - columns.project - 4).map(text => ({ text, size: 9, color: muted })) : [])]
    const shown = details.slice(0, maxLines)
    if (details.length > maxLines) shown.push({ text: '…', color: muted })
    const height = 9 + 12 * Math.max(1, shown.length)
    reserve(height, true)
    const style = { size: 9.5 }
    if (row.date !== previous || y === margin + 22) sheet.text(format(row.date, { weekday: 'short', day: 'numeric', month: 'short' }), columns.date + 6, y + 14, style)
    sheet.text(row.start, columns.start, y + 14, style)
    sheet.text(row.end, columns.end, y + 14, style)
    sheet.text(hours(row.rest), columns.rest, y + 14, { ...style, right: true })
    sheet.text(hours(row.work), columns.work, y + 14, { ...style, font: 'bold', right: true })
    shown.forEach(({ text, ...own }, i) => sheet.text(text, columns.project, y + 14 + 12 * i, { ...style, ...own }))
    y += height
    sheet.fill(margin, y, right - margin, .6, line)
    previous = row.date
  }

  // Targets cover all work in a whole period. Leave them out for one project or an unfinished period.
  const compare = project === null && range.to <= now
  const goal = Math.round(summary(days, settings, range).goal / minute)
  const totals = [['Time worked', hours(total)],
    ...(compare ? [['Target', hours(goal)], ['Difference', signed((total - goal) * minute)]] : [])]
  const byProject = new Map()
  for (const row of rows) byProject.set(row.project, (byProject.get(row.project) ?? 0) + row.work)
  const groups = project === null && [...byProject.keys()].some(Boolean) ? [...byProject].sort((a, b) => b[1] - a[1]) : []
  reserve(24 + 17 * totals.length)
  y += 14
  totals.forEach(([title, value], i) => {
    sheet.text(title, columns.date + 6, y + 12, { size: 10.5, font: i ? 'regular' : 'bold' })
    sheet.text(value, columns.work, y + 12, { size: 10.5, font: i ? 'regular' : 'bold', right: true })
    y += 17
  })
  if (groups.length) {
    reserve(48)
    y += 14
    sheet.text('Projects', columns.date + 6, y + 12, { size: 11.5, font: 'bold' })
    y += 20
    for (const [title, value] of groups) {
      const lines = wrapText(title || 'No project', 10, columns.work - columns.date - 60)
      reserve(16 * lines.length)
      sheet.text(hours(value), columns.work, y + 12, { right: true })
      for (const text of lines) {
        sheet.text(text, columns.date + 6, y + 12)
        y += 16
      }
    }
  }
  pages.forEach((item, i) => item.text(`Page ${i + 1} of ${pages.length}`, right, page.height - margin + 10, { size: 8.5, color: muted, right: true }))
  const written = [name, ...rows.flatMap(row => [row.project, notes ? row.note : ''])].join(' ').replace(/\s+/g, ' ')
  return { pdf: writePdf(`Time report ${label}`, pages), complete: canWrite(written) }
}
