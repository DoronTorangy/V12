import { createSignal, For, Show } from 'solid-js'
import type { ServerSeat } from '@v12-engine/engine'
import type { LobbyController } from '#client/client/screens/index'
import { Button, Label, Panel, Select, Text, TextField } from '#client/ui/kit/index'
import { cn } from '#client/ui/kit/cn'
import { useWords } from '#client/ui/words'

/**
 * What the lobby's screen is given: the lobby (`LobbyController`)
 *
 * @beta
 */
export interface LobbyProps {
	/** The lobby the player is in: what the server says of it, and what the player does there (sit, rename, ready, start, leave) */
	lobby: LobbyController
}

/**
 * The client's lobby of a game on a server: the server and its game, the name one goes by, the seats with their teams
 * and who is in each (a free one to sit in), the game's settings, and ready, start now, leave. A game puts its own in
 * its place (`onlineScene({ lobby })`), on the same controller
 *
 * @beta
 */
export function LobbyScreen(props: LobbyProps) {
	// (the controller is this screen's for as long as it stands: another lobby is another screen)
	const { lobby } = props
	const words = useWords()
	const [typed, setTyped] = createSignal<string | undefined>(undefined)
	/** A line being written to the lobby */
	const [line, setLine] = createSignal('')
	const seated = () => lobby.you() !== undefined && lobby.state() === 'lobby'
	const who = (seat: ServerSeat) =>
		seat.ai
			? words.text('ui.lobby.computer')
			: seat.connected
				? seat.player === lobby.you()
					? words.text('ui.lobby.you')
					: seat.name
				: words.text('ui.lobby.open')
	const teams = () =>
		new Set(
			lobby
				.seats()
				.map((seat) => seat.team)
				.filter((team) => team !== undefined)
		).size > 1
	/** Whether this player may set a seat's settings: their own, or one no other player holds */
	const mayChange = (seat: ServerSeat) => seated() && (seat.player === lobby.you() || seat.ai || !seat.connected)
	const rename = () => {
		const value = typed()
		setTyped(undefined)
		if (value !== undefined) lobby.rename(value)
	}
	return (
		<Panel class='absolute top-1/2 left-1/2 grid w-[min(440px,calc(100%-32px))] -translate-1/2 gap-4 px-8 py-6' data-lobby>
			<div class='grid gap-1'>
				<Text kind='title'>{words.text('ui.lobby.title')}</Text>
				<p class='text-[13px] text-muted-foreground'>{lobby.game() ? `${words.text(lobby.game()!.mode)} · ${lobby.url()}` : lobby.url()}</p>
			</div>
			<Label class='grid grid-cols-[auto_1fr] items-center gap-3 text-[14px]'>
				<span>{words.text('ui.lobby.name')}</span>
				<TextField
					size='sm'
					value={typed() ?? lobby.name()}
					maxLength={24}
					onValue={setTyped}
					onBlur={rename}
					onKeyDown={(event) => event.key === 'Enter' && rename()}
					data-lobby-name
				/>
			</Label>
			<Show when={lobby.seats().length > 0}>
				<ul class='grid gap-1.5' data-lobby-seats>
					<For each={lobby.seats()}>
						{(seat) => (
							<li
								class={cn(
									'grid grid-cols-[1fr_auto] items-center gap-2 rounded border border-border px-3 py-1.5',
									seat.player === lobby.you() && 'border-accent'
								)}
								data-seat={seat.player}
							>
								<span class='text-[14px]'>
									{seat.name}
									{/* its team in words, where it is not one of what is chosen for the seat */}
									<Show when={teams() && seat.team !== undefined && !lobby.seatOffered().team}>
										<span class='ms-2 text-[12px] text-muted-foreground'>{words.text('ui.lobby.team', { team: seat.team! })}</span>
									</Show>
									<span class='ms-2 text-[12px] text-muted-foreground'>{who(seat)}</span>
									{/* their rating, where the server keeps ratings */}
									<Show when={seat.connected && seat.rating !== undefined}>
										<span class='ms-2 text-[12px] text-accent tabular-nums' data-rating>
											{seat.rating}
										</span>
									</Show>
									<Show when={seat.connected && seat.ready}>
										<span class='ms-2 text-[12px] text-accent'>{words.text('ui.lobby.isReady')}</span>
									</Show>
								</span>
								<Show when={seated() && !seat.ai && !seat.connected}>
									<Button size='sm' variant='ghost' onClick={() => lobby.sit(seat.player)}>
										{words.text('ui.lobby.sit')}
									</Button>
								</Show>
								{/* a vote to let another player go: most of the others' votes let them go */}
								<Show when={seated() && seat.connected && !seat.ai && seat.player !== lobby.you()}>
									<Button size='sm' variant='ghost' tip={words.text('ui.lobby.kick.tip')} onClick={() => lobby.kick(seat.player)} data-seat-kick>
										{seat.kick
											? words.text('ui.lobby.kick.votes', { votes: seat.kick.votes, needed: seat.kick.needed })
											: words.text('ui.lobby.kick')}
									</Button>
								</Show>
								{/* what is chosen for this seat: a race, a difficulty */}
								<Show when={Object.keys(lobby.seatOffered()).length > 0}>
									<div class='col-span-2 flex flex-wrap gap-2' data-seat-settings>
										<For each={Object.entries(lobby.seatOffered())}>
											{([id, setting]) => (
												<Select
													size='sm'
													wide={false}
													class='w-32'
													aria-label={words.text('ui.lobby.seatSetting', { setting: words.text(setting.label), seat: seat.name })}
													data-tip={words.text(setting.label)}
													value={seat.settings?.[id] ?? setting.default}
													options={setting.options.map((option) => ({
														value: option,
														label: words.text(setting.labels?.[option] ?? option),
														// one no two seats hold (a colour), held by another seat
														disabled:
															!!setting.unique && lobby.seats().some((other) => other.player !== seat.player && other.settings?.[id] === option)
													}))}
													onValue={(picked) => lobby.setSeat(seat.player, id, picked)}
													// what the map fixes for the seat (its race) is nobody's to change
													disabled={!mayChange(seat) || !!seat.fixed?.includes(id)}
												/>
											)}
										</For>
									</div>
								</Show>
							</li>
						)}
					</For>
				</ul>
			</Show>
			<Show when={Object.keys(lobby.offered()).length > 0}>
				<div class='grid gap-2' data-lobby-settings>
					<For each={Object.entries(lobby.offered())}>
						{([id, setting]) => (
							<Label class='grid grid-cols-[1fr_minmax(0,200px)] items-center gap-3 text-[14px]'>
								<span>{words.text(setting.label)}</span>
								<Select
									size='sm'
									aria-label={words.text(setting.label)}
									value={lobby.settings()[id] ?? setting.default}
									options={setting.options.map((option) => ({ value: option, label: words.text(setting.labels?.[option] ?? option) }))}
									onValue={(picked) => lobby.set(id, picked)}
									disabled={!seated()}
								/>
							</Label>
						)}
					</For>
				</div>
			</Show>
			<p class='text-[14px] text-muted-foreground' data-lobby-said>
				{lobby.said()}
			</p>
			{/* what is said in the lobby, before the game: for who is in it */}
			<Show when={lobby.state() === 'lobby' || lobby.state() === 'watching'}>
				<div class='grid gap-1' data-lobby-chat>
					<ul class='scroll-thin grid max-h-32 gap-0.5 overflow-y-auto text-[13px]'>
						<For each={lobby.chatLines()}>
							{(line) => (
								<li>
									<span class={cn('font-bold', line.player === lobby.you() && 'text-accent')}>{line.name}:</span> {line.text}
								</li>
							)}
						</For>
					</ul>
					<TextField
						size='sm'
						placeholder={words.text('ui.lobby.say.enter')}
						aria-label={words.text('ui.lobby.say')}
						maxLength={200}
						value={line()}
						onValue={setLine}
						onKeyDown={(event) => {
							if (event.key !== 'Enter' || !line().trim()) return
							lobby.chat(line())
							setLine('')
						}}
					/>
				</div>
			</Show>
			<div class='flex flex-wrap justify-end gap-2'>
				<Show when={seated()}>
					<Button size='sm' variant='ghost' tip={words.text('ui.lobby.start.tip')} onClick={() => lobby.start()}>
						{words.text('ui.lobby.start')}
					</Button>
					<Button size='sm' variant={lobby.ready() ? 'default' : 'primary'} onClick={() => lobby.setReady(!lobby.ready())} data-lobby-ready>
						{words.text(lobby.ready() ? 'ui.lobby.notReady' : 'ui.lobby.ready')}
					</Button>
				</Show>
			</div>
		</Panel>
	)
}
