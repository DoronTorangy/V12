import type { PlansReport, WantReport } from '@v12-engine/engine/ai'
import { Key } from '@solid-primitives/keyed'
import { For, Show } from 'solid-js'
import { cn } from '#client/ui/kit/cn'
import { Collapsible } from '#client/ui/kit/more.tsx'
import { quiet, amounts } from './shared'

/** The plans: the purse in a line, then every want of the build plan with where it stands */
export function Plans(props: { plans: PlansReport }) {
	const purse = () => props.plans.purse
	const held = () => Object.entries(purse().held)
	const wants = () => props.plans.build.wants
	return (
		<>
			<p
				class={cn(quiet, 'tabular-nums')}
				data-ai-purse
				data-tip='The one ledger: what is free to spend, what builders on their way will pay, what is held and by whom'
			>
				free {amounts(purse().free)} · promised {amounts(purse().promised)}
				<Show when={held().length}>
					{' '}
					· held:{' '}
					{held()
						.map(([id, hold]) => `${id} ${amounts(hold.cost)} (${hold.priority})`)
						.join(', ')}
				</Show>
			</p>
			<Show when={props.plans.order}>
				{(order) => (
					<p class={cn(quiet, 'tabular-nums')}>
						following the build order: item {order().item + 1}, {order().type} ×{order().count}
					</p>
				)}
			</Show>
			<Show when={wants().length} fallback={<p class={quiet}>It wants nothing built.</p>}>
				<ul class='grid gap-0.5' data-ai-wants>
					<Key each={wants()} by='id'>
						{(want) => <WantRow want={want()} />}
					</Key>
				</ul>
			</Show>
			<p class={cn(quiet, 'tabular-nums')} data-ai-production>
				production: {props.plans.production.status}
				{props.plans.production.researched.length ? ` · researched ${props.plans.production.researched.join(', ')}` : ''}
			</p>
			<Show when={props.plans.production.composition.length}>
				<dl
					class='grid grid-cols-[1fr_auto_auto_auto] gap-x-2 pl-1.5 tabular-nums'
					data-tip='Each type it can train: its share of the army now → wanted, how well it answers their army, and the urge (the most urgent is trained next)'
				>
					<For each={[...props.plans.production.composition].sort((a, b) => b.urge - a.urge)}>
						{(each) => (
							<>
								<dt>{each.type}</dt>
								<dd class={quiet}>
									{Math.round(each.share * 100)}% → {Math.round(each.target * 100)}%
								</dd>
								<dd class={each.counter === 0 ? 'text-danger' : each.counter > 1 ? 'text-accent' : quiet}>×{each.counter.toFixed(2)}</dd>
								<dd>{each.urge.toFixed(2)}</dd>
							</>
						)}
					</For>
				</dl>
			</Show>
		</>
	)
}

/** One want: its type and count, how far along, its status; opened, its steps and what it holds */
function WantRow(props: { want: WantReport }) {
	const want = () => props.want
	const tone = () =>
		want().status === 'met'
			? quiet
			: want().status.startsWith('blocked')
				? 'text-danger'
				: /^(saving|building|turning)/.test(want().status)
					? 'text-accent'
					: 'text-foreground'
	return (
		<li data-ai-want={want().id}>
			<Collapsible.Root>
				<Collapsible.Trigger
					class='grid w-full grid-cols-[1fr_auto] items-baseline gap-x-2 text-left tabular-nums'
					data-tip={want().steps.join(' → ') || 'nothing to do'}
				>
					<span class='truncate'>
						<span class={want().status === 'met' ? quiet : 'text-foreground'}>
							{want().type} ×{want().count}
						</span>
						<span class={cn('ml-1', tone())}>{want().status}</span>
					</span>
					<span class={quiet}>
						{want().have + want().onItsWay}/{want().count}
						{want().by ? ` · ${want().by}` : ''}
					</span>
				</Collapsible.Trigger>
				<Collapsible.Content>
					<p class={cn(quiet, 'pl-1.5 tabular-nums')}>
						{want().id} · priority {want().priority}
						{want().keep ? ' · stands' : ''}
						{want().onItsWay ? ` · ${want().onItsWay} on the way` : ''}
						{want().holds ? ` · holds ${amounts(want().holds!)}` : ''}
					</p>
					<Show when={want().steps.length}>
						<p class='pl-1.5'>{want().steps.join(' → ')}</p>
					</Show>
				</Collapsible.Content>
			</Collapsible.Root>
		</li>
	)
}
