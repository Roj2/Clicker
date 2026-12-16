const OWN_LINE = /^(([-*•]|\d+[.)]|\([a-z0-9]+\)|[a-z][.)])\s|copyright\s+(\(c\)|©|\d{4}))/i
// Hard-wrapped lines run close to the wrap width, so a line shorter than this was ended on purpose
// (a heading, a version line, a URL) and the next line starts fresh.
const SHORT_LINE = 40

// License files are wrapped at about 80 characters; on a phone each of those lines wraps again into
// ragged halves. This joins them back into paragraphs the screen can wrap itself.
export function reflow(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((para) => {
      const lines = para.split('\n').map((line) => line.trim()).filter(Boolean)
      return lines.reduce((out, line, i) =>
        i === 0 ? line
          : OWN_LINE.test(line) || lines[i - 1].length < SHORT_LINE ? `${out}\n${line}`
            : `${out} ${line}`, '')
    })
    .filter(Boolean)
    .join('\n\n')
}
