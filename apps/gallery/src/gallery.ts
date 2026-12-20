/**
 * The gallery: every model of the shared art (`@v12-engine/assets`) put down on one map, a block of each group (Fantasy
 * RTS, Forest, Village…), as big as each was made, in rows. Each block is a region named after its group, which the
 * map editor draws and lists; each model is a doodad named by its path, as the editor's Inspector shows it, but for
 * those that stand and walk (the characters): each is a unit type of the gallery's own, the player's, to select and walk about.
 *
 * Laid out from the package's manifest, so a model added to it is in the gallery the next time the page opens.
 */
import manifest from '@v12-engine/assets/manifest.json'
import { createMap, type GameMap, presetTiles } from '@v12-engine/engine'

/** What the manifest says of a group: its name, and its files with each model's size, in its own units */
interface Group {
	name: string
	files: Record<string, { kind: string; size?: number[]; animations?: string[] }>
}

/** How wide a row of a block is, and the room left around each model, between rows and between blocks, in cells */
const ROW = 120
const ROOM = 1.5
const BETWEEN = 8
const EDGE = 10

/** A model of the gallery, where it goes: its path in `models/` and its footprint */
interface Exhibit {
	model: string
	width: number
	depth: number
	/** Its clips, for a model that has them: then it is a unit, not scenery */
	clips?: string[]
	height?: number
}

/** What a character's clips are called, of those a unit plays: the first of each list that it has */
const CLIPS = {
	idle: ['Idle_A', 'Idle_Loop'],
	walk: ['Running_A', 'Jog_Fwd_Loop', 'Walk_Loop'],
	attack: ['Melee_1H_Attack_Chop', 'Melee_1H_Slash', 'Sword_Attack', 'Punch_Cross'],
	cast: ['Ranged_Magic_Shoot', 'Spell_Simple_Shoot'],
	work: ['Chop', 'Fixing_Kneeling'],
	death: ['Death_A', 'Death01']
} as const

/** Whether a model is a character: it has clips to stand and to walk by (a chest's lid that opens does not make one) */
const walks = (exhibit: Exhibit): boolean =>
	CLIPS.idle.some((name) => exhibit.clips?.includes(name)) && CLIPS.walk.some((name) => exhibit.clips?.includes(name))

/** A unit type of the gallery for each model with clips: its id (the file's name), what it is called, its model's path, how tall, and which of its clips it plays */
export function galleryCharacters(): {
	id: string
	name: string
	model: string
	height: number
	clips: Partial<Record<keyof typeof CLIPS, string>>
}[] {
	return galleryGroups().flatMap((group) =>
		group.models.filter(walks).map((exhibit) => {
			const id = exhibit.model.slice(exhibit.model.lastIndexOf('/') + 1, -'.glb'.length)
			const clips = Object.fromEntries(
				Object.entries(CLIPS).flatMap(([kind, names]) => {
					const found = names.find((name) => exhibit.clips!.includes(name))
					return found ? [[kind, found]] : []
				})
			)
			const words = id.replace(/_/g, ' ')
			return { id, name: words.charAt(0).toUpperCase() + words.slice(1), model: exhibit.model, height: exhibit.height ?? 2, clips }
		})
	)
}

/** The groups of models, the largest things first: buildings before what lies about */
export function galleryGroups(): { id: string; name: string; models: Exhibit[] }[] {
	const groups = (manifest as unknown as { groups: Record<string, Group> }).groups
	return Object.entries(groups)
		.map(([id, group]) => ({
			id,
			name: group.name,
			models: Object.entries(group.files)
				.filter(([path, file]) => file.kind === 'model' && path.startsWith('models/'))
				.map(([path, file]) => ({
					model: path.slice('models/'.length),
					width: Math.max(file.size?.[0] ?? 1, 0.4),
					depth: Math.max(file.size?.[2] ?? 1, 0.4),
					height: file.size?.[1],
					...(file.animations?.length && { clips: file.animations })
				}))
		}))
		.filter((group) => group.models.length)
		.sort((a, b) => Math.max(...b.models.map((m) => m.width)) - Math.max(...a.models.map((m) => m.width)) || a.id.localeCompare(b.id))
}

/** The map: each group a block of rows, one under the other, with a player at the top to walk it */
export function galleryMap(): GameMap {
	const placed: { model: string; x: number; z: number; group: number; unit: boolean }[] = []
	const blocks: { name: string; z: number; depth: number }[] = []
	let z = EDGE
	for (const [index, group] of galleryGroups().entries()) {
		const top = z
		let x = 0
		let row = 0
		for (const exhibit of group.models) {
			const width = exhibit.width + ROOM
			if (x > 0 && x + width > ROW) {
				z += row
				x = 0
				row = 0
			}
			placed.push({ model: exhibit.model, x: EDGE + x + width / 2, z: z + (exhibit.depth + ROOM) / 2, group: index, unit: walks(exhibit) })
			x += width
			row = Math.max(row, exhibit.depth + ROOM)
		}
		z += row
		blocks.push({ name: group.name, z: top, depth: z - top })
		z += BETWEEN
	}
	const size = Math.ceil(Math.max(ROW + 2 * EDGE, z + EDGE) / 8) * 8
	const map = createMap({ name: 'Gallery', width: size, depth: size, players: 1, game: 'gallery', tileset: presetTiles.map((tile) => tile.id) })
	map.description = 'Every model of @v12-engine/assets, a block of each group'
	map.explored = true
	map.players[0].start = { x: EDGE + ROW / 2, z: EDGE / 2 }
	const owner = map.players[0].id
	const typeOf = (model: string) => model.slice(model.lastIndexOf('/') + 1, -'.glb'.length)
	map.doodads = placed.flatMap((each, id) =>
		each.unit ? [] : [{ id: id + 1, model: each.model, name: each.model, x: each.x, z: each.z, yaw: 0, scale: [1, 1, 1] as [number, number, number] }]
	)
	map.objects = placed.flatMap((each, id) =>
		each.unit ? [{ id: id + 1, type: typeOf(each.model), owner, x: each.x, z: each.z, facing: Math.PI, scale: 1 }] : []
	)
	map.regions = blocks.map((block, id) => ({
		id: placed.length + id + 1,
		name: block.name,
		shape: { kind: 'rect', x: EDGE + ROW / 2, z: block.z + block.depth / 2, width: ROW + 2, depth: block.depth + 2 }
	}))
	// a path of road along the left, to walk down the blocks by
	const road = map.tileset.indexOf('road') + 1
	for (let row = 0; row < map.depth; row++) for (let x = 2; x < 6; x++) map.tiles[row * map.width + x] = road
	return map
}
