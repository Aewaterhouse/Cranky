/** Collapses repeated runs of 1-4 items (a workout's flattened sets) into `{ rep, items }` groups. */
export function repeats<T>(xs: T[], same: (a: T, b: T) => boolean) {
  const out: { rep: number; items: T[] }[] = []
  for (let i = 0; i < xs.length;) {
    let best = { rep: 1, p: 1 }
    for (let p = 1; p <= 4 && i + 2 * p <= xs.length; p++) {
      let k = 1
      while (
        i + (k + 1) * p <= xs.length &&
        xs.slice(i, i + p).every((x, j) => same(x, xs[i + k * p + j]))
      )
        k++
      if (k > 1 && k * p > best.rep * best.p) best = { rep: k, p }
    }
    out.push({ rep: best.rep, items: xs.slice(i, i + best.p) })
    i += best.rep * best.p
  }
  return out
}
