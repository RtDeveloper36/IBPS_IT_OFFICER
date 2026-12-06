// Small helpers shared by views
export function pct(n: number, d: number) {
  return d ? Math.round((n / d) * 100) : 0
}
export function plural(n: number, word: string, many = word + 's') {
  return `${n} ${n === 1 ? word : many}`
}
