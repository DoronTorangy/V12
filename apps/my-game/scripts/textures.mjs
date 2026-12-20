#!/usr/bin/env node
/**
 * The ground's painted pictures (`look/ground.ts`): ambientCG's materials (CC0, https://ambientcg.com), each its colour
 * made 512 square and its displacement 256 square beside it (`<id>_h.jpg`, light high), which the ground blends its
 * edges by and lights its relief from (`TileLook.height`, `GameView.ground.relief`), into `public/textures/ground/`.
 *
 *     node scripts/textures.mjs <a folder of ambientCG's 1K-JPG zips, unpacked a folder each>
 */
import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const project = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(project, 'public/textures/ground')

/** Each picture of the ground, by the tile's id, of ambientCG's material */
export const GROUNDS = {
	grass: 'Grass004',
	patchyGrass: 'Ground037',
	forestFloor: 'Ground023',
	mossHeath: 'Ground068',
	leafLitter: 'ScatteredLeaves008',
	dirtRoad: 'Ground078',
	oldCobbles: 'Rock064',
	mossRock: 'Rock051',
	snowDeep: 'Snow006',
	snowTrodden: 'Snow014',
	greyRock: 'Rock030',
	darkRock: 'Rock035',
	paleScree: 'Gravel023'
}

const from = process.argv[2]
if (!from) {
	console.error('usage: node scripts/textures.mjs <the folder of the unpacked materials>')
	process.exit(1)
}
mkdirSync(out, { recursive: true })
for (const [tile, material] of Object.entries(GROUNDS)) {
	const folder = join(from, material)
	if (!existsSync(folder)) throw new Error(`${material} is not in ${from}`)
	const files = readdirSync(folder)
	const color = files.find((file) => file.endsWith('_Color.jpg'))
	const height = files.find((file) => file.endsWith('_Displacement.jpg'))
	await sharp(join(folder, color))
		.resize(512, 512)
		.jpeg({ quality: 84, mozjpeg: true })
		.toFile(join(out, `${tile}.jpg`))
	if (height)
		await sharp(join(folder, height))
			.resize(256, 256)
			.grayscale()
			.jpeg({ quality: 88 })
			.toFile(join(out, `${tile}_h.jpg`))
	console.log(`${tile}: ${material}`)
}
