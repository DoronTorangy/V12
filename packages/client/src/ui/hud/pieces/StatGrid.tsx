import { type JSX, Show } from 'solid-js'
import { Key } from '@solid-primitives/keyed'
import { cn } from '#client/ui/kit/cn'
import { tip } from '#client/ui/kit/overlays'
import { Glyph } from './glyphs'
import { type HudTone, toneColor } from './looks'
import { TipCard } from './TipCard'

/** A line of a stat grid: what the HUD's model gives (`StatLine`), or a game's own @beta */
export interface StatRow {
	/** The stat's id, which keys the row */
	id: string
	/** Its name in full, and in short (`AD`): the grid shows the short one where there is one */
	label: string
	/** Its name in short (`AD`) */
	short?: string
	/** Its number, as text, already formatted */
	value: string
	/** The glyph that stands for it where the grid shows icons (`registerGlyph`): the one by its `id` when left out */
	glyph?: string
	/** What it means, as its tooltip */
	hint?: string
	/** The colour of its number: a tone of the theme */
	tone?: HudTone | (string & {})
	/** Above or below what it was: coloured so, over its tone */
	change?: 'up' | 'down'
}

/**
 * Stats in a grid, two to a row by default: the short name, muted, and the number in its tone, side by side; or
 * `icons`, a little picture in the place of the name (a unit's sheet), its name and what it means in its tooltip. A hero's
 * sheet, a unit's, or any numbers of a game's
 *
 * @beta
 */
export function StatGrid(props: { rows: readonly StatRow[]; columns?: number; icons?: boolean; class?: string }): JSX.Element {
	const glyph = (row: StatRow) => row.glyph ?? row.id
	const color = (row: StatRow) =>
		row.change === 'up'
			? 'var(--vg-stat-up)'
			: row.change === 'down'
				? 'var(--vg-stat-down)'
				: row.tone
					? (toneColor(row.tone as HudTone) ?? row.tone)
					: undefined
	return (
		<dl
			class={cn('grid whitespace-nowrap tabular-nums', props.icons ? 'gap-x-2 gap-y-1.5' : 'gap-x-2.5 gap-y-1.5', props.class)}
			style={{ 'grid-template-columns': `repeat(${props.columns ?? 2}, minmax(0, 1fr))` }}
			data-stat-grid
		>
			<Key each={props.rows} by={(row) => row.id}>
				{(row) => (
					<Show
						when={props.icons}
						fallback={
							<div class='flex items-baseline justify-between gap-2' data-tip={row().hint ?? row().label} data-stat={row().id}>
								<dt class='text-[9px] tracking-[0.05em] text-muted-foreground uppercase'>{row().short || row().label}</dt>
								<dd class='text-[12.5px] leading-none font-bold text-foreground [text-shadow:0_1px_2px_#000]' style={{ color: color(row()) }}>
									{row().value}
								</dd>
							</div>
						}
					>
						<div
							class='pointer-events-auto flex min-w-0 items-center gap-1.5'
							data-stat={row().id}
							ref={tip(
								() => (
									<TipCard name={row().label} glyph={glyph(row())}>
										<span class='whitespace-pre-line'>{row().hint}</span>
									</TipCard>
								),
								{ rich: true }
							)}
						>
							<dt class='flex flex-none items-center text-muted-foreground' aria-label={row().label}>
								<Glyph
									name={glyph(row())}
									size={17}
									fallback={<span class='text-[9px] tracking-[0.05em] uppercase'>{row().short || row().label}</span>}
								/>
							</dt>
							<dd class='truncate text-[16px] leading-none font-bold text-foreground [text-shadow:0_1px_2px_#000]' style={{ color: color(row()) }}>
								{row().value}
							</dd>
						</div>
					</Show>
				)}
			</Key>
		</dl>
	)
}
