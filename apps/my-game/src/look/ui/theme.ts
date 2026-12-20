import type { Tokens } from '@v12-engine/client'
import { registerTheme, skins } from '@v12-engine/client/kit'

/*
 * The `warden` theme (`book-two.md` D18, §7b): the client's variables in the Lowmarch's palette, over its `stone` (the
 * HUD's first look: stone panels, square corners). Oiled leather and dark stone for panels, brass for edges, parchment
 * for words, the Hearth's gold for what is picked and what matters, the console's frames in brass (the client's `gilded`
 * skin's shapes, in the Lowmarch's metal); the Aldaren's grey-blue in the keys' faces;
 * Alegreya for names and titles (the client ships it), Alegreya Sans to read, Barlow Semi Condensed for numbers
 */

/** The theme's values, as the client's variables have them (`Tokens`) */
export const WARDEN: Partial<Tokens> = {
	background: '#050607',
	foreground: '#ecdcb6',
	'muted-foreground': '#b2a387',
	'faint-foreground': '#7d7262',
	panel: '#2a2420',
	'panel-deep': '#17130f',
	'panel-raised': '#3a322b',
	border: '#4a3f33',
	'border-strong': '#7a5a22',
	edge: '#c9a14e',
	shade: '#000000',
	accent: '#ffc46a',
	'accent-dim': '#c9a14e',
	'accent-foreground': '#1b1407',
	ring: '#ffc46a',
	gold: '#f0c24e',
	food: '#d9a35a',
	progress: '#e8b04a',
	'key-face-top': '#4d5664',
	'key-face-mid': '#2d333c',
	'key-face-bottom': '#1c2027',
	'key-hover-top': '#5f6a7a',
	'key-hover-mid': '#373e48',
	'key-hover-bottom': '#232831',
	// the console's frames in the Hearth's brass, on dark leather, a diamond on their corners, the Hearth's fire in the clock's gem
	'metal-light': '#ecd08a',
	metal: '#9a7428',
	'metal-dark': '#33240d',
	'frame-face': '#120f0c',
	texture: skins.gilded.texture,
	'key-letter': '#ffc46a',
	gem: '#ff9a3a',
	ornament: skins.gilded.ornament,
	radius: '0px',
	'typeface-display': "'Alegreya', 'Cinzel', Georgia, serif",
	'typeface-text': "'Alegreya Sans', 'Barlow Semi Condensed', system-ui, sans-serif"
}

/** The theme's name, as the view says it (`GameView.hud.theme`) */
export const THEME = 'warden'

registerTheme(THEME, WARDEN, 'stone')
