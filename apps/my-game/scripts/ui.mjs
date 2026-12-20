#!/usr/bin/env node
/**
 * The interface's frames, drawn (`book-two.md` D18, §7b): the shapes of a classic RTS console — bevelled stone, a brass
 * rim that catches the light, riveted corners, oiled leather, parchment with a worn edge — as our own SVG in the
 * Lowmarch's palette (`assets.md` §2: Aldaren grey-blue, brass, parchment, the Hearth's gold), nothing taken from any
 * game's art. Each is a picture for a CSS `border-image` (nine slices: its corners kept, its edges and middle
 * stretched), so a frame fits any size. Writes `public/images/ui/<name>.svg`; `src/look/ui/warden.css` names them.
 * `node scripts/ui.mjs`
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const project = join(dirname(fileURLToPath(import.meta.url)), '..')
const folder = join(project, 'public/images/ui')

/** The palette of the frames */
const P = {
	brassLight: '#f3dc9a',
	brass: '#c9a14e',
	brassDark: '#7a5a22',
	brassDeep: '#3d2c10',
	stoneLight: '#5d646d',
	stone: '#3b4149',
	stoneDark: '#22262b',
	stoneDeep: '#121417',
	leather: '#2e2620',
	leatherDark: '#1b1612',
	parchment: '#ecdcb6',
	parchmentDark: '#c9ad78',
	parchmentEdge: '#8a6a3c',
	ink: '#2e2213',
	hearth: '#ffc46a',
	blue: '#5c7394'
}

/** An SVG of a size, its defs and its body */
const svg = (w, h, defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>${defs}</defs>
${body}
</svg>
`

/** A brass rim's gradient, light from the top left */
const brassGradient = (id) =>
	`<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.brassLight}"/><stop offset=".35" stop-color="${P.brass}"/><stop offset=".7" stop-color="${P.brassDark}"/><stop offset="1" stop-color="${P.brassDeep}"/></linearGradient>`
/** A stone face's gradient, lit from above */
const stoneGradient = (id, top = P.stone, bottom = P.stoneDark) =>
	`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`
/** A rivet: a brass dome with a glint */
const rivet = (x, y, r = 2.4) =>
	`<circle cx="${x}" cy="${y}" r="${r}" fill="${P.brassDark}"/><circle cx="${x - r * 0.25}" cy="${y - r * 0.25}" r="${r * 0.65}" fill="${P.brass}"/><circle cx="${x - r * 0.4}" cy="${y - r * 0.4}" r="${r * 0.25}" fill="${P.brassLight}"/>`

const FRAMES = {
	// a button: a dark stone face in a brass rim, a rivet at each corner (slice 16)
	button: svg(
		64,
		64,
		brassGradient('rim') + stoneGradient('face', '#41474f', '#1f2328'),
		`<rect x="1" y="1" width="62" height="62" rx="3" fill="${P.stoneDeep}"/>
<rect x="3" y="3" width="58" height="58" rx="2" fill="url(#rim)"/>
<rect x="7" y="7" width="50" height="50" fill="${P.brassDeep}"/>
<rect x="8" y="8" width="48" height="48" fill="url(#face)"/>
<rect x="8" y="8" width="48" height="2" fill="#ffffff" opacity=".08"/>
${rivet(6.5, 6.5, 2)}${rivet(57.5, 6.5, 2)}${rivet(6.5, 57.5, 2)}${rivet(57.5, 57.5, 2)}`
	),
	// the same pressed: the face sunk, the light from below
	buttonPressed: svg(
		64,
		64,
		brassGradient('rim') + stoneGradient('face', '#1b1e22', '#30353c'),
		`<rect x="1" y="1" width="62" height="62" rx="3" fill="${P.stoneDeep}"/>
<rect x="3" y="3" width="58" height="58" rx="2" fill="url(#rim)" opacity=".85"/>
<rect x="7" y="7" width="50" height="50" fill="${P.brassDeep}"/>
<rect x="8" y="8" width="48" height="48" fill="url(#face)"/>
<rect x="8" y="8" width="48" height="3" fill="#000" opacity=".35"/>`
	),
	// a framed button: the brass button set in a block of carved stone with its own bevel (slice 22)
	buttonFramed: svg(
		80,
		80,
		brassGradient('rim') + stoneGradient('face', '#41474f', '#1f2328') + stoneGradient('block', P.stoneLight, P.stoneDark),
		`<rect x="0" y="0" width="80" height="80" rx="4" fill="${P.stoneDeep}"/>
<rect x="2" y="2" width="76" height="76" rx="3" fill="url(#block)"/>
<path d="M2 2 H78 L72 8 H8 Z" fill="#fff" opacity=".1"/><path d="M2 78 H78 L72 72 H8 Z" fill="#000" opacity=".3"/>
<rect x="9" y="9" width="62" height="62" rx="2" fill="url(#rim)"/>
<rect x="13" y="13" width="54" height="54" fill="${P.brassDeep}"/>
<rect x="14" y="14" width="52" height="52" fill="url(#face)"/>
${rivet(5.5, 5.5)}${rivet(74.5, 5.5)}${rivet(5.5, 74.5)}${rivet(74.5, 74.5)}`
	),
	// a panel: oiled leather in a stone border with a brass inner line, brass plates on the corners (slice 32)
	panel: svg(
		96,
		96,
		brassGradient('rim') +
			stoneGradient('border', P.stone, P.stoneDeep) +
			`<radialGradient id="leather" cx=".45" cy=".35" r=".9"><stop offset="0" stop-color="#3a3029"/><stop offset=".6" stop-color="${P.leather}"/><stop offset="1" stop-color="${P.leatherDark}"/></radialGradient>`,
		`<rect x="0" y="0" width="96" height="96" rx="3" fill="#0a0b0c"/>
<rect x="1.5" y="1.5" width="93" height="93" rx="2" fill="url(#border)"/>
<rect x="9" y="9" width="78" height="78" fill="url(#rim)"/>
<rect x="11" y="11" width="74" height="74" fill="#0c0a08"/>
<rect x="12" y="12" width="72" height="72" fill="url(#leather)"/>
${[
	[0, 0],
	[72, 0],
	[0, 72],
	[72, 72]
]
	.map(
		([x, y]) =>
			`<path d="M${x + 2} ${y + 2} h20 v8 h-12 v12 h-8 z" transform="${x ? `translate(${2 * x + 24} 0) scale(-1 1)` : ''}${y ? ` translate(0 ${2 * y + 24}) scale(1 -1)` : ''}" fill="url(#rim)" stroke="${P.brassDeep}" stroke-width=".8"/>`
	)
	.join('')}
${rivet(7, 7)}${rivet(89, 7)}${rivet(7, 89)}${rivet(89, 89)}`
	),
	// a lighter panel: dark stone, for the HUD's bands and cards (slice 24)
	stone: svg(
		72,
		72,
		brassGradient('rim') + stoneGradient('face', '#2d3238', '#191c20'),
		`<rect x="0" y="0" width="72" height="72" fill="#08090a"/>
<rect x="1.5" y="1.5" width="69" height="69" fill="url(#rim)"/>
<rect x="4" y="4" width="64" height="64" fill="#0d0e10"/>
<rect x="5" y="5" width="62" height="62" fill="url(#face)"/>
<path d="M5 5 H67 V7 H7 V67 H5 Z" fill="#fff" opacity=".06"/>
${rivet(9, 9, 1.8)}${rivet(63, 9, 1.8)}${rivet(9, 63, 1.8)}${rivet(63, 63, 1.8)}`
	),
	// parchment: a sheet with a worn, darkened edge (slice 40)
	parchment: svg(
		128,
		128,
		`<radialGradient id="sheet" cx=".45" cy=".4" r=".85"><stop offset="0" stop-color="#f4e7c6"/><stop offset=".65" stop-color="${P.parchment}"/><stop offset="1" stop-color="${P.parchmentDark}"/></radialGradient>
<filter id="worn"><feTurbulence type="fractalNoise" baseFrequency=".08" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter>`,
		`<rect x="5" y="5" width="118" height="118" rx="4" fill="${P.parchmentEdge}" filter="url(#worn)" opacity=".7"/>
<rect x="7" y="7" width="114" height="114" rx="3" fill="url(#sheet)" filter="url(#worn)"/>
<rect x="14" y="14" width="100" height="100" fill="none" stroke="${P.parchmentEdge}" stroke-width=".6" opacity=".35"/>`
	),
	// a field to type in: sunk into the stone, a thin brass line round it (slice 12)
	input: svg(
		48,
		48,
		stoneGradient('well', '#0e1012', '#1f2327'),
		`<rect x="0" y="0" width="48" height="48" rx="2" fill="${P.brassDark}"/>
<rect x="1" y="1" width="46" height="46" rx="1.5" fill="${P.brassDeep}"/>
<rect x="2.5" y="2.5" width="43" height="43" fill="url(#well)"/>
<rect x="2.5" y="2.5" width="43" height="3" fill="#000" opacity=".4"/>`
	),
	// a tab: a stone plate with a brass top edge, open at the bottom (slice 14)
	tab: svg(
		64,
		40,
		brassGradient('rim') + stoneGradient('face', '#2a2f35', '#1a1d21'),
		`<path d="M1 39 V7 L7 1 H57 L63 7 V39 Z" fill="#08090a"/>
<path d="M3 39 V8 L8 3 H56 L61 8 V39 Z" fill="url(#rim)"/>
<path d="M5 39 V9 L9 5 H55 L59 9 V39 Z" fill="url(#face)"/>`
	),
	tabActive: svg(
		64,
		40,
		brassGradient('rim') + stoneGradient('face', '#4a443a', '#2a2620'),
		`<path d="M1 40 V7 L7 1 H57 L63 7 V40 Z" fill="#08090a"/>
<path d="M3 40 V8 L8 3 H56 L61 8 V40 Z" fill="url(#rim)"/>
<path d="M5 40 V9 L9 5 H55 L59 9 V40 Z" fill="url(#face)"/>
<rect x="9" y="5" width="46" height="2" fill="${P.hearth}" opacity=".6"/>`
	),
	// a bar's trough: brass rim, a dark channel the fill runs in (slice 10)
	progress: svg(
		64,
		24,
		brassGradient('rim'),
		`<rect x="0" y="0" width="64" height="24" rx="3" fill="#08090a"/>
<rect x="1.5" y="1.5" width="61" height="21" rx="2.5" fill="url(#rim)"/>
<rect x="4" y="4" width="56" height="16" rx="1" fill="#0b0c0e"/>`
	),
	// a check box and its mark; a radio's ring and its stone
	checkbox: svg(
		32,
		32,
		brassGradient('rim') + stoneGradient('face', '#15181b', '#2a2f35'),
		`<rect x="1" y="1" width="30" height="30" rx="2" fill="url(#rim)"/><rect x="4" y="4" width="24" height="24" fill="url(#face)"/>`
	),
	checkboxChecked: svg(
		32,
		32,
		brassGradient('rim') + stoneGradient('face', '#15181b', '#2a2f35'),
		`<rect x="1" y="1" width="30" height="30" rx="2" fill="url(#rim)"/><rect x="4" y="4" width="24" height="24" fill="url(#face)"/>
<path d="M8 16 L14 22 L25 9" fill="none" stroke="${P.hearth}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`
	),
	radio: svg(
		32,
		32,
		brassGradient('rim') + stoneGradient('face', '#15181b', '#2a2f35'),
		`<circle cx="16" cy="16" r="15" fill="url(#rim)"/><circle cx="16" cy="16" r="11.5" fill="url(#face)"/>`
	),
	radioChecked: svg(
		32,
		32,
		brassGradient('rim') +
			stoneGradient('face', '#15181b', '#2a2f35') +
			`<radialGradient id="gem" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff2c8"/><stop offset=".5" stop-color="${P.hearth}"/><stop offset="1" stop-color="#9a5a12"/></radialGradient>`,
		`<circle cx="16" cy="16" r="15" fill="url(#rim)"/><circle cx="16" cy="16" r="11.5" fill="url(#face)"/><circle cx="16" cy="16" r="6.5" fill="url(#gem)"/>`
	),
	// a wax seal pressed with the Hearth's flame (the briefing's objectives; open for an optional one)
	seal: svg(
		40,
		40,
		`<radialGradient id="wax" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#d0a24c"/><stop offset=".6" stop-color="#9c6f22"/><stop offset="1" stop-color="#5a3d0e"/></radialGradient>`,
		`<path d="M20 2 C26 2 27 6 31 7 C36 9 38 13 37 18 C38 23 36 28 32 31 C29 35 25 38 20 38 C15 38 11 35 8 31 C4 28 2 24 3 19 C2 14 4 9 9 7 C13 4 15 2 20 2 Z" fill="url(#wax)"/>
<circle cx="20" cy="20" r="12" fill="none" stroke="#5a3d0e" stroke-width="1.4" opacity=".7"/>
<path d="M20 11 C23 15 26 18 24 23 C23 26 21 27 20 27 C18 27 16 26 16 23 C15 20 18 18 18 15 C19 17 20 18 21 18 C21 16 21 13 20 11 Z" fill="#5a3d0e" opacity=".75"/>`
	),
	sealOpen: svg(
		40,
		40,
		'',
		`<circle cx="20" cy="20" r="15" fill="none" stroke="${P.brassDark}" stroke-width="2" stroke-dasharray="4 3"/>
<path d="M20 11 C23 15 26 18 24 23 C23 26 21 27 20 27 C18 27 16 26 16 23 C15 20 18 18 18 15 C19 17 20 18 21 18 C21 16 21 13 20 11 Z" fill="${P.brassDark}" opacity=".6"/>`
	),
	// the pointer: a mailed hand's forefinger, brass-edged iron, its point at the top left
	cursor: svg(
		32,
		32,
		brassGradient('rim') + stoneGradient('iron', '#9aa3ad', '#4a525b'),
		`<path d="M2 2 L4 22 L9 17 L13 27 L18 25 L14 15 L21 15 Z" fill="#0b0c0e"/>
<path d="M3.5 4 L5.2 19.5 L9.6 15 L13.6 24.6 L16 23.6 L12 14 L18.2 14 Z" fill="url(#iron)" stroke="url(#rim)" stroke-width="1.2" stroke-linejoin="round"/>`
	),
	cursorPress: svg(
		32,
		32,
		brassGradient('rim') + stoneGradient('iron', '#c9ad78', '#6a5226'),
		`<path d="M2 2 L4 22 L9 17 L13 27 L18 25 L14 15 L21 15 Z" fill="#0b0c0e"/>
<path d="M3.5 4 L5.2 19.5 L9.6 15 L13.6 24.6 L16 23.6 L12 14 L18.2 14 Z" fill="url(#iron)" stroke="url(#rim)" stroke-width="1.2" stroke-linejoin="round"/>`
	)
}

mkdirSync(folder, { recursive: true })
for (const [name, text] of Object.entries(FRAMES)) writeFileSync(join(folder, `${name}.svg`), text)
console.log(`${Object.keys(FRAMES).length} frames written to public/images/ui`)
