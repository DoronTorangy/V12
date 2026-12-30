/** Blood on the renderer of our own (`lite/units/blood.ts`): whose word goes on how a hit or a death bleeds, and what is played for it */
import { describe, expect, it } from 'vitest'
import { fake } from '#client/api/testing'
import type { EntityView } from '#client/client/GameState'
import type { FxPlay } from '#client/client/fx/types'
import type { DeathEvent, HitEvent, UnitLook } from '#client/client/looks'
import { Bleeding, bloodOf, type GameBlood } from '#client/lite/units/blood'

const soldier = fake<EntityView>({ id: 2, pos: { x: 1, z: 0 } })
const look = (blood?: UnitLook['blood']): UnitLook => ({ height: 2, shapes: [], blood })
const hit = (more: Partial<HitEvent> = {}): HitEvent => ({
	type: 'damage',
	id: 2,
	amount: 10,
	damageType: 'physical',
	source: 1,
	attack: true,
	crit: false,
	...more
})
const death = (more: Partial<DeathEvent> = {}): DeathEvent => ({ type: 'death', id: 2, attack: true, from: { x: 0, z: 0 }, ...more }) as DeathEvent

function wound(game?: GameBlood) {
	const played: FxPlay[] = []
	const time = { now: 0 }
	const bleeding = new Bleeding(
		(_effect, options) => void played.push(options),
		game,
		() => time.now
	)
	return { played, time, bleeding }
}

describe('whose blood it is', () => {
	const event = { kind: 'hit', attack: true } as const
	it('none where neither the game nor the type says anything of it', () => {
		expect(bloodOf(soldier, look(), event)).toBeUndefined()
	})
	it('the game’s look, a type’s own over it, none for a type without', () => {
		const game = { blood: { amount: 5 } }
		expect(bloodOf(soldier, look(), event, game)).toEqual({ amount: 5 })
		expect(bloodOf(soldier, look({ amount: 9 }), event, game)).toEqual({ amount: 9 })
		expect(bloodOf(soldier, look(false), event, game)).toBeUndefined()
		expect(bloodOf(soldier, look(true), event)).toEqual({})
	})
	it('the game’s code has the first word', () => {
		expect(bloodOf(soldier, look({ amount: 9 }), event, { bloodFor: () => null })).toBeUndefined()
		expect(bloodOf(soldier, look(false), event, { bloodFor: () => ({ amount: 1 }) })).toEqual({ amount: 1 })
	})
	it('magic draws none, unless code decides on that hit', () => {
		const magic = { kind: 'hit', attack: false, damageType: 'magic' } as const
		expect(bloodOf(soldier, look({ amount: 9 }), magic)).toBeUndefined()
		expect(
			bloodOf(
				soldier,
				look(() => ({ amount: 9 })),
				magic
			)
		).toEqual({ amount: 9 })
	})
})

describe('what is played for it', () => {
	it('a spray away from the blow in its colour, and a stain under it', () => {
		const { bleeding, played } = wound()
		bleeding.hit(soldier, look({ color: [0, 1, 0], amount: 7 }), { x: 1, y: 3, z: 0 }, hit(), { x: 0, z: 0 })
		expect(played).toHaveLength(2)
		expect(played[0]).toMatchObject({ at: { x: 1, y: 3, z: 0 }, rotation: Math.PI / 2, params: { amount: 7, color: [0, 1, 0] } })
		expect(played[1]).toMatchObject({ at: { x: 1, z: 0 }, params: { color: [0, 1, 0] } })
	})
	it('not at every blow of many at once, and again a moment later', () => {
		const { bleeding, played, time } = wound()
		for (let i = 0; i < 5; i++) bleeding.hit(soldier, look({ pool: 0 }), { x: 0, y: 0, z: 0 }, hit())
		expect(played).toHaveLength(1)
		time.now = 0.2
		bleeding.hit(soldier, look({ pool: 0 }), { x: 0, y: 0, z: 0 }, hit())
		expect(played).toHaveLength(2)
	})
	it('a death bleeds more, one that was cancelled not at all', () => {
		const { bleeding, played } = wound()
		bleeding.death(soldier, look(true), { x: 0, y: 0, z: 0 }, death())
		expect(played[0].params).toMatchObject({ amount: 40 })
		bleeding.death(soldier, look(true), { x: 0, y: 0, z: 0 }, death({ reason: 'cancelled' }))
		expect(played).toHaveLength(2)
	})
})
