import { createMemo, createSignal, For, onCleanup, Show } from 'solid-js'
import type { PlayerState, ScoreStatDef } from '@v12-engine/engine'
import type { HudClient } from '#client/client/hudClient'
import type { ClientScore } from '#client/client/score'
import { Button, Dialog, IconButton, Select, Tabs, Text } from '#client/ui/kit/index'
import { panel } from '#client/ui/kit/classes'
import { cn } from '#client/ui/kit/cn'
import { useWords } from '#client/ui/words'

/** A player's colour, as CSS */
const css = (color: readonly number[]) => `rgb(${Math.round(color[0] * 255)} ${Math.round(color[1] * 255)} ${Math.round(color[2] * 255)})`

/** Minutes and seconds */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`

/**
 * The score screen (the HUD's part `score`): a dialog over the game with the score's tabs, while `client.score.shown()`.
 * Opened from the end of the game, the pause menu or in code (`client.score.show()`)
 *
 * @beta
 */
export function ScoreScreen(props: { client: HudClient }) {
	const score = props.client.score
	const words = useWords()
	return (
		<Dialog
			open={score.shown() !== false}
			onClose={() => score.hide()}
			title={
				<span class='flex items-center gap-2'>
					{words.text('ui.menu.score')}
					<Show when={score.state() && !score.state()!.final}>
						<Text kind='note'>{words.text('ui.score.live')}</Text>
					</Show>
				</span>
			}
			size='xl'
			class='data-[scope=dialog]:max-w-4xl'
			footer={<Button onClick={() => score.hide()}>{words.text('ui.close')}</Button>}
		>
			<ScoreBoard client={props.client} tab={score.shown() || undefined} onTab={(tab) => score.show(tab)} />
		</Dialog>
	)
}

/**
 * The score as tabs: a table of each category's stats by player (a team's added up under its players where it has
 * more than one), and the graph of a stat over time. What the score screen and the pause menu's Score show
 *
 * @beta
 */
export function ScoreBoard(props: { client: HudClient; tab?: string; onTab?: (tab: string) => void }) {
	const score = props.client.score
	const words = useWords()
	// the game's categories in the player's language where it has them, as the game words them else
	const tabs = () => score.tabs().map((tab) => ({ ...tab, label: tab.id === 'graph' ? words.text('ui.score.graph') : words.text(tab.label) }))
	return (
		<div data-score class='grid gap-2'>
			<Show when={score.state()} fallback={<Text kind='note'>{words.text('ui.score.empty')}</Text>}>
				<Tabs tabs={tabs()} value={props.tab} onValue={(tab) => props.onTab?.(tab)}>
					{(tab) => (tab === 'graph' ? <ScoreGraph client={props.client} /> : <ScoreTable score={score} category={tab} />)}
				</Tabs>
			</Show>
		</div>
	)
}

/** A row of the table: a player, or a team's total */
type Row = { player: PlayerState } | { team: number; players: PlayerState[] }

/**
 * The stats of a category, by player: a row each, a team's total under its players
 *
 * @beta
 */
export function ScoreTable(props: { score: ClientScore; category: string }) {
	const { score } = props
	const words = useWords()
	const label = (stat: ScoreStatDef) => words.text(score.label(stat))
	const about = (stat: ScoreStatDef) => (stat.description === undefined ? undefined : words.text(stat.description))
	const stats = createMemo(() => score.stats().filter((stat) => (stat.category ?? 'other') === props.category))
	const rows = createMemo(() => {
		const rows: Row[] = []
		const players = score.players()
		for (let i = 0; i < players.length; i++) {
			rows.push({ player: players[i] })
			const team = players[i].team
			if (players[i + 1]?.team === team) continue
			const mates = players.filter((player) => player.team === team)
			if (mates.length > 1) rows.push({ team, players: mates })
		}
		return rows
	})
	/** The tip of a number kept by type: the types, most first */
	const tip = (stat: ScoreStatDef, player: PlayerState) => {
		if (!stat.byType) return about(stat)
		const types = Object.entries(score.byType(player.id, stat.id)).sort((a, b) => b[1] - a[1])
		if (!types.length) return about(stat)
		return types
			.map(([type, value]) => words.text('ui.score.byType', { type: words.name('unit', type, type), value: score.format(stat, value) }))
			.join(', ')
	}
	return (
		<div class='overflow-x-auto'>
			<table class='w-full border-collapse text-[14px] tabular-nums' data-score-table={props.category}>
				<thead>
					<tr class='border-b border-border text-muted-foreground'>
						<th class='py-1.5 pe-3 text-start font-normal'>{words.text('ui.score.player')}</th>
						<For each={stats()}>
							{(stat) => (
								<th class='px-2 py-1.5 text-end font-normal' data-tip={about(stat)} data-stat={stat.id}>
									{label(stat)}
								</th>
							)}
						</For>
					</tr>
				</thead>
				<tbody>
					<For each={rows()}>
						{(row) =>
							'player' in row ? (
								<tr class='border-b border-border/50' data-score-player={row.player.id}>
									<td class='py-1.5 pe-3'>
										<span class='flex items-center gap-2'>
											<span class='inline-block size-2.5 rounded-full' style={{ background: css(row.player.color) }} />
											<span class={cn({ 'line-through opacity-60': row.player.defeated })}>{row.player.name}</span>
										</span>
									</td>
									<For each={stats()}>
										{(stat) => (
											<td class='px-2 py-1.5 text-end' data-tip={tip(stat, row.player)}>
												{score.format(stat, score.get(row.player.id, stat.id) ?? 0)}
											</td>
										)}
									</For>
								</tr>
							) : (
								<tr class='border-b border-border text-muted-foreground' data-score-team={row.team}>
									<td class='py-1.5 pe-3'>{words.text('ui.score.team', { team: row.team })}</td>
									<For each={stats()}>{(stat) => <td class='px-2 py-1.5 text-end'>{score.format(stat, score.team(row.team, stat.id))}</td>}</For>
								</tr>
							)
						}
					</For>
				</tbody>
			</table>
		</div>
	)
}

const WIDTH = 720
const HEIGHT = 260
const PAD = { left: 52, right: 12, top: 10, bottom: 26 }

/**
 * A stat over time, a line for each player told of in their colour, the stat picked above it; a line across where the
 * pointer is, with every player's number there
 *
 * @beta
 */
export function ScoreGraph(props: { client: HudClient }) {
	const score = props.client.score
	const tickRate = props.client.session.tickRate
	const [picked, setPicked] = createSignal(score.graphStats()[0]?.id ?? '')
	const [hover, setHover] = createSignal<number | null>(null)
	const words = useWords()
	const lines = createMemo(() => {
		const id = picked()
		score.line()
		return score.players().map((player) => ({ player, ...score.timeline(player.id, id, tickRate) }))
	})
	const seconds = () => lines()[0]?.seconds ?? []
	const top = createMemo(() => {
		let most = 0
		for (const line of lines()) for (const value of line.values) most = Math.max(most, value)
		// a round number above it, so the lines of the grid read easily
		if (most <= 0) return 1
		const step = 10 ** Math.floor(Math.log10(most))
		return Math.ceil(most / step) * step
	})
	const end = () => Math.max(seconds().at(-1) ?? 1, 1)
	const x = (second: number) => PAD.left + (second / end()) * (WIDTH - PAD.left - PAD.right)
	const y = (value: number) => HEIGHT - PAD.bottom - (value / top()) * (HEIGHT - PAD.top - PAD.bottom)
	const grid = () => [0, 0.25, 0.5, 0.75, 1].map((part) => part * top())
	const times = () => [0, 0.25, 0.5, 0.75, 1].map((part) => part * end())
	const stat = () => score.stat(picked())
	const onMove = (event: PointerEvent) => {
		const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
		const at = ((event.clientX - box.left) / box.width) * WIDTH
		const list = seconds()
		if (!list.length) return setHover(null)
		let best = 0
		for (let i = 1; i < list.length; i++) if (Math.abs(x(list[i]) - at) < Math.abs(x(list[best]) - at)) best = i
		setHover(best)
	}
	return (
		<div class='grid gap-2' data-score-graph>
			<div class='flex flex-wrap items-center gap-3'>
				<Select
					size='sm'
					wide={false}
					class='w-56'
					aria-label={words.text('ui.score.stat')}
					value={picked()}
					onValue={setPicked}
					options={score.graphStats().map((stat) => ({ value: stat.id, label: words.text(score.label(stat)) }))}
				/>
				{/* the legend: identity is never the colour alone */}
				<For each={lines()}>
					{(line) => (
						<span class='flex items-center gap-1.5 text-[13px] text-muted-foreground'>
							<span class='inline-block h-0.5 w-4 rounded-full' style={{ background: css(line.player.color) }} />
							{line.player.name}
						</span>
					)}
				</For>
			</div>
			<Show when={seconds().length > 1} fallback={<Text kind='note'>{words.text('ui.score.graph.empty')}</Text>}>
				<div class='relative'>
					<svg
						viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
						class='w-full touch-none'
						role='img'
						aria-label={words.text('ui.score.graph.label', { stat: words.text(score.label(picked())) })}
						onPointerMove={onMove}
						onPointerLeave={() => setHover(null)}
					>
						<For each={grid()}>
							{(value) => (
								<>
									<line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(value)} y2={y(value)} stroke='var(--color-border)' stroke-width='1' />
									<text x={PAD.left - 6} y={y(value) + 4} text-anchor='end' font-size='11' fill='var(--color-muted-foreground)'>
										{score.format(picked(), value)}
									</text>
								</>
							)}
						</For>
						<For each={times()}>
							{(second) => (
								<text x={x(second)} y={HEIGHT - 8} text-anchor='middle' font-size='11' fill='var(--color-muted-foreground)'>
									{clock(second)}
								</text>
							)}
						</For>
						<For each={lines()}>
							{(line) => (
								<polyline
									fill='none'
									stroke={css(line.player.color)}
									stroke-width='2'
									stroke-linejoin='round'
									stroke-linecap='round'
									points={line.values.map((value, i) => `${x(line.seconds[i] ?? 0)},${y(value)}`).join(' ')}
									data-score-line={line.player.id}
								/>
							)}
						</For>
						<Show when={hover() !== null}>
							<line
								x1={x(seconds()[hover()!])}
								x2={x(seconds()[hover()!])}
								y1={PAD.top}
								y2={HEIGHT - PAD.bottom}
								stroke='var(--color-muted-foreground)'
								stroke-width='1'
							/>
							<For each={lines()}>
								{(line) => (
									<circle
										cx={x(seconds()[hover()!])}
										cy={y(line.values[hover()!] ?? 0)}
										r='4'
										fill={css(line.player.color)}
										stroke='var(--color-background)'
										stroke-width='2'
									/>
								)}
							</For>
						</Show>
					</svg>
					<Show when={hover() !== null}>
						<div
							class='panel pointer-events-none absolute top-1 grid gap-0.5 px-2.5 py-1.5 text-[13px] tabular-nums'
							style={{
								left: `${(x(seconds()[hover()!]) / WIDTH) * 100}%`,
								transform: hover()! > seconds().length / 2 ? 'translateX(-105%)' : 'translateX(5%)'
							}}
							data-score-tip
						>
							<span class='text-muted-foreground'>{clock(seconds()[hover()!])}</span>
							<For each={lines()}>
								{(line) => (
									<span class='flex items-center justify-between gap-3'>
										<span class='flex items-center gap-1.5'>
											<span class='inline-block size-2 rounded-full' style={{ background: css(line.player.color) }} />
											{line.player.name}
										</span>
										<span>{stat() ? score.format(stat()!, line.values[hover()!] ?? 0) : line.values[hover()!]}</span>
									</span>
								)}
							</For>
						</div>
					</Show>
				</div>
			</Show>
		</div>
	)
}

/**
 * The debug panel's score window (section `score`): every stat, hidden ones too, of every player counted, live. Read
 * from the world where it runs in this page (everyone's, whoever the rules tell), else what this screen is told
 *
 * @beta
 */
export function ScoreWindow(props: { client: HudClient; onClose: () => void }) {
	const score = props.client.score
	const live = props.client.debugTools.liveScore()
	const [tick, setTick] = createSignal(0)
	const timer = setInterval(() => setTick((n) => n + 1), 500)
	onCleanup(() => clearInterval(timer))
	const players = () => {
		tick()
		const players = live ? live.players() : (score.state()?.players ?? []).map((id) => ({ id, name: undefined }))
		return players.map(({ id, name }) => ({ id, name: name ?? score.players().find((player) => player.id === id)?.name ?? `Player ${id}` }))
	}
	const value = (player: number, id: string) => {
		tick()
		return live ? live.get(player, id) : (score.get(player, id) ?? 0)
	}
	return (
		<section
			class={panel({ class: 'flex max-h-[calc(100vh-200px)] w-[420px] animate-hud-in flex-col text-[12px]' })}
			aria-label='Score'
			data-debug-score
		>
			<header class='flex items-baseline justify-between px-3 pt-2 pb-1'>
				<h3 class='font-display text-[15px] font-bold text-accent'>Score{live ? ', everyone’s' : ''}</h3>
				<IconButton variant='ghost' size='icon-sm' label='Close the score' onClick={() => props.onClose()}>
					✕
				</IconButton>
			</header>
			<div class='scroll-thin min-h-0 flex-1 overflow-auto px-3 pb-2'>
				<table class='w-full border-collapse tabular-nums'>
					<thead>
						<tr class='text-muted-foreground'>
							<th class='py-0.5 pr-2 text-left font-normal'>Stat</th>
							<For each={players()}>{(player) => <th class='px-1 py-0.5 text-right font-normal'>{player.name}</th>}</For>
						</tr>
					</thead>
					<tbody>
						<For each={score.stats({ hidden: true })}>
							{(stat) => (
								<tr class='border-t border-border/50' data-stat={stat.id}>
									<td class={cn('py-0.5 pr-2', { 'text-muted-foreground': stat.hidden })}>{score.label(stat)}</td>
									<For each={players()}>{(player) => <td class='px-1 py-0.5 text-right'>{score.format(stat, value(player.id, stat.id))}</td>}</For>
								</tr>
							)}
						</For>
					</tbody>
				</table>
			</div>
		</section>
	)
}
