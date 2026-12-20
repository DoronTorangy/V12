/**
 * Part of the rest of the lite twin of `glow.test.ts` (the rest: `liteUnitsLayers`' what a model glows with,
 * `liteWorldLayers`' and `liteGlowLook`'s world glow): a model's glow said twice as much and as none (`glowAmount`, the
 * units' and the scenery's), a map's glow out of its range a problem, and a model's glow read from looks.json (the
 * client's reader and rules, which lite reads with).
 *
 * A game's glow as code (`GameView.world.glow` a function, given the glow, whose answer takes it away) is
 * `litePictureCode`'s. Obsolete on lite: its say thing by thing (`strengthOf`, of Babylon's meshes and materials).
 */
import { checkMap, createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { readLooksFile as readLooks } from '#client/client/looksFile'
import { LOOK_RULES } from '#client/client/maps/lookRules'
import { glowAmount, glowColour } from '#client/lite/scenery/glow'

describe('the glow of a map and a model, on lite (glow.test.ts)', () => {
	it('a model glows twice as much as said, and none where said none', () => {
		expect(glowColour([1, 0.5, 0], 2, 0)).toEqual([2, 1, 0])
		expect(glowAmount(2, 1)).toBe(2)
		expect(glowColour([1, 0.5, 0], false, 1)).toBeUndefined()
	})

	it('a map’s glow out of bounds is a problem', () => {
		const map = createMap({ width: 16, depth: 16 })
		map.environment = { glow: { strength: -1, spread: 2 } }
		expect(
			checkMap(map, createRegistry({ id: 'glow', name: 'Glow', units: [], abilities: [] } as Rules), LOOK_RULES).map((problem) => problem.rule)
		).toContain('glow-range')
	})

	it('a model’s glow is read from looks.json', () => {
		const looks = readLooks({
			lamp: { model: { src: 'props/lamp.glb', glow: { day: 0, night: 1.5, color: [1, 0.5, 0] } } },
			rune: { model: { src: 'props/rune.glb', glow: 2 } },
			wall: { model: { src: 'props/wall.glb', glow: false } }
		})
		expect(looks.lamp.model?.glow).toEqual({ day: 0, night: 1.5, color: [1, 0.5, 0] })
		expect(looks.rune.model?.glow).toBe(2)
		expect(looks.wall.model?.glow).toBe(false)
		expect(() => readLooks({ x: { model: { src: 'a.glb', glow: 'yes' } } })).toThrow(/glow/)
	})
})
