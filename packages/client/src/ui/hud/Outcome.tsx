import { createComponent, createSignal, For, Show } from 'solid-js'
import type { WorldSave } from '@v12-engine/engine'
import type { HudClient } from '#client/client/hudClient'
import type { OutcomeProps } from '#client/client/view'
import { Mounted } from '#client/ui/kit/Own.tsx'
import { Button, Presence, Stagger, useUiSound } from '#client/ui/kit/index'
import { buttonSounds } from '#client/ui/kit/motion.tsx'
import { cn } from '#client/ui/kit/cn'
import { useWords } from '#client/ui/words'

/**
 * The end of a game, as the game has it (`GameView.hud.outcome`): an element of its own (`mount`), a component in the
 * place of the client's, or the client's screen with the game's words and buttons
 */
export function Outcome(props: { client: HudClient; restart: (from?: WorldSave) => void }) {
	const look = props.client.view.hud?.outcome
	const ended = () => {
		const outcome = props.client.ui.outcome()
		return outcome === 'playing' ? undefined : outcome
	}
	const { mount, component } = look ?? {}
	if (mount)
		return (
			<Show when={ended()} keyed>
				{(outcome) => (
					<Mounted class='pointer-events-auto absolute inset-0' data-outcome={outcome} mount={(element) => mount(element, props.client, outcome)} />
				)}
			</Show>
		)
	return (
		<Show when={ended()} keyed>
			{(outcome) => createComponent(component ?? OutcomeScreen, { client: props.client, outcome, restart: props.restart })}
		</Show>
	)
}

/**
 * The client's screen at the end of a game: Victory or Defeat, what the game says under it, the game's buttons, the
 * score (where the game counts one, `GameView.hud.score.atEnd`) and the client's (retry from the last checkpoint, play
 * again, keep watching, which puts it away). It moves (UX1): it comes in, its buttons one after another, and slides off as
 * it is put away; the game's sounds as it opens and its buttons are pressed (`GameView.hud.sounds`)
 *
 * @beta
 */
export function OutcomeScreen(props: OutcomeProps) {
	const [watching, setWatching] = createSignal(false)
	const outcome = () => props.outcome
	// in a mission, what was lost is the objective that failed
	const failed = () => props.client.ui.objectives().find((objective) => objective.required && objective.status === 'failed')
	// the rules' last checkpoint: this game's, or the one the saves' store kept of an earlier game of the mission (SV3)
	const checkpoint = () => (outcome() === 'defeat' ? (props.client.session.can.saves?.checkpoint ?? props.client.saves?.checkpoint?.()) : undefined)
	const words = useWords()
	const race = () => props.client.state.players.get(props.client.session.playerId)?.race
	const look = props.client.view.hud?.outcome
	// the game's buttons for this outcome, and whether the client's are there too
	const own = () => (look?.buttons ?? []).filter((button) => !button.when || button.when === outcome())
	const standard = look?.standard ?? true
	// the score, where the game counts one: a button to it, or opened at once, as the game's look says
	const score = props.client.score
	const atEnd = score?.counted ? (score.look.atEnd ?? 'button') : 'none'
	if (atEnd === 'open') score.show()
	const sound = useUiSound()
	sound('open')
	return (
		<Presence
			present={!watching()}
			class='panel absolute top-[28%] left-1/2 min-w-[380px] -translate-x-1/2 px-10 pt-[26px] pb-7 text-center'
			role='dialog'
			aria-label={words.text('ui.outcome.label')}
		>
			<h1 class={cn('font-display text-[64px] leading-none font-bold tracking-[0.02em]', outcome() === 'defeat' ? 'text-danger' : 'text-accent')}>
				{words.text(outcome() === 'victory' ? 'ui.outcome.victory' : 'ui.outcome.defeat')}
			</h1>
			<p class='mt-2.5 mb-5 text-[17px] text-muted-foreground'>
				{outcome() === 'victory'
					? words.text(props.client.view.hud?.outcome?.victory ?? 'ui.outcome.victory.text')
					: (failed()?.reason ?? failed()?.text ?? words.text(props.client.view.hud?.outcome?.defeat ?? 'ui.outcome.defeat.text'))}
			</p>
			<Stagger class='flex justify-center gap-2.5' {...buttonSounds(sound)}>
				<For each={own()}>{(button) => <Button onClick={() => button.run(props.client)}>{words.text(button.label)}</Button>}</For>
				<Show when={atEnd !== 'none'}>
					<Button data-outcome-score onClick={() => score.show()}>
						{words.text('ui.outcome.score')}
					</Button>
				</Show>
				<Show when={standard && checkpoint()}>
					{(from) => (
						<Button onClick={() => props.restart(from().save)}>
							{words.text('ui.outcome.retry', { checkpoint: words.message(from().label, { race: race() }) })}
						</Button>
					)}
				</Show>
				<Show when={standard}>
					<Button onClick={() => props.restart()}>{words.text('ui.outcome.again')}</Button>
					<Button onClick={() => setWatching(true)}>{words.text('ui.outcome.watch')}</Button>
				</Show>
			</Stagger>
		</Presence>
	)
}
