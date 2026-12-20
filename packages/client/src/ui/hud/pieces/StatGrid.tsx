import { type JSX, Show } from 'solid-js'
import { Key } from '@solid-primitives/keyed'
import { cn } from '#client/ui/kit/cn'
import { type HudTone, toneColor } from './looks'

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
	/** What it means, as its tooltip */
	hint?: string
	/** The colour of its number: a tone of the theme */
	tone?: HudTone | (string & {})
	/** Above or below what it was: coloured so, over its tone */
	change?: 'up' | 'down'
}

/**
 * Stats in a grid, two to a row by default: the short name, muted, and the number in its tone, side by side; or
 * `stacked`, the name in full in small capitals over its number (a unit's sheet). A hero's sheet, a unit's, or any
 * numbers of a game's
 *
 * @beta
 */
export function StatGrid(props: { rows: readonly StatRow[]; columns?: number; stacked?: boolean; class?: string }): JSX.Element {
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
			class={cn('grid whitespace-nowrap tabular-nums', props.stacked ? 'gap-x-3 gap-y-1.5' : 'gap-x-2.5 gap-y-1.5', props.class)}
			style={{ 'grid-template-columns': `repeat(${props.columns ?? 2}, minmax(0, 1fr))` }}
			data-stat-grid
		>
			<Key each={props.rows} by={(row) => row.id}>
				{(row) => (
					<div
						class={props.stacked ? 'grid min-w-0 gap-0.5' : 'flex items-baseline justify-between gap-2'}
						data-tip={row().hint ?? row().label}
						data-stat={row().id}
					>
						<Show
							when={props.stacked}
							fallback={
								<dt class='text-[9px] tracking-[0.05em] text-muted-foreground uppercase'>
									<Show when={row().short} fallback={row().label}>
										{row().short}
									</Show>
								</dt>
							}
						>
							<dt class='truncate font-display text-[8.5px] font-bold tracking-[0.1em] text-muted-foreground uppercase'>{row().label}</dt>
						</Show>
						<dd
							class={cn(
								'leading-none font-bold text-foreground [text-shadow:0_1px_2px_#000]',
								props.stacked ? 'truncate text-[14px]' : 'text-[12.5px]'
							)}
							style={{ color: color(row()) }}
						>
							{row().value}
						</dd>
					</div>
				)}
			</Key>
		</dl>
	)
}
