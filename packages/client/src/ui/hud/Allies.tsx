import { createSignal, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { Button, Checkbox, NumberField, Popover } from '#client/ui/kit/index'
import { SquareButton } from './pieces/Buttons'
import { Key } from '@solid-primitives/keyed'
import { useWords } from '#client/ui/words'
import { ResourcePicture } from './pieces/ResourcePicture'

/** How much is given when nothing else was typed */
const AMOUNT = 100

/**
 * The player's allies, giving them what the player has (see the engine's `give`) and sharing with them (`shareWith`): a
 * button that opens a list of them, with whether each is given control of the player's units and their sight, and an
 * amount to send of each resource. Only when there are allies
 *
 * @beta
 */
export function Allies(props: { client: HudClient }) {
	const [open, setOpen] = createSignal(false)
	const allies = () => props.client.ui.resources().allies ?? []
	const resources = () => props.client.ui.resources().amounts
	const words = useWords()
	return (
		<Show when={allies().length > 0}>
			{/* the kit's popover (RV65): Escape and a press outside close it, the keyboard goes in and comes back */}
			<Popover
				open={open()}
				onOpen={setOpen}
				placement='bottom-end'
				class='grid max-h-[70vh] w-max gap-2 overflow-y-auto px-3 py-2.5 text-[13px]'
				trigger={<SquareButton glyph='allies' label={words.text('ui.allies.button')} pressed={open()} aria-haspopup='dialog' />}
			>
				<section class='grid gap-2' aria-label={words.text('ui.allies.title')}>
					<Key each={allies()} by={(player) => player.id}>
						{(player) => (
							<div class='grid gap-1'>
								<span class='font-display font-bold' style={{ color: player().color }}>
									{player().name}
								</span>
								<div class='flex gap-3'>
									<Checkbox checked={player().control} onValue={(control) => props.client.controller.share(player().id, { control })}>
										{words.text('ui.allies.control')}
									</Checkbox>
									{/* one of the team sees as one already */}
									<Checkbox
										checked={player().vision}
										disabled={player().team}
										onValue={(vision) => props.client.controller.share(player().id, { vision })}
									>
										{words.text('ui.allies.sight')}
									</Checkbox>
								</div>
								<Key each={resources()} by={(resource) => resource.id}>
									{(resource) => {
										const [amount, setAmount] = createSignal(AMOUNT)
										// lower-cased in a sentence, as English says it
										const named = () => words.name('resource', resource().id, resource().name).toLowerCase()
										return (
											<div class='flex items-center gap-1.5'>
												<ResourcePicture id={resource().id} chip={resource().chip} />
												<NumberField
													value={amount()}
													min={1}
													step={50}
													size='sm'
													class='w-24'
													aria-label={words.text('ui.allies.howMuch', { resource: named(), player: player().name })}
													onValue={setAmount}
												/>
												<Button
													size='sm'
													data-tip={words.text('ui.allies.give.tip', { player: player().name, amount: amount(), resource: named() })}
													disabled={resource().amount < amount()}
													onClick={() => props.client.controller.give(player().id, resource().id, amount())}
												>
													{words.text('ui.allies.give')}
												</Button>
											</div>
										)
									}}
								</Key>
							</div>
						)}
					</Key>
				</section>
			</Popover>
		</Show>
	)
}
