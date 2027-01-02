/** The Tithefield's ground plan as a picture, to look at while it is laid out: `npx tsx --conditions=@v12-engine/source scripts/plan.ts <file.png>` */
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { MARGIN, SIZE, tithefield } from '../src/centuries/maps/tithefield'
import { GRASS } from '../src/centuries/tiles'

const map = tithefield()
const K = 7
const at = (x: number, z: number) => `${((x - MARGIN) * K).toFixed(1)} ${((MARGIN + SIZE - z) * K).toFixed(1)}`
const COLORS: Record<string, string> = {
	road: '#c8a878',
	ashroad: '#a8a0aa',
	meadow: '#86a050',
	dust: '#84808c',
	glade: '#98a468',
	blight: '#78707e',
	bed: '#5a9ac0',
	yard: '#c4b890',
	coldyard: '#a09cb4'
}
const out: string[] = []
for (let z = 0; z < SIZE; z++)
	for (let x = 0; x < SIZE; x++) {
		const cell = (z + MARGIN) * map.width + x + MARGIN
		const tile = map.tileset[map.tiles[cell] - 1].slice(3)
		const color = map.pathing![cell] ? '#263626' : map.cells![GRASS][cell] ? '#2f8a2f' : (COLORS[tile] ?? '#f0f')
		out.push(`<rect x="${x * K}" y="${(SIZE - 1 - z) * K}" width="${K + 0.4}" height="${K + 0.4}" fill="${color}"/>`)
	}
const dot = (x: number, z: number, r: number, color: string, text = '') => {
	const [px, py] = at(x, z).split(' ')
	out.push(
		`<circle cx="${px}" cy="${py}" r="${r * K}" fill="${color}" stroke="#000"/><text x="${px}" y="${+py - r * K - 2}" font-size="11" text-anchor="middle" fill="#fff" stroke="#000" stroke-width="2.5" paint-order="stroke">${text}</text>`
	)
}
for (const { points } of map.paths)
	out.push(`<path d="M ${points.map(({ x, z }) => at(x, z)).join(' L ')}" fill="none" stroke="#fff" stroke-opacity=".35"/>`)
for (const { type, owner, x, z } of map.objects)
	dot(x, z, type === 'rc.core' ? 2 : type === 'rc.gatehouse' ? 1.5 : 1, owner === 11 ? '#38f' : owner === 12 ? '#f43' : '#fff', type.slice(3))
for (const { name, x, z } of map.camps) dot(x, z, 1, '#fb0', name!.split('.')[1])
for (const { name, x, z } of map.points) if (/trader|pit/.test(name!)) dot(x, z, 1.2, '#f0f', name)
const svg = process.argv[2].replace(/png$/, 'svg')
writeFileSync(svg, `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE * K}" height="${SIZE * K}" font-family="sans-serif">${out.join('')}</svg>`)
execFileSync(
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	['--headless', `--screenshot=${process.argv[2]}`, `--window-size=${SIZE * K},${SIZE * K}`, `file://${svg}`],
	{ stdio: 'ignore' }
)
