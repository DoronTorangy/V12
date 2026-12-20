import type { ScoutingReport } from '@v12-engine/engine/ai'
import { For, Show } from 'solid-js'
import { Button } from '#client/ui/kit/index'
import { cn } from '#client/ui/kit/cn'
import { link, quiet } from './shared'

/** The scouting: each place it means to look at, how long since it was in sight, whether due; the scout and its way */
export function Scouting(props: { scouting: ScoutingReport; select: (ids: number[]) => void; look: (at: [number, number]) => void }) {
	const scouting = () => props.scouting
	return (
		<div class='grid gap-0.5' data-ai-scouting>
			<p class={cn(quiet, 'tabular-nums')}>
				<Show when={scouting().scout !== undefined} fallback='no scout out'>
					<Button variant='bare' class={link} tip='Select it' onClick={() => props.select([scouting().scout!])}>
						scout {scouting().scout}
					</Button>
					{scouting().going?.length
						? ` going to ${scouting()
								.going!.map((at) => `${at[0]}, ${at[1]}`)
								.join(' then ')}`
						: ''}
				</Show>{' '}
				· {scouting().rounds} {scouting().rounds === 1 ? 'round' : 'rounds'}
			</p>
			<ul class='pl-1.5'>
				<For each={scouting().looks}>
					{(each) => (
						<li class='tabular-nums'>
							<Button variant='bare' class={link} tip='Look there' onClick={() => props.look(each.at)}>
								{each.at[0]}, {each.at[1]}
							</Button>
							<span class={each.due ? 'text-accent' : quiet}>
								{' '}
								{each.kind} · {each.seen === undefined ? 'never seen' : `seen ${each.seen} s ago`}
								{each.due ? ' · due' : ''}
							</span>
						</li>
					)}
				</For>
			</ul>
		</div>
	)
}
