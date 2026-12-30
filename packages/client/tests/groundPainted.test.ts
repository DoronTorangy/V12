/** The ground's looks cut down to the tiles a map is painted with (`GameView.ground.load`) */
import { describe, expect, it } from 'vitest'
import type { GroundLooks, TileTexture } from '#client/client/groundLooks'
import { paintedLooks, tilesIn } from '#client/lite/ground/painted'

const file = (name: string): TileTexture => ({ file: name, color: [0, 0, 0] })
/** Five tiles: sand, grass, both mixed, rock and snow; borders of rock with snow, of snow with water, of sand with no paint */
const looks: GroundLooks = {
	colors: Array.from({ length: 6 }, () => [0, 0, 0]),
	textures: [file('sand'), file('grass'), { mix: { first: 1, second: 2 } as never, color: [0, 0, 0] }, file('rock'), file('snow')],
	repeats: [1, 2, 3, 4, 5].map((scale) => ({ scale, turn: 0 })),
	walls: [
		{ tile: 2, texture: file('turf') },
		{ tile: 5, texture: file('ice') }
	],
	transitions: [
		{ between: [4, 5], texture: file('drift'), width: 0.5 },
		{ between: [5, 6], texture: file('shore'), width: 0.5 },
		{ between: [0, 1], texture: file('verge'), width: 0.5 }
	]
}
const names = (textures: readonly TileTexture[]) => textures.map((texture) => ('file' in texture ? texture.file : 'mix'))

describe('the looks of the painted tiles', () => {
	it('are found in the paint, each once', () => {
		expect([...tilesIn([0, 5, 5, 0, 4, 5])]).toEqual([5, 4])
	})

	it('keep their textures, walls and borders, in the order they were wanted', () => {
		const { looks: cut, layerOf } = paintedLooks(looks, [5, 4])
		expect(names(cut.textures)).toEqual(['snow', 'rock'])
		expect(cut.repeats!.map((repeat) => repeat.scale)).toEqual([5, 4])
		expect([0, 1, 4, 5].map((tile) => layerOf[tile])).toEqual([0, 0, 2, 1])
		expect(cut.walls!.map((wall) => wall.tile)).toEqual([1])
		// (water is the one past the last tile there is)
		expect(cut.transitions!.map(({ between }) => between)).toEqual([
			[2, 1],
			[1, 3]
		])
	})

	it('bring what they are mixed of, and one more moves none there was', () => {
		const { looks: cut, layerOf } = paintedLooks(looks, [5, 3, 4])
		expect(names(cut.textures)).toEqual(['snow', 'mix', 'sand', 'grass', 'rock'])
		expect(cut.textures[1]).toMatchObject({ mix: { first: 3, second: 4 } })
		expect(layerOf[5]).toBe(1)
	})
})
