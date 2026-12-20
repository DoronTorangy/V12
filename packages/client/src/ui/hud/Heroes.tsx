import { createMemo, createSignal, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { cn } from '#client/ui/kit/cn'
import { Key } from '@solid-primitives/keyed'
import { Bar } from './pieces/Bar'
import { Callings } from './pieces/Callings'
import { Picture } from './pieces/glyphs'
import { badge } from './pieces/looks'
import { onHudEvent } from './use'
import { Button } from '#client/ui/kit/index'
import { useWords } from '#client/ui/words'

/** Seconds a hero's card glows after it levels */
const GLOW_MS = 1600

/**
 * The player's heroes down the left (the part `heroes`): a card each with its key, its face, its level, and its
 * health and mana under it. A click selects one; one that fell is grey with the time until it comes back; one that
 * levels glows a moment (the HUD's `heroLevel` event). Many heroes make the cards smaller, then two columns
 *
 * @beta
 */
export function Heroes(props: { client: HudClient }) {
	const heroes = () => props.client.ui.slot('heroes') ?? []
	// small from six, in two columns from eight: the column stays clear of the minimap
	const size = createMemo(() => (heroes().length > 5 ? 44 : 53))
	const columns = createMemo(() => (heroes().length > 7 ? 2 : 1))
	const [glowing, setGlowing] = createSignal<ReadonlySet<number>>(new Set())
	const words = useWords()
	onHudEvent(props.client, 'heroLevel', ({ hero }) => {
		setGlowing((now) => new Set([...now, hero]))
		setTimeout(() => setGlowing((now) => new Set([...now].filter((id) => id !== hero))), GLOW_MS)
	})
	return (
		<div
			class='grid grid-flow-col gap-x-4 gap-y-3'
			// down the first column first: F1, F2, F3 under each other
			style={{
				'grid-template-columns': `repeat(${columns()}, ${size()}px)`,
				'grid-template-rows': `repeat(${Math.ceil(heroes().length / columns())}, auto)`
			}}
			data-heroes
		>
			<Key each={heroes()} by={(hero) => hero.id}>
				{(hero, index) => (
					<div class='grid gap-[3px]' data-hero={hero().id}>
						<Button
							variant='bare'
							class={cn(
								'pointer-events-auto relative grid place-content-center border-[2.5px] bg-[linear-gradient(160deg,#3a3326,#0e0c09)] text-[#f0dca8] transition-[border-color,box-shadow] duration-300',
								hero().selected
									? 'border-metal-light shadow-[inset_1px_1px_0_rgb(255_255_255/0.25),inset_-1px_-1px_0_rgb(0_0_0/0.7),0_0_0_1px_#000,0_0_10px_var(--vg-key-letter)]'
									: 'border-metal shadow-[inset_1px_1px_0_rgb(255_255_255/0.25),inset_-1px_-1px_0_rgb(0_0_0/0.7),0_0_0_1px_#000,0_3px_6px_rgb(0_0_0/0.7)] hover:border-metal-light',
								glowing().has(hero().id) && 'shadow-[0_0_14px_4px_color-mix(in_srgb,var(--vg-key-letter)_75%,transparent)]'
							)}
							style={{ width: `${size()}px`, height: `${size()}px` }}
							aria-label={words.text('ui.heroes.hero', { name: hero().name, level: hero().level })}
							tip={() => (
								<>
									<span class='block'>
										{words.text(hero().alive ? 'ui.heroes.hero' : 'ui.heroes.fallen', { name: hero().name, level: hero().level })}
									</span>
									<Callings callings={hero().callings} named class='mt-1' />
								</>
							)}
							data-tip-key={hero().key || undefined}
							onClick={() => props.client.controller.selectHero(index())}
						>
							<span class={cn('grid size-full place-content-center overflow-hidden', { 'opacity-40 grayscale': !hero().alive })}>
								<Picture src={hero().portrait} name={hero().name} size={size() * 0.46} class={hero().portrait ? undefined : 'text-[22px]'} />
							</span>
							<Show when={hero().key}>
								<span class='vg-key-letter pointer-events-none absolute top-[2px] start-[3px] text-[9px]'>{hero().key}</span>
							</Show>
							<span class={badge({ size: 'md', tone: hero().alive ? 'accent' : 'muted', class: 'absolute -top-[10px] -end-[10px]' })}>
								{hero().level}
							</span>
							<Show when={hero().alive && hero().points > 0}>
								<span
									class='pointer-events-none absolute -end-1.5 -bottom-1.5 border border-black bg-key-letter px-1 text-[10px] leading-[14px] font-black text-[#1a1206] shadow-[0_0_6px_var(--vg-key-letter)]'
									data-tip={words.text('ui.heroes.points')}
								>
									+{hero().points}
								</span>
							</Show>
							{/* how long until it comes back by itself */}
							<Show when={!hero().alive && hero().respawnIn !== undefined}>
								<span
									class='pointer-events-none absolute inset-0 grid place-content-center text-[18px] font-bold text-foreground tabular-nums [text-shadow:0_1px_2px_var(--vg-shade)]'
									data-respawn-in
								>
									{Math.ceil(hero().respawnIn!)}
								</span>
							</Show>
						</Button>
						<Show
							when={hero().alive}
							fallback={<Bar value={hero().reviving ?? 0} tone='progress' size='sm' name={words.text('ui.heroes.comingBack')} />}
						>
							<Bar
								value={hero().health}
								tone='health-auto'
								size='sm'
								name={words.text('ui.health')}
								class='[&>*]:shadow-[0_0_0_1px_var(--vg-metal-dark)]'
							/>
							<Bar value={hero().mana} tone='mana' size='xs' name={words.text('ui.mana')} class='[&>*]:shadow-[0_0_0_1px_var(--vg-metal-dark)]' />
						</Show>
					</div>
				)}
			</Key>
		</div>
	)
}

/** The workers with nothing to do (the part `idle`): a click for the next one, with Shift for all of them @beta */
export function IdleWorkers(props: { client: HudClient }) {
	const count = () => props.client.ui.idleWorkers()
	const words = useWords()
	return (
		<Show when={count() > 0}>
			<Button
				variant='bare'
				class='vg-plate pointer-events-auto flex h-[35px] w-[53px] items-center justify-center gap-1.5'
				tip={words.text('ui.idleWorkers.tip')}
				data-tip-key={props.client.keys.key('worker.idle') || undefined}
				aria-label={words.text('ui.idleWorkers.label', { count: count() })}
				onClick={(event) => props.client.controller.selectIdleWorker(event.shiftKey)}
				data-idle
			>
				<Picture glyph='idle' name={words.text('hud.idle')} size={15} />
				<strong class='vg-engraved text-[14px] leading-none font-bold tabular-nums'>{count()}</strong>
			</Button>
		</Show>
	)
}
