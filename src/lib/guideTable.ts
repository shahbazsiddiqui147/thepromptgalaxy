/** A table block is typed as one row per line, with cells separated by `|`. The first row is the heading. */
export function parseTable(text: string): string[][] {
  return text
    .split('\n')
    .map((line) => line.trim().replace(/^\||\|$/g, ''))
    .filter(Boolean)
    .map((line) => line.split('|').map((cell) => cell.trim()))
}
