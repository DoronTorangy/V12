import type { DefenceReport } from '@v12-engine/engine/ai'
import { Key } from '@solid-primitives/keyed'
import { For, Show } from 'solid-js'
import { Button } from '#client/ui/kit/index'
import { cn } from '#client/ui/kit/cn'
import { link, quiet, clock } from './shared'

/** The defence: the raids on now, each with the squad that answers it; the raids each base had; the towers it wants */
export function Defence(props: {
	defence: DefenceReport
	seconds: (tick: number) => number
	select: (ids: number[]) => void
	look: (at: [number, number]) => void
}) {
	const defence = () => props.defence
	return (
		<div class='grid gap-0.5' data-ai-defence>
			<Show when={defence().raids.length} fallback={<p class={quiet}>No raid on.</p>}>
				<ul class='grid gap-0.5'>
					<Key each={defence().raids} by={(raid) => `${raid.at[0]},${raid.at[1]}`}>
						{(raid) => (
							<li class='tabular-nums' data-ai-raid>
								<Button variant='bare' class={link} tip='Select them' onClick={() => props.select(raid().intruders)}>
									{raid().intruders.length} of theirs
								</Button>
								<span class={quiet}> at </span>
								<Button variant='bare' class={link} tip='Look there' onClick={() => props.look(raid().at)}>
									{raid().at[0]}, {raid().at[1]}
								</Button>
								<span class={quiet}>
									{' '}
									· strength {raid().strength} · raid {raid().count} since {clock(props.seconds(raid().since))} ·{' '}
									{raid().squad ? `${raid().squad}, ${raid().defenders} sent` : 'nobody sent'}
								</span>
							</li>
						)}
					</Key>
				</ul>
			</Show>
			<Show when={defence().bases.length}>
				<p class={cn(quiet, 'tabular-nums')}>
					Raided:{' '}
					{defence()
						.bases.map((base) => `${base.at[0]}, ${base.at[1]} ${base.raids}×`)
						.join(' · ')}
				</p>
			</Show>
			<Show when={defence().towers.length}>
				<p class={quiet}>Towers wanted</p>
				<ul class='pl-1.5'>
					<For each={defence().towers}>
						{(tower) => (
							<li class='tabular-nums'>
								<Button variant='bare' class={link} tip='Look there' onClick={() => props.look(tower.at)}>
									{tower.at[0]}, {tower.at[1]}
								</Button>
								<span class={quiet}> · {tower.status}</span>
							</li>
						)}
					</For>
				</ul>
			</Show>
		</div>
	)
}
