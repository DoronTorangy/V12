#!/usr/bin/env node
/**
 * The speakers' placeholder portraits (`book-one.md` D11, `assets.md` §10): a disc of each speaker's colour with their
 * initial, 256 square, for the dialog box, until painted ones come. Reads the cast (`src/cast.json`); writes
 * `public/images/portraits/<name>.svg`. `node scripts/portraits.mjs`
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const project = join(dirname(fileURLToPath(import.meta.url)), '..')
const cast = JSON.parse(readFileSync(join(project, 'src/cast.json'), 'utf8'))
const folder = join(project, 'public/images/portraits')
mkdirSync(folder, { recursive: true })

/** A colour a little darker, for the disc's rim */
const darker = (hex, by = 0.55) =>
	`#${[1, 3, 5]
		.map((i) =>
			Math.round(parseInt(hex.slice(i, i + 2), 16) * by)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`

let written = 0
for (const [id, { name, color, portrait }] of Object.entries(cast)) {
	if (!portrait) continue
	// the first letter of the name, past "The" and titles
	const initial = name.replace(/^(The|Prefect|Envoy|Master|Captain)\s+/, '').charAt(0)
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
	<rect width="256" height="256" fill="${darker(color, 0.25)}"/>
	<circle cx="128" cy="128" r="112" fill="${color}" stroke="${darker(color)}" stroke-width="10"/>
	<text x="128" y="128" dy="0.35em" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="128" font-weight="bold" fill="${darker(color, 0.3)}">${initial}</text>
</svg>
`
	writeFileSync(join(folder, `${id.slice('warden.'.length)}.svg`), svg)
	written++
}
console.log(`${written} portraits written to public/images/portraits`)
