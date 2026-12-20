import type { GoalReport } from '@v12-engine/engine/ai'
import { For, Show } from 'solid-js'
import { Button, Meter } from '#client/ui/kit/index'
import { cn } from '#client/ui/kit/cn'
import { Collapsible } from '#client/ui/kit/more.tsx'
import { link, quiet, clock, tip, round } from './shared'

/** One goal: its bar, its score, whether it runs and why not; opened, its considerations and what it holds */
export function Goal(props: { goal: GoalReport; top: number; seconds: (tick: number) => number; now: number; select: (ids: number[]) => void }) {
	const goal = () => props.goal
	const state = () => (goal().picked ? 'runs' : (goal().why ?? (goal().score > 0 ? 'scores too little' : 'vetoed')))
	return (
		<li data-ai-goal={goal().id}>
			<Collapsible.Root>
				<Collapsible.Trigger class='grid w-full grid-cols-[1fr_auto] items-baseline gap-x-2 text-left' data-tip={tip(goal())}>
					<span class={cn('truncate', goal().picked ? 'font-bold text-accent' : 'text-foreground')}>
						{goal().id}
						{goal().urgent ? <span class='ml-1 text-danger'>urgent</span> : null}
						<span class={cn(quiet, 'ml-1 font-normal')}>{state()}</span>
					</span>
					<span class='tabular-nums'>{goal().score.toFixed(2)}</span>
					<Meter class='col-span-2' size='sm' value={goal().score} max={props.top} kind={goal().picked ? 'accent' : 'progress'} />
				</Collapsible.Trigger>
				<Collapsible.Content>
					<dl class='mt-0.5 grid grid-cols-[1fr_auto_auto] gap-x-2 pl-1.5 tabular-nums'>
						<For each={goal().considerations}>
							{(each) => (
								<>
									<dt class={each.asked === false ? quiet : ''}>{each.name}</dt>
									<dd class={quiet}>{each.asked === false ? 'not asked' : round(each.value)}</dd>
									<dd>{each.asked === false ? '' : each.curved.toFixed(2)}</dd>
								</>
							)}
						</For>
					</dl>
					<Show when={goal().held}>
						{(held) => (
							<p class='pl-1.5 tabular-nums'>
								holds{' '}
								<Button variant='bare' class={link} tip='Select them' onClick={() => props.select(held().ids)}>
									{held().units === 1 ? '1 unit' : `${held().units} units`}
								</Button>{' '}
								<span class={quiet}>
									(strength {Math.round(held().strength)}) since {clock(props.seconds(held().since))}
									{props.seconds(held().until) > props.now ? `, committed until ${clock(props.seconds(held().until))}` : ''}
								</span>
							</p>
						)}
					</Show>
				</Collapsible.Content>
			</Collapsible.Root>
		</li>
	)
}
