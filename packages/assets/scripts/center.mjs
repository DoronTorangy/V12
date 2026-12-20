/**
 * Puts models where a game stands them: the middle of what they cover on the ground at their origin, and their foot on
 * it (the lowest of them at 0). A model made away from its origin (a pack exported from a scene, every tree where it
 * stood in it) is drawn that far from where its unit or doodad stands, picked and culled there. Each file is written
 * again, its root nodes moved; what is already there is left alone.
 *
 *   node packages/assets/scripts/center.mjs <a GLB, or a folder of them> [more…] [--check]
 *
 * `--check` only says which are off, and by how much. Then `npm run index` writes the manifest again.
 */
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { getBounds } from '@gltf-transform/functions'

/** How far off a model may be, in its own units, and still be where it is: a hundredth of a cell */
const SLACK = 0.01

/**
 * Moves a document's scenes so the middle of what each covers on the ground is at the origin, and its lowest at 0.
 * How far it was off (x, y, z): nothing moved for what is already there
 */
export function center(document) {
	let moved = [0, 0, 0]
	for (const scene of document.getRoot().listScenes()) {
		const { min, max } = getBounds(scene)
		if (!Number.isFinite(min[0])) continue
		const off = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2]
		if (off.every((value) => Math.abs(value) < SLACK)) continue
		// the root nodes are in the scene's space: a move of theirs is a move of all of it
		for (const node of scene.listChildren()) {
			const [x, y, z] = node.getTranslation()
			node.setTranslation([x - off[0], y - off[1], z - off[2]])
		}
		moved = off
	}
	return moved
}

/** Every GLB in what is named: files, and folders gone through */
function glbs(paths) {
	return paths.flatMap((path) =>
		statSync(path).isDirectory() ? glbs(readdirSync(path).map((name) => join(path, name))) : path.toLowerCase().endsWith('.glb') ? [path] : []
	)
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const args = process.argv.slice(2)
	const check = args.includes('--check')
	const files = glbs(args.filter((arg) => arg !== '--check'))
	if (!files.length) {
		console.error('usage: node scripts/center.mjs <a GLB, or a folder of them> [more…] [--check]')
		process.exit(1)
	}
	const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
	let off = 0
	for (const file of files) {
		const document = await io.read(file)
		const moved = center(document)
		if (moved.every((value) => value === 0)) continue
		off++
		console.log(`${file}: ${moved.map((value) => value.toFixed(2)).join(', ')} off${check ? '' : ', moved'}`)
		if (!check) await io.write(file, document)
	}
	console.log(`${off} of ${files.length} ${check ? 'off' : 'moved'}`)
}
