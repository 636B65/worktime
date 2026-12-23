// Writes simple A4 documents with the fonts that every PDF reader includes. They cover Western
// European text. All text is stored as hexadecimal, so it can never be read as PDF commands.
export const page = { width: 595, height: 842 }
const fonts = { regular: 'Helvetica', bold: 'Helvetica-Bold' }

// Character widths in thousandths of the font size, from code 32 to 255 in Windows-1252.
const widths = {
  regular: `278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584
    584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667
    611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500
    722 500 500 500 334 260 334 584 350 556 350 222 556 333 1000 556 556 333 1000 667 333 1000 350 611 350 350 222 222
    333 333 350 556 1000 333 1000 500 333 944 350 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737
    333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667
    278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556
    556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500 556 500`,
  bold: `278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584
    584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667
    611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556
    778 556 556 500 389 280 389 584 350 556 350 278 556 500 1000 556 556 333 1000 667 333 1000 350 611 350 350 278 278
    500 500 350 556 1000 333 1000 556 333 944 350 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737
    333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667
    278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556
    556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556 611 556`,
}
for (const font in widths) widths[font] = widths[font].split(/\s+/).map(Number)

const special = '€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ'
const missing = 63 // A question mark.

function code(char) {
  const point = char.codePointAt(0)
  if (point >= 32 && point < 127 || point >= 160 && point < 256) return point
  if (point === 0x2212) return 150 // The font has no minus sign. An en dash looks the same.
  const index = point ? special.indexOf(char) : -1
  return index >= 0 ? 128 + index : missing
}

// Replace letters the fonts lack with their base letter, such as ő with o.
const encode = text => Array.from(text.normalize('NFC'), char => {
  const value = code(char)
  return value === missing ? code(char.normalize('NFKD')[0]) : value
})

export const canWrite = text => Array.from(text.normalize('NFC')).every(char => char === '?' || code(char) !== missing)

export function textWidth(text, size, font = 'regular') {
  return encode(text).reduce((sum, value) => sum + widths[font][value - 32], 0) * size / 1000
}

// Break text into lines that fit. Words that are too long are split.
export function wrapText(text, size, width) {
  const lines = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? line + ' ' + word : word
    if (textWidth(next, size) <= width) { line = next; continue }
    if (line) lines.push(line)
    line = ''
    for (const char of word) {
      if (line && textWidth(line + char, size) > width) { lines.push(line); line = '' }
      line += char
    }
  }
  return line ? [...lines, line] : lines
}

const hex = bytes => bytes.map(byte => byte.toString(16).padStart(2, '0')).join('')
const number = n => +n.toFixed(2)

// Collects drawing commands. Positions are measured from the top left corner.
export function createPage() {
  const commands = []
  return {
    commands,
    text(value, x, y, { size = 10, font = 'regular', color = [.09, .14, .23], right = false } = {}) {
      const left = right ? x - textWidth(value, size, font) : x
      commands.push(`BT ${color.join(' ')} rg /${font} ${size} Tf ${number(left)} ${number(page.height - y)} Td <${hex(encode(value))}> Tj ET`)
    },
    fill(x, y, width, height, color) {
      commands.push(`${color.join(' ')} rg ${number(x)} ${number(page.height - y - height)} ${number(width)} ${number(height)} re f`)
    },
  }
}

export function writePdf(title, pages) {
  const objects = []
  const add = body => objects.push(body)
  const unicode = text => 'feff' + Array.from({ length: text.length }, (_, i) => text.charCodeAt(i).toString(16).padStart(4, '0')).join('')
  add('<< /Type /Catalog /Pages 2 0 R /Lang (en) /ViewerPreferences << /DisplayDocTitle true >> >>')
  const firstPage = 6
  add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${firstPage + 2 * i} 0 R`).join(' ')}] >>`)
  // No author, software or time is written. The report shows everything it contains.
  add(`<< /Title <${unicode(title)}> >>`)
  for (const name of Object.values(fonts)) add(`<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`)
  pages.forEach(({ commands }, i) => {
    const content = commands.join('\n')
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${page.width} ${page.height}] /Contents ${firstPage + 2 * i + 1} 0 R /Resources << /Font << /regular 4 0 R /bold 5 0 R >> >> >>`)
    add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`)
  })
  let text = '%PDF-1.7\n'
  const offsets = objects.map((body, i) => {
    const offset = text.length
    text += `${i + 1} 0 obj\n${body}\nendobj\n`
    return offset
  })
  const start = text.length
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n` +
    offsets.map(offset => String(offset).padStart(10, '0') + ' 00000 n \n').join('') +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${start}\n%%EOF\n`
  return text
}
