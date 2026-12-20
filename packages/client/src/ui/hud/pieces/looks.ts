import { variants } from '#client/ui/kit/cn'

/*
 * The looks of the HUD's pieces, as functions that give Tailwind classes (as the kit's are): what the pieces use, and
 * what a game's own HUD uses to look the same. Every colour is a theme variable, so all of it follows the theme.
 */

/** What a piece is coloured by: a meaning, which is a colour of the theme @beta */
export type HudTone =
	| 'health'
	| 'health-mid'
	| 'health-low'
	| 'mana'
	| 'xp'
	| 'progress'
	| 'accent'
	| 'danger'
	| 'success'
	| 'gold'
	| 'muted'
	| 'physical'
	| 'magic'
	| 'defense'
	| 'resist'

/** The colour of a tone, as CSS: a theme variable @beta */
export const toneColor = (tone: HudTone): string =>
	({
		health: 'var(--vg-health-high)',
		'health-mid': 'var(--vg-health-mid)',
		'health-low': 'var(--vg-health-low)',
		mana: 'var(--vg-mana)',
		xp: 'var(--vg-xp)',
		progress: 'var(--vg-progress)',
		accent: 'var(--vg-accent)',
		danger: 'var(--vg-danger)',
		success: 'var(--vg-success)',
		gold: 'var(--vg-gold)',
		muted: 'var(--vg-muted-foreground)',
		physical: 'var(--vg-tone-physical)',
		magic: 'var(--vg-tone-magic)',
		defense: 'var(--vg-tone-defense)',
		resist: 'var(--vg-tone-resist)'
	})[tone]

/** The tone of health by how much is left of it (0..1): green, then yellow, then red @beta */
export const healthTone = (part: number): HudTone => (part > 0.5 ? 'health' : part > 0.25 ? 'health-mid' : 'health-low')

/**
 * A frame of the HUD, cast in the skin's metal (`.vg-frame`, the theme's `metal` and `texture`): `panel` the big ones
 * (what is selected, the card, the minimap), with its ornaments on its corners where it is drawn with `Corners`;
 * `tile` a small face with a picture (`.vg-tile`, its colour `--vg-tint`); `tab` a crest hanging from the top (the
 * clock); `bar` a plaque along an edge (the top bar)
 *
 * @beta
 */
export const frame = variants({
	base: 'pointer-events-auto text-foreground',
	variants: {
		kind: {
			panel: 'vg-frame',
			tile: 'vg-tile',
			tab: 'vg-frame border-t-0',
			bar: 'vg-frame border-x-0 border-t-0'
		}
	},
	defaults: { kind: 'panel' }
})

/** A round badge on the corner of something: a level in a black coin rimmed in the metal, points to spend, a count @beta */
export const badge = variants({
	base: 'pointer-events-none vg-level',
	variants: {
		tone: { accent: '', gold: 'border-gold text-gold', muted: 'border-faint-foreground text-muted-foreground' },
		size: { sm: 'size-[15px] border text-[9px]', md: 'size-[20px] text-[11px]', lg: 'size-[32px] border-[2.5px] text-[15px]' }
	},
	defaults: { tone: 'accent', size: 'md' }
})

/** The key something is on, in its corner: Q, F1, 3 @beta */
export const keyCap = 'pointer-events-none absolute top-[2px] left-[3px] text-[10px] vg-key-letter'

/** Text over the map, readable on whatever is under it */
export const overMap = '[text-shadow:0_1px_2px_var(--vg-shade),0_0_6px_var(--vg-shade)]'

/**
 * What a piece of the cluster at the top right stands on where the console is centred (`HudConsole`): a small shade as
 * wide as its words, no bar @beta
 */
export const clusterPill =
	'rounded-full border border-[color-mix(in_srgb,var(--vg-edge)_55%,transparent)] bg-[color-mix(in_srgb,var(--vg-panel-deep)_80%,transparent)] shadow-[0_2px_10px_var(--vg-shade)]'
