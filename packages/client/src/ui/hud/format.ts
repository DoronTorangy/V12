import { button, panel } from '#client/ui/kit/classes'

/** What the panels of the HUD share: how numbers become widths, and the looks of their own keys */
export const percent = (value: number) => `${Math.max(0, Math.min(1, value)) * 100}%`

/**
 * The colours of a kit button and nothing else: for a key of the HUD laid out and sized by itself (a slot of a group,
 * a unit of the selection), so that it follows the theme as a button does
 */
export const face = (variant: 'default' | 'primary' | 'ghost' | 'danger' | 'chosen' = 'default') => button.definition.variants.variant[variant]

/** A button of the HUD that is a panel of its own: the ones by the corner, a hero, the line of dialog */
export const panelButton = (extra: string) => panel({ class: `pointer-events-auto hover:bg-none hover:bg-panel-raised ${extra}` })

/** The darkening over a key or a slot that is cooling down, from the bottom */
export const cooldown = 'pointer-events-none absolute inset-x-0 bottom-0 bg-shade/65'

/** A number in the corner of a key: how many are left, charges */
export const corner = 'absolute top-px right-[3px] text-[12px] font-bold text-foreground tabular-nums'

/** A loaf for food and a drop for mana: little pictures, so their light and dark ends stay as they are */
export const loaf =
	'inline-block size-3.5 flex-none rounded-[7px_7px_3px_3px] bg-[radial-gradient(circle_at_35%_25%,#ffd2a8,var(--vg-food)_50%,#8a4419)]'
export const drop =
	'inline-block size-[11px] flex-none rotate-45 rounded-[0_50%_50%_50%] bg-[radial-gradient(circle_at_60%_60%,#b9c8ff,var(--vg-mana)_55%,#1c2f8f)]'

/** What a stat that went up or down is coloured */
export const CHANGE = { up: 'text-stat-up', down: 'text-stat-down' }

/** Where a square button is when it is told where (`right`): alone at the top right of the HUD, as a game may put it */
export const placed = (right: string | undefined) => (right === undefined ? undefined : { position: 'absolute' as const, top: '10px', right })

/** The colour of a bar of health, by how much is left */
export const healthKind = (part: number) => (part > 0.6 ? 'health' : part > 0.3 ? 'health-mid' : 'health-low')

/** Minutes and seconds: 4:07 */
export const missionTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
