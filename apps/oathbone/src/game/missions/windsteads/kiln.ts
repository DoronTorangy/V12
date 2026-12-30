/**
 * The Coldforge's computer player in this mission: the race's own (`packages/folk/src/ai`), with bands of its own for the markstones laid
 * over it. A band gathers at home, goes for a stone that is not theirs, stands by one when all are, and is made up again when it comes
 * home broken. The general never hears of them: its host strikes at the camp meanwhile
 */
import { type AiModuleDef, type Brain, defineModule, type Squad } from '@v12-engine/engine/ai'
import { ENEMY, PLAYER } from '../../../ids'
import { brainIdOf, folkRules } from 'folk'
import type { World } from '@v12-engine/engine'
import { away, type Difficulty, difficultyOf } from '../../lib/index'
import { rules } from '../../rules'

interface Bands {
	/** How many bands, and how many in each before it sets out */
	bands: number
	size: number
	/** Seconds into the mission until the first one goes */
	from: number
}
const BANDS: Record<Difficulty, Bands> = {
	easy: { bands: 1, size: 3, from: 260 },
	normal: { bands: 2, size: 4, from: 190 },
	hard: { bands: 2, size: 6, from: 150 }
}
interface Mark {
	id: string
	owner: number | null
	x: number
	z: number
}

const marksOf = (ai: Brain) => ((ai.view.report as { captures?: Mark[] } | undefined)?.captures ?? []) as Mark[]

function theBands({ bands, size, from }: Bands): AiModuleDef {
	return defineModule({
		id: 'windsteads.bands',
		make: (ai: Brain) => {
			const names = Array.from({ length: bands }, (_, i) => `band ${i + 1}`)

			/** A stone for a band: a near one, rather one the player holds, and never where another band is going */
			function next(squad: Squad): Mark | undefined {
				const middle = squad.centre()
				if (!middle) return undefined
				const taken = names.flatMap((name) =>
					name === squad.name ? [] : ((ai.squads.named(name)?.current?.data as { point?: string } | undefined)?.point ?? [])
				)
				const worth = (mark: Mark) => away(mark, middle) + (mark.owner === PLAYER ? -12 : 0) + ai.view.hostile.near(mark, 12).fighters().length * 5
				return marksOf(ai)
					.filter((mark) => mark.owner !== ENEMY && !taken.includes(mark.id))
					.sort((a, b) => worth(a) - worth(b) || (a.id < b.id ? -1 : 1))[0]
			}

			return {
				id: 'windsteads.bands',
				phase: 'decide',
				before: ['folk.general'],
				think() {
					const home = ai.view.home()
					if (!home || ai.time < from - 60) return
					for (const name of names) {
						let squad = ai.squads.named(name)
						const free = ai.squads
							.pool()
							.fighters()
							.where((_one, def) => !def.hero && !def.tags?.includes('siege'))
						const wanted = size - (squad?.length ?? 0)
						const [middle, atHome] = [squad?.centre(), !squad?.current || squad.current.kind === 'defend']
						if (wanted > 0 && free.length && atHome && (!middle || away(middle, home) < 26)) {
							const joining = free.items.slice(0, wanted)
							if (squad) squad.add(joining, 'makes the band up')
							else squad = ai.squads.make(name, joining, { retreatAt: 0.25 })
						}
						if (!squad) continue
						const waits = squad.length < size && atHome
						if (waits || ai.time < from) {
							if (!squad.current) squad.defend({ x: home.x - 8, z: home.z - 8 }, 12)
							continue
						}
						if (!squad.idle && squad.current?.kind !== 'defend') continue
						const mark = next(squad)
						if (mark) {
							squad.capture(mark.id)
							ai.decide(`${name} goes for the stone "${mark.id}"`, { kind: 'army' })
						} else if (!squad.current) squad.defend({ x: home.x - 8, z: home.z - 8 }, 12)
					}
				}
			}
		}
	})
}

const kiln = folkRules.brains.find(({ id }) => id === brainIdOf('coldforge'))!
const brainAt = (difficulty: Difficulty) =>
	rules.brain(kiln.with({ id: `oathbone.windsteads.${difficulty}`, modules: [theBands(BANDS[difficulty])], settings: { heroes: { most: 1 } } }))
const brains = { easy: brainAt('easy'), normal: brainAt('normal'), hard: brainAt('hard') }

/** Seats them, with the camp to strike at */
export function seatTheKiln(world: World, camp: { x: number; z: number }): void {
	world.computers.seat(ENEMY, { brain: brains[difficultyOf(world)].id, enemyBases: [{ x: camp.x, z: camp.z }] })
}
