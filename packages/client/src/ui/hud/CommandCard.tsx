import { createMemo, Index, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import type { Cost } from '@v12-engine/engine'
import type { CommandButton } from '#client/client/ui'
import { AbilityTooltip } from './AbilityTooltip'
import { Callings } from './pieces/Callings'
import { glyphOf } from './pieces/glyphs'
import { frame } from './pieces/looks'
import { Corners } from './pieces/Buttons'
import { Slot } from './pieces/Slot'
import { TipCard, type TipFact } from './pieces/TipCard'
import { ResourcePicture } from './pieces/ResourcePicture'
import { CARD_GAP, CARD_KEY } from './console'
import { useWords } from '#client/ui/words'

/**
 * The colours of the card's own orders, each its face and its picture: the move a dull brass, the stop a dried red,
 * the hold a cold steel, the attack a burnt gold, the patrol a moss green. Any other is the slot's own
 */
const ORDER_LOOKS: Record<string, { tint: string; ink: string }> = {
	move: { tint: '#3a3a30', ink: '#f0e2b8' },
	stop: { tint: '#4a2a22', ink: '#ffb8a0' },
	hold: { tint: '#2e3640', ink: '#cfe0f0' },
	attack: { tint: '#4a3418', ink: '#ffd88a' },
	attackGround: { tint: '#4a3418', ink: '#ffd88a' },
	patrol: { tint: '#2a3a2c', ink: '#c8f0c0' },
	defend: { tint: '#22324a', ink: '#cfe0f7' }
}

/** The look of an order of the card by its command's id, with or without its kind (`order:move`) */
const orderLook = (id: string) => ORDER_LOOKS[id] ?? ORDER_LOOKS[id.slice(id.indexOf(':') + 1)]

/** The face of a command that is none of the orders: an ability's or another's, a steel blue */
const COMMAND_LOOK = { tint: '#22324a', ink: '#cfe0f7' }

/**
 * The command card: the buttons of the selection's commands, abilities and items, with their tooltips and costs, as the HUD's model gives them
 *
 * @beta
 */
export function CommandCard(props: { client: HudClient }) {
	/** The parts of a cost, in the order of the game's resources, with what shows them */
	const costOf = (cost?: Cost) =>
		props.client.ui
			.resources()
			.amounts.flatMap((resource) => (cost?.[resource.id] ? [{ id: resource.id, chip: resource.chip, amount: cost[resource.id] }] : []))
	// the game's grid (`GameView.hud.cardSize`): its columns and rows, of keys of 52 pixels
	const size = () => props.client.ui.cardSize()
	const words = useWords()
	const slots = createMemo(() => {
		const bySlot = new Map<number, CommandButton>()
		for (const button of props.client.ui.commands()) bySlot.set(button.slot, button)
		return Array.from({ length: size().columns * size().rows }, (_, slot) => bySlot.get(slot))
	})
	return (
		<section
			class={frame({ class: 'mb-3 grid p-[10px]' })}
			style={{
				gap: `${CARD_GAP}px`,
				'grid-template-columns': `repeat(${size().columns}, ${CARD_KEY}px)`,
				'grid-template-rows': `repeat(${size().rows}, ${CARD_KEY}px)`
			}}
			aria-label={words.text('ui.commandCard.label')}
			data-card-size={`${size().columns}x${size().rows}`}
		>
			<Corners />
			<Index each={slots()}>
				{(button) => (
					<Show when={button()} fallback={<span class='vg-hollow' />}>
						{(command) => (
							<Slot
								name={command().label}
								label={command().label}
								icon={command().icon}
								glyph={glyphOf(command().id) ? command().id : undefined}
								hotkey={command().hotkey || undefined}
								corner={(command().stock ?? command().charges) !== undefined ? { value: (command().stock ?? command().charges)! } : undefined}
								cooldown={command().cooldown}
								disabled={command().disabled}
								passive={command().passive}
								autocast={command().autocast === true}
								active={command().active}
								pending={command().pending}
								size='md'
								tint={orderLook(command().id)?.tint ?? (command().icon ? undefined : COMMAND_LOOK.tint)}
								ink={(orderLook(command().id) ?? COMMAND_LOOK).ink}
								tip={() => <Tip client={props.client} command={button} costOf={costOf} />}
								tipOptions={{ placement: 'top-end' }}
								onPress={(event) => props.client.controller.press(command().id, event.shiftKey)}
								onAlt={() => props.client.controller.toggleAutocast(command().id)}
							/>
						)}
					</Show>
				)}
			</Index>
		</section>
	)
}

/** What a button of the card does and costs, worked out as the pointer comes to rest on it */
function Tip(props: {
	client: HudClient
	command: () => CommandButton | undefined
	costOf: (cost?: Cost) => { id: string; chip?: string; amount: number }[]
}) {
	// (a button that goes while its tooltip is up keeps its words until the tooltip has gone too)
	const command = createMemo<CommandButton>((before) => props.command() ?? before, props.command()!)
	const words = useWords()
	const facts = (): TipFact[] => [
		...props.costOf(command().cost).map((part) => ({ picture: <ResourcePicture id={part.id} chip={part.chip} size={16} />, text: part.amount })),
		...(command().supply ? [{ glyph: 'supply', text: command().supply }] : []),
		...(command().mana ? [{ glyph: 'mana', text: words.text('ui.commandCard.mana', { mana: command().mana! }), class: 'text-tone-resist' }] : [])
	]
	// how it is used besides a click
	const uses = () => [
		...(command().autocast === undefined ? [] : [words.text(command().autocast ? 'ui.commandCard.autocast.on' : 'ui.commandCard.autocast.off')]),
		...(command().passive ? [words.text('ui.commandCard.passive')] : [])
	]
	// why it cannot be pressed now, where the description does not say it already (RV89)
	const notes = () => [...(command().refusal !== undefined && command().refusal !== command().description ? [command().refusal!] : []), ...uses()]
	return (
		<>
			<Show when={command().ability}>
				{(ability) => (
					<AbilityTooltip
						client={props.client}
						caster={ability().caster}
						id={ability().id}
						level={ability().level}
						extra={{
							icon: command().icon,
							hotkey: command().hotkey || undefined,
							notes: [...(command().refusal ? [command().refusal!] : []), ...uses()]
						}}
					/>
				)}
			</Show>
			<Show when={!command().ability}>
				<TipCard
					name={command().label}
					icon={command().icon}
					glyph={glyphOf(command().id) ? command().id : undefined}
					hotkey={command().hotkey || undefined}
					facts={facts()}
					notes={notes()}
				>
					{command().description || command().callings?.length ? (
						<>
							{/* a hero's callings, what it is good at */}
							<Callings callings={command().callings} named class='my-0.5' />
							{command().description}
						</>
					) : undefined}
				</TipCard>
			</Show>
		</>
	)
}
