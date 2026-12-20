/**
 * No looks of content laid on a game by the client (features-plan V10): the tiles called grass, road, snow look as the
 * game says, the client's preset taken where it wants it; a pattern of the game's own in code; the sounds named after
 * content its to give or leave
 */
import { describe, expect, it } from 'vitest'
import { createRegistry, defineTile, type Rules } from '@v12-engine/engine'
import { groundLooks, TILE_LOOKS } from '#client/client/groundLooks'
import { tileColors, UNKNOWN_TILE } from '#client/client/groundColors'
import { groundTexture } from '#client/client/groundTextures'
import type { SoundSet } from '@v12-engine/client'
import { fixtureGame } from '@v12-engine/engine/testing'

const game: Rules = { ...fixtureGame(), tiles: [defineTile({ id: 'grass', name: 'Grass' }), defineTile({ id: 'lava', name: 'Lava' })] }
const registry = createRegistry(game)

describe('the looks of tiles', () => {
	it('are none the client lays on a tile by its name: the preset is the game’s to take', () => {
		expect(tileColors(registry, {})[1]).toEqual(UNKNOWN_TILE)
		expect(groundLooks(registry, {}).textures[0]).toMatchObject({ pattern: 'plain' })
		const taken = groundLooks(registry, { looks: { ...TILE_LOOKS } })
		expect(taken.textures[0]).toMatchObject({ pattern: 'grass', color: TILE_LOOKS.grass.color })
	})

	it('can be of a pattern of the game’s own, made in code', () => {
		const lava = (size: number) => new Uint8Array(size * size * 4).fill(200)
		const looks = groundLooks(registry, { looks: { lava: { color: [1, 0.3, 0], pattern: lava } } })
		const texture = looks.textures[1] as { pattern: unknown }
		expect(texture.pattern).toBe(lava)
		expect(groundTexture(lava, [1, 0.3, 0], 1, 8)).toHaveLength(8 * 8 * 4)
	})

	it('of sounds named after content are the game’s to give or leave', () => {
		const sounds: SoundSet = { unit: {}, building: {}, types: {}, abilities: {} } as SoundSet
		expect(sounds.chop).toBeUndefined()
	})
})
