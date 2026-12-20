import type { TeamReport } from '@v12-engine/engine/ai'
import { Key } from '@solid-primitives/keyed'
import { Show } from 'solid-js'
import { Button } from '#client/ui/kit/index'
import { cn } from '#client/ui/kit/cn'
import { link, quiet } from './shared'

/** The team: its computers, the calls on its board with who answered, the plan of an attack together */
export function Team(props: { team: TeamReport; look: (at: [number, number]) => void }) {
	const team = () => props.team
	return (
		<div class='grid gap-0.5' data-ai-team>
			<p class={cn(quiet, 'tabular-nums')}>
				team {team().team} · computers {team().computers.join(', ') || 'none'} · {team().enemyBases} of their bases known
			</p>
			<Show when={team().plan}>
				{(plan) => (
					<p class='tabular-nums'>
						attack together on{' '}
						<Button variant='bare' class={link} tip='Look there' onClick={() => props.look(plan().target)}>
							{plan().target[0]}, {plan().target[1]}
						</Button>
						<span class={quiet}>
							{' '}
							{plan().in > 0 ? `in ${plan().in} s` : 'gone'} · by {plan().by} · joined {plan().joined.join(', ')}
							{plan().declined.length ? ` · declined ${plan().declined.join(', ')}` : ''}
						</span>
					</p>
				)}
			</Show>
			<Show when={team().requests.length} fallback={<p class={quiet}>No call on the board.</p>}>
				<ul class='pl-1.5'>
					<Key each={team().requests} by='id'>
						{(request) => (
							<li class='tabular-nums' data-ai-request={request().id}>
								{request().kind} for {request().from} at{' '}
								<Button variant='bare' class={link} tip='Look there' onClick={() => props.look(request().at)}>
									{request().at[0]}, {request().at[1]}
								</Button>
								<span class={quiet}>
									{' '}
									· {request().by} · strength {request().strength} · {request().left} s left
									{request().answered.length ? ` · answered by ${request().answered.join(', ')}` : ''}
								</span>
							</li>
						)}
					</Key>
				</ul>
			</Show>
		</div>
	)
}
