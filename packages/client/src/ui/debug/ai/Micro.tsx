import type { MicroReport } from '@v12-engine/engine/ai'
import { Key } from '@solid-primitives/keyed'
import { For, Show } from 'solid-js'
import { Button } from '#client/ui/kit/index'
import { link, quiet, clock } from './shared'

/** The fights: each squad in one and whom it hits, the units that fled, the heroes and what each learns next, who shops */
export function Micro(props: {
	micro: MicroReport
	seconds: (tick: number) => number
	select: (ids: number[]) => void
	look: (at: [number, number]) => void
}) {
	const micro = () => props.micro
	const units = (ids: number[]) => (ids.length === 1 ? '1 unit' : `${ids.length} units`)
	return (
		<div class='grid gap-0.5' data-ai-micro>
			<Show when={micro().fights.length} fallback={<p class={quiet}>No fight on.</p>}>
				<ul class='grid gap-0.5'>
					<Key each={micro().fights} by='squad'>
						{(fight) => (
							<li class='tabular-nums' data-ai-fight={fight().squad}>
								<strong>{fight().squad}</strong>
								<span class={quiet}>
									{' '}
									· {fight().foes} {fight().foes === 1 ? 'foe' : 'foes'} · odds {fight().odds.toFixed(2)}
								</span>
								<Show when={fight().target}>
									{(target) => (
										<>
											<span class={quiet}> · hits </span>
											<Button variant='bare' class={link} tip='Select it' onClick={() => props.select([target().id])}>
												{target().type} {target().id}
											</Button>
											<span class={quiet}> since {clock(props.seconds(target().since))}</span>
										</>
									)}
								</Show>
								<Show when={fight().kiting.length}>
									<span class={quiet}> · </span>
									<Button variant='bare' class={link} tip='Select them' onClick={() => props.select(fight().kiting)}>
										{units(fight().kiting)} stepping back
									</Button>
								</Show>
								<Show when={fight().siege.length}>
									<span class={quiet}> · </span>
									<Button variant='bare' class={link} tip='Select them' onClick={() => props.select(fight().siege)}>
										siege {units(fight().siege)}
									</Button>
								</Show>
							</li>
						)}
					</Key>
				</ul>
			</Show>
			<Show when={micro().fleeing.length}>
				<p class={quiet}>Fled</p>
				<ul class='pl-1.5'>
					<Key each={micro().fleeing} by='unit'>
						{(fled) => (
							<li class='tabular-nums' data-ai-fled={fled().unit}>
								<Button variant='bare' class={link} tip='Select it' onClick={() => props.select([fled().unit])}>
									{fled().type} {fled().unit}
								</Button>
								<span class={quiet}>
									{' '}
									at {Math.round(fled().health * 100)}%, {fled().why}, to{' '}
								</span>
								<Button variant='bare' class={link} tip='Look there' onClick={() => props.look(fled().to)}>
									{fled().to[0]}, {fled().to[1]}
								</Button>
								<span class={quiet}> since {clock(props.seconds(fled().since))}</span>
							</li>
						)}
					</Key>
				</ul>
			</Show>
			<Show when={micro().heroes.length}>
				<p class={quiet}>Heroes</p>
				<ul class='pl-1.5'>
					<Key each={micro().heroes} by='id'>
						{(hero) => (
							<li class='tabular-nums'>
								<Button variant='bare' class={link} tip='Select it' onClick={() => props.select([hero().id])}>
									{hero().type} {hero().id}
								</Button>
								<span class={quiet}>
									{' '}
									level {hero().level}
									{hero().next ? ` · learns ${hero().next} next` : ''}
								</span>
							</li>
						)}
					</Key>
				</ul>
			</Show>
			<Show when={micro().shopping.length}>
				<p class={quiet}>Shopping</p>
				<ul class='pl-1.5'>
					<For each={micro().shopping}>
						{(errand) => (
							<li class='tabular-nums'>
								<Button variant='bare' class={link} tip='Select it' onClick={() => props.select([errand.hero])}>
									hero {errand.hero}
								</Button>
								<span class={quiet}>
									{' '}
									for {errand.item} since {clock(props.seconds(errand.since))}
								</span>
							</li>
						)}
					</For>
				</ul>
			</Show>
			<Show when={micro().hiring.length}>
				<p class={quiet}>Hiring</p>
				<ul class='pl-1.5'>
					<For each={micro().hiring}>
						{(errand) => (
							<li class='tabular-nums'>
								<Button variant='bare' class={link} tip='Select it' onClick={() => props.select([errand.by])}>
									unit {errand.by}
								</Button>
								<span class={quiet}>
									{' '}
									for {errand.unit} since {clock(props.seconds(errand.since))}
								</span>
							</li>
						)}
					</For>
				</ul>
			</Show>
			<Show when={micro().cast}>
				<p class={quiet}>{micro().cast} cast last think</p>
			</Show>
		</div>
	)
}
