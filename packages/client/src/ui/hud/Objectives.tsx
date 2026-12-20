import { createSignal, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import type { ObjectiveInfo } from '#client/client/ui'
import { Button, Meter } from '#client/ui/kit/index'
import { text } from '#client/ui/kit/classes'
import { cn } from '#client/ui/kit/cn'
import { Key } from '@solid-primitives/keyed'
import { useWords } from '#client/ui/words'
import { centered } from './console'

const heading = text({ kind: 'heading' })

/**
 * What the player is set to do, in a mission: the ones the mission needs first, each with how far along it is. Over
 * the row of control groups (its top 84 px above the minimap's width), not over it (RV29). What it shows is the
 * quest log (`QuestLog`)
 *
 * @beta
 */
export function Objectives(props: { client: HudClient }) {
	const objectives = () => props.client.ui.objectives()
	const words = useWords()
	return (
		<Show when={objectives().length}>
			<section
				class={cn(
					'panel absolute animate-hud-in w-[250px] px-3 pt-2 pb-2.5 text-[13px]',
					// over the minimap in the corners; under the cluster and the tray at the top right where the console is centred (`HudConsole`)
					centered(props.client)
						? 'top-[108px] end-3 scroll-thin max-h-[calc(50%-120px)] overflow-y-auto'
						: 'bottom-[max(var(--vg-hud-above-bottom-bar),calc(var(--vg-hud-minimap-width)+84px))] start-0'
				)}
				aria-label={words.text('ui.objectives.title')}
				data-objectives
			>
				<QuestLog objectives={objectives()} />
			</section>
		</Show>
	)
}

/**
 * The quest log as the HUD draws it (`Objectives`), of any objectives: the ones the mission needs, then the optional
 * ones, each opened at a click for more about it. Where else the same log is drawn, as the editor's Objectives panel
 * previews a map's (campaign plan EQ3)
 *
 * @beta
 */
export function QuestLog(props: { objectives: readonly ObjectiveInfo[] }) {
	const required = () => props.objectives.filter((objective) => objective.required)
	const optional = () => props.objectives.filter((objective) => !objective.required)
	const words = useWords()
	return (
		<>
			<h3 class={heading}>{words.text('ui.objectives.title')}</h3>
			<List items={required()} />
			<Show when={optional().length}>
				<h3 class={`${heading} mt-2`}>{words.text('ui.objectives.optional')}</h3>
				<List items={optional()} />
			</Show>
		</>
	)
}

function List(props: { items: readonly ObjectiveInfo[] }) {
	/** The one opened, to show more about it (`ObjectiveDef.detail`) */
	const [open, setOpen] = createSignal<string>()
	const words = useWords()
	return (
		<ul class='mt-1 grid gap-1.5'>
			<Key each={props.items} by={(objective) => objective.id}>
				{(objective) => (
					<li class={cn({ 'text-muted-foreground line-through': objective().status === 'failed', 'text-stat-up': objective().status === 'done' })}>
						<span class='me-1.5 inline-block w-3 text-center'>
							{objective().status === 'done' ? '✓' : objective().status === 'failed' ? '✗' : '•'}
						</span>
						<Show when={objective().detail} fallback={objective().text}>
							<Button
								variant='bare'
								class='cursor-pointer text-start hover:text-accent'
								aria-expanded={open() === objective().id}
								tip={words.text('ui.objectives.more')}
								onClick={() => setOpen(open() === objective().id ? undefined : objective().id)}
								data-objective-open={objective().id}
							>
								{objective().text}
								<span class='ms-1 text-[10px] text-muted-foreground'>{open() === objective().id ? '▾' : '▸'}</span>
							</Button>
						</Show>
						<Show when={open() === objective().id && objective().detail}>
							<p class='mt-1 ms-[18px] text-[12px] leading-snug whitespace-pre-line text-muted-foreground' data-objective-detail>
								{objective().detail}
							</p>
						</Show>
						<Show when={objective().status === 'open' && objective().progress !== undefined}>
							<div class='mt-1 ms-[18px]'>
								<Meter value={objective().progress ?? 0} kind='accent' size='sm' />
							</div>
						</Show>
					</li>
				)}
			</Key>
		</ul>
	)
}

/**
 * The timers the rules show the player (`world.timers.show`, campaign plan CP5): each with its words and the minutes and
 * seconds left, the last ten seconds marked, over the map at the top
 *
 * @beta
 */
export function Timers(props: { client: HudClient }) {
	const timers = () => props.client.ui.timers()
	const words = useWords()
	const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
	return (
		<Show when={timers().length}>
			<section
				class='panel animate-hud-in mt-12 grid w-[240px] gap-0.5 px-3 py-1.5 text-[13px] whitespace-nowrap'
				aria-label={words.text('ui.timers.label')}
				data-timers
			>
				<Key each={timers()} by={(timer) => timer.id}>
					{(timer) => (
						<div class='flex items-baseline justify-between gap-4' data-timer={timer().id}>
							<span>{timer().label}</span>
							<span class={cn('font-display text-[16px] tabular-nums', timer().seconds <= 10 ? 'text-danger' : 'text-accent')}>
								{clock(timer().seconds)}
							</span>
						</div>
					)}
				</Key>
			</section>
		</Show>
	)
}
