/**
 * Tells in which shots of the duel somebody stands before who they are of, and from which sides the way is clear (`src/cinematics/duel/shots.ts`):
 *
 *   npx tsx --conditions=@v12-engine/source scripts/blocked.ts
 */
import { shots } from '../src/cinematics/duel/shots'
import { where, modelOf, type Fighter } from '../src/cinematics/duel/fight'
const WHO: Fighter[] = ['ashka', 'skarneth', 'orsen', 'sylie']
const cuts: any[] = []
const cast = Object.fromEntries(WHO.map((who) => [who, { all: [who], at: () => who }])) as any
shots(
	{
		filmed: (t: number) => t,
		world: (t: number) => t,
		shot: (from: number, until: number, view: any, look: any) => cuts.push({ from, until: Math.min(until, 99), view, look }),
		fade() {},
		during() {},
		fx() {},
		time: 0
	} as any,
	cast
)
const there = (who: Fighter, t: number) => {
	const m = modelOf(who)
	return t >= m.from && t <= m.from + (m.at.length - 1) * m.every
}
const WIDE: Record<Fighter, number> = { ashka: 0.65, skarneth: 0.75, orsen: 1.05, sylie: 0.85 }
function blocked(cut: any, yaw: number) {
	let bad = 0,
		all = 0
	const names = (cut.look.of as Fighter[]).length > 3 ? (['skarneth'] as Fighter[]) : (cut.look.of as Fighter[])
	for (let i = 0; i <= 6; i++) {
		const t = cut.from + ((cut.until - cut.from) * i) / 6
		const at = cut.view.along ? cut.view.along(t) : cut.view
		const y = (yaw * Math.PI) / 180,
			p = ((cut.view.pitch ?? 0) * Math.PI) / 180,
			d = cut.view.distance
		const h = (at.h ?? 0) + (cut.view.along ? (cut.view.h ?? 0) : 0)
		const eye = { x: at.x - Math.sin(y) * Math.cos(p) * d, z: at.z - Math.cos(y) * Math.cos(p) * d, h: h + Math.sin(p) * d }
		if (eye.h < 0.15) bad += 0.5
		for (const who of names) {
			if (!there(who, t)) continue
			for (const part of ['head', 'hips'] as const) {
				const to = where(who, part, t)
				all++
				for (const other of WHO) {
					if (other === who || !there(other, t)) continue
					const [a, b] = [where(other, 'hips', t), where(other, 'head', t)]
					let hit = false
					for (let s = 0.05; s < 0.93; s += 0.03) {
						const q = { x: eye.x + (to.x - eye.x) * s, z: eye.z + (to.z - eye.z) * s, h: eye.h + (to.h - eye.h) * s }
						const o = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
						const top = b.h + (other === 'orsen' ? 1.1 : 0.35)
						if (Math.hypot(q.x - o.x, q.z - o.z) < WIDE[other] && q.h < top) hit = true
					}
					if (hit) {
						bad++
						break
					}
				}
			}
		}
	}
	return bad / Math.max(all, 1)
}
for (const cut of cuts) {
	if (cut.from < 0 || !cut.look.of?.length || !cut.look.keep) continue
	const now = cut.view.yaw,
		had = blocked(cut, now)
	if (had < 0.25) continue
	const best = Array.from({ length: 24 }, (_, i) => i * 15)
		.map((yaw) => [yaw, blocked(cut, yaw)] as const)
		.filter(([, b]) => b <= 0.12)
		.map(([yaw]) => yaw)
	console.log(
		cut.from,
		[...new Set(cut.look.of)].join('+'),
		'd',
		cut.view.distance,
		'yaw',
		now,
		'blocked',
		had.toFixed(2),
		'clear at',
		best.join(' ')
	)
}
