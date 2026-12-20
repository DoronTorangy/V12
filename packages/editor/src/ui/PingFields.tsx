import { Show } from 'solid-js'
import type { PingDef } from '@v12-engine/client'
import type { PingsModel } from '#editor/editor/pingsModel'
import { Button, ColorField, cn, Label, SearchSelect } from '@v12-engine/client/kit'
import { ChoiceRow, NumberRow, TextRow, ToggleRow } from './rows'
import { control, note, row, rowName } from './shared'

/*
 * The fields of a kind of ping in the Look panel's Pings fold (design review D18): its label, mark, colour, chat line,
 * sound, effect, seconds, audience, place on the wheel, cooldown and focus; pinged here, put back as the code has it.
 * What is written is the model's (`edit`)
 */

const AUDIENCES = [
	{ value: 'allies', label: 'Their side' },
	{ value: 'all', label: 'Everyone' }
]
const RENDERS = [
	{ value: 'scene', label: 'In the scene, over all' },
	{ value: 'overlay', label: 'On the overlay, flat' }
]

const isHex = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

/**
 * A kind of ping's mark: its mark or short word in a ring of its colour
 *
 * @internal
 */
export function PingMark(props: { def: PingDef }) {
	return (
		<span
			class='grid size-5 flex-none place-content-center rounded-full border-2 bg-panel-deep text-[11px] leading-none font-bold'
			style={{ 'border-color': props.def.color ?? 'var(--color-muted-foreground)', color: props.def.color ?? 'var(--color-foreground)' }}
		>
			{props.def.glyph ?? props.def.short ?? props.def.label.slice(0, 1)}
		</span>
	)
}

/**
 * The fields of the kind of ping shown (`PingsModel.shown`), there while it is
 *
 * @internal
 */
export function PingFields(props: { model: PingsModel }) {
	const { shown, allowed, dropped, makeOwn, edit, sounds, effects, playing, pingHere, originOf, putBack } = props.model
	/** The kind shown, there while its fields are */
	const def = () => shown()!
	return (
		<div class='mt-1 grid gap-0.5 rounded-md border border-border bg-panel-deep p-2' data-ping-fields={def().id}>
			<div class='mb-1 flex items-center gap-2'>
				<PingMark def={def()} />
				<span class='flex-1 truncate font-semibold'>{def().label}</span>
				<span class='font-mono text-[11px] text-faint-foreground'>{def().id}</span>
			</div>
			<Show when={!allowed(def().id)}>
				<p class={note} data-ping-unallowed>
					The rules do not let “{def().id}” go (RuleSettings.talk.pings.kinds): a game lets go the kinds of its pings.json where its rules read them from
					the file (a file of its own, Rules.files, as melee does)
				</p>
			</Show>
			<Show
				when={!dropped().length}
				fallback={
					<>
						<p class={note}>Its {dropped().join(' and ')} is code: made its own in pings.json, that is left out</p>
						<Button variant='bare' class={control} onClick={makeOwn}>
							Make its own
						</Button>
					</>
				}
			>
				<TextRow
					label='Label'
					hint='What the wheel shows and the chat says'
					value={def().label}
					onChange={(label) => label && edit({ label }, 'Change a ping’s label')}
				/>
				<TextRow
					label='Short'
					hint='A short word or mark for the minimap and under the mark, where the label is long'
					value={def().short}
					onChange={(short) => edit({ short }, 'Change a ping’s short word')}
				/>
				<TextRow
					label='Mark'
					hint='A mark drawn in a circle of its colour where there is no picture: !, ?, ➜'
					value={def().glyph}
					onChange={(glyph) => edit({ glyph }, 'Change a ping’s mark')}
				/>
				<TextRow
					label='Picture'
					hint='A picture of the kind in place of the mark: an address of one of the game’s files'
					value={def().icon}
					placeholder='none: the mark'
					onChange={(icon) => edit({ icon }, 'Change a ping’s picture')}
				/>
				<Label class={row} data-setting={`pings.${def().id}.color`} data-tip='Of the mark, the ring, the minimap and the wheel’s item'>
					<span class={`${rowName} flex-1`}>Colour</span>
					<span class={cn({ 'opacity-50': def().color === undefined })}>
						<ColorField
							typed
							value={isHex(def().color) ? (def().color as string) : '#808080'}
							onCommit={(color) => edit({ color: color.toLowerCase() }, 'Change a ping’s colour', 'color')}
						/>
					</span>
				</Label>
				<Show when={def().color === undefined}>
					<p class={note}>No colour: the colour of the player who pings</p>
				</Show>
				<ToggleRow
					label='A chat line'
					hint='Whether the chat says it: "<name>: Careful!"'
					value={def().says !== false}
					onChange={(on) => edit({ says: on ? undefined : false }, 'Change a ping’s chat line')}
				/>
				<Show when={def().says !== false}>
					<TextRow
						label='Says'
						hint='What the chat says of it: the label when left out'
						value={def().says}
						placeholder={def().label}
						onChange={(says) => edit({ says }, 'Change what a ping says')}
					/>
				</Show>
				<Label class={row} data-tip='Played at the spot: the game’s ping sound when left out'>
					<span class={rowName}>Sound</span>
					<SearchSelect
						size='sm'
						class='min-w-0 flex-1'
						value={def().sound}
						none='The game’s ping sound'
						options={sounds()}
						onValue={(sound) => edit({ sound: sound || undefined }, 'Change a ping’s sound')}
						aria-label='Sound'
					/>
				</Label>
				<Label class={row} data-tip='An effect of the game’s played at the spot (the Effects panel’s): two rings of its colour when left out'>
					<span class={rowName}>Effect</span>
					<Show when={typeof def().fx !== 'object'} fallback={<span class='text-faint-foreground'>in code</span>}>
						<SearchSelect
							size='sm'
							class='min-w-0 flex-1'
							value={def().fx as string | undefined}
							none='Two rings'
							options={effects()}
							onValue={(fx) => edit({ fx: fx || undefined }, 'Change a ping’s effect')}
							aria-label='Effect'
						/>
					</Show>
				</Label>
				<NumberRow
					label='Seconds'
					hint='How long the mark stays over the spot'
					value={def().seconds}
					placeholder='5'
					fallback={5}
					min={0.5}
					max={60}
					step={0.5}
					onChange={(seconds) => edit({ seconds }, 'Change how long a ping stays', 'seconds')}
				/>
				<ChoiceRow
					label='Heard by'
					value={def().audience ?? 'allies'}
					options={AUDIENCES}
					onChange={(audience) => edit({ audience: audience as 'allies' | 'all' }, 'Change who hears a ping')}
				/>
				<ToggleRow
					label='On the wheel'
					value={!def().wheel?.hidden}
					onChange={(on) => edit({ wheel: { ...def().wheel, hidden: on ? undefined : true } }, 'Change whether a ping is on the wheel')}
				/>
				<NumberRow
					label='Wheel slot'
					hint='Its place on the wheel: 0 is up, then clockwise. In the list’s order when left out'
					value={def().wheel?.slot}
					placeholder='in order'
					min={0}
					max={31}
					onChange={(slot) => edit({ wheel: { ...def().wheel, slot } }, 'Change a ping’s slot', 'slot')}
				/>
				<NumberRow
					label='Cooldown'
					hint='Seconds before the player may send it again, over the rules’ limit on all pings'
					value={def().cooldown}
					placeholder='none'
					min={0}
					max={120}
					step={0.5}
					onChange={(cooldown) => edit({ cooldown }, 'Change a ping’s cooldown', 'cooldown')}
				/>
				<ToggleRow
					label='Chat looks there'
					hint='Whether a click on its chat line moves the camera to the spot'
					value={def().focus !== false}
					onChange={(on) => edit({ focus: on ? undefined : false }, 'Change whether a ping’s chat line looks there')}
				/>
				<Show when={typeof def().render !== 'function'} fallback={<p class={note}>Its mark is drawn by the game's own code</p>}>
					<ChoiceRow
						label='Mark drawn'
						value={def().render ?? 'scene'}
						options={RENDERS}
						onChange={(render) => edit({ render: render as 'scene' | 'overlay' }, 'Change how a ping is drawn')}
					/>
				</Show>
			</Show>
			<div class='mt-1 flex flex-wrap gap-1'>
				<Button
					variant='bare'
					class={control}
					data-ping-here
					tip={
						playing()
							? 'Sends it where the camera looks, as the player, in the game played here'
							: 'Shows its mark and effect where the camera looks; Play here sends it'
					}
					onClick={pingHere}
				>
					{playing() ? 'Ping here' : 'Show here'}
				</Button>
				<Show when={originOf(def().id) === 'tuned'}>
					<Button variant='bare' class={control} tip='Put it back as the code has it' onClick={() => putBack(def().id)}>
						As the code has it
					</Button>
				</Show>
			</div>
		</div>
	)
}
