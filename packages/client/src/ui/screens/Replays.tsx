import { For, onCleanup, onMount, Show } from 'solid-js'
import type { ReplayPlayback, ReplaysController } from '#client/client/screens/index'
import { Button, Meter, Panel, pickFiles, ScrollArea, Slider, Text, useOverlays } from '#client/ui/kit/index'
import { askToDelete } from '#client/ui/hud/Saves.tsx'
import { useWords } from '#client/ui/words'

/** Seconds as `m:ss` */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/**
 * What the replays' screen is given: the replays (`ReplaysController`), and the way out
 *
 * @beta
 */
export interface ReplaysProps {
	/** The replays this browser kept: listed, watched, kept as a file, thrown away */
	replays: ReplaysController
	/** Takes the player out of the screen */
	leave: () => void
}

/**
 * The client's screen of the replays this browser kept, newest first: to watch, keep as a file or throw away; and
 * one opened from a file
 *
 * @beta
 */
export function ReplaysScreen(props: ReplaysProps) {
	const overlays = useOverlays()
	// (the controller is this screen's for as long as it stands, its refresh bound below: another is another screen)
	const { replays } = props
	const words = useWords()
	onMount(() => void replays.refresh())
	return (
		<ScrollArea
			class='grid h-full place-items-center bg-[radial-gradient(ellipse_at_50%_30%,var(--vg-panel)_0%,var(--vg-panel-deep)_70%)] p-6 text-foreground'
			data-scene='replays'
		>
			<Panel class='grid w-[min(92vw,640px)] gap-3 px-6 py-5'>
				<Text kind='title'>{words.text('ui.replays.title')}</Text>
				<p class='text-[13px] text-muted-foreground'>
					{replays.said() || (replays.list().length ? words.text('ui.replays.kept') : words.text('ui.replays.none'))}
				</p>
				<For each={replays.list()}>
					{(replay) => (
						<div class='flex items-center gap-2 border-t border-border pt-2' data-replay={replay.id}>
							<div class='grid flex-1'>
								<span>{words.text(replay.name)}</span>
								<Text kind='note'>
									{new Date(replay.at).toLocaleString()} · {clock(replay.seconds)} ·{' '}
									{words.text('ui.replays.size', { size: Math.max(1, Math.round(replay.size / 1024)) })}
								</Text>
							</div>
							<Button size='sm' onClick={() => replays.watch(replay.id)}>
								{words.text('ui.replays.watch')}
							</Button>
							<Button size='sm' onClick={() => void replays.download(replay.id)}>
								{words.text('ui.replays.download')}
							</Button>
							<Button size='sm' onClick={() => void askToDelete(overlays, replay.name, () => replays.remove(replay.id))}>
								{words.text('ui.replays.delete')}
							</Button>
						</div>
					)}
				</For>
				<div class='flex gap-2 border-t border-border pt-3'>
					<Button
						size='sm'
						onClick={() =>
							void pickFiles({ accept: '.gz,.json,.wcreplay' }).then(([chosen]) => {
								if (chosen) void replays.open(chosen)
							})
						}
					>
						{words.text('ui.replays.open')}
					</Button>
					<Button size='sm' onClick={() => props.leave()}>
						{words.text('ui.back')}
					</Button>
				</div>
			</Panel>
		</ScrollArea>
	)
}

/**
 * What the bar over a replay is given: what plays it (`ReplayPlayback`)
 *
 * @beta
 */
export interface ReplayBarProps {
	/** The replay being played: held and let go, faster or slower, taken to any moment */
	playback: ReplayPlayback
}

/**
 * The client's bar over a replay: hold and go on, how fast, and where in it, on a slider to go to any moment
 *
 * @beta
 */
export function ReplayBar(props: ReplayBarProps) {
	// (a playback is this bar's, disposed with it: another playback is another bar)
	const { playback } = props
	const words = useWords()
	onCleanup(() => playback.dispose())
	return (
		<Panel class='grid w-[420px] gap-1.5 px-3 py-2 text-[13px]' data-replay-bar>
			<div class='flex items-center gap-1.5'>
				<Button size='sm' tip={words.text(playback.playing() ? 'ui.replays.hold' : 'ui.replays.goOn')} onClick={() => playback.toggle()}>
					{playback.playing() ? '⏸' : '▶'}
				</Button>
				<Button
					size='sm'
					tip={words.text('ui.replays.step.tip')}
					aria-label={words.text('ui.replays.step')}
					onClick={() => playback.step()}
					data-replay-step
				>
					⏭
				</Button>
				<For each={playback.speeds}>
					{(speed) => (
						<Button size='sm' variant={playback.speed() === speed ? 'chosen' : 'default'} onClick={() => playback.setSpeed(speed)}>
							{speed}×
						</Button>
					)}
				</For>
				<span class='ms-auto text-muted-foreground tabular-nums'>
					{clock(playback.seconds())} / {clock(playback.length)}
				</span>
			</div>
			<Show when={playback.length > 0}>
				<Slider
					show={false}
					min={0}
					max={playback.length}
					step={0.5}
					value={Math.min(playback.seconds(), playback.length)}
					data-tip={words.text('ui.replays.seek.tip')}
					aria-label={words.text('ui.replays.seek')}
					onCommit={(seconds) => playback.seek(seconds)}
				/>
			</Show>
			<Show when={playback.catchingUp() !== null}>
				<div data-replay-catching-up>
					<Meter value={playback.catchingUp()!} size='sm' label={words.text('ui.replays.catchingUp')} />
				</div>
			</Show>
			<Show when={playback.apart() !== null}>
				<p class='text-[12px] text-warning' data-replay-apart>
					{words.text('ui.replays.apart', { at: clock(playback.apart()!) })}
				</p>
			</Show>
		</Panel>
	)
}
