/**
 * The menus' living scene, `menu-reach` (`book-two.md` D20, §7b): Hollin's Reach at dusk in Year 8, a window on the
 * Lowmarch's sheet from the hummock down its fields and the great dyke to the new quay and the sea. The Hearth on the
 * hummock with the hall and its bell tower, the houses round them, the granary; the fields to the dyke and past it on
 * the Ebb's new ground; the quay at the shore with boats at it; people between the houses, Kinsmen in the fields,
 * cattle on the meadow; dressed and alive, and framed. No mission: the start screen and the campaign menu play it
 * behind their panels (`src/menu/menu.ts`). Made with `npm run map -w my-game -- run scripts/maps/menu-reach.ts
 * src/menu/menu-reach.vgmap.json`, the file seeded first (`scripts/maps/seed.vgmap.json`)
 */
import { band, camera, dressAll, drawSheet, frame, fresh, life, type MapScript, paint, place, point, rect, sky, water } from './lib'
import { windowOf } from './lowmarch'
import { MAP_NEUTRAL } from '@v12-engine/engine'
import { PLAYER, UNIT } from '../../src/ids'

/** The window: the hummock near its top, the sea along its foot (`design/lowmarch.md`) */
const WINDOW = windowOf('menu-reach')
/** The hummock's middle, in the map's cells; the great dyke's row; the shore's */
const HUMMOCK = { x: 48, z: 104 }
const DYKE = 38
const SHORE = 7

const menuReach: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'Hollin’s Reach at dusk',
		description: 'The menus’ living scene: the Reach in Year 8, the Hearth to the sea.',
		width: WINDOW.width,
		depth: WINDOW.depth,
		tile: 'meadow',
		players: [{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: HUMMOCK }]
	})
	drawSheet(map, WINDOW)
	sky(map, 'reach-dusk')

	// ---- the fields: from under the hummock down to the dyke, and past it on the new ground to the beach
	paint(map, rect(8, 44, 88, 94), 'field')
	paint(map, rect(10, 12, 86, 36), 'field')
	for (const z of [52, 62, 72, 82, 20, 28]) paint(map, rect(8, z, 88, z + 1), 'track')
	paint(map, rect(46, 12, 49, 98), 'track')
	// the great dyke across, its top dry stone
	paint(map, rect(22, DYKE - 1, WINDOW.width, DYKE + 1), 'dykeStone')
	water(map, rect(22, DYKE - 1, WINDOW.width, DYKE + 1), 0)
	// (from the Caul's east bank: the river goes out under its sluice)
	for (let x = 22; x < WINDOW.width - 2; x += 1) place(map, UNIT.dyke, PLAYER, { x: x + 0.5, z: DYKE + 0.5 })
	// the quay out into the sea, cobbled
	paint(map, rect(36, SHORE - 6, 42, SHORE + 3), 'cobble')
	water(map, rect(36, SHORE - 6, 42, SHORE + 3), 0)
	paint(
		map,
		band(
			[
				{ x: 39, z: SHORE + 3 },
				{ x: 46, z: 12 }
			],
			3
		),
		'track'
	)

	// ---- the settlement on the hummock
	place(map, UNIT.hearth, PLAYER, HEARTH_AT, { name: 'hearth' })
	place(map, UNIT.hall, PLAYER, { x: 56, z: 104 }, { name: 'hall' })
	place(map, UNIT.watchPost, PLAYER, { x: 61.5, z: 108.5 }, { name: 'bellTower' })
	place(map, UNIT.granary, PLAYER, { x: 38, z: 100 }, { name: 'granary' })
	for (const [x, z] of [
		[30, 106],
		[34, 96],
		[42, 108],
		[64, 98],
		[70, 104],
		[68, 92],
		[28, 98],
		[76, 96]
	])
		place(map, UNIT.house, PLAYER, { x, z })
	place(map, UNIT.quay, PLAYER, { x: 39, z: SHORE - 1 }, { name: 'quay' })
	for (const [x, z] of [
		[33, 3],
		[45, 2],
		[50, 4]
	])
		place(map, UNIT.rowboat, MAP_NEUTRAL, { x, z }, { facing: 0.4 })

	// ---- the people: between the houses (walking: `systems/critters.ts`), in the fields, cattle on the meadow
	for (const [x, z] of [
		[40, 96],
		[50, 98],
		[60, 96],
		[46, 90],
		[36, 92],
		[66, 100]
	])
		place(map, UNIT.civilian, MAP_NEUTRAL, { x, z })
	for (let i = 0; i < 10; i++) place(map, UNIT.kinsman, PLAYER, { x: 14 + (i % 5) * 15, z: 48 + Math.floor(i / 5) * 20 })
	for (let i = 0; i < 8; i++) place(map, UNIT.cow, MAP_NEUTRAL, { x: 90 + (i % 2) * 2, z: 60 + i * 3 })

	// ---- the places the cinematic looks from
	point(map, 'hearthView', HEARTH_AT)
	point(map, 'quayView', { x: 39, z: SHORE })
	camera(map, 'start', { x: HUMMOCK.x, z: HUMMOCK.z - 6, distance: 30, yaw: 0.3, pitch: 0.8 })

	dressAll(map)
	life(map, { gulls: 10, crows: 6, hares: 2 })
	frame(map, WINDOW)
}
const HEARTH_AT = { x: 48, z: 104 }
export default menuReach
