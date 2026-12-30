/**
 * The look of the game's own interface. In play it is one thing lying at the bottom of the screen, made of what the people the player leads make their
 * things of: tarred timber and rusted iron, cracked clay, hide and horn, old ivory and silk. The pictures are painted by `art/ui/frames.py`, laid on by
 * `hud.css` under the name of the people (`[data-theme]`); here are the colours of what is written, how large it all is, and who is played. Where nobody
 * is played yet, between two missions, it is of dark oak and iron (`oak`)
 */
import { ends } from './ends'
import './hudGlyphs'
import { type GameClientApi, type GameFramePhase, type GameView, type HudWidgetDef, registerTheme, type Tokens } from '@v12-engine/client'

/** The peoples whose things are painted (`public/images/ui/<people>`) */
export const DRESSED = ['brinehold', 'coldforge', 'windhollow', 'mothveil'] as const
export type Dressed = (typeof DRESSED)[number]
/** The pieces of each */
const PIECES = [
	'console',
	'key',
	'key-on',
	'hollow-1',
	'hollow-2',
	'hollow-3',
	'face',
	'panel',
	'tag',
	'tag-on',
	'well',
	'coin',
	'ring',
	'plaque',
	'trough',
	'strip'
]

/** What everything written has in common: bone on the dark, nothing white, the bars as what is in the grooves */
const oak: Partial<Tokens> = {
	background: '#0b0907',
	foreground: '#eadfc8',
	'muted-foreground': '#bcae92',
	'faint-foreground': '#8b8069',
	panel: '#2a2018',
	'panel-deep': '#15100c',
	'panel-raised': '#3b2d21',
	border: '#4f4032',
	'border-strong': '#7a6444',
	edge: '#6b5a42',
	accent: '#d9b56c',
	'accent-dim': '#8f7443',
	'accent-foreground': '#1d1408',
	ring: '#ecd08a',
	selected: '#ecd08a',
	gold: '#dcb45a',
	danger: '#e8705c',
	warning: '#dba04a',
	success: '#9dbb76',
	// moss, ochre, blood; the deep; dried violet
	'health-high': '#5c7f3c',
	'health-mid': '#b07a26',
	'health-low': '#a32a1e',
	mana: '#2f618c',
	xp: '#7d6693',
	progress: '#8a7a4c',
	'key-face-top': '#3a2e23',
	'key-face-mid': '#2b2119',
	'key-face-bottom': '#1d1610',
	'key-hover-top': '#4a3a2c',
	'key-hover-mid': '#382b20',
	'key-hover-bottom': '#261d15',
	'metal-light': '#ddd0b4',
	metal: '#6a6258',
	'metal-dark': '#231e1a',
	'frame-face': '#120e0b',
	texture: 'none',
	'key-letter': '#f0cf86',
	gem: '#e8a13c',
	ornament: 'none',
	radius: '3px',
	'typeface-display': "'Alegreya', Georgia, serif",
	'typeface-text': "'Alegreya Sans', 'Segoe UI', sans-serif"
}

/** What of it is each people's own: what is chosen and lit, and the tone of the words */
const OWN: Record<Dressed, Partial<Tokens>> = {
	brinehold: {
		foreground: '#e6e2d2',
		'muted-foreground': '#b3b3a2',
		'metal-light': '#d8dccb',
		accent: '#a9cfc0',
		ring: '#b9e0d0',
		selected: '#b9e0d0',
		'key-letter': '#cfe8d8',
		gem: '#6fb3a0'
	},
	coldforge: {
		foreground: '#ecdccb',
		'muted-foreground': '#c0a892',
		'metal-light': '#e6cfb6',
		accent: '#e79a5c',
		ring: '#ffb066',
		selected: '#ffb066',
		'key-letter': '#ffbf80',
		gem: '#ff7a2a'
	},
	windhollow: {
		foreground: '#eee2c8',
		'muted-foreground': '#c3b08e',
		'metal-light': '#e8d9b8',
		accent: '#dcc087',
		ring: '#f0d9a0',
		selected: '#f0d9a0',
		'key-letter': '#f3dda6',
		gem: '#c9a45a'
	},
	mothveil: {
		foreground: '#e8dfe2',
		'muted-foreground': '#b9aab8',
		'metal-light': '#e6dccb',
		accent: '#dcc48e',
		ring: '#e9cf8e',
		selected: '#e9cf8e',
		'key-letter': '#ecd59c',
		gem: '#a98ad0'
	}
}

registerTheme('oak', oak)
for (const people of DRESSED) registerTheme(people, OWN[people], 'oak')

/** The colours of the menus (their pages put them on by themselves) */
export const hudTheme = oak

const isDressed = (race: string | undefined): race is Dressed => DRESSED.includes(race as Dressed)

/**
 * The people the player leads. The map says it for most missions; in the others (`causeway`, `drowned`: a race would give the player its hall and its
 * bonuses) it is the race of most of those who are the player's
 */
export function playedBy({ state }: { state: Pick<GameClientApi['state'], 'players' | 'entities' | 'playerId'> }): Dressed | undefined {
	const said = state.players.get(state.playerId)?.race
	if (isDressed(said)) return said
	const many = new Map<Dressed, number>()
	for (const { owner, def } of state.entities.values())
		if (owner === state.playerId && isDressed(def.race)) many.set(def.race, (many.get(def.race) ?? 0) + 1)
	return [...many].sort((a, b) => b[1] - a[1])[0]?.[0]
}

/** Seconds between two looks at who is played, once it is known */
const LOOKS_AGAIN = 3
const looked = new WeakMap<HTMLElement, number>()

/** Puts the dress of the people who are played on, as soon as it is known */
export const dressPhase: GameFramePhase = {
	name: 'dress',
	run({ dt }, client) {
		const wait = (looked.get(client.root) ?? 0) - dt
		looked.set(client.root, wait)
		if (wait > 0) return
		const people = playedBy(client)
		if (!people) return
		looked.set(client.root, LOOKS_AGAIN)
		if (client.theme.current !== people) client.theme.set(people)
	}
}

/** What the map, what is selected and the card lie in: one picture under all three (`.oathbone-console`) */
const consolePart: HudWidgetDef = {
	id: 'console',
	place: 'over-map',
	order: 10,
	section: false,
	mount(element, client) {
		element.className = 'oathbone-console'
		element.setAttribute('aria-hidden', 'true')
		// (its middle is a piece by itself: it goes down while there is nothing to show in it, and the land is seen there)
		element.append(...['ends', 'middle'].map((name) => Object.assign(document.createElement('i'), { className: `oathbone-console-${name}` })))
		// (every piece fetched before it is first needed: a key is not to blink as it is chosen for the first time)
		const kept: HTMLImageElement[] = []
		const fetchAll = () => {
			const people = client.root.dataset.theme
			if (!isDressed(people)) return
			for (const piece of PIECES) kept.push(Object.assign(new Image(), { src: `/images/ui/${people}/${piece}.webp` }))
		}
		fetchAll()
		const seen = new MutationObserver(fetchAll)
		seen.observe(client.root, { attributes: true, attributeFilter: ['data-theme'] })
		return () => seen.disconnect()
	}
}

/**
 * A quarter larger than what fits 1600 by 900: the corner with the map takes a third of the height, the middle some less, and the rest is land.
 * On a very wide or high screen no larger than its shorter side lets it be
 */
const scale = ({ width, height }: { width: number; height: number }) => Math.min(3, Math.max(0.7, Math.min(width / 1600, height / 900) * 1.24))

/** What measures the game and mends it is there for who asks the page for it (`?tools`) */
const TOOLS = typeof location !== 'undefined' && new URLSearchParams(location.search).has('tools')

/** What of a unit is written under its bars: two rows, what a player decides by */
const SHOWN = new Set(['attackDamage', 'attackSpeed', 'attackRange', 'armor', 'magicResist', 'manaRegen', 'moveSpeed', 'sight'])

/** The interface in play, for `GameView.hud` */
export const hud = {
	// (until it is known who is played)
	theme: 'oak',
	scale,
	// (the numbers `art/ui/frames.py` paints the console by)
	// (the painted faces; who has none is shown live, and so is whoever speaks)
	portraits: 'picture',
	places: { consoleWidth: 1200, minimapWidth: 206 },
	minimap: { size: 200 },
	widgets: [consolePart],
	// (the boards of the console, solid wood and iron down to the screen's edge; the bars at the top but for their torn ends)
	covers: [
		{ part: '[data-minimap], [data-group-panel], [data-unit-sheet], [data-card-size]', inset: [4, -2, -16, -2] },
		{ part: '[data-plaque=start]', inset: [0, 60, 22, 0] },
		{ part: '[data-plaque=end]', inset: [0, 0, 22, 60] }
	],
	stats: (_entity, lines) => lines.filter(({ id }) => SHOWN.has(id)),
	// (what players look for, a page at a time; what is rarely touched is on the last, "More")
	settings: {
		pages: [
			{ id: 'sound', label: 'Sound', settings: ['masterVolume', 'musicVolume', 'effectsVolume', 'voiceVolume', 'ambienceVolume'] },
			{ id: 'picture', label: 'Picture', settings: ['quality', 'blood', 'screenShake', 'healthBars', 'teamColors', 'showFps', 'showFrameTimes'] },
			{ id: 'play', label: 'Play', settings: ['gameSpeed', 'scrollSpeed', 'edgeScroll', 'zoom', 'hints'] },
			{ id: 'reading', label: 'Reading', settings: ['subtitles', 'textSpeed', 'hudSize', 'motion', 'language'] }
		]
	},
	// what is a tool and no part of this world: each is still on its key, and leaving is in the menu
	outcome: ends,
	hide: ['lock', 'layoutButton', 'legendButton', 'quickCast', 'leave', ...(TOOLS ? [] : ['debugButton', 'stats', 'perf'])]
} satisfies GameView['hud']
