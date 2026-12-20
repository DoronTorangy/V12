import type { AiReport } from '@v12-engine/engine/ai'
import { Key } from '@solid-primitives/keyed'
import { For, Show } from 'solid-js'
import { Button } from '#client/ui/kit/index'
import { cn } from '#client/ui/kit/cn'
import { link, quiet, amounts } from './shared'

/** The economy: what it has and how it comes in, then each base with its workers on each resource, those that fled a raid */
export function Economy(props: {
	economy: AiReport['economy']
	seconds: (tick: number) => number
	select: (ids: number[]) => void
	look: (at: [number, number]) => void
}) {
	const economy = () => props.economy
	return (
		<div class='grid gap-0.5' data-ai-economy>
			<p class='tabular-nums'>
				{amounts(economy().resources)}
				<span class={quiet}>
					{' '}
					· {amounts(economy().income)} a minute · supply {economy().supply[0]}/{economy().supply[1]}
				</span>
			</p>
			<Show when={economy().workers}>
				{(workers) => (
					<p class={cn(quiet, 'tabular-nums')}>
						{workers()[0]} workers of {workers()[1]} wanted{economy().expansion ? ` · next hall: ${economy().expansion}` : ''}
					</p>
				)}
			</Show>
			<Show when={economy().bases?.length}>
				<ul class='pl-1.5'>
					<Key each={economy().bases ?? []} by='hall'>
						{(base) => (
							<li class='tabular-nums' data-ai-base={base().hall}>
								<Button variant='bare' class={link} tip='Look there' onClick={() => props.look(base().at)}>
									base at {base().at[0]}, {base().at[1]}
								</Button>
								<For each={Object.entries(base().workers)}>
									{([kind, [working, wants, serves]]) => (
										<span class={working < wants ? 'text-accent' : quiet}>
											{' '}
											· {kind} {working}/{wants}
											<span class={quiet}> (serves {serves})</span>
										</span>
									)}
								</For>
							</li>
						)}
					</Key>
				</ul>
			</Show>
			<Show when={economy().fled?.length}>
				<p>
					<Button variant='bare' class={link} tip='Select them' onClick={() => props.select((economy().fled ?? []).map((each) => each.unit))}>
						{economy().fled!.length} {economy().fled!.length === 1 ? 'worker' : 'workers'} away from a raid
					</Button>
				</p>
			</Show>
		</div>
	)
}
