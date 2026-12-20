/*
 * The looks of the editor's own panels that more than one of them uses, as Tailwind classes: its buttons, what is
 * picked among them, its fields and headings. The editor's alone (a game's interface has the kit's, `classes`).
 * Tailwind finds classes by reading the source, so they are always whole words here, never put together.
 */

/**
 * A dark button with a fine edge, lighter under the pointer
 *
 * @beta
 */
export const button =
	'rounded-panel border border-border bg-panel-deep transition-colors hover:border-border-strong hover:bg-panel-raised disabled:opacity-40 disabled:hover:border-border disabled:hover:bg-panel-deep'

/**
 * The same for what is picked: tinted with the accent, its edge and text
 *
 * @beta
 */
export const chosen = 'border-accent-line! bg-accent-soft! text-accent'

/**
 * Text fields, numbers and lists to pick from
 *
 * @beta
 */
export const field = 'rounded-panel border border-border bg-panel-deep px-2 py-1 outline-none select-text focus:border-accent-line'

/**
 * The heading of a section of a panel: small capitals, faint
 *
 * @beta
 */
export const heading = 'text-[11px] leading-[normal] font-bold tracking-[0.08em] text-faint-foreground uppercase'

/**
 * What explains, in small dim letters
 *
 * @beta
 */
export const note = 'text-[12px] text-faint-foreground'
