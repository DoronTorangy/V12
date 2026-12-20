import type { SquadReport } from '@v12-engine/engine/ai'
import { Show } from 'solid-js'
import { Button } from '#client/ui/kit/index'
import { cn } from '#client/ui/kit/cn'
import { link, quiet, clock } from './shared'

/** One squad: its name and owner, its units (a click selects them), its task, where it goes, its last change */
export function Squad(props: {
	squad: SquadReport
	seconds: (tick: number) => number
	select: (ids: number[]) => void
	look: (at: [number, number]) => void
}) {
	const squad = () => props.squad
	const task = () => squad().task
	return (
		<li class='grid gap-0.5' data-ai-squad={squad().name}>
			<p class='tabular-nums'>
				<strong>{squad().name}</strong>
				<span class={quiet}> of {squad().owner} · </span>
				<Button variant='bare' class={link} tip='Select them' onClick={() => props.select(squad().units)}>
					{squad().units.length === 1 ? '1 unit' : `${squad().units.length} units`}
				</Button>
				<span class={quiet}>
					{squad().units.length < squad().size ? ` of ${squad().size}` : ''} · strength {Math.round(squad().strength)}
					{squad().retreats ? ` · fell back ${squad().retreats === 1 ? 'once' : `${squad().retreats} times`}` : ''}
				</span>
			</p>
			<p class='pl-1.5 tabular-nums'>
				<Show when={task()} fallback={<span class={quiet}>no task</span>}>
					{(task) => (
						<>
							<span class={task().done ? quiet : 'text-accent'}>{task().kind}</span>
							<span class={quiet}> {task().done ? `done: ${task().done}` : task().phase}</span>
							<Show when={task().at}>
								{(at) => (
									<>
										{' '}
										<Button variant='bare' class={link} tip='Look there' onClick={() => props.look(at())}>
											at {at()[0]}, {at()[1]}
										</Button>
									</>
								)}
							</Show>
							<span class={quiet}> · since {clock(props.seconds(task().since))}</span>
						</>
					)}
				</Show>
			</p>
			<Show when={squad().changed}>
				{(changed) => (
					<p class={cn(quiet, 'pl-1.5')}>
						{clock(props.seconds(changed().tick))} {changed().why}
					</p>
				)}
			</Show>
		</li>
	)
}
