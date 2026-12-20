import { For, Show } from 'solid-js'
import { clientSums } from '#editor/editor/sides'
import type { FxPart, FxCurve, FxParams, Gradient, ParticleDef } from '@v12-engine/client'
import { keyOverAt, OVER_CHANNELS, OVER_FLAT, overOf, type OverChannel } from '#editor/editor/fxCurves'
import { Button, cn } from '@v12-engine/client/kit'
import { CurveEditor, GradientEditor } from './FxCurves'
import { addButton, chip, chips, note } from './shared'

/*
 * The Effects panel's emitter over its part's time (E2E plan FX1), under the timeline: which of what goes over it is
 * shown (each with keys on the part's bar), its curve or colour edited below as any other (`CurveEditor`,
 * `GradientEditor`, from the part's start to its end), and a key put at the playhead. What is written is the model's
 */

/** Seconds a part with no end is given to go over */
const GIVEN = 2

/**
 * A part's rate, size, colour, speed and shape over its time
 *
 * @internal
 */
export function FxOver(props: {
	part: FxPart
	params: FxParams
	/** Seconds the effect lasts, what a part with no `for` of its own goes over */
	length: number
	/** Seconds into the effect the playhead is */
	time: number
	/** Seconds to each mark of the clip it is played with, for a part that waits for one */
	marks?: Readonly<Record<string, number>>
	/** Whether the parts are the effect's own, to be keyed */
	editable: boolean
	channel: OverChannel
	onChannel: (channel: OverChannel) => void
	/** The key of what is shown picked on the part's bar */
	picked?: number
	onSet: (channel: OverChannel, value: FxCurve | Gradient | undefined, merge?: boolean) => void
	onLife: (seconds: number) => void
}) {
	const particles = () => (props.part as { particles: ParticleDef }).particles
	const over = () => overOf(props.part, props.params)
	const value = () => over()[props.channel]
	const about = () => OVER_CHANNELS.find((channel) => channel.id === props.channel)!.about
	const life = () => clientSums().partLife(props.part, props.length, props.params, props.marks)
	const hasEnd = () => Number.isFinite(life()) && life() > 0
	/** Where the playhead is on the part, 0 to 1: none where it is not on it */
	const here = () => {
		const t = (props.time - clientSums().partStart(props.part, props.marks)) / life()
		return hasEnd() && t >= 0 && t <= 1 ? Math.round(t * 1000) / 1000 : undefined
	}
	const tip = () =>
		`${about()}, from the start of the part (left) to its end (right): drag a key, double-click to add one; a key focused, the arrows move it and Delete takes it away`
	return (
		<div class='mt-1.5' data-fx-over>
			<div class={chips}>
				<For each={OVER_CHANNELS}>
					{(channel) => (
						<Button
							variant='bare'
							class={cn(chip, props.channel === channel.id && 'border-accent! text-accent!')}
							tip={channel.about}
							aria-pressed={props.channel === channel.id}
							onClick={() => props.onChannel(channel.id)}
							data-fx-over-channel={channel.id}
						>
							<span class='mr-1 inline-block size-2 rotate-45' style={{ background: channel.color }} />
							{channel.label}
						</Button>
					)}
				</For>
			</div>
			<Show
				when={props.editable}
				fallback={
					<Show when={Object.keys(over()).length}>
						<p class={note}>Its keys are its own: duplicate it, or take it into the game, to change them.</p>
					</Show>
				}
			>
				<Show
					when={hasEnd()}
					fallback={
						<>
							<p class={note}>It goes on until it is stopped, with no end to key towards: give it seconds (`for`), or the effect a length.</p>
							<Button variant='bare' class={addButton} onClick={() => props.onLife(GIVEN)} data-fx-over-life>
								Last {GIVEN} seconds
							</Button>
						</>
					}
				>
					<Show when={!particles().rate && props.channel === 'rate'}>
						<p class={note}>It has no rate to go over: give it one, these are times it.</p>
					</Show>
					<Show
						when={value() !== undefined}
						fallback={
							<Button variant='bare' class={addButton} onClick={() => props.onSet(props.channel, OVER_FLAT[props.channel])} data-fx-over-start>
								Key it over the part's time
							</Button>
						}
					>
						<Show
							when={props.channel === 'color'}
							fallback={
								<CurveEditor
									name={props.channel}
									value={value() as FxCurve}
									onSet={(next, merge) => props.onSet(props.channel, next, merge)}
									about={tip()}
									when='When, 0 its start to 1 its end'
									one={props.channel === 'rate' || props.channel === 'shape'}
									picked={props.picked}
								/>
							}
						>
							<GradientEditor
								name={props.channel}
								value={value() as Gradient}
								onSet={(next, merge) => props.onSet(props.channel, next, merge)}
								about={tip()}
								when='When, 0 its start to 1 its end'
								picked={props.picked}
							/>
						</Show>
						<div class={chips}>
							<Button
								variant='bare'
								class={chip}
								disabled={here() === undefined}
								tip='A key where the playhead is, of what it goes through there'
								onClick={() => props.onSet(props.channel, keyOverAt(props.channel, value(), here()!).value)}
								data-fx-over-key-here
							>
								Key at the playhead
							</Button>
							<Button
								variant='bare'
								class={chip}
								tip='As its field says, all along'
								onClick={() => props.onSet(props.channel, undefined)}
								data-fx-over-remove
							>
								Not keyed
							</Button>
						</div>
					</Show>
				</Show>
			</Show>
		</div>
	)
}
