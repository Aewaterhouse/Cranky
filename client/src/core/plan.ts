import { CFG } from '../config'
import type { Block, BlockType, Frame, Pct, Plan, Tier } from '../types'

const TYPES: BlockType[] = ['steady', 'ramp', 'over-under', 'sprint', 'free', 'set']

export function pctFor(p: Pct, tier: Tier): number {
  return (typeof p === 'number' ? p * CFG.tierFactor[tier] : p[tier]) / 100
}

/** Throws on a malformed plan; returns it with `set` blocks flattened. */
export function parsePlan(raw: unknown): Plan {
  const p = raw as Plan
  if (!p?.id || !p.name || !Array.isArray(p.blocks) || !p.blocks.length)
    throw new Error('plan: id, name, blocks required')
  return { ...p, blocks: flatten(p.blocks, p.id) }
}

function flatten(blocks: Block[], where: string): Block[] {
  return blocks.flatMap((b, n) => {
    const at = `${where}[${n}]`
    if (!TYPES.includes(b.type)) throw new Error(`${at}: bad type ${b.type}`)
    if (b.type === 'set') {
      if (!b.rep || b.rep < 1 || !b.blocks?.length)
        throw new Error(`${at}: set needs rep and blocks`)
      const inner = flatten(b.blocks, at)
      return Array.from({ length: b.rep }, () => inner.map((x) => ({ ...x }))).flat()
    }
    if (b.cad !== undefined) {
      const [lo, hi] = Array.isArray(b.cad) && b.cad.length === 2 ? b.cad : [0, 0]
      if (!(lo > 0 && hi >= lo)) throw new Error(`${at}: cad must be [lo, hi] rpm`)
    }
    if (b.cues !== undefined) {
      const ok = Array.isArray(b.cues) && b.cues.every((c) => c?.at >= 0 && !!c.text)
      if (!ok) throw new Error(`${at}: cues must be [{at, text}]`)
    }
    if (!(b.dur > 0)) throw new Error(`${at}: dur must be > 0`)
    if (b.type === 'sprint' && (b.dur < CFG.sprintDur.min || b.dur > CFG.sprintDur.max))
      throw new Error(`${at}: sprint dur must be ${CFG.sprintDur.min}-${CFG.sprintDur.max}s`)
    const needsPct = b.type === 'steady' || b.type === 'ramp' || b.type === 'over-under'
    if (needsPct && b.pct === undefined) throw new Error(`${at}: pct required`)
    if ((b.type === 'ramp' || b.type === 'over-under') && !Array.isArray(b.pct))
      throw new Error(`${at}: pct must be [a, b]`)
    if (b.type === 'over-under' && !(b.step! > 0)) throw new Error(`${at}: step required`)
    return [b]
  })
}

/** The one repeat set whose count the rider can change, if the workout has exactly one (not bus runs or tests). */
export function repSet(p: Plan) {
  const sets = p.blocks.filter((b) => b.type === 'set')
  return sets.length === 1 && p.goal !== 'bus' && p.goal !== 'test' ? sets[0] : undefined
}

/** Rep bounds for a raw plan: 1 up to double the default, kept under the cap. */
export function repRange(p: Plan): [number, number] | undefined {
  const s = repSet(p)
  if (!s) return
  const one = planTotal(flatten(s.blocks!, p.id))
  const rest = planTotal(parsePlan(p).blocks) - s.rep! * one
  const { capS, maxFactor } = CFG.reps
  return [1, Math.max(s.rep!, Math.min(s.rep! * maxFactor, Math.floor((capS - rest) / one)))]
}

/** A raw plan with its repeat set at `n` reps (clamped), id `base@n` and the count in the name. */
export function withReps(p: Plan, n: number): Plan {
  const s = repSet(p)
  const r = repRange(p)
  if (!s || !r) return p
  n = Math.min(r[1], Math.max(r[0], Math.round(n) || s.rep!))
  if (n === s.rep) return p
  const name = /\d+x\d/.test(p.name) ? p.name.replace(/\d+x(?=\d)/, `${n}x`) : `${p.name} ×${n}`
  const blocks = p.blocks.map((b) => (b === s ? { ...b, rep: n } : b))
  return { ...p, id: `${p.id}@${n}`, name, blocks }
}

/** Target as a fraction of FTP at `bel` seconds into the block, or null when ERG should be off. */
export function blockTarget(b: Block, tier: Tier, bel: number): number | null {
  const pair = b.pct as [Pct, Pct]
  switch (b.type) {
    case 'steady':
      return pctFor(b.pct as Pct, tier)
    case 'ramp': {
      const [a, z] = [pctFor(pair[0], tier), pctFor(pair[1], tier)]
      return a + (z - a) * Math.min(1, bel / b.dur)
    }
    case 'over-under':
      return pctFor(pair[Math.floor(bel / b.step!) % 2], tier)
    default:
      return null
  }
}

export const planTotal = (blocks: Block[]) => blocks.reduce((s, b) => s + b.dur, 0)

/** Seconds, intensity factor (normalised power over FTP) and TSS of flat blocks. Sprints count as 120%, free as 50%. */
export function planStats(flat: Block[]) {
  let secs = 0
  let sum4 = 0
  for (const b of flat)
    for (let t = 0; t < b.dur; t++) {
      const f = b.type === 'sprint' ? 1.2 : b.type === 'free' ? 0.5 : blockTarget(b, 'hard', t)!
      sum4 += f ** 4
      secs++
    }
  const intensity = (sum4 / secs) ** 0.25
  return { total: secs, intensity, tss: (secs / 3600) * intensity ** 2 * 100 }
}

export function locate(blocks: Block[], el: number): { i: number; bel: number } | null {
  let t = 0
  for (let i = 0; i < blocks.length; i++) {
    if (el < t + blocks[i].dur) return { i, bel: el - t }
    t += blocks[i].dur
  }
  return null
}

export function startOf(blocks: Block[], i: number): number {
  return planTotal(blocks.slice(0, i))
}

export function frameAt(blocks: Block[], el: number, tier: Tier, ftp: number): Frame | null {
  const at = locate(blocks, el)
  if (!at) return null
  const b = blocks[at.i]
  const w = (x: Block | undefined, bel: number) => {
    const f = x && blockTarget(x, tier, bel)
    return f == null ? null : Math.round(f * ftp)
  }
  const nb = blocks[at.i + 1]
  return {
    el,
    i: at.i,
    bel: at.bel,
    type: b.type,
    label: b.label ?? b.type,
    dur: b.dur,
    tgt: w(b, at.bel),
    cad: b.cad,
    next: nb && { type: nb.type, label: nb.label ?? nb.type, in: b.dur - at.bel, tgt: w(nb, 0) },
  }
}
