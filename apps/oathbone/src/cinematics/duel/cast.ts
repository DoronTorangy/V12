/** Who fights in the duel: four models with the clips made for it, each going along the way it was made for, and changed as they are wounded */
import type { ModelDef, PointDef } from '@v12-engine/client'
import { looks, stateModel } from 'folk/view'
import type { Actor, Film } from '../kit'
import { CLIPS, type Fighter, modelOf, way } from './fight'
import { C, K, SIDES } from './places'

type Folk = keyof typeof looks

/** What happens to how somebody looks: from a second of the fight on they are in that state (`stateModel`; their usual look where there is none) */
const LOOKS: Record<Fighter, readonly (readonly [from: number, state?: string])[]> = {
	ashka: [[-1e6], [32.96, 'wounded']],
	skarneth: [[-1e6], [25.2, 'wounded'], [56.6, 'hornless']],
	// (out of the fog, in a hurry)
	orsen: [[36.3], [51.1, 'wounded']],
	sylie: [[39.2], [52.75, 'wounded']]
}
const OWNERS: Record<Fighter, number> = { ashka: SIDES.kiln, skarneth: SIDES.dread, orsen: SIDES.salt, sylie: SIDES.moth }

/** The places along a blade that burn, from its guard to its tip */
export const BURNING = ['burns1', 'burns2', 'burns3', 'burns4'] as const

/** One of the four with the clips of the duel */
function dressed(type: Folk, state: string | undefined): ModelDef {
	const usual = state ? stateModel(type, state) : (looks[type].model as ModelDef)
	const edge = usual.points?.edge as PointDef & { offset?: [number, number, number] }
	const blade = edge.offset?.[1] ?? 1
	const along = Object.fromEntries(BURNING.map((name, i) => [name, { ...edge, offset: [0, blade * (0.3 + i * 0.23), 0] }]))
	return { ...usual, clipsFile: `folk/${type}.duel.glb`, points: { ...usual.points, ...along } as ModelDef['points'] }
}

export type Fighters = Record<Fighter, { all: Actor[]; at(world: number): Actor }>

export async function fighters(film: Film): Promise<Fighters> {
	const made = await Promise.all(
		(Object.keys(LOOKS) as Fighter[]).map(async (who) => {
			const { model, size } = modelOf(who)
			const type = model as Folk
			const all = await Promise.all(
				LOOKS[who].map(([, state]) => {
					const dress = dressed(type, state)
					return film.actor(dress, { at: C, facing: 0, owner: OWNERS[who], scale: (K * size) / dress.scale, type })
				})
			)
			const parts = CLIPS.filter((clip) => clip.who.includes(who)).sort((a, b) => a.from - b.from)
			all.forEach((actor, i) => {
				const [from] = LOOKS[who][i]
				const until = LOOKS[who][i + 1]?.[0]
				// (standing in its first pose until the fight's clock runs)
				actor.play(-1e5, parts[0].name, { rate: 0, blend: 0 })
				for (const { name, from: starts } of parts) actor.play(starts, name, { blend: 0 })
				for (const { t, at } of way(who)) actor.track(t, at)
				actor.fade(-1e6, from < -1e5 ? 1 : 0, 0)
				if (from > -1e5) actor.fade(from, 1, 0)
				if (until !== undefined) actor.fade(until, 0, 0)
			})
			const at = (world: number) => all[Math.max(0, LOOKS[who].filter(([from]) => from <= world).length - 1)]
			return [who, { all, at }] as const
		})
	)
	return Object.fromEntries(made) as Fighters
}
