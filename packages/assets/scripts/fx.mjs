/**
 * Makes the `fx` group (effects plan B2) from Kenney's Particle Pack (CC0, https://kenney.nl/assets/particle-pack),
 * unpacked: the pictures particles and marks on the ground are drawn with, made small (128 pixels a picture), and the
 * smoke and the flames put together as flipbooks (`ParticleDef.flipbook`). Needs ImageMagick (`magick`).
 *
 *     node scripts/fx.mjs ~/Downloads/kenney_particle-pack
 *
 * Then `npm run index -w @v12-engine/assets` writes the group's credits and the package's index.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const from = process.argv[2]
if (!from) throw new Error('say where the unpacked pack is: node scripts/fx.mjs <folder>')
const pngs = join(from, 'PNG (Transparent)')
const out = join(import.meta.dirname, '../groups/fx/textures/fx')
mkdirSync(out, { recursive: true })

const CELL = 128
/** Each picture as it is, made small, by what the group calls it */
const SINGLES = {
	fire: 'fire_01',
	ember: 'star_05',
	spark: 'trace_06',
	bolt: 'spark_05',
	flare: 'star_06',
	glow: 'circle_05',
	dirt: 'dirt_02',
	ring: 'circle_02',
	scorch: 'scorch_03',
	glyph: 'magic_01',
	rune: 'magic_02',
	swirl: 'twirl_01',
	slash: 'slash_01',
	halo: 'light_03'
}
/** Flipbooks: frames side by side, `columns` across, as `ParticleDef.flipbook` reads them */
const BOOKS = {
	smoke: { columns: 4, frames: ['smoke_01', 'smoke_02', 'smoke_03', 'smoke_04', 'smoke_05', 'smoke_06', 'smoke_07', 'smoke_08'] },
	flame: { columns: 3, frames: ['muzzle_01', 'muzzle_02', 'muzzle_03', 'muzzle_04', 'muzzle_05', 'flame_06'] }
}

const magick = (...args) => execFileSync('magick', args, { stdio: 'inherit' })
const small = ['-resize', `${CELL}x${CELL}`, '-depth', '8', '-strip', '-define', 'png:compression-level=9']

for (const [name, file] of Object.entries(SINGLES)) magick(join(pngs, `${file}.png`), ...small, join(out, `${name}.png`))
for (const [name, book] of Object.entries(BOOKS)) {
	const rows = Math.ceil(book.frames.length / book.columns)
	magick(
		'montage',
		...book.frames.map((frame) => join(pngs, `${frame}.png`)),
		'-background',
		'none',
		'-geometry',
		`${CELL}x${CELL}+0+0`,
		'-tile',
		`${book.columns}x${rows}`,
		'-depth',
		'8',
		'-strip',
		'-define',
		'png:compression-level=9',
		join(out, `${name}.png`)
	)
}
