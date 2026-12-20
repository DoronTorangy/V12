/*
 * The look of the interface as CSS variables, the way shadcn/ui does it: every colour, edge, face and typeface of the
 * HUD, the menus and the editor is a variable (`--vg-panel`, `--vg-accent`, ...), Tailwind's colours are those variables
 * (`bg-panel`, `text-accent`, see `packages/client/src/ui/tailwind.css`), and a theme is values for some of them. A game names one, or
 * gives its own values, or works them out in code (`GameView.hud.theme`); code changes it while the game runs
 * (`client.theme`), and anyone can add one (`registerTheme`).
 */

/**
 * Every variable of the interface's look, by its name without the `--`. Colours are CSS colours
 *
 * @beta
 */
export interface Tokens {
	/** Behind everything: the page */
	background: string
	/** Text, and what is drawn on panels */
	foreground: string
	/** Text that explains, and what is not to stand out */
	'muted-foreground': string
	/** Fainter still: section labels, hints, what is off */
	'faint-foreground': string
	/** The face of a panel, from its top... */
	panel: string
	/** ...to its bottom, and the darkest of fields and buttons */
	'panel-deep': string
	/** What stands out of a panel: a button under the pointer, a raised part */
	'panel-raised': string
	/** The edge of buttons and fields */
	border: string
	/** A stronger edge: what floats, what the pointer is over */
	'border-strong': string
	/** The fine edge inside every panel */
	edge: string
	/** The dark line around panels, and their shadow */
	shade: string
	/** What is picked, headings, what the pointer is over */
	accent: string
	/** The same, quieter: edges, scroll bars */
	'accent-dim': string
	/** Text on a face of the accent's colour */
	'accent-foreground': string
	/** Around what has the keyboard */
	ring: string
	/** The edge of what is selected */
	selected: string
	/** What is wrong, and what is lost */
	danger: string
	/** What may be wrong */
	warning: string
	/** What went well */
	success: string
	/** The color of the gold in the HUD: the resource bar's chip and numbers */
	gold: string
	/** The color of the food (supply) in the HUD's resource bar */
	food: string
	/** The color of a health bar that is nearly full */
	'health-high': string
	/** The color of a health bar that is half full */
	'health-mid': string
	/** The color of a health bar that is nearly empty */
	'health-low': string
	/** The color of a progress bar: construction, training, research */
	progress: string
	/** The color of the mana bar */
	mana: string
	/** The color of the experience bar */
	xp: string
	/** A stat that goes up, or down */
	'stat-up': string
	/** The color of a stat that went down */
	'stat-down': string
	/** What a stat line is about, coloured so (`StatLine.tone`): physical damage, magic, holding off blows, holding off magic */
	'tone-physical': string
	/** The color of a stat line about magic damage (`StatLine.tone` `magic`) */
	'tone-magic': string
	/** The color of a stat line about holding off blows (`defense`) */
	'tone-defense': string
	/** The color of a stat line about holding off magic (`resist`) */
	'tone-resist': string
	/** The raised face of a key of the command card, from its lit top left to its dark bottom right... */
	'key-face-top': string
	/** The middle of the raised face of a command-card key */
	'key-face-mid': string
	/** The lower end of the raised face of a command-card key */
	'key-face-bottom': string
	/** ...and under the pointer */
	'key-hover-top': string
	/** The middle of a key's face under the pointer */
	'key-hover-mid': string
	/** The lower end of a key's face under the pointer */
	'key-hover-bottom': string
	/**
	 * The metal the HUD's frames are cast in, from where the light falls on it... (the edge inside a frame, the lit top
	 * of a plaque, a hero's name)
	 */
	'metal-light': string
	/** ...its body (a frame's border, the edge of a key)... */
	metal: string
	/** ...and where it is in shadow (the foot of a plaque, the edge of a bar) */
	'metal-dark': string
	/** The face behind a frame of the HUD, under its texture: near black, a little of the skin's colour in it */
	'frame-face': string
	/**
	 * The texture over a frame's face, as a CSS background image (a URL, a gradient, several of them), or `none`: the
	 * grain of leather, stone or bark
	 */
	texture: string
	/** The colour of the keys written on the HUD's keys (Q, F1, M) and of what is ready to take: a point to learn, a level */
	'key-letter': string
	/** The gem set in the HUD's metal: the one under the clock */
	gem: string
	/**
	 * The shape of the ornament on a frame's corners, as a CSS `clip-path` (`polygon(50% 0, 100% 50%, 50% 100%, 0 50%)`, a
	 * diamond), of a square pointing up and out of the corner. `none` for no ornament
	 */
	ornament: string
	/** How round corners are: `0px` for the square ones of the classic RTS look */
	radius: string
	/** Typefaces: of headings and titles, and of everything else */
	'typeface-display': string
	/** The typeface of everything besides headings, numbers and code, as a CSS font family */
	'typeface-text': string
	/** Of numbers, keys and code */
	'typeface-mono': string
	/** How much the interface moves: 1 as it is, 0 for no motion at all, 2 for twice as slow. A number, as a string */
	motion: string
}

/**
 * The name of a token of the theme: `radius`, `accent`, `typeface-text`...
 *
 * @beta
 */
export type TokenName = keyof Tokens

/**
 * How a game gives its look: a theme by name, values over the default one, or values worked out from it
 *
 * @beta
 */
export type ThemeSpec = string | Partial<Tokens> | ((base: Readonly<Tokens>) => Partial<Tokens>)

/** The grain over a frame's face (`Tokens.texture`): fine noise, a little warm, as dark leather or stone has */
const GRAIN =
	"url('data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%27180%27 height=%27180%27%3E%3Cfilter id=%27g%27%3E%3CfeTurbulence type=%27fractalNoise%27 baseFrequency=%27.8%27 numOctaves=%273%27 stitchTiles=%27stitch%27/%3E%3CfeColorMatrix values=%270 0 0 0 1 0 0 0 0 .92 0 0 0 0 .78 0 0 0 .09 0%27/%3E%3C/filter%3E%3Crect width=%27100%25%27 height=%27100%25%27 filter=%27url(%23g)%27/%3E%3C/svg%3E')"

/** The ornaments of the frames' corners (`Tokens.ornament`): a diamond, a claw, a star of four points, a leaf */
const ORNAMENTS = {
	diamond: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
	claw: 'polygon(50% 0, 64% 58%, 100% 100%, 50% 76%, 0 100%, 36% 58%)',
	star: 'polygon(50% 0, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0 50%, 38% 38%)',
	leaf: 'polygon(50% 0, 86% 38%, 50% 100%, 14% 38%)'
} as const

/** The look the HUD had first: dark stone, a bronze edge, parchment text, square corners, Alegreya. The theme `stone` @beta */
export const stoneTheme: Readonly<Tokens> = Object.freeze({
	background: '#000000',
	foreground: '#ece1c6',
	'muted-foreground': '#a89f8a',
	'faint-foreground': '#7a7262',
	panel: '#262a30',
	'panel-deep': '#16181c',
	'panel-raised': '#3a4048',
	border: '#3a4048',
	'border-strong': '#4a515b',
	edge: '#a9843f',
	shade: '#000000',
	accent: '#e0bd6f',
	'accent-dim': '#a9843f',
	'accent-foreground': '#1b1407',
	ring: '#e0bd6f',
	selected: '#3fd13a',
	danger: '#ff6b57',
	warning: '#e9a35b',
	success: '#7fe07a',
	gold: '#f4c542',
	food: '#e58a4e',
	'health-high': '#3fd13a',
	'health-mid': '#e8c22c',
	'health-low': '#e2412f',
	progress: '#5ab4ff',
	mana: '#4b6fff',
	xp: '#b072ff',
	'stat-up': '#7fe07a',
	'stat-down': '#f0776a',
	'tone-physical': '#e8a05c',
	'tone-magic': '#b99cf2',
	'tone-defense': '#e0c070',
	'tone-resist': '#8cbcf0',
	'key-face-top': '#4a515b',
	'key-face-mid': '#2b3037',
	'key-face-bottom': '#1d2025',
	'key-hover-top': '#5b636f',
	'key-hover-mid': '#353b44',
	'key-hover-bottom': '#23272d',
	'metal-light': '#e0bd6f',
	metal: '#a9843f',
	'metal-dark': '#3a2a12',
	'frame-face': '#16181c',
	texture: 'none',
	'key-letter': '#e0bd6f',
	gem: '#5ab4ff',
	ornament: 'none',
	radius: '0px',
	'typeface-display': "'Alegreya', Georgia, serif",
	'typeface-text': "'Alegreya Sans', 'Segoe UI', sans-serif",
	'typeface-mono': "ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
	motion: '1'
})

/**
 * The engine's look: a deep navy, a fine gold edge with a black line outside it, warm parchment text, round corners,
 * Cinzel for names and titles and Barlow Semi Condensed for the rest. The same as `packages/client/src/ui/tailwind.css`
 * says before any code runs
 *
 * @beta
 */
export const classicTheme: Readonly<Tokens> = Object.freeze({
	...stoneTheme,
	foreground: '#f1e8cf',
	'muted-foreground': '#c9bb94',
	'faint-foreground': '#7a7058',
	panel: '#141a22',
	'panel-deep': '#0d1218',
	'panel-raised': '#1f2733',
	border: '#4a3c25',
	'border-strong': '#6e5631',
	edge: '#6e5631',
	accent: '#c8aa6e',
	'accent-dim': '#8a6d3b',
	ring: '#e2c27a',
	selected: '#e2c27a',
	danger: '#e0574c',
	warning: '#e0a030',
	success: '#6fbf5a',
	gold: '#e7b94a',
	'health-high': '#3fa34d',
	'health-mid': '#e0a030',
	'health-low': '#d9443a',
	progress: '#5b93e0',
	mana: '#3a74d0',
	xp: '#8f7ad8',
	'stat-up': '#8fd47e',
	'stat-down': '#f08a80',
	'key-face-top': '#232b37',
	'key-face-mid': '#1a2029',
	'key-face-bottom': '#141922',
	'key-hover-top': '#2c3644',
	'key-hover-mid': '#222a36',
	'key-hover-bottom': '#19202a',
	// gold: the skin `gilded`
	'metal-light': '#f6dc8c',
	metal: '#a87a22',
	'metal-dark': '#3e2c0e',
	'frame-face': '#0d0c0a',
	texture: GRAIN,
	'key-letter': '#ffd36a',
	gem: '#5a9cf0',
	ornament: ORNAMENTS.diamond,
	radius: '6px',
	'typeface-display': "'Cinzel', Georgia, serif",
	'typeface-text': "'Barlow Semi Condensed', 'Segoe UI', sans-serif"
})

/**
 * The HUD's skins: the same frames cast in another metal, the words over them a little of its colour, its own gem,
 * its own ornament on the corners. `gilded` is the engine's own (gold and a diamond, `classic`); `iron` dark iron and a
 * red gem, claws; `bone` old bone and a green gem, stars; `jade` green bronze and a violet gem, leaves. A race names
 * one as its look (`RaceLook.theme`), so the HUD is in the metal of the side its player plays
 *
 * @beta
 */
export const skins: Readonly<Record<'gilded' | 'iron' | 'bone' | 'jade', Readonly<Tokens>>> = Object.freeze({
	gilded: classicTheme,
	iron: Object.freeze({
		...classicTheme,
		foreground: '#f6e8d2',
		'muted-foreground': '#dcc4aa',
		'metal-light': '#e2dccd',
		metal: '#6e665c',
		'metal-dark': '#26201c',
		'frame-face': '#0e0d0d',
		'key-letter': '#ffa07a',
		gem: '#e0533a',
		ornament: ORNAMENTS.claw,
		accent: '#e2c8a8',
		'accent-dim': '#8a6e58',
		ring: '#ffa07a',
		selected: '#ffa07a'
	}),
	bone: Object.freeze({
		...classicTheme,
		foreground: '#ece7f4',
		'muted-foreground': '#c4bad2',
		'metal-light': '#ebe2c6',
		metal: '#7c7056',
		'metal-dark': '#211a26',
		'frame-face': '#0e0c11',
		'key-letter': '#c2f7a8',
		gem: '#86e06a',
		ornament: ORNAMENTS.star,
		accent: '#d8cfe8',
		'accent-dim': '#7c7056',
		ring: '#c2f7a8',
		selected: '#c2f7a8'
	}),
	jade: Object.freeze({
		...classicTheme,
		foreground: '#eaf5f0',
		'muted-foreground': '#b6d6cc',
		'metal-light': '#caf2e6',
		metal: '#3f7f70',
		'metal-dark': '#12302a',
		'frame-face': '#0a1110',
		'key-letter': '#a6f3df',
		gem: '#b39cff',
		ornament: ORNAMENTS.leaf,
		accent: '#b8e8da',
		'accent-dim': '#3f7f70',
		ring: '#a6f3df',
		selected: '#a6f3df'
	})
})

/** The HUD's frames of a theme (`Tokens.metal` and the rest): what a theme of the editor's takes of the engine's */
const framesOf = (theme: Readonly<Tokens>): Partial<Tokens> => ({
	'metal-light': theme['metal-light'],
	metal: theme.metal,
	'metal-dark': theme['metal-dark'],
	'frame-face': theme['frame-face'],
	texture: theme.texture,
	'key-letter': theme['key-letter'],
	gem: theme.gem,
	ornament: theme.ornament
})

/**
 * The map editor's look (its Dark theme): the same as the editor's stylesheet (`@v12-engine/editor`, `src/ui/editor.css`) says under `[data-theme='editor']`
 *
 * @beta
 */
export const editorTheme: Readonly<Tokens> = Object.freeze({
	...stoneTheme,
	// a game test-played in the editor has the engine's HUD frames
	...framesOf(classicTheme),
	background: '#0f1115',
	foreground: '#ece6d6',
	'muted-foreground': '#aaa493',
	'faint-foreground': '#777264',
	panel: '#1d2027',
	'panel-deep': '#14161b',
	'panel-raised': '#282c35',
	border: '#2e333c',
	'border-strong': '#454c58',
	edge: '#2e333c',
	accent: '#e2b968',
	'accent-dim': '#e2b9688c',
	'accent-foreground': '#1b1407',
	ring: '#e2b968',
	selected: '#5bb26e',
	danger: '#e25c52',
	warning: '#e6a33e',
	success: '#5bb26e',
	radius: '4px',
	'typeface-text': "'Alegreya Sans', system-ui, sans-serif"
})

/**
 * The map editor in daylight (its Light theme), as the editor's `editor.css` says under `[data-editor-theme='light']`
 *
 * @beta
 */
export const editorLightTheme: Readonly<Tokens> = Object.freeze({
	...editorTheme,
	background: '#d9d5cc',
	foreground: '#24221d',
	'muted-foreground': '#5c584f',
	'faint-foreground': '#857f73',
	panel: '#f4f1ea',
	'panel-deep': '#e6e2d8',
	'panel-raised': '#e9e5db',
	border: '#cfc9bc',
	'border-strong': '#aea697',
	edge: '#cfc9bc',
	shade: '#00000040',
	accent: '#8a5d0b',
	'accent-dim': '#8a5d0b8c',
	'accent-foreground': '#fffaf0',
	ring: '#8a5d0b',
	selected: '#2e8a45',
	danger: '#c0392b',
	warning: '#a8640f',
	success: '#2e8a45',
	'stat-up': '#2e8a45',
	'stat-down': '#c0392b',
	'key-face-top': '#fbf9f4',
	'key-face-mid': '#efebe2',
	'key-face-bottom': '#e2ddd2',
	'key-hover-top': '#ffffff',
	'key-hover-mid': '#f5f2ea',
	'key-hover-bottom': '#e9e5db'
})

/**
 * The map editor in carved wood and gold (its Classic theme), as the editor's `editor.css` says under `[data-editor-theme='classic']`
 *
 * @beta
 */
export const editorClassicTheme: Readonly<Tokens> = Object.freeze({
	...editorTheme,
	background: '#0a0806',
	foreground: '#f2e6c4',
	'muted-foreground': '#bba77c',
	'faint-foreground': '#857552',
	panel: '#2a1e14',
	'panel-deep': '#170f09',
	'panel-raised': '#3f2d1d',
	border: '#5a4128',
	'border-strong': '#7d5c36',
	edge: '#b8902f',
	shade: '#000000',
	accent: '#ffcc00',
	'accent-dim': '#a8841a',
	'accent-foreground': '#1c1204',
	ring: '#ffcc00',
	selected: '#3fd13a',
	danger: '#ff4a3a',
	warning: '#ff9f1a',
	success: '#3fd13a',
	'key-face-top': '#5b4329',
	'key-face-mid': '#3a2a19',
	'key-face-bottom': '#21170d',
	'key-hover-top': '#6e5233',
	'key-hover-mid': '#47331e',
	'key-hover-bottom': '#2a1d10',
	radius: '0px',
	'typeface-display': "'Alegreya', Georgia, serif",
	'typeface-text': "'Alegreya Sans', 'Segoe UI', sans-serif"
})

/**
 * The map editor in black and orange (its Orange theme): tweakcn's Orange Theme, dark, as the editor's `editor.css` says under
 * `[data-editor-theme='orange']`. Its typefaces where they are installed, the system's otherwise
 *
 * @beta
 */
export const editorOrangeTheme: Readonly<Tokens> = Object.freeze({
	...editorTheme,
	background: '#000000',
	foreground: '#ffffff',
	'muted-foreground': '#a4a4a4',
	'faint-foreground': '#747474',
	panel: '#121212',
	'panel-deep': '#090909',
	'panel-raised': '#1d1d1d',
	border: '#242424',
	'border-strong': '#333333',
	edge: '#242424',
	accent: '#f54900',
	'accent-dim': '#f549008c',
	'accent-foreground': '#ffffff',
	ring: '#a4a4a4',
	danger: '#ff5b5b',
	warning: '#ffae04',
	'key-face-top': '#333333',
	'key-face-mid': '#1d1d1d',
	'key-face-bottom': '#121212',
	'key-hover-top': '#404040',
	'key-hover-mid': '#262626',
	'key-hover-bottom': '#1a1a1a',
	radius: '8px',
	'typeface-display': "'Google Sans Flex', ui-sans-serif, system-ui, sans-serif",
	'typeface-text': "'Google Sans Flex', ui-sans-serif, system-ui, sans-serif",
	'typeface-mono': "'Geist Mono', ui-monospace, monospace"
})

const themes = new Map<string, Readonly<Tokens>>([
	['classic', classicTheme],
	// the HUD's skins: its frames in gold (the engine's own), dark iron, old bone, green bronze
	['gilded', skins.gilded],
	['iron', skins.iron],
	['bone', skins.bone],
	['jade', skins.jade],
	// the HUD's first look: stone, bronze, square corners, Alegreya
	['stone', stoneTheme],
	// moonlight and silver: the same shapes, cold
	[
		'moonlight',
		Object.freeze({
			...classicTheme,
			foreground: '#dfe6f5',
			'muted-foreground': '#8f9ab3',
			'faint-foreground': '#646d85',
			panel: '#1f2333',
			'panel-deep': '#11131e',
			'panel-raised': '#2f3550',
			border: '#2f3550',
			'border-strong': '#3f4566',
			edge: '#7a6fc4',
			accent: '#b9a8ff',
			'accent-dim': '#7a6fc4',
			ring: '#b9a8ff',
			'metal-light': '#e4e0ff',
			metal: '#7a6fc4',
			'metal-dark': '#262a40',
			'frame-face': '#0b0c14',
			'key-letter': '#c9bdff',
			gem: '#9fd0ff',
			'key-face-top': '#3f4566',
			'key-face-mid': '#262a40',
			'key-face-bottom': '#181b2a',
			'key-hover-top': '#4f5680',
			'key-hover-mid': '#30354f',
			'key-hover-bottom': '#1e2133'
		})
	],
	// plain and modern: grey panels, rounded, a blue accent and an everyday typeface
	[
		'plain',
		Object.freeze({
			...classicTheme,
			background: '#0b0d10',
			foreground: '#e8eaed',
			'muted-foreground': '#9aa0a6',
			'faint-foreground': '#6f757b',
			panel: '#202124',
			'panel-deep': '#17181a',
			'panel-raised': '#303134',
			border: '#3c4043',
			'border-strong': '#5f6368',
			edge: '#3c4043',
			accent: '#8ab4f8',
			'accent-dim': '#5f86c4',
			'accent-foreground': '#0b1a33',
			ring: '#8ab4f8',
			'key-face-top': '#3c4043',
			'key-face-mid': '#2d2f31',
			'key-face-bottom': '#232426',
			'key-hover-top': '#4a4e52',
			'key-hover-mid': '#36393c',
			'key-hover-bottom': '#2a2c2e',
			radius: '6px',
			'typeface-display': "'Segoe UI', system-ui, sans-serif",
			'typeface-text': "'Segoe UI', system-ui, sans-serif"
		})
	],
	// the map editor's: flat dark panels, fine edges, a gold accent, small rounded corners
	['editor', editorTheme],
	// the editor in daylight: paper panels, ink text, the gold darkened to read on them
	['editor-light', editorLightTheme],
	// the editor as the classic map editors: carved dark wood and stone, gold trim, square corners, the gold of its text
	['editor-classic', editorClassicTheme],
	// the editor in black and orange: tweakcn's Orange Theme
	['editor-orange', editorOrangeTheme]
])

/**
 * Adds a theme anyone can then name: its values over those of `base` (`classic`, the engine's, when left out)
 *
 * @beta
 */
export function registerTheme(name: string, tokens: Partial<Tokens>, base = 'classic'): void {
	themes.set(name, Object.freeze({ ...themeNamed(base), ...tokens }))
}

/**
 * A theme by name. Throws for one nobody added, saying which there are
 *
 * @beta
 */
export function themeNamed(name: string): Readonly<Tokens> {
	const theme = themes.get(name)
	if (!theme) throw new Error(`There is no theme "${name}". There are: ${[...themes.keys()].join(', ')}`)
	return theme
}

/**
 * The names of the themes there are
 *
 * @internal
 */
export function themeNames(): string[] {
	return [...themes.keys()]
}

/**
 * What a spec comes to, over a theme it starts from
 *
 * @internal
 */
export function resolveTheme(spec: ThemeSpec | undefined, base: Readonly<Tokens> = classicTheme): { name?: string; tokens: Tokens } {
	if (spec === undefined) return { tokens: { ...base } }
	if (typeof spec === 'string') return { name: spec, tokens: { ...themeNamed(spec) } }
	return { tokens: { ...base, ...(typeof spec === 'function' ? spec(base) : spec) } }
}

/**
 * Writes values onto an element as its variables: what is under it looks that way
 *
 * @beta
 */
export function applyTokens(element: HTMLElement, tokens: Partial<Tokens>): void {
	for (const [name, value] of Object.entries(tokens)) if (value !== undefined) element.style.setProperty(`--vg-${name}`, value)
}

/**
 * Takes the variables written by `applyTokens` off an element again
 *
 * @beta
 */
export function clearTokens(element: HTMLElement, names: Iterable<string> = Object.keys(classicTheme)): void {
	for (const name of names) element.style.removeProperty(`--vg-${name}`)
}

/**
 * The look of the interface while a game (or the editor) is on: the theme it started with, and what code changed
 * since. It writes onto an element, the game's own (its tooltips, menus and dialogs are in it too), or the whole page
 * when given none (`document.documentElement`), and takes it all off again when the game ends (`dispose`)
 *
 * @beta
 */
export class ThemeControl {
	private name?: string
	private tokens: Tokens
	private readonly listeners = new Set<(tokens: Readonly<Tokens>) => void>()

	constructor(
		/** What the game asked for (`GameView.hud.theme`) */
		private readonly initial: ThemeSpec | undefined,
		private readonly element: HTMLElement | undefined = typeof document === 'undefined' ? undefined : document.documentElement
	) {
		const start = resolveTheme(initial)
		this.name = start.name
		this.tokens = start.tokens
		this.write()
	}

	/** The values the interface has now */
	get(): Readonly<Tokens> {
		return this.tokens
	}

	/** The name of the theme it is in, when it is one by name with nothing changed since */
	get current(): string | undefined {
		return this.name
	}

	/**
	 * Changes the look: to a theme by name, or values over what it is now (`{ accent: '#7fe07a' }`), or values worked
	 * out from what it is now
	 */
	set(spec: ThemeSpec): void {
		const next = resolveTheme(spec, this.tokens)
		this.name = next.name
		this.tokens = next.tokens
		this.write()
	}

	/** Back to what the game started with */
	reset(): void {
		const start = resolveTheme(this.initial)
		this.name = start.name
		this.tokens = start.tokens
		this.write()
	}

	/** Calls back whenever the look changes, until what this gives back is called */
	onChange(listener: (tokens: Readonly<Tokens>) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/** Takes the look off the page: it is what `packages/client/src/ui/tailwind.css` says again */
	dispose(): void {
		if (this.element) {
			clearTokens(this.element)
			delete this.element.dataset.theme
		}
		this.listeners.clear()
	}

	private write(): void {
		if (this.element) {
			// only what differs from the stylesheet's own: the page stays as light to style as it was
			const changed: Partial<Tokens> = {}
			for (const name of Object.keys(this.tokens) as TokenName[]) {
				if (this.tokens[name] !== classicTheme[name]) changed[name] = this.tokens[name]
			}
			clearTokens(this.element)
			applyTokens(this.element, changed)
			if (this.name) this.element.dataset.theme = this.name
			else delete this.element.dataset.theme
		}
		for (const listener of this.listeners) listener(this.tokens)
	}
}
