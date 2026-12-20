#!/usr/bin/env node
/**
 * Draws the Lowmarch's sheet and every map's window on it (`design/lowmarch.md`, `book-two.md` §4) as a picture beside
 * the atlas, `design/lowmarch.svg`: the sea at Year 0's low water and the coast of each year after, the river, the
 * roads, the dykes, the meadow, the hills, the moors, the Tor, and a rectangle for each window with its map's name.
 * `node scripts/sheet.mjs`
 */
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SHEET, shoreRow } from './maps/lowmarch.ts'

const project = join(dirname(fileURLToPath(import.meta.url)), '..')

/** The part of the sheet drawn, in cells, and how many pixels a cell is */
const VIEW = { x0: 600, z0: 340, x1: 1200, z1: 980 }
const SCALE = 1.4
const W = (VIEW.x1 - VIEW.x0) * SCALE
const H = (VIEW.z1 - VIEW.z0) * SCALE
/** A sheet cell on the picture: z grows up the sheet and down the picture */
const px = (at) => [((at.x - VIEW.x0) * SCALE).toFixed(1), ((VIEW.z1 - at.z) * SCALE).toFixed(1)]
const pts = (points) => points.map((at) => px(at).join(',')).join(' ')

/** How each feature is drawn: fill, stroke */
const STYLE = {
	saltMeadow: { fill: '#b9c7a4', stroke: 'none' },
	fields: { fill: '#8f9a52', stroke: 'none' },
	harrowHills: { fill: '#7c8a5c', stroke: 'none' },
	moors: { fill: '#6d6250', stroke: 'none' },
	hummock: { fill: '#5f7044', stroke: '#e8d9a8' },
	springKraal: { fill: 'none', stroke: '#9b4a33' },
	summerKraal: { fill: 'none', stroke: '#9b4a33' },
	tor: { fill: '#2b2522', stroke: '#e0a040' },
	spireShoal: { fill: '#55606a', stroke: '#c9d2d8' },
	caul: { fill: 'none', stroke: '#2f4a5a' },
	stream: { fill: 'none', stroke: '#3d5d70' },
	headlandRoad: { fill: 'none', stroke: '#d8cfb8' },
	firstDyke: { fill: 'none', stroke: '#9aa0a8' },
	greatDyke: { fill: 'none', stroke: '#dfe3e6' },
	compactLine: { fill: 'none', stroke: '#ffffff' }
}
/** The order they are drawn in: grounds first, lines over them, points last */
const ORDER = { area: 0, circle: 1, line: 2, point: 3 }

const parts = []
// the land, then the sea below Year 0's line
parts.push(`<rect width="${W}" height="${H}" fill="#a7b48c"/>`)
const sea0 = shoreRow(0)
parts.push(`<rect x="0" y="${px({ x: 0, z: sea0 })[1]}" width="${W}" height="${H}" fill="#2c3e4c"/>`)
for (const feature of [...SHEET.features].sort((a, b) => ORDER[a.kind] - ORDER[b.kind])) {
	const style = STYLE[feature.name] ?? { fill: '#c0b090', stroke: '#40382c' }
	const dash = feature.name === 'compactLine' ? ' stroke-dasharray="4 3"' : ''
	if (feature.kind === 'area') parts.push(`<polygon points="${pts(feature.points)}" fill="${style.fill}" stroke="${style.stroke}"/>`)
	else if (feature.kind === 'circle') {
		const [cx, cy] = px(feature.points[0])
		parts.push(`<circle cx="${cx}" cy="${cy}" r="${feature.width * SCALE}" fill="${style.fill}" stroke="${style.stroke}" stroke-width="2"/>`)
	} else if (feature.kind === 'line')
		parts.push(
			`<polyline points="${pts(feature.points)}" fill="none" stroke="${style.stroke}" stroke-width="${Math.max(1.5, feature.width * SCALE)}" stroke-linejoin="round"${dash}/>`
		)
	else {
		const [cx, cy] = px(feature.points[0])
		parts.push(`<circle cx="${cx}" cy="${cy}" r="4" fill="#40382c"/>`)
	}
	const [lx, ly] = px(feature.points[0])
	parts.push(`<text x="${lx}" y="${ly}" dx="6" dy="-6" font-size="11" fill="#1c1a16" font-family="Georgia, serif">${feature.name}</text>`)
}
// the coast of each year the windows are in, as a dashed line
for (const year of [...new Set(SHEET.windows.map((each) => each.year))].sort((a, b) => a - b)) {
	const y = px({ x: 0, z: shoreRow(year) })[1]
	parts.push(`<line x1="0" x2="${W}" y1="${y}" y2="${y}" stroke="#e8f0f4" stroke-opacity="0.5" stroke-dasharray="2 4"/>`)
	parts.push(`<text x="4" y="${y}" dy="-2" font-size="9" fill="#e8f0f4" font-family="Georgia, serif">Year ${year}</text>`)
}
// the windows
for (const each of SHEET.windows) {
	const [x, y] = px({ x: each.x, z: each.z + each.depth })
	const book = each.map.startsWith('b2') ? '#c0392b' : '#1f5f8b'
	parts.push(
		`<rect x="${x}" y="${y}" width="${each.width * SCALE}" height="${each.depth * SCALE}" fill="none" stroke="${book}" stroke-width="1.5"${each.mirrored ? ' stroke-dasharray="6 3"' : ''}/>`
	)
	parts.push(`<text x="${x}" y="${y}" dx="3" dy="12" font-size="10" fill="${book}" font-family="Georgia, serif">${each.map} (Y${each.year})</text>`)
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
${parts.join('\n')}
</svg>
`
writeFileSync(join(project, 'design/lowmarch.svg'), svg)
console.log(`design/lowmarch.svg: ${SHEET.features.length} features, ${SHEET.windows.length} windows`)
