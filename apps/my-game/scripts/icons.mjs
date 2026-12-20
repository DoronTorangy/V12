#!/usr/bin/env node
/**
 * The game's icons in the look (`book-two.md` §7b, T54; `assets.md` §10): each unit's, building's and ability's picture
 * as the command card and the selection show it — a dark stone face in a brass rim with a rivet at each corner, a
 * pictogram on it in parchment (a person, a rider, a boat, a hall, a tower, a cow; a cross for healing, a wave for the
 * tide, a shield, a flame…), and a stripe of the people's colour under it — until the editor's Icon tab makes one from a
 * model. And the three resources' glyphs for the top rail. The types are read from the roster files of
 * `src/game/units/` (each `id: UNIT.x` and its `name`), the abilities from the game's code (each `id: '<x>'` of an
 * ability's definition); writes `public/images/icons/<id>.svg` (an ability's `ability-<id>.svg`, a resource's
 * `resource-<id>.svg`) and the lists of them for the view (`src/look/icons.json`).
 * `node scripts/icons.mjs`
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const project = join(dirname(fileURLToPath(import.meta.url)), '..')
const units = join(project, 'src/game/units')
const folder = join(project, 'public/images/icons')
mkdirSync(folder, { recursive: true })

/** Each roster's colour: the palette's of its people (`assets.md` §2) */
const COLOURS = {
	aldaren: '#5c7394',
	heroes: '#e0bd6f',
	varrek: '#a3532f',
	corvane: '#d6d0bd',
	cassandrel: '#59997f',
	creeps: '#6a7a62',
	items: '#c9a14e'
}
const INK = '#ecdcb6'

// ---- the pictograms: each a path or a few shapes drawn in a 64 square, in parchment over the stone

const P = {
	person: `<circle cx="32" cy="19" r="7"/><path d="M20 50 C20 36 24 29 32 29 C40 29 44 36 44 50 Z"/>`,
	hero: `<circle cx="32" cy="17" r="7"/><path d="M19 50 C19 34 24 27 32 27 C40 27 45 34 45 50 Z"/><path d="M22 27 L32 12 L42 27 Z" opacity=".55"/>`,
	woman: `<circle cx="32" cy="18" r="6.5"/><path d="M18 51 L25 30 C27 28 37 28 39 30 L46 51 Z"/>`,
	child: `<circle cx="32" cy="25" r="6"/><path d="M23 50 C23 39 27 34 32 34 C37 34 41 39 41 50 Z"/>`,
	spear: `<circle cx="28" cy="20" r="6.5"/><path d="M17 50 C17 37 21 30 28 30 C35 30 38 37 38 50 Z"/><path d="M44 8 L46 8 L46 54 L44 54 Z"/><path d="M41 14 L45 4 L49 14 Z"/>`,
	bow: `<circle cx="26" cy="20" r="6.5"/><path d="M15 50 C15 37 19 30 26 30 C33 30 36 37 36 50 Z"/><path d="M42 10 Q54 30 42 50" fill="none" stroke="${INK}" stroke-width="3"/><path d="M42 10 L42 50" stroke="${INK}" stroke-width="1"/>`,
	staff: `<circle cx="27" cy="20" r="6.5"/><path d="M16 50 C16 37 20 30 27 30 C34 30 37 37 37 50 Z"/><path d="M43 12 L45 12 L45 54 L43 54 Z"/><circle cx="44" cy="11" r="4.5"/>`,
	shield: `<path d="M32 8 L50 15 C50 34 44 46 32 56 C20 46 14 34 14 15 Z"/>`,
	rider: `<path d="M12 44 C12 34 18 30 28 30 L42 30 C48 30 52 26 54 20 L58 24 C56 30 54 34 50 36 L50 50 L46 50 L46 40 L22 40 L22 50 L18 50 L18 42 Z"/><circle cx="32" cy="14" r="5"/><path d="M27 30 L29 20 L35 20 L37 30 Z"/>`,
	horse: `<path d="M10 42 C10 32 16 28 26 28 L40 28 C46 28 50 24 52 16 L57 20 C56 28 53 33 49 35 L49 52 L45 52 L45 40 L20 40 L20 52 L16 52 L16 40 Z"/>`,
	cow: `<path d="M10 30 C10 26 13 24 16 24 L44 24 C48 24 50 22 52 20 L56 22 C56 27 53 30 50 31 L50 46 L46 46 L46 38 L20 38 L20 46 L16 46 L16 36 C12 35 10 33 10 30 Z"/><path d="M50 18 L46 12 M54 18 L58 12" stroke="${INK}" stroke-width="2.5"/>`,
	boat: `<path d="M8 38 L56 38 L48 50 L16 50 Z"/><path d="M30 8 L32 8 L32 38 L30 38 Z"/><path d="M33 10 L50 34 L33 34 Z" opacity=".75"/>`,
	galley: `<path d="M6 36 L58 36 L50 48 L14 48 Z"/><path d="M14 36 L10 46 M22 36 L18 48 M30 36 L26 48 M38 36 L34 48 M46 36 L42 48" stroke="${INK}" stroke-width="1.6"/><path d="M30 10 L32 10 L32 36 L30 36 Z"/><path d="M18 14 L46 14 L42 30 L22 30 Z" opacity=".7"/>`,
	hall: `<path d="M8 30 L32 12 L56 30 Z"/><path d="M12 30 L52 30 L52 52 L12 52 Z" opacity=".85"/><path d="M28 38 L36 38 L36 52 L28 52 Z" fill="#16191d"/><path d="M44 10 L48 10 L48 22 L44 19 Z"/>`,
	house: `<path d="M12 32 L32 14 L52 32 Z"/><path d="M16 32 L48 32 L48 52 L16 52 Z" opacity=".85"/><path d="M28 40 L36 40 L36 52 L28 52 Z" fill="#16191d"/>`,
	tent: `<path d="M8 52 L32 12 L56 52 Z"/><path d="M28 52 L32 34 L36 52 Z" fill="#16191d"/>`,
	hut: `<path d="M10 34 L32 12 L54 34 Z"/><path d="M14 34 C14 46 18 52 32 52 C46 52 50 46 50 34 Z" opacity=".85"/><path d="M28 40 L36 40 L36 52 L28 52 Z" fill="#16191d"/>`,
	tower: `<path d="M22 20 L42 20 L42 54 L22 54 Z" opacity=".85"/><path d="M18 20 L32 6 L46 20 Z"/><path d="M29 30 L35 30 L35 38 L29 38 Z" fill="#16191d"/>`,
	granary: `<path d="M14 26 C14 18 22 12 32 12 C42 12 50 18 50 26 Z"/><path d="M16 26 L48 26 L46 52 L18 52 Z" opacity=".85"/><path d="M22 32 L42 32 M22 40 L42 40" stroke="#16191d" stroke-width="2"/>`,
	wall: `<path d="M8 24 L56 24 L56 50 L8 50 Z" opacity=".85"/><path d="M8 37 L56 37 M20 24 L20 37 M36 24 L36 37 M48 24 L48 37 M14 37 L14 50 M28 37 L28 50 M42 37 L42 50" stroke="#16191d" stroke-width="2"/>`,
	dyke: `<path d="M4 46 L18 26 L46 26 L60 46 Z"/><path d="M4 50 Q14 46 24 50 T44 50 T64 50" fill="none" stroke="#8fb3c4" stroke-width="3"/>`,
	gate: `<path d="M10 52 L10 22 C10 14 20 10 32 10 C44 10 54 14 54 22 L54 52 Z" opacity=".85"/><path d="M20 52 L20 26 C20 22 25 20 32 20 C39 20 44 22 44 26 L44 52 Z" fill="#16191d"/>`,
	pump: `<circle cx="32" cy="32" r="16" fill="none" stroke="${INK}" stroke-width="4"/><path d="M32 16 L32 48 M16 32 L48 32 M21 21 L43 43 M43 21 L21 43" stroke="${INK}" stroke-width="2.4"/><circle cx="32" cy="32" r="4"/>`,
	quay: `<path d="M8 30 L56 30 L56 38 L8 38 Z"/><path d="M14 38 L14 52 M28 38 L28 52 M42 38 L42 52" stroke="${INK}" stroke-width="4"/><path d="M4 50 Q14 46 24 50 T44 50 T64 50" fill="none" stroke="#8fb3c4" stroke-width="3"/>`,
	hearth: `<path d="M16 40 L48 40 L44 52 L20 52 Z"/><path d="M32 10 C38 18 44 24 40 34 C38 38 35 40 32 40 C28 40 24 38 24 33 C23 27 28 24 29 18 C31 22 32 25 34 26 C35 22 34 15 32 10 Z" fill="#ffc46a"/>`,
	fire: `<path d="M32 6 C40 16 48 24 44 38 C42 46 37 52 32 52 C25 52 19 47 19 38 C18 29 25 24 26 15 C29 20 31 24 34 26 C36 20 35 12 32 6 Z" fill="#ffb04a"/>`,
	stone: `<path d="M20 10 L44 10 L44 54 L20 54 Z" opacity=".85"/><path d="M24 18 L40 18 M24 26 L40 26 M24 34 L40 34" stroke="#16191d" stroke-width="2"/>`,
	field: `<path d="M32 54 L32 18" stroke="${INK}" stroke-width="2.6"/><path d="M32 18 C26 14 26 8 32 6 C38 8 38 14 32 18 Z M32 28 C24 25 23 19 27 16 C31 18 33 22 32 28 Z M32 28 C40 25 41 19 37 16 C33 18 31 22 32 28 Z M32 38 C24 35 23 29 27 26 C31 28 33 32 32 38 Z M32 38 C40 35 41 29 37 26 C33 28 31 32 32 38 Z"/>`,
	reeds: `<path d="M20 54 L22 14 M30 54 L32 8 M40 54 L42 16 M26 54 L24 22 M36 54 L38 20" stroke="${INK}" stroke-width="2.6"/><path d="M21 14 L23 14 L23 24 L21 24 Z M31 8 L33 8 L33 18 L31 18 Z M41 16 L43 16 L43 26 L41 26 Z"/>`,
	rubble: `<path d="M10 52 L18 36 L30 40 L36 28 L50 34 L56 52 Z"/><path d="M22 30 L30 22 L36 28 L28 34 Z" opacity=".7"/>`,
	dog: `<path d="M12 36 C12 32 16 30 20 30 L40 30 L46 22 L52 22 L54 28 L50 32 L50 48 L46 48 L46 40 L22 40 L22 48 L18 48 L18 40 C14 40 12 38 12 36 Z"/>`,
	creature: `<path d="M8 40 C14 28 24 24 34 26 C44 28 50 34 56 30 C54 40 46 46 36 46 C26 46 16 46 8 40 Z"/><circle cx="46" cy="33" r="2" fill="#16191d"/>`,
	cart: `<path d="M10 28 L48 28 L48 40 L10 40 Z"/><circle cx="20" cy="46" r="7" fill="none" stroke="${INK}" stroke-width="3"/><circle cx="40" cy="46" r="7" fill="none" stroke="${INK}" stroke-width="3"/><path d="M48 32 L58 26" stroke="${INK}" stroke-width="3"/>`,
	bell: `<path d="M20 44 C20 28 24 16 32 16 C40 16 44 28 44 44 Z"/><path d="M16 44 L48 44 L48 48 L16 48 Z"/><circle cx="32" cy="52" r="3"/><path d="M30 10 L34 10 L34 16 L30 16 Z"/>`,
	well: `<path d="M14 34 L50 34 L50 52 L14 52 Z" opacity=".85"/><path d="M16 34 L18 14 M46 34 L44 14 M14 14 L50 14" stroke="${INK}" stroke-width="3"/><path d="M30 14 L34 14 L34 26 L30 26 Z"/>`,
	mill: `<path d="M24 54 L28 24 L36 24 L40 54 Z"/><path d="M32 24 L14 8 M32 24 L50 8 M32 24 L16 40 M32 24 L48 40" stroke="${INK}" stroke-width="5"/>`,
	book: `<path d="M10 16 C18 12 26 14 32 18 C38 14 46 12 54 16 L54 50 C46 46 38 48 32 52 C26 48 18 46 10 50 Z"/><path d="M32 18 L32 52" stroke="#16191d" stroke-width="2"/>`,
	ruin: `<path d="M12 52 L12 26 L22 20 L22 52 Z M28 52 L28 14 L36 14 L36 52 Z M42 52 L42 30 L52 34 L52 52 Z"/>`
}

/** The ability pictograms */
const A = {
	cross: `<path d="M26 10 L38 10 L38 26 L54 26 L54 38 L38 38 L38 54 L26 54 L26 38 L10 38 L10 26 L26 26 Z" fill="#e9d9b0"/>`,
	crosses: `<path d="M14 18 L22 18 L22 26 L30 26 L30 34 L22 34 L22 42 L14 42 L14 34 L6 34 L6 26 L14 26 Z M42 10 L50 10 L50 18 L58 18 L58 26 L50 26 L50 34 L42 34 L42 26 L34 26 L34 18 L42 18 Z M42 36 L48 36 L48 42 L54 42 L54 48 L48 48 L48 54 L42 54 L42 48 L36 48 L36 42 L42 42 Z" fill="#e9d9b0"/>`,
	ring: `<circle cx="32" cy="32" r="20" fill="none" stroke="#dbe7ff" stroke-width="5"/><path d="M22 32 L42 32" stroke="#dbe7ff" stroke-width="4"/>`,
	book: P.book,
	wave: `<path d="M6 26 Q14 18 22 26 T38 26 T54 26 T62 26" fill="none" stroke="#8fc3cf" stroke-width="5"/><path d="M6 40 Q14 32 22 40 T38 40 T54 40 T62 40" fill="none" stroke="#8fc3cf" stroke-width="5"/>`,
	eyeWave: `<path d="M8 28 C18 14 46 14 56 28 C46 42 18 42 8 28 Z" fill="none" stroke="#8fc3cf" stroke-width="4"/><circle cx="32" cy="28" r="7" fill="#8fc3cf"/><path d="M8 48 Q16 42 24 48 T40 48 T56 48" fill="none" stroke="#8fc3cf" stroke-width="3"/>`,
	fog: `<path d="M12 40 C6 40 6 30 14 30 C14 20 28 18 32 26 C36 18 50 20 50 30 C58 30 58 40 52 40 Z" fill="#c9d2d8"/><path d="M10 48 L54 48 M16 54 L48 54" stroke="#c9d2d8" stroke-width="3"/>`,
	ebb: `<path d="M8 22 Q16 16 24 22 T40 22 T56 22" fill="none" stroke="#8fc3cf" stroke-width="4"/><path d="M32 30 L32 54 M24 46 L32 54 L40 46" fill="none" stroke="#e9d9b0" stroke-width="4"/>`,
	flood: `<path d="M4 44 C10 30 20 20 32 18 C26 26 30 32 38 32 C46 32 52 26 60 26 C58 38 50 50 36 50 L4 50 Z" fill="#8fc3cf"/>`,
	banner: `<path d="M18 8 L22 8 L22 56 L18 56 Z"/><path d="M22 10 L50 10 L42 22 L50 34 L22 34 Z" fill="#ffc46a"/>`,
	shieldUp: `${P.shield}<path d="M32 18 L32 44 M22 28 L32 18 L42 28" fill="none" stroke="#16191d" stroke-width="4"/>`,
	line: `<path d="M8 22 L20 18 L20 46 L8 50 Z M26 18 L38 18 L38 46 L26 46 Z M44 18 L56 22 L56 50 L44 46 Z"/>`,
	charge: `<path d="M6 32 L36 32 L36 20 L58 34 L36 48 L36 36 L6 36 Z" fill="#ffc46a"/>`,
	dyke: P.dyke,
	pump: P.pump,
	eye: `<path d="M6 32 C16 16 48 16 58 32 C48 48 16 48 6 32 Z" fill="none" stroke="${INK}" stroke-width="4"/><circle cx="32" cy="32" r="8"/>`,
	hammer: `<path d="M14 14 L36 14 L36 26 L14 26 Z"/><path d="M27 26 L31 26 L42 54 L36 56 Z"/>`,
	flame: P.fire,
	water: `<path d="M32 8 C40 22 48 30 48 40 C48 49 41 56 32 56 C23 56 16 49 16 40 C16 30 24 22 32 8 Z" fill="#8fc3cf"/>`,
	swim: `<circle cx="22" cy="24" r="6"/><path d="M26 32 L46 22" stroke="${INK}" stroke-width="4"/><path d="M4 42 Q12 36 20 42 T36 42 T52 42 T64 42" fill="none" stroke="#8fc3cf" stroke-width="4"/>`,
	hand: `<path d="M18 54 L16 30 C16 26 22 26 22 30 L22 20 C22 16 28 16 28 20 L28 16 C28 12 34 12 34 16 L34 20 C34 16 40 16 40 20 L40 34 C42 30 48 32 46 36 L40 50 C38 54 34 56 28 56 Z"/>`,
	splint: `<path d="M14 46 L46 14 L50 18 L18 50 Z"/><path d="M22 34 L30 42 M30 26 L38 34" stroke="#16191d" stroke-width="3"/>`,
	arm: `<path d="M44 6 L48 6 L48 58 L44 58 Z"/><path d="M40 14 L46 2 L52 14 Z"/><circle cx="24" cy="22" r="7"/><path d="M12 54 C12 40 16 32 24 32 C32 32 36 40 36 54 Z"/>`,
	disarm: `<circle cx="24" cy="22" r="7"/><path d="M12 54 C12 40 16 32 24 32 C32 32 36 40 36 54 Z"/><path d="M38 52 L58 32" stroke="${INK}" stroke-width="4"/>`,
	sluice: `<path d="M8 14 L56 14 L56 52 L8 52 Z" opacity=".5"/><path d="M22 14 L42 14 L42 44 L22 44 Z"/><path d="M32 4 L32 14" stroke="${INK}" stroke-width="4"/><path d="M8 50 Q16 46 24 50 T40 50 T56 50" fill="none" stroke="#8fc3cf" stroke-width="3"/>`,
	transfer: `<path d="M8 22 L44 22 L44 14 L58 26 L44 38 L44 30 L8 30 Z"/><path d="M56 42 L20 42 L20 34 L6 46 L20 58 L20 50 L56 50 Z" opacity=".7"/>`,
	oath: `<path d="M14 54 L32 10 L50 54 Z" opacity=".5"/><path d="M32 18 C36 24 40 28 38 36 C37 40 35 42 32 42 C29 42 26 40 26 36 C25 31 29 28 30 24 C31 26 32 28 33 28 C34 26 33 22 32 18 Z" fill="#ffb04a"/>`,
	torch: `<path d="M30 30 L34 30 L36 58 L28 58 Z"/><path d="M32 4 C37 10 42 15 39 23 C38 27 35 30 32 30 C28 30 25 27 25 23 C24 18 28 15 29 10 C30 13 31 15 33 16 C34 13 33 8 32 4 Z" fill="#ffb04a"/>`,
	quarter: `<path d="M12 12 L52 52 M52 12 L12 52" stroke="#e86a5a" stroke-width="6"/><path d="M32 8 L48 14 C48 32 42 42 32 52 C22 42 16 32 16 14 Z" fill="none" stroke="${INK}" stroke-width="3"/>`,
	name: `<path d="M10 52 L14 40 L44 10 L54 20 L24 50 Z"/><path d="M40 14 L50 24" stroke="#16191d" stroke-width="2"/>`,
	inspect: `<circle cx="27" cy="27" r="14" fill="none" stroke="${INK}" stroke-width="5"/><path d="M37 37 L54 54" stroke="${INK}" stroke-width="6"/>`,
	push: `<path d="M10 36 L36 36 L36 28 L52 40 L36 52 L36 44 L10 44 Z"/>${'<path d="M40 16 L56 16" stroke="#ecdcb6" stroke-width="3"/>'}`
}

/** Which pictogram for an ability, by its id: what it does read from its name */
const ABILITY_GLYPHS = {
	fieldDressing: 'cross',
	triage: 'crosses',
	noHarm: 'ring',
	theLedger: 'book',
	readTide: 'eyeWave',
	seaFog: 'fog',
	ebb: 'ebb',
	floodCall: 'flood',
	rally: 'banner',
	shieldwall: 'shieldUp',
	holdTheLine: 'line',
	boardingCharge: 'charge',
	raiseDyke: 'dyke',
	pump: 'pump',
	survey: 'eye',
	theWorks: 'hammer',
	douse: 'water',
	swim: 'swim',
	transfer: 'transfer',
	splint: 'splint',
	arm: 'arm',
	disarm: 'disarm',
	shutSluice: 'sluice',
	shutSluiceAtOnce: 'sluice',
	setHearth: 'flame',
	burn: 'flame',
	oathFire: 'oath',
	harrowsWord: 'banner',
	spearOfTheTor: 'charge',
	farSight: 'eye',
	discipline: 'shieldUp',
	torch: 'torch',
	thornwaldLine: 'line',
	noQuarter: 'quarter',
	name: 'name',
	inspect: 'inspect',
	push: 'push',
	burnKraal: 'torch'
}

/** Which pictogram for a unit type, by words of its id and name */
function unitGlyph(id, name) {
	const words = `${id} ${name}`.toLowerCase()
	const rules = [
		[/hearth/, 'hearth'],
		[/fire|beacon|pyre/, 'fire'],
		[/rowboat|boat(?!man)|resolve|ship/, 'boat'],
		[/galley/, 'galley'],
		[/rider|cavalry|horse archer|horsearcher|pony|horse/, /pony|horse$/.test(words) ? 'horse' : 'rider'],
		[/cow|cattle|herd/, 'cow'],
		[/dog/, 'dog'],
		[/eel|crab/, 'creature'],
		[/tower|watch ?post|bell/, /bell/.test(words) ? 'bell' : 'tower'],
		[/hall|counting|pavilion|school|hospital/, 'hall'],
		[/granary|mill/, /mill/.test(words) ? 'mill' : 'granary'],
		[/house|byre|home/, 'house'],
		[/tent|awning/, 'tent'],
		[/hut|kraal(?!wall|gate)/, 'hut'],
		[/gate|door/, 'gate'],
		[/wall|fence|pen|kraalwall/, 'wall'],
		[/dyke/, 'dyke'],
		[/sluice/, 'gate'],
		[/pump/, 'pump'],
		[/quay|bridge/, 'quay'],
		[/well/, 'well'],
		[/cart|wagon|mule/, 'cart'],
		[/stone|compact/, 'stone'],
		[/field/, 'field'],
		[/reed/, 'reeds'],
		[/rubble|barrel/, 'rubble'],
		[/wreck|ruin|table|body|grave/, 'ruin'],
		[/child|lira|wren/, 'child'],
		[/kinswoman|wise ?woman|ysolt|anneth|sera|vey|lira|maude|hild|teacher/, 'woman'],
		[/archer|mereguard|crossbow/, 'bow'],
		[/spear|legion|guard|warden|watchman|shield|oath/, 'spear'],
		[/tidecaller|beacon ?keeper|surgeon|elder|staff|seer/, 'staff']
	]
	for (const [pattern, glyph] of rules) if (pattern.test(words)) return glyph
	return 'person'
}

/** An icon: the stone face, the brass rim, the pictogram, the people's stripe */
const icon = (glyph, colour, { hero = false } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
<defs><linearGradient id="r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3dc9a"/><stop offset=".4" stop-color="#c9a14e"/><stop offset=".75" stop-color="#7a5a22"/><stop offset="1" stop-color="#3d2c10"/></linearGradient>
<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4048"/><stop offset="1" stop-color="#15181c"/></linearGradient></defs>
<rect width="64" height="64" fill="#08090a"/><rect x="1.5" y="1.5" width="61" height="61" fill="url(#r)"/><rect x="4" y="4" width="56" height="56" fill="url(#f)"/>
<rect x="4" y="52" width="56" height="8" fill="${colour}" opacity=".75"/>
<g fill="${INK}" transform="translate(6 3) scale(0.82)">${glyph}</g>
${hero ? '<path d="M4 4 L18 4 L4 18 Z" fill="#ffc46a" opacity=".9"/>' : ''}
<circle cx="5.5" cy="5.5" r="1.6" fill="#c9a14e"/><circle cx="58.5" cy="5.5" r="1.6" fill="#c9a14e"/><circle cx="5.5" cy="58.5" r="1.6" fill="#c9a14e"/><circle cx="58.5" cy="58.5" r="1.6" fill="#c9a14e"/>
</svg>
`

/** The letters of a name, for an ability no pictogram is made for */
const lettersOf = (name) =>
	`<text x="32" y="34" dy=".35em" text-anchor="middle" font-family="Georgia, serif" font-size="24" font-weight="bold">${name
		.replace(/^(The|A)\s+/, '')
		.split(/[\s-]+/)
		.map((word) => word.charAt(0))
		.join('')
		.slice(0, 2)
		.toUpperCase()}</text>`

// ---- the units and buildings

const drawn = []
for (const file of readdirSync(units).filter((name) => name.endsWith('.ts'))) {
	const roster = file.slice(0, -3)
	const colour = COLOURS[roster] ?? '#7a7a7a'
	const source = readFileSync(join(units, file), 'utf8')
	for (const [, id, name] of source.matchAll(/id: UNIT\.(\w+),\s*\n\s*name: '([^']+)'/g)) {
		writeFileSync(join(folder, `${id}.svg`), icon(P[unitGlyph(id, name)], colour, { hero: roster === 'heroes' }))
		drawn.push(id)
	}
}

// ---- the abilities: every ability's id in the game's code, its pictogram or its name's letters

const sources = []
const walk = (dir) => {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (entry.isDirectory()) walk(join(dir, entry.name))
		else if (entry.name.endsWith('.ts')) sources.push(readFileSync(join(dir, entry.name), 'utf8'))
	}
}
walk(join(project, 'src/game'))
const abilities = new Map()
for (const source of sources)
	for (const [, list] of source.matchAll(/AbilityDef\[\] = \[([\s\S]*?)\n\]/g))
		for (const [, id, name] of list.matchAll(/\{\s*\n\s*id: '(\w+)',\s*\n\s*name: '([^']+)'/g)) abilities.set(id, name)
// only the abilities the rules have: the view names nothing they have not (the check as its view is fetched, `checkView`); the table's others wait for theirs
for (const [id, name] of abilities) writeFileSync(join(folder, `ability-${id}.svg`), icon(A[ABILITY_GLYPHS[id]] ?? lettersOf(name), '#c9a14e'))

// ---- the resources' glyphs: a sheaf of grain, a log, a block of stone, each in a brass ring

const RESOURCES = {
	grain: `<g fill="#e8c46a">${P.field}</g>`,
	timber: `<path d="M8 26 L48 26 C54 26 56 32 56 34 C56 36 54 42 48 42 L8 42 Z" fill="#a8835a"/><ellipse cx="48" cy="34" rx="7" ry="8" fill="#d8b88a"/><ellipse cx="48" cy="34" rx="3" ry="4" fill="#8a6440"/>`,
	stone: `<path d="M10 44 L18 22 L42 18 L54 34 L46 50 L18 52 Z" fill="#b8b4aa"/><path d="M18 22 L30 34 L46 50 M30 34 L54 34" stroke="#6a665e" stroke-width="2" fill="none"/>`
}
for (const [id, glyph] of Object.entries(RESOURCES))
	writeFileSync(
		join(folder, `resource-${id}.svg`),
		`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#3d2c10"/><circle cx="32" cy="32" r="27" fill="#c9a14e"/><circle cx="32" cy="32" r="24" fill="#1b1e22"/><g transform="translate(6 6) scale(0.82)">${glyph}</g></svg>\n`
	)

// the lists of them, for the view (`look/icons.json`)
writeFileSync(
	join(project, 'src/look/icons.json'),
	`${JSON.stringify({ units: drawn.sort(), abilities: [...abilities.keys()].sort(), resources: Object.keys(RESOURCES) }, null, '\t')}\n`
)
console.log(`${drawn.length} unit, ${abilities.size} ability and ${Object.keys(RESOURCES).length} resource icons written to public/images/icons`)
