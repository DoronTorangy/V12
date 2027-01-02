/**
 * Who strikes and casts how in this mode: each hero's own blows, one going over into the next, and a gesture for each of their abilities. The clips
 * are in `folk/<id>.moves.glb` (made in `packages/folk/art/strikes`), and only this mode loads them: the campaign's have their own
 */
import type { EntityView, ModelDef, UnitLook } from '@v12-engine/client'
import { moved, moves } from 'folk/view'
import { HEROES } from '../heroes/index'

const KEYS = ['Q', 'W', 'E', 'R'] as const
const CHAIN = ['Strike_1', 'Strike_2', 'Strike_3']

/** The chains of those whose heavy blow is not simply every third */
const CHAINS: Record<string, readonly string[]> = {
	// (the fourth of his is the one that leaves something lit)
	fusewick: ['Strike_1', 'Strike_2', 'Strike_1', 'Strike_3'],
	// (the fourth hits twice as hard)
	hawkflint: ['Strike_1', 'Strike_2', 'Strike_1', 'Strike_3'],
	// (two barrels, and then he loads)
	slagbarrel: ['Strike_1', 'Strike_2']
}

/** Heavy while they carry this: the barrel full of everything */
const HEAVY: Record<string, string> = { slagbarrel: 'rc.keg' }

/** What is pressed again, for how many seconds after the first time, and what they do then (`''`: nothing, they go on as they are) */
const AGAIN: Record<string, { seconds: number; clip: string }> = {
	krakenrise: { seconds: 6.5, clip: 'Cast_R2' },
	lastiron: { seconds: 3.4, clip: 'Cast_R2' },
	// (he heaves it home)
	breaker: { seconds: 2.9, clip: 'Cast_W' },
	// (the line is tight: he heaves)
	longline: { seconds: 4, clip: 'Strike_3' },
	// (he calls them back)
	stampede: { seconds: 2, clip: 'Cast_E' },
	redthread: { seconds: 4.3, clip: 'Cast_Q' },
	// (gone before a gesture could be seen)
	thicket: { seconds: 4.3, clip: '' },
	thelitter: { seconds: 15.3, clip: 'Cast_E' },
	tempest: { seconds: 8.5, clip: 'Cast_Q' },
	grandfinale: { seconds: 4.7, clip: '' },
	// (he strikes in time)
	therest: { seconds: 2.8, clip: 'Strike_3' },
	// (it only says a word)
	whatyoureallyare: { seconds: 5.4, clip: 'Cast_Q' }
}

/** Seconds a gesture takes that does not end with the cast: he goes on aiming */
const TAKES: Record<string, number> = { onebreath: moves.hawkflint?.Cast_R?.seconds ?? 2.45 }

/** Which clip each ability of a hero is cast with, by its id: that of its key */
export const castsOf = (hero: string): Record<string, string> => {
	const learns = HEROES.find(({ unit }) => unit.id === hero)?.unit.hero?.learns ?? []
	return Object.fromEntries(KEYS.flatMap((key, at) => (learns[at] && moves[hero]?.[`Cast_${key}`] ? [[learns[at], `Cast_${key}`]] : [])))
}

/** The clips of a hero's plain blows, in the order they come */
export const chainOf = (hero: string): readonly string[] => CHAINS[hero] ?? CHAIN

/** The same model each time for the same one: a new one would be built again */
function once(change: (model: ModelDef) => ModelDef): (model: ModelDef) => ModelDef {
	const made = new WeakMap<ModelDef, ModelDef>()
	return (model) => {
		let own = made.get(model)
		if (!own) made.set(model, (own = change(model)))
		return own
	}
}

/** A hero's look with their own blows and gestures, all its states too */
function moving(hero: string, look: UnitLook): UnitLook {
	const casts = castsOf(hero)
	const castTimes = Object.fromEntries(Object.entries(TAKES).filter(([ability]) => ability in casts))
	const own = once((model) => ({ ...moved(model, hero), casts: { ...model.casts, ...casts }, castTimes: { ...model.castTimes, ...castTimes } }))
	const { modelFor } = look
	const heavy = HEAVY[hero]
	/** When each of them cast what may be pressed again (by the clock of the one who looks: for the eye alone) */
	const first = new Map<string, number>()
	const again = Object.keys(casts).some((ability) => ability in AGAIN)
	return {
		...look,
		...(look.model && { model: own(look.model) }),
		...(look.looks && { looks: Object.fromEntries(Object.entries(look.looks).map(([name, model]) => [name, own(model)])) }),
		...(modelFor && {
			modelFor: (entity: EntityView) => {
				const model = modelFor(entity)
				return model && own(model)
			}
		}),
		attacks: look.attacks?.map((attack) => ({
			...attack,
			clip: chainOf(hero),
			order: 'turn' as const,
			crit: 'Strike_3',
			...(heavy && { whileBuff: { ...attack.whileBuff, [heavy]: { clip: 'Strike_3' } } })
		})),
		...(again && {
			castClip: (entity: EntityView, ability: string) => {
				const more = AGAIN[ability]
				if (!more) return undefined
				const key = `${entity.id} ${ability}`
				const [now, since] = [performance.now(), first.get(key) ?? -Infinity]
				// (told twice: as it begins, and as it goes off)
				if (now - since < BEGINS * 1000) return casts[ability]
				if (now - since < more.seconds * 1000) return more.clip
				first.set(key, now)
				return casts[ability]
			}
		})
	}
}

/** Longer than any cast of `AGAIN` takes to go off, and shorter than anybody presses again after it */
const BEGINS = 0.85

/** The folk's looks, the heroes' with what they do in this mode */
export function withMoves<Looks extends Readonly<Record<string, UnitLook>>>(looks: Looks): Looks {
	return { ...looks, ...Object.fromEntries(HEROES.flatMap(({ unit: { id } }) => (looks[id] && moves[id] ? [[id, moving(id, looks[id])]] : []))) }
}
