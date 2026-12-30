/** The effects a look puts on a building (`lite/client/structureFx.ts`): hurt, going up, worked on, done */
import type { SessionEvent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import type { FxPlay } from '#client/client/fx/types'
import type { EntityView } from '#client/client/GameState'
import type { UnitLook } from '#client/client/looks'
import { StructureFx } from '#client/lite/client/structureFx'

type Look = Pick<UnitLook, 'damaged' | 'construction'>
type Standing = { -readonly [K in keyof EntityView]: EntityView[K] }

const HALL = { id: 1, health: 100, maxHealth: 100, owner: 1, def: { radius: 1 }, pos: { x: 5, z: 5 }, rect: { x: 5, z: 5, hw: 1, hd: 1 } }
const standing = (more: object = {}) => ({ ...HALL, ...more }) as unknown as Standing

function stand(look: Look, ...entities: Standing[]) {
	const played: { fx: unknown; options: FxPlay; on: boolean }[] = []
	const budget = { dropped: 0 }
	const sounds: string[] = []
	const known = new Map(entities.map((entity) => [entity.id, entity as EntityView]))
	const fx = new StructureFx({
		entities: known,
		lookOf: (entity) => (entity.id === 1 ? look : undefined),
		sound: (name) => void sounds.push(name),
		get dropped() {
			return budget.dropped
		},
		play(effect, options) {
			const one = { fx: effect, options, on: true }
			played.push(one)
			return {
				get alive() {
					return one.on
				},
				length: effect === 'puff' ? 1 : Infinity,
				stop: () => void (one.on = false)
			}
		}
	})
	return { fx, budget, played, sounds, known, on: () => played.filter((one) => one.on).map((one) => [one.fx, one.options.point]) }
}

describe('how a building looks hurt', () => {
	const damaged = [
		{ below: 0.5, fx: 'smoke', at: 'roof', sound: 'crack' },
		{ below: 0.25, fx: 'fire', at: ['roof', 'door'] }
	]

	it('has each stage on while its health is under its share, both ways', () => {
		const hall = standing()
		const { fx, on, sounds } = stand({ damaged }, hall)
		fx.frame(1)
		expect(on()).toEqual([])
		hall.health = 40
		fx.frame(1)
		fx.frame(1)
		expect(on()).toEqual([['smoke', 'roof']])
		expect(sounds).toEqual(['crack'])
		hall.health = 10
		fx.frame(1)
		expect(on()).toEqual([
			['smoke', 'roof'],
			['fire', 'roof'],
			['fire', 'door']
		])
		hall.health = 90
		fx.frame(1)
		expect(on()).toEqual([])
	})

	it('has none while it goes up, and lets go of one that is no more', () => {
		const hall = standing({ health: 10, construction: 0.1 })
		const { fx, on, known } = stand({ damaged }, hall)
		fx.frame(1)
		expect(on()).toEqual([])
		hall.construction = undefined
		fx.frame(1)
		expect(on()).toHaveLength(3)
		known.delete(1)
		fx.frame(1)
		expect(on()).toEqual([])
	})

	it('asks a look that decides in code again and again', () => {
		let busy = false
		const { fx, on } = stand({ damaged: () => (busy ? [{ id: 'busy', below: 2, fx: 'steam' }] : undefined) }, standing())
		fx.frame(1)
		expect(on()).toEqual([])
		busy = true
		fx.frame(1)
		expect(on()).toEqual([['steam', undefined]])
	})

	it('plays again what the budget ended, once it has ended nothing for a while, and never what was over by itself', () => {
		const { fx, played, budget, on } = stand(
			{
				damaged: [
					{ below: 2, fx: 'smoke' },
					{ below: 2, fx: 'puff' }
				]
			},
			standing()
		)
		fx.frame(1)
		for (const one of played) one.on = false
		budget.dropped = 1
		fx.frame(1)
		expect(on()).toEqual([])
		for (let look = 0; look < 10; look++) fx.frame(1)
		expect(on()).toEqual([['smoke', undefined]])
		expect(played).toHaveLength(3)
	})
})

describe('how a building goes up', () => {
	const construction = { working: { fx: 'chips', at: 'hand', sound: 'knock' }, done: { fx: 'splash', sound: 'done' } }

	it('plays what a builder at it does at each blow, on the builder', () => {
		const { fx, played, sounds } = stand({ construction }, standing({ construction: 0.4 }), standing({ id: 2, pos: { x: 7, z: 5 } }))
		fx.hear({ type: 'work', id: 2 } as SessionEvent)
		expect(played).toMatchObject([{ fx: 'chips', options: { on: 2, point: 'hand' } }])
		expect(sounds).toEqual(['knock'])
	})

	it('plays nothing for a blow far from any site', () => {
		const { fx, played } = stand({ construction }, standing({ construction: 0.4 }), standing({ id: 2, pos: { x: 30, z: 5 } }))
		fx.hear({ type: 'work', id: 2 } as SessionEvent)
		expect(played).toEqual([])
	})

	it('plays a stage as it begins, and the end of it', () => {
		const { fx, played, sounds } = stand({ construction }, standing({ construction: 0.4 }))
		fx.stage(1, { at: 0.3, fx: 'dust', point: 'door' })
		fx.hear({ type: 'built', id: 1 } as SessionEvent)
		expect(played.map((one) => [one.fx, one.options.point])).toEqual([
			['dust', 'door'],
			['splash', undefined]
		])
		expect(sounds).toEqual(['done'])
	})
})
