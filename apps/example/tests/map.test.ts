/**
 * A map the example's sandbox can be played on (`checkSandboxMap`): a town hall for the player, and someone with one to
 * play against. The map editor's own tests are the editor package's (`packages/editor/tests/map.test.ts`)
 */
import { describe, expect, it } from 'vitest'
import { createMap } from '@v12-engine/engine'
import { checkSandboxMap } from '#example/scenes/sandboxMap'

describe('a map for the sandbox', () => {
	const object = (id: number, type: string, owner: number, x: number, z: number) => ({ id, type, owner, x, z, facing: 0, scale: 1 })

	it('needs a town hall for the player: one that was put down, or a start for someone with nothing on the map', () => {
		const map = createMap({ width: 48, depth: 48, name: 'Bare' })
		expect(checkSandboxMap(map).error).toContain('no town hall')

		// a start is a town hall for who has nothing yet, not for who has something else standing there
		map.players[0].start = { x: 10, z: 10 }
		expect(checkSandboxMap(map).error).toBeUndefined()
		map.objects.push(object(1, 'farm', map.players[0].id, 14, 10))
		expect(checkSandboxMap(map).error).toContain('no town hall')
		map.objects.push(object(2, 'keep', map.players[0].id, 20, 20))
		const { seats, error } = checkSandboxMap(map)
		expect(error).toBeUndefined()
		expect(seats[0].base).toEqual({ x: 20, z: 20 })
	})

	it('warns when there is nobody with a town hall to play against, and seats the one there is', () => {
		const map = createMap({ width: 48, depth: 48 })
		map.players[0].start = { x: 10, z: 10 }
		const alone = checkSandboxMap(map)
		expect(alone.seats.length).toBe(1)
		expect(alone.warning).toContain('no second team')

		// an ally is nobody to play against
		map.players[1].start = { x: 38, z: 38 }
		map.players[1].team = map.players[0].team
		expect(checkSandboxMap(map).warning).toBeDefined()
		map.players[1].team = map.players[0].team + 1
		const both = checkSandboxMap(map)
		expect(both.warning).toBeUndefined()
		expect(both.seats.map((seat) => seat.player.id)).toEqual([map.players[0].id, map.players[1].id])
	})
})
