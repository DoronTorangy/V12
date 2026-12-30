/** The preview's maps: they hold together, every model of the shared art's `wilds` is on one, and every unit of the folk stands in its race's camp */
import sizes from '@v12-engine/assets/sizes.json'
import { describe, expect, it } from 'vitest'
import { CALLED, FOLK, RIDERS } from 'folk'
import { game } from '../src/game'

describe('the preview of the wilds', () => {
	it('fits together (check)', async () => {
		expect((await game.check()).filter((problem) => problem.level === 'error')).toEqual([])
	})

	it('has every model once on the map of models', async () => {
		const map = await game.loadMap('models')
		const all = Object.keys(sizes).filter((path) => path.startsWith('wilds/'))
		expect(map.doodads.map((doodad) => doodad.model).sort()).toEqual(all.sort())
	})

	it('has every unit of the five races on the map of the folk', async () => {
		const map = await game.loadMap('folk')
		// (those a spell calls and the riders of the campaign stand in no camp)
		const elsewhere: readonly string[] = [...CALLED, ...RIDERS]
		expect(new Set(map.objects.map((unit) => unit.type))).toEqual(new Set(FOLK.filter((name) => !elsewhere.includes(name))))
	})
})
