const pad = (n: number) => String(n).padStart(2, '0')
/** Local calendar day as yyyy-mm-dd. */
export const dayKey = (t: number | string | Date) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
