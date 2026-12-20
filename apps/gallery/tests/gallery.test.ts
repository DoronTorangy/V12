/** The gallery map: every model of the shared art on it once, inside the map, in a region of its group */
import manifest from '@v12-engine/assets/manifest.json'
import { describe, expect, it } from 'vitest'
import { view } from '../src/view'
import { galleryCharacters, galleryMap } from '../src/gallery'

describe('the gallery', () => {
	const map = galleryMap()
	const models = Object.values((manifest as { groups: Record<string, { files: Record<string, { kind: string }>; name: string }> }).groups).flatMap(
		(group) => Object.entries(group.files).flatMap(([path, file]) => (file.kind === 'model' ? [path.slice('models/'.length)] : []))
	)

	it('has every model of @v12-engine/assets once: a character as a unit of its own type, the rest as scenery', () => {
		const types = new Set(galleryCharacters().map((character) => character.id))
		const shown = [
			...map.doodads.map((doodad) => doodad.model),
			...map.objects.map((object) => galleryCharacters().find((c) => c.id === object.type)!.model)
		]
		expect(shown.sort()).toEqual(models.sort())
		expect(map.objects.every((object) => types.has(object.type))).toBe(true)
		expect(galleryCharacters().find((character) => character.id === 'knight')?.clips).toMatchObject({
			idle: 'Idle_A',
			walk: 'Running_A',
			death: 'Death_A'
		})
	})

	it('keeps them on the map, each block a region named after its group', () => {
		for (const doodad of map.doodads) {
			expect(doodad.x).toBeGreaterThan(0)
			expect(doodad.z).toBeGreaterThan(0)
			expect(doodad.x).toBeLessThan(map.width)
			expect(doodad.z).toBeLessThan(map.depth)
		}
		expect(map.regions.map((region) => region.name)).toContain('Fantasy RTS')
		expect(map.width).toBeLessThanOrEqual(512)
		console.log(`${map.doodads.length} models, ${map.width} × ${map.depth}`)
	})
})

describe('the gallery’s looks', () => {
	it('has the weather that its environments name', () => {
		for (const [name, environment] of Object.entries(view.world?.environments ?? {}))
			if (environment.weather)
				expect(Object.keys(view.world?.weather ?? {}), `${name} names ${environment.weather.kind}`).toContain(environment.weather.kind)
	})
})
