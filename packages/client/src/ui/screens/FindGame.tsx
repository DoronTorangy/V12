import { createStore } from 'solid-js/store'
import { For, onCleanup, onMount, Show } from 'solid-js'
import type { GameListController } from '#client/client/screens/index'
import { Button, Label, Panel, ScrollArea, Select, Text } from '#client/ui/kit/index'
import { useWords } from '#client/ui/words'

/**
 * What the screen of a server's games is given: its games (`GameListController`), and the way out
 *
 * @beta
 */
export interface FindGameProps {
	/** The games of a server as its list says them: read again while shown, and one joined or watched */
	games: GameListController
	/** Takes the player out of the screen */
	leave: () => void
}

/** Where a game is at, in words: their keys */
const PHASES = { lobby: 'ui.find.phase.lobby', game: 'ui.find.phase.game', ended: 'ui.find.phase.ended' } as const

/**
 * The client's screen of a server's games (`GET /games`): each with its game, mode and map, where it is at, its seats
 * and who watches, to join while it waits for players or watch once it plays. Read again every few seconds
 *
 * @beta
 */
export function FindGameScreen(props: FindGameProps) {
	// (the controller is this screen's for as long as it stands, its start and stop bound below: another is another screen)
	const { games } = props
	const words = useWords()
	onMount(() => {
		games.start()
		void games.refreshRatings()
	})
	onCleanup(() => games.stop())
	return (
		<ScrollArea
			class='grid h-full place-items-center bg-[radial-gradient(ellipse_at_50%_30%,var(--vg-panel)_0%,var(--vg-panel-deep)_70%)] p-6 text-foreground'
			data-scene='find-game'
		>
			<Panel class='grid w-[min(92vw,680px)] gap-3 px-6 py-5'>
				<Text kind='title'>{words.text('ui.find.title')}</Text>
				<p class='text-[13px] text-muted-foreground'>
					{games.said() ||
						(games.draining()
							? words.text('ui.find.draining')
							: games.games().length
								? words.text('ui.find.games', { server: games.server })
								: words.text('ui.find.none', { server: games.server }))}
				</p>
				<For each={games.games()}>
					{(game) => (
						<div class='flex items-center gap-2 border-t border-border pt-2' data-game={game.room}>
							<div class='grid flex-1'>
								<span>
									{words.text(game.mode)}
									<Show when={game.settings.map}> · {game.settings.map}</Show>
									<Show when={game.room}> · {game.room}</Show>
								</span>
								<Text kind='note'>
									{words.text(PHASES[game.phase])} · {words.text('ui.find.seats', { players: game.players, free: game.free })}
									<Show when={game.computer}> · {words.text('ui.find.computer', { computer: game.computer! })}</Show>
									<Show when={game.watchers}> · {words.text('ui.find.watching', { watchers: game.watchers! })}</Show>
									<Show when={game.rating !== undefined}> · {words.text('ui.find.rated', { rating: game.rating! })}</Show>
								</Text>
							</div>
							<Show when={game.phase === 'lobby' && game.free > 0 && !game.draining}>
								<Button size='sm' variant='primary' onClick={() => games.join(game)}>
									{words.text('ui.find.join')}
								</Button>
							</Show>
							<Show when={game.phase !== 'ended'}>
								<Button size='sm' onClick={() => games.watch(game)}>
									{words.text('ui.find.watch')}
								</Button>
							</Show>
						</div>
					)}
				</For>
				{/* a game of one's own making, of a kind the server offers: its settings, then a seat at it */}
				<For each={games.kinds()}>
					{(kind) => {
						const [chosen, choose] = createStore<Record<string, string>>({})
						return (
							<div class='grid gap-2 border-t border-border pt-2' data-new-game={kind.id}>
								<div class='flex items-center gap-2'>
									<span class='flex-1'>{words.text('ui.find.new', { kind: words.text(kind.name) })}</span>
									{/* matched with others who wait for the same: the server makes the game once there are enough */}
									<Show when={kind.queue}>
										<Show
											when={games.waiting()?.kind === kind.id}
											fallback={
												<Button
													size='sm'
													disabled={games.draining() || !!games.waiting()}
													onClick={() => games.queue(kind.id)}
													data-play-now={kind.id}
												>
													{words.text('ui.find.playNow')}
												</Button>
											}
										>
											<Text kind='note' data-waiting={kind.id}>
												{words.text('ui.find.waiting', { waiting: games.waiting()!.waiting, needed: games.waiting()!.needed || kind.needed || '' })}
											</Text>
											<Button size='sm' onClick={() => games.leaveQueue()}>
												{words.text('ui.find.cancel')}
											</Button>
										</Show>
									</Show>
									<Button size='sm' variant='primary' disabled={games.draining()} onClick={() => void games.make(kind.id, { ...chosen })}>
										{words.text('ui.find.create')}
									</Button>
								</div>
								<For each={Object.entries(kind.settings)}>
									{([id, setting]) => (
										<Label class='grid grid-cols-[1fr_minmax(0,200px)] items-center gap-3 text-[13px]'>
											<span>{words.text(setting.label)}</span>
											<Select
												size='sm'
												aria-label={words.text(setting.label)}
												value={chosen[id] ?? setting.default}
												options={setting.options.map((option) => ({ value: option, label: words.text(option) }))}
												onValue={(picked) => choose(id, picked)}
											/>
										</Label>
									)}
								</For>
							</div>
						)
					}}
				</For>
				{/* the best of the server's modes, where it keeps ratings, and this player's own place */}
				<Show when={games.ratings()?.top.length}>
					<section class='grid gap-1.5 border-t border-border pt-2' data-ratings={games.ratings()!.mode}>
						<div class='flex items-center gap-2'>
							<Text kind='heading' class='flex-1'>
								{words.text('ui.find.best', { mode: words.text(games.ratings()!.mode) })}
							</Text>
							<Show when={games.ratings()!.modes.length > 1}>
								<Select
									size='sm'
									aria-label={words.text('ui.find.mode')}
									value={games.ratings()!.mode}
									options={games.ratings()!.modes.map((mode) => ({ value: mode, label: words.text(mode) }))}
									onValue={(mode) => void games.refreshRatings(mode)}
								/>
							</Show>
						</div>
						<ol class='grid gap-0.5 text-[13px] tabular-nums'>
							<For each={games.ratings()!.top}>
								{(rated) => (
									<li
										class={`grid grid-cols-[2rem_1fr_4rem_6rem] gap-2 ${rated.id === games.ratings()!.player?.id ? 'text-accent' : ''}`}
										data-rated={rated.place}
									>
										<span class='text-muted-foreground'>{rated.place}.</span>
										<span class='truncate'>{rated.name}</span>
										<span class='text-end font-semibold'>{rated.rating}</span>
										<span class='text-end text-muted-foreground'>{words.text('ui.find.won', { wins: rated.wins, games: rated.games })}</span>
									</li>
								)}
							</For>
						</ol>
						<Show when={games.ratings()!.player}>
							{(own) => (
								<Text kind='note' data-own-rating>
									{words.text('ui.find.you', { place: own().place, rating: own().rating, wins: own().wins, games: own().games })}
								</Text>
							)}
						</Show>
					</section>
				</Show>
				<div class='flex gap-2 border-t border-border pt-3'>
					<Button
						size='sm'
						onClick={() => {
							void games.refresh()
							void games.refreshRatings(games.ratings()?.mode)
						}}
					>
						{words.text('ui.find.refresh')}
					</Button>
					<span class='flex-1' />
					<Button size='sm' onClick={props.leave}>
						{words.text('ui.back')}
					</Button>
				</div>
			</Panel>
		</ScrollArea>
	)
}
