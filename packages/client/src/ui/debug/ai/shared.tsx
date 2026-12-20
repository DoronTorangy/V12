import type { GoalReport } from '@v12-engine/engine/ai'
import { type JSX, Show } from 'solid-js'
import { cn } from '#client/ui/kit/cn'
import { Collapsible } from '#client/ui/kit/more.tsx'

/*
 * What the AI tab's parts share (design review U14: the tab a file per report): the look of a link and of what is said
 * quietly, how the tab writes the game's time, milliseconds, a goal's considerations and amounts, and a part that folds
 */

export const link = 'cursor-pointer text-accent underline decoration-dotted hover:text-foreground'

export const quiet = 'text-muted-foreground'

/** Seconds of the game as a clock: `3:07` */
export const clock = (seconds: number) => {
	const whole = Math.max(0, Math.floor(seconds))
	return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** Milliseconds as the tab writes them */
export const ms = (value: number | undefined) => (value === undefined ? '–' : `${value.toFixed(value < 1 ? 3 : 2)} ms`)

/** A goal's considerations in one line, for its tooltip */
export const tip = (goal: GoalReport) =>
	goal.considerations.length
		? goal.considerations
				.map((each) => (each.asked === false ? `${each.name}: not asked` : `${each.name}: ${round(each.value)} → ${each.curved.toFixed(2)}`))
				.join(' · ')
		: 'no considerations: it scores its weight'

export const round = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(2))

/** Amounts by resource in one line: `160 gold · 60 lumber`; nothing for none */
export const amounts = (cost: Record<string, number>) =>
	Object.entries(cost)
		.filter(([, amount]) => amount !== 0)
		.map(([kind, amount]) => `${Math.round(amount)} ${kind}`)
		.join(' · ') || 'nothing'

/** A part of the tab: a heading that opens and shuts it */
export function Part(props: { title: string; count?: number; shut?: boolean; own?: boolean; children: JSX.Element }) {
	return (
		<Collapsible.Root class='border-t border-border pt-1' defaultOpen={!props.shut}>
			<Collapsible.Trigger class={cn('text-[12px] font-bold', props.own ? 'text-accent' : 'text-foreground')}>
				<Collapsible.Indicator>▸</Collapsible.Indicator>
				{props.title}
				<Show when={props.count !== undefined}>
					<span class={cn(quiet, 'ml-1 font-normal')}>({props.count})</span>
				</Show>
				<Show when={props.own}>
					<span class={cn(quiet, 'ml-1 font-normal')}>(the module’s own)</span>
				</Show>
			</Collapsible.Trigger>
			<Collapsible.Content>{props.children}</Collapsible.Content>
		</Collapsible.Root>
	)
}
