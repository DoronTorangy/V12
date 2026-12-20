/**
 * A view's reactions to the game's events by id (effects plan A3, BACKLOG 34): an effect where the event says, a
 * sound from there, a shake; in code too; guarded as every other part of a view
 */
import { Logger } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { listenersOf, placeOf, viewListener } from '#client/client/gameEvents'
import { guardView, ViewGuard } from '#client/client/guard'
import type { GameView } from '#client/client/view'

function client() {
	const played: unknown[] = []
	const sounds: unknown[] = []
	const shakes: unknown[] = []
	const fake = {
		fx: { play: (fx: unknown, options: unknown) => played.push({ fx, ...(options as object) }) },
		sounds: { play: (name: string, at: unknown, volume?: number) => sounds.push({ name, at, volume }) },
		camera: { shake: (x: number, z: number, strength: number) => shakes.push([x, z, strength]) },
		state: { get: (id: number) => (id === 5 ? { pos: { x: 3, z: 4 } } : undefined) }
	}
	return { fake: fake as never, played, sounds, shakes }
}

describe('where an event says it happened', () => {
	it('is its x and z (and y), or its entity, id or on', () => {
		expect(placeOf({ x: 1, z: 2 })).toEqual({ at: { x: 1, z: 2 } })
		expect(placeOf({ x: 1, y: 3, z: 2 })).toEqual({ at: { x: 1, y: 3, z: 2 } })
		expect(placeOf({ entity: 7, x: 1, z: 2 })).toEqual({ on: 7 })
		expect(placeOf({ entity: { id: 9 } })).toEqual({ on: 9 })
		expect(placeOf('nothing')).toEqual({})
	})
})

describe('a view’s reactions by event id', () => {
	it('play an effect where the event was, with knobs from it, a sound from there and a shake', () => {
		const { fake, played, sounds, shakes } = client()
		const [listener] = listenersOf({
			'mine.exploded': { fx: 'explosion', params: (payload) => ({ size: payload.power }), sound: 'boom', volume: 0.5, shake: 0.8 }
		})
		expect(listener.id).toBe('mine.exploded')
		listener.run({ x: 10, z: 12, power: 2 }, fake)
		expect(played).toEqual([{ fx: 'explosion', at: { x: 10, z: 12 }, params: { size: 2 } }])
		expect(sounds).toEqual([{ name: 'boom', at: { x: 10, z: 12 }, volume: 0.5 }])
		expect(shakes).toEqual([[10, 12, 0.8]])
	})

	it('follow an entity the event names, and take a place of their own from it in code', () => {
		const { fake, played, sounds } = client()
		const [onEntity, elsewhere] = listenersOf({
			burning: { fx: 'fire', sound: 'whoosh' },
			moved: { fx: 'dust', where: (payload) => ({ at: { x: payload.to.x, z: payload.to.z } }) }
		})
		onEntity.run({ entity: 5 }, fake)
		elsewhere.run({ to: { x: 1, z: 1 } }, fake)
		expect(played).toEqual([
			{ fx: 'fire', on: 5, params: undefined },
			{ fx: 'dust', at: { x: 1, z: 1 }, params: undefined }
		])
		expect(sounds).toEqual([{ name: 'whoosh', at: { x: 3, z: 4 }, volume: undefined }])
	})

	it('are code too, and listeners in a list as before', () => {
		const heard: unknown[] = []
		const event = { id: 'wave' } as never
		expect(listenersOf([viewListener(event, (payload) => heard.push(payload))]).map((listener) => listener.id)).toEqual(['wave'])
		const [inCode] = listenersOf({ wave: (payload) => heard.push(payload) })
		inCode.run(3, {} as never)
		expect(heard).toEqual([3])
	})

	it('are guarded: one that throws is said, the rest go on', () => {
		const guard = new ViewGuard(new Logger())
		const view = guardView(
			{
				units: {
					looks: {}
				},
				on: {
					bad: () => {
						throw new Error('no')
					},
					where: {
						fx: 'x',
						where: () => {
							throw new Error('nowhere')
						}
					}
				}
			} as GameView,
			guard
		)
		const [bad, where] = listenersOf(view.on)
		const { fake, played } = client()
		bad.run({}, fake)
		where.run({ x: 1, z: 1 }, fake)
		expect([...guard.failed].sort()).toEqual(['on.bad', 'on.where.where'])
		expect(played).toEqual([{ fx: 'x', at: { x: 1, z: 1 }, params: undefined }])
	})
})
