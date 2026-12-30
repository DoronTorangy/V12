/**
 * A mission's loading screen: the map of the war as the people one plays keeps it (`art/ui/loading.py` paints the four: ink on
 * sailcloth nailed to a deck, a tablet of fired clay, a branded hide, moth-eaten silk), and written on it the chapter, its
 * name and what the script says before it (`chapters.ts`). The chapter's place is marked in blood; the places the war has
 * been through are struck out, and what the Withering has taken lies charred. How far the mission is loaded is the road that
 * runs to the place from where the chapter before was fought: ink for Brinehold, a burning fuse for Coldforge, a line of
 * stitches for Windhollow, a thread of pale gold for Mothveil. No bar, no count of files.
 *
 * It stands at once: one picture and what the page draws over it by itself. As the mission stands the screen is not cut
 * away: it fades over the first picture of the opening film (`LIFTS`)
 */
import type { LoadingLook } from '@v12-engine/client'
import { type Chapter, chapterOf, CHAPTERS, PARTS, type People, roman } from './chapters'

/**
 * The peoples' emblems, drawn in a square of 100: lines only, as cut in a seal. Brinehold a shell's whorl over the waves,
 * Coldforge a flame in a furnace's mouth, Windhollow a ram's horns on a spear, Mothveil a moth
 */
/** A shell's whorl as a line: out from its middle, so many times round */
const whorl = (x: number, y: number, turns: number, wide: number): string =>
	Array.from({ length: turns * 24 + 1 }, (_, step) => {
		const [round, far] = [(step / 24) * Math.PI * 2, (step / (turns * 24)) ** 0.85 * wide]
		return `${step ? 'L' : 'M'}${(x + Math.cos(round) * far).toFixed(1)} ${(y + Math.sin(round) * far).toFixed(1)}`
	}).join('')

const EMBLEMS: Record<People, string> = {
	brinehold: `<path d="${whorl(50, 42, 2.75, 24)}"/><path d="M18 76q8-7 16 0t16 0t16 0t16 0"/><path d="M26 86q6-5 12 0t12 0t12 0t12 0"/>`,
	coldforge:
		'<path d="M24 86V48a26 26 0 0 1 52 0v38"/><path d="M18 86h64"/><path d="M50 80c-12-4-15-17-6-28c1 7 6 7 6-3c10 8 14 19 8 27c-2 3-5 4-8 4z"/><path d="M38 26l-4-8M50 22v-9M62 26l4-8"/>',
	windhollow:
		'<path d="M50 14v74"/><path d="M50 14l-5 9h10z"/><path d="M46 40c-12-16-34-6-30 12c3 13 20 13 21 1c0-8-9-9-11-3"/><path d="M54 40c12-16 34-6 30 12c-3 13-20 13-21 1c0-8 9-9 11-3"/><path d="M42 74l8 6l8-6"/>',
	mothveil:
		'<path d="M50 32v40"/><path d="M50 40C36 18 10 24 14 44c2 12 22 12 36 6"/><path d="M50 40c14-22 40-16 36 4c-2 12-22 12-36 6"/><path d="M50 54c-12 2-24 12-18 24c8 6 16-6 18-16"/><path d="M50 54c12 2 24 12 18 24c-8 6-16-6-18-16"/><path d="M50 32c-3-8-7-12-12-12M50 32c3-8 7-12 12-12"/><circle cx="30" cy="40" r="3"/><circle cx="70" cy="40" r="3"/>'
}

/** A people's emblem as a picture of the page, in a colour */
export const emblem = (people: People, colour: string): string =>
	`<svg viewBox="0 0 100 100" fill="none" stroke="${colour}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="50" cy="50" r="47" stroke-width="1.2" opacity="0.55"/>${EMBLEMS[people]}</svg>`

/** What a loading screen says, a sentence at a time: each comes up after the one before */
export const sentences = (words: string): string[] => words.match(/[^.!?]+[.!?]+(?:\s|$)/g)?.map((each) => each.trim()) ?? [words]

/** Seconds the screen takes to lift from the film once the mission stands */
const LIFTS = 1.1

/** The picture, in its own pixels (`art/ui/loading.py`): how large it is, where the map lies on it and where the writing goes */
const PICTURE = { wide: 1920, high: 1080 }
const MAP = { left: 700, top: 168, right: 1780, bottom: 852 }
const WRITING = { left: 150, top: 170, right: 620, bottom: 900 }

/** Where on the land each chapter is fought (the campaign's table has the same: `PLACES` in `places/campaign.ts`), across and from the north */
const PLACES: Record<string, [number, number]> = {
	causeway: [0.225, 0.62],
	wood: [0.795, 0.74],
	stones: [0.44, 0.56],
	gallowmere: [0.37, 0.28],
	harborfall: [0.145, 0.33],
	mountain: [0.83, 0.5],
	ring: [0.605, 0.43],
	kinfall: [0.6, 0.19],
	firsttest: [0.47, 0.69],
	fortress: [0.245, 0.44],
	tithe: [0.56, 0.8],
	lastfire: [0.38, 0.8]
}
/** What is lettered on the map, and where */
const NAMES: [string, number, number][] = [
	['Lantern Harbor', 0.135, 0.24],
	['The Cold Mountain', 0.82, 0.075],
	['Kinfall', 0.5, 0.115],
	['The Old Ring', 0.66, 0.37],
	['The Last Door', 0.47, 0.955],
	['The Wood', 0.8, 0.955]
]

/** How each people writes on its map: its ink, what marks the place, and what the road to it is made of */
interface Hand {
	/** What lies under the picture until it has come */
	ground: string
	ink: string
	/** The shade round what is written: the lower lip of a cut, the scorch round a brand */
	lip: string
	blood: string
	road: { colour: string; wide: number; dash?: string; head: string; glow: string }
	/** How the names stand on its map, as what an SVG text is drawn with: inked, cut in, branded, stitched */
	names: string
}
const HANDS: Record<People, Hand> = {
	brinehold: {
		ground: '#857a62',
		ink: '#1b130f',
		lip: '0 0 1px rgb(40 26 18 / 0.5)',
		blood: '#6a1711',
		road: { colour: '#231512', wide: 5, head: '#120b09', glow: 'rgb(40 20 16 / 0.55)' },
		names: 'fill="#1b130f"'
	},
	coldforge: {
		ground: '#7c5a47',
		ink: '#150d0a',
		lip: '0 1.5px 0 rgb(255 214 170 / 0.22), 0 -1px 1px rgb(0 0 0 / 0.5)',
		blood: '#4a120c',
		road: { colour: '#0d0807', wide: 6, head: '#ffb060', glow: 'rgb(255 120 30 / 0.85)' },
		names: 'fill="#120a08" filter="url(#sm-cut)"'
	},
	windhollow: {
		ground: '#a88c68',
		ink: '#26120a',
		lip: '0 0 5px rgb(110 52 16 / 0.6)',
		blood: '#5c1a12',
		road: { colour: '#3a2a1c', wide: 5, dash: '15 10', head: '#e8dcc0', glow: 'rgb(60 36 20 / 0.5)' },
		names: 'fill="#26100a" filter="url(#sm-brand)"'
	},
	mothveil: {
		ground: '#b5ab98',
		ink: '#1c1428',
		lip: '0 0 1px rgb(60 40 90 / 0.5)',
		blood: '#58101a',
		road: { colour: '#b8923c', wide: 4, head: '#fff0c0', glow: 'rgb(255 220 130 / 0.8)' },
		names: 'fill="none" stroke="#241a36" stroke-width="2.1" stroke-dasharray="3.4 1.9"'
	}
}

const STYLE = `
.sm-load { position: absolute; inset: 0; overflow: hidden; background: #060504; container-type: size; font-family: 'Alegreya', Georgia, serif; }
.sm-load.lifting { position: fixed; z-index: 60; pointer-events: none; opacity: 0; transition: opacity ${LIFTS}s ease-in; }
/* (the picture as wide as the screen, on a wider screen as high as it and dark wood to either side of it: never cut. One of its pixels a sixteenth of an em: everything on it is placed in its own pixels) */
.sm-table { position: absolute; left: 50%; top: 50%; width: ${PICTURE.wide / 16}em; height: ${PICTURE.high / 16}em; transform: translate(-50%, -50%); font-size: min(0.83334cqw, 1.4815cqh); background: var(--sm-ground) center / 100% 100% no-repeat; }
@container (min-aspect-ratio: 17 / 9) { .sm-table { mask: linear-gradient(90deg, transparent, #000 3% 97%, transparent); } }
/* (the same picture, far out of the lamp's light, for what the table leaves of a wide screen) */
.sm-round { position: absolute; inset: -4%; background: var(--sm-ground) center / cover no-repeat; filter: blur(14px) brightness(0.3); }
@container (max-aspect-ratio: 16 / 9) { .sm-round { display: none; } }
@container (max-aspect-ratio: 16 / 10) { .sm-table { font-size: 0.92cqw; } }
.sm-map { position: absolute; overflow: visible; }
.sm-map text { font: 700 25px 'Alegreya', Georgia, serif; letter-spacing: 2.6px; text-transform: uppercase; text-anchor: middle; }
.sm-writing { position: absolute; color: var(--sm-ink); text-shadow: var(--sm-lip); filter: url(#sm-pen); }
.sm-part { position: absolute; left: 0; right: 0; bottom: calc(100% - 3.25em); font-size: 1.3em; line-height: 1.25; font-weight: 500; letter-spacing: 0.14em; text-transform: uppercase; opacity: 0.86; }
.sm-part b { display: block; font-weight: 500; opacity: 0.8; margin-bottom: 0.15em; }
.sm-name { position: absolute; left: 0; right: 0; top: 5.1em; height: 9.1em; display: grid; align-content: center; }
.sm-name > span { font-size: 3.3em; line-height: 1.02; font-weight: 700; letter-spacing: 0.01em; text-wrap: balance; }
.sm-says { position: absolute; left: 0; right: 0.4em; top: 16em; }
.sm-says > p { margin: 0; font-size: 1.62em; line-height: 1.34; font-weight: 500; text-wrap: pretty; }
.sm-says span { opacity: 0; animation: sm-written 1.1s ease-out forwards; }
.sm-seal { position: absolute; right: 0.6em; bottom: -1em; width: 7.4em; height: 7.4em; opacity: 0.62; transform: rotate(-9deg); mix-blend-mode: multiply; }
.sm-seal svg { width: 100%; height: 100%; }
/* (the people's picture: a small painting fastened to the sheet under the story, a little crooked, its light taken down to the sheet's) */
.sm-paint { position: absolute; left: 10em; aspect-ratio: 3 / 4; transform: rotate(-2.6deg); transform-origin: 40% 60%; background: #1a1410 center top / cover no-repeat; filter: sepia(0.42) saturate(0.7) brightness(0.74) contrast(0.92); box-shadow: 0.15em 0.35em 0.5em rgb(0 0 0 / 0.55), 0 0 0 0.09em rgb(20 14 10 / 0.7); opacity: 0; animation: sm-written 1.4s 0.5s ease-out forwards; }
.sm-paint::after { content: ''; position: absolute; inset: 0; background: radial-gradient(120% 110% at 50% 42%, rgb(0 0 0 / 0) 52%, rgb(46 28 14 / 0.6) 84%, rgb(24 14 8 / 0.92) 100%), radial-gradient(38% 26% at 12% 88%, rgb(52 30 12 / 0.6), rgb(0 0 0 / 0) 100%), radial-gradient(30% 22% at 92% 8%, rgb(60 36 16 / 0.5), rgb(0 0 0 / 0) 100%); box-shadow: inset 0 0 0.9em rgb(18 10 6 / 0.9); }
.sm-paint i { position: absolute; z-index: 1; }
.sm-paint i.nail { width: 0.95em; height: 0.95em; margin: -0.47em; border-radius: 50%; background: radial-gradient(circle at 36% 32%, #8a8076 0 14%, #2a2420 46%, #0b0908 100%); box-shadow: 0.08em 0.16em 0.2em rgb(0 0 0 / 0.7); }
.sm-paint i.stitch { top: -0.2em; bottom: -0.2em; width: 1.3em; margin-left: -0.65em; background: repeating-linear-gradient(180deg, rgb(0 0 0 / 0) 0 0.7em, #d9c9a2 0.7em 0.92em, #5a4a30 0.92em 1em, rgb(0 0 0 / 0) 1em 1.5em); transform: skewY(-18deg); }
.sm-paint i.thorn { width: 0.5em; height: 3.4em; margin: -1.7em -0.25em; background: linear-gradient(90deg, #0d0a0c, #3a2c34 55%, #0d0a0c); clip-path: polygon(50% 0, 100% 78%, 62% 100%, 38% 100%, 0 78%); filter: drop-shadow(0.1em 0.2em 0.15em rgb(0 0 0 / 0.7)); }
.sm-shade { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(95% 105% at 46% 44%, rgb(0 0 0 / 0) 34%, rgb(4 3 2 / 0.5) 72%, rgb(2 1 1 / 0.9) 100%); }
/* (a lantern over the table, moving a little in its draught) */
.sm-lamp { position: absolute; inset: -10%; pointer-events: none; background: radial-gradient(60% 70% at 40% 30%, rgb(255 196 120 / 0.2) 0%, rgb(255 170 90 / 0.06) 45%, rgb(0 0 0 / 0) 70%); mix-blend-mode: soft-light; animation: sm-lamp 5.5s ease-in-out infinite; }
.sm-head { animation: sm-glim 0.9s ease-in-out infinite; }
@keyframes sm-written { from { opacity: 0; } to { opacity: 1; } }
@keyframes sm-lamp { 0%, 100% { opacity: 0.8; transform: translate(0, 0); } 23% { opacity: 1; transform: translate(0.6%, 0.3%); } 41% { opacity: 0.7; transform: translate(-0.4%, 0.5%); } 68% { opacity: 0.95; transform: translate(0.3%, -0.3%); } }
@keyframes sm-glim { 0%, 100% { opacity: 1; } 50% { opacity: 0.72; } }
@media (prefers-reduced-motion: reduce) { .sm-lamp, .sm-head { animation: none; } .sm-says span, .sm-paint { animation: none; opacity: 1; } }
`

/** The people's picture on the sheet: how high its foot lies on the picture of 1080, how high it is at the most and at the least, in ems of 16 */
const PAINT = { foot: 986, high: 19, least: 8 }
const corners = (kind: string, turns: [number, number, number, number] = [0, 0, 0, 0]) =>
	[
		[4, 3],
		[96, 3],
		[4, 97],
		[96, 97]
	]
		.map(([x, y], index) => `<i class="${kind}" style="left:${x}%;top:${y}%;transform:rotate(${turns[index]}deg)"></i>`)
		.join('')
/** What it is fastened with, each people its own means: nails, clamps of iron, sinew stitched down both sides, thorns through its corners */
const FASTENED: Record<People, string> = {
	brinehold: corners('nail'),
	coldforge: corners('nail'),
	windhollow: '<i class="stitch" style="left:0"></i><i class="stitch" style="left:100%"></i>',
	mothveil: corners('thorn', [-38, 41, 36, -44])
}

/** The style sheet, once */
function styled(): void {
	if (document.getElementById('sm-load-style')) return
	document.head.append(Object.assign(document.createElement('style'), { id: 'sm-load-style', textContent: STYLE }))
}

/** A number generator that gives the same numbers for the same seed */
function dice(seed: number): () => number {
	let state = seed * 2654435761
	return () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296) as number
}

const el = (className: string, style = ''): HTMLDivElement => Object.assign(document.createElement('div'), { className, style })
const em = (pixels: number): string => `${(pixels / 16).toFixed(3)}em`
const box = (place: { left: number; top: number; right: number; bottom: number }): string =>
	`left:${em(place.left)};top:${em(place.top)};width:${em(place.right - place.left)};height:${em(place.bottom - place.top)}`

const [ACROSS, DOWN] = [MAP.right - MAP.left, MAP.bottom - MAP.top]
/** A place of the land on the map, in the map's own pixels */
const on = ([u, v]: [number, number]): [number, number] => [u * ACROSS, v * DOWN]
const spot = (x: number, y: number): string => `${x.toFixed(1)} ${y.toFixed(1)}`

/**
 * The road a chapter's loading runs along: from where the chapter before was fought (the harbor, for the first) to its own
 * place, bent as a road is, never the same way twice
 */
export function roadTo(chapter: Chapter | undefined): { from: [number, number]; to: [number, number]; path: string } {
	const before = chapter && chapter.number > 1 ? CHAPTERS[chapter.number - 2].id : 'harborfall'
	const [from, to] = [on(PLACES[before]), on(PLACES[chapter?.id ?? 'stones'] ?? PLACES.stones)]
	const random = dice((chapter?.number ?? 0) + 5)
	const [dx, dy] = [to[0] - from[0], to[1] - from[1]]
	const far = Math.hypot(dx, dy) || 1
	// (two bends, to one side and back: a third and two thirds of the way, off the straight line by up to a fifth of it)
	const bend = (share: number, side: number): string => {
		const off = (0.08 + random() * 0.12) * far * side
		return spot(from[0] + dx * share - (dy / far) * off, from[1] + dy * share + (dx / far) * off)
	}
	const side = random() < 0.5 ? 1 : -1
	return { from, to, path: `M${spot(...from)} C${bend(0.33, side)} ${bend(0.66, -side * 0.7)} ${spot(...to)}` }
}

const NUMBERS = ['one', 'two', 'three', 'four']

/** What stands over a chapter's name: which part it is of, and its number */
export const over = (chapter: Chapter): string => `Part ${NUMBERS[chapter.part]}: ${PARTS[chapter.part]} · Chapter ${roman(chapter.number)}`

/** What is drawn on the map for a chapter: the war so far, the names, the road and the mark on its place */
function mapOf(chapter: Chapter | undefined, hand: Hand): string {
	const random = dice((chapter?.number ?? 1) * 7 + 3)
	const number = chapter?.number ?? 1
	const road = roadTo(chapter)
	const shaky = (x: number, y: number, size: number, turn: number): string => {
		const [c, s] = [Math.cos(turn) * size, Math.sin(turn) * size]
		return `M${spot(x - c, y - s)} Q${spot(x + (random() - 0.5) * size * 0.5, y + (random() - 0.5) * size * 0.5)} ${spot(x + c, y + s)}`
	}
	// where the war has been: struck out. From the day the dead got up (the third chapter), what lay round it is charred
	const been = CHAPTERS.slice(0, number - 1).map((each) => {
		const [x, y] = on(PLACES[each.id])
		const char =
			each.number >= 3
				? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(58 + random() * 38 + (number - each.number) * 7).toFixed(0)}" fill="url(#sm-char)" filter="url(#sm-torn)"/>`
				: ''
		const cross = `<path d="${shaky(x, y, 13, 0.7 + random() * 0.3)} ${shaky(x, y, 13, -0.8 - random() * 0.3)}" stroke="${hand.ink}" stroke-width="3.4" opacity="0.85"/>`
		return [char, cross]
	})
	const names = NAMES.map(([words, u, v]) => `<text x="${(u * ACROSS).toFixed(0)}" y="${(v * DOWN).toFixed(0)}" ${hand.names}>${words}</text>`).join(
		''
	)
	const [x, y] = road.to
	const { colour, wide, dash, glow, head } = hand.road
	return `
<defs>
	<filter id="sm-pen" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency="0.035 0.06" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3.2" xChannelSelector="R" yChannelSelector="G"/></filter>
	<filter id="sm-torn" x="-30%" y="-30%" width="160%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="4" seed="${number}"/><feDisplacementMap in="SourceGraphic" scale="60" xChannelSelector="R" yChannelSelector="G"/></filter>
	<filter id="sm-cut" x="-5%" y="-30%" width="110%" height="160%"><feOffset in="SourceAlpha" dy="1.6" result="low"/><feFlood flood-color="#ffd9b0" flood-opacity="0.42"/><feComposite in2="low" operator="in" result="lip"/><feMerge><feMergeNode in="lip"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
	<filter id="sm-brand" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur in="SourceAlpha" stdDeviation="3.2" result="soft"/><feFlood flood-color="#6e3410" flood-opacity="0.75"/><feComposite in2="soft" operator="in" result="scorch"/><feMerge><feMergeNode in="scorch"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
	<filter id="sm-smear" x="-60%" y="-60%" width="220%" height="220%"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="3" seed="${number + 20}"/><feDisplacementMap in="SourceGraphic" scale="17" xChannelSelector="R" yChannelSelector="G"/></filter>
	<radialGradient id="sm-char"><stop offset="0" stop-color="#050303" stop-opacity="0.9"/><stop offset="0.6" stop-color="#0d0705" stop-opacity="0.72"/><stop offset="0.86" stop-color="#3a1608" stop-opacity="0.4"/><stop offset="1" stop-color="#3a1608" stop-opacity="0"/></radialGradient>
	<radialGradient id="sm-glow"><stop offset="0" stop-color="${head}"/><stop offset="0.3" stop-color="${glow}"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
	<mask id="sm-gone" maskUnits="userSpaceOnUse" x="0" y="0" width="${ACROSS}" height="${DOWN}"><path class="sm-run" d="${road.path}" pathLength="1" stroke="#fff" stroke-width="${wide + 8}" fill="none" stroke-dasharray="1" stroke-dashoffset="1"/></mask>
</defs>
<g style="mix-blend-mode:multiply">${been.map(([char]) => char).join('')}</g>
<g filter="url(#sm-pen)" fill="none" stroke-linecap="round">
	${names}
	${been.map(([, cross]) => cross).join('')}
	<path d="${road.path}" stroke="${hand.ink}" stroke-width="1.6" stroke-dasharray="3 9" opacity="0.5"/>
	<g mask="url(#sm-gone)"><path d="${road.path}" stroke="${colour}" stroke-width="${wide}" ${dash ? `stroke-dasharray="${dash}"` : ''}/></g>
</g>
<g filter="url(#sm-smear)" fill="${hand.blood}" style="mix-blend-mode:multiply">
	<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="19" ry="13" transform="rotate(-24 ${spot(x, y)})" opacity="0.92"/>
	<path d="M${spot(x - 4, y - 9)} Q${spot(x + 22, y + 2)} ${spot(x + 52, y + 24)} L${spot(x + 44, y + 30)} Q${spot(x + 16, y + 14)} ${spot(x - 8, y + 8)}z" opacity="0.6"/>
	<circle cx="${(x - 24).toFixed(1)}" cy="${(y + 15).toFixed(1)}" r="3.4" opacity="0.8"/><circle cx="${(x + 9).toFixed(1)}" cy="${(y - 25).toFixed(1)}" r="2.4" opacity="0.7"/>
</g>
<g class="sm-head"><circle class="sm-tip" r="${wide * 3.4}" fill="url(#sm-glow)"/></g>`
}

/**
 * The loading screen of a mission, by its id. A chapter's is its own (`chapters.ts`), on its people's map; a mission that is
 * not one of the twelve gets Brinehold's chart with the name and the line it is given
 */
export function missionLoading(id: string, name: string, line: string): LoadingLook {
	const chapter = chapterOf(id)
	const people: People = chapter?.people ?? 'brinehold'
	const hand = HANDS[people]
	const title = chapter?.name ?? name
	const says = sentences(chapter?.loading ?? line)
	return {
		mount(element, progress) {
			styled()
			const still = matchMedia('(prefers-reduced-motion: reduce)').matches
			const root = el('sm-load', `--sm-ground:${hand.ground};--sm-ink:${hand.ink};--sm-lip:${hand.lip}`)
			root.setAttribute('role', 'status')
			root.setAttribute('aria-label', `${chapter ? `${over(chapter)}. ` : ''}${title}. ${says.join(' ')}`)
			const table = el('sm-table')
			const round = el('sm-round')
			for (const each of [table, round]) each.style.backgroundImage = `url(/images/ui/loading/${people}.webp)`
			const map = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
			map.setAttribute('class', 'sm-map')
			map.setAttribute('viewBox', `0 0 ${ACROSS} ${DOWN}`)
			map.setAttribute('style', box(MAP))
			map.setAttribute('aria-hidden', 'true')
			map.innerHTML = mapOf(chapter, hand)
			const writing = el('sm-writing', box(WRITING))
			writing.setAttribute('aria-hidden', 'true')
			const part = el('sm-part')
			if (chapter) part.innerHTML = `<b>Part ${NUMBERS[chapter.part]}: ${PARTS[chapter.part]}</b>Chapter ${roman(chapter.number)}`
			const heading = el('sm-name')
			heading.append(Object.assign(document.createElement('span'), { textContent: title }))
			const said = el('sm-says')
			const lines = document.createElement('p')
			for (const [index, sentence] of says.entries())
				lines.append(
					Object.assign(document.createElement('span'), { textContent: `${sentence} `, style: `animation-delay:${(0.3 + index * 1.2).toFixed(1)}s` })
				)
			said.append(lines)
			const seal = el('sm-seal')
			if (chapter) seal.innerHTML = emblem(chapter.people, hand.ink)
			writing.append(part, heading, said, seal)
			table.append(map, writing)
			root.append(round, table, el('sm-lamp'), el('sm-shade'))
			element.append(root)
			// the people's picture under the story, as large as what the story leaves: never against its lines, at any size of
			// window, and left out where there is no room. A small file of its own, fetched and decoded beside the rest
			if (chapter) {
				const em = parseFloat(getComputedStyle(table).fontSize) || 16
				const [sheet, story] = [table.getBoundingClientRect(), said.getBoundingClientRect()]
				const foot = PAINT.foot / 16
				const high = Math.min(PAINT.high, foot - (story.bottom - sheet.top) / em - 1.6)
				if (high >= PAINT.least) {
					const paint = el(
						'sm-paint',
						`height:${high.toFixed(2)}em;top:${(foot - high).toFixed(2)}em;background-image:url(/images/peoples/${people}.small.webp)`
					)
					paint.setAttribute('aria-hidden', 'true')
					paint.innerHTML = FASTENED[people]
					table.append(paint)
				}
			}
			const run = map.querySelector<SVGPathElement>('.sm-run')!
			const tip = map.querySelector<SVGCircleElement>('.sm-tip')!
			const long = run.getTotalLength()
			// the road runs as the files come, never back, and a little by itself so that it is seen to live
			let [shown, frame] = [0, 0]
			const draw = () => {
				const { done, total } = progress()
				const want = total ? Math.min(1, done / total) * 0.97 : 0
				shown = still ? Math.max(shown, want) : Math.max(shown, Math.min(shown + 0.012, shown + (want - shown) * 0.08 + 0.0004))
				shown = Math.min(shown, 0.985)
				run.setAttribute('stroke-dashoffset', (1 - shown).toFixed(4))
				const at = run.getPointAtLength(shown * long)
				tip.setAttribute('cx', at.x.toFixed(1))
				tip.setAttribute('cy', at.y.toFixed(1))
				frame = requestAnimationFrame(draw)
			}
			draw()
			return () => {
				cancelAnimationFrame(frame)
				// the mission stands: the screen stays over it a moment and fades over the film's first picture
				if (still) return root.remove()
				document.body.append(root)
				// (drawn once where it now is, so that what changes with `lifting` changes over time)
				void root.offsetWidth
				root.classList.add('lifting')
				setTimeout(() => root.remove(), (LIFTS + 0.2) * 1000)
			}
		}
	}
}
