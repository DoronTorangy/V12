import { formatTime } from '@v12-engine/client/common'
import { For, type JSX, Show } from 'solid-js'
import { addMarker, CINEMATIC_ID } from '#editor/editor/cinematic'
import { type CinematicModel, SPEEDS } from '#editor/editor/cinematicModel'
import type { ParamDef } from '@v12-engine/client'
import { Button, Label, MenuButton, NumberField, Popover, Select, TextField, Toggle } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { iconButton, labelButton } from './shared'

/*
 * The Cinematic panel's bar (design review D18): the cinematic open, made, duplicated, renamed and deleted; how long it
 * lasts; the transport (stop, a frame back, play, a frame on, how fast, the loop); its params; the preview in the view
 * and Play in game; split, a marker, the zoom; and the field a name is asked in. What it does is the model's
 */

/** How the timeline is used with the pointer, for the panel's help tooltip */
const HOW =
	'Click a clip or a key to select it; Shift+click adds or takes away; drag from an empty place to select with a box. ' +
	'Drag what is selected to move it, onto another lane of its kind too; it lands on other items, markers, the playhead, seconds and frames (Ctrl/⌘ held: anywhere). ' +
	'Alt held as you start dragging moves a copy. Drag a clip’s edge to trim it. Double-click a row to add there. ' +
	'The wheel over the ruler, or a pinch, zooms; Shift+wheel goes along in time; the middle button drags the view. Every key is in the list of keys, under The cinematic'

/**
 * The Cinematic panel's bar, and the field a name is asked in under it
 *
 * @internal
 */
export function CinematicBar(props: { model: CinematicModel; tools?: JSX.Element }) {
	const {
		editor,
		ids,
		open,
		def,
		show,
		newItems,
		duplicate,
		rename,
		deleteIt,
		playhead,
		fps,
		length,
		editDef,
		edit,
		keyTip,
		stopToIn,
		run,
		playing,
		play,
		rate,
		loopOf,
		loopFrom,
		loopTo,
		params,
		previewOn,
		runHooks,
		playInGame,
		exportVideo,
		exporting,
		zoomTo,
		pps,
		fit,
		asking,
		setAsking
	} = props.model
	return (
		<>
			<div class='flex flex-none flex-wrap items-center gap-1 border-b border-border px-2 py-1'>
				<Select
					searchable
					size='sm'
					wide={false}
					class='w-52'
					aria-label='The cinematic'
					data-tip='The cinematic open: each of the game’s is a file, cinematics/<id>.json, saved with the map (Ctrl+S)'
					placeholder={ids().length ? 'Pick a cinematic…' : 'No cinematics yet'}
					value={ids().includes(open()) ? open() : undefined}
					options={ids().map((id) => ({ value: id, label: id }))}
					onValue={(id) => show(id)}
				/>
				<MenuButton size='sm' items={newItems} data-cinematic-new data-tip='Make a cinematic: from nothing, or from a track of tracks.json'>
					<Icon name='add' size={14} />
					New
				</MenuButton>
				<Show when={def()}>
					<Button variant='bare' class={iconButton} tip='Duplicate the cinematic' aria-label='Duplicate the cinematic' onClick={duplicate}>
						<Icon name='duplicate' size={15} />
					</Button>
					<Button variant='bare' class={iconButton} tip='Rename the cinematic (and its file)' aria-label='Rename the cinematic' onClick={rename}>
						<Icon name='rename' size={15} />
					</Button>
					<Button
						variant='bare'
						class={iconButton}
						tip={editor.files.removable ? 'Delete the cinematic (and its file)' : 'Where the game’s files are kept, none can be deleted'}
						aria-label='Delete the cinematic'
						disabled={!editor.files.removable}
						onClick={deleteIt}
					>
						<Icon name='delete' size={15} />
					</Button>
					<span class='mx-1 h-5 w-px bg-border' />
					<span
						class='font-mono text-[12px] text-muted-foreground tabular-nums'
						data-cinematic-time
						data-tip='Where the playhead is: seconds, and frames (30 a second) between them'
					>
						{formatTime(playhead(), fps)}
					</span>
					<span class='text-faint-foreground'>/</span>
					<NumberField
						size='sm'
						class='w-20'
						steppers={false}
						min={0}
						step={0.5}
						aria-label='Seconds long'
						data-tip='How long it lasts, in seconds: until its last item when nothing is said'
						value={def()!.length ?? Number(length().toFixed(2))}
						onEmpty={() =>
							editDef('Let the cinematic last until its last item', (current) => {
								const { length: _, ...rest } = current
								return rest
							})
						}
						onValue={(seconds) => editDef('Change how long the cinematic lasts', (current) => ({ ...current, length: seconds }), 'cinematic.length')}
					/>
					<Show when={def()!.length !== undefined}>
						<Button
							variant='bare'
							class={labelButton}
							tip='Until its last item'
							onClick={() =>
								editDef('Let the cinematic last until its last item', (current) => {
									const { length: _, ...rest } = current
									return rest
								})
							}
						>
							Auto
						</Button>
					</Show>
					<span class='mx-1 h-5 w-px bg-border' />
					{/* the transport: stop, a frame back, play, a frame on, how fast, the loop */}
					<div class='flex items-center gap-0.5' data-cinematic-transport>
						<Button
							variant='bare'
							class={iconButton}
							tip='Stop: paused, the playhead back to the in point (the start without one)'
							data-tip-key={keyTip('stop')}
							aria-label='Stop'
							onClick={stopToIn}
							data-cinematic-stop
						>
							<Icon name='to-start' size={15} />
						</Button>
						<Button
							variant='bare'
							class={iconButton}
							tip='A frame back (Ctrl/⌘: a second)'
							data-tip-key={keyTip('frame-back')}
							aria-label='A frame back'
							onClick={(event) => run(event.ctrlKey || event.metaKey ? 'second-back' : 'frame-back', true)}
						>
							<Icon name='step-back' size={15} />
						</Button>
						<Button
							variant='bare'
							class={cn(iconButton, { 'text-accent': playing() })}
							tip={
								playing()
									? 'Pause: the picture stands where it is'
									: 'Play from the playhead in the view, as the game plays it: the camera, the screen, the lines, the units'
							}
							data-tip-key={keyTip('play')}
							aria-label={playing() ? 'Pause' : 'Play'}
							aria-pressed={playing()}
							onClick={play}
							data-cinematic-play
						>
							<Icon name={playing() ? 'pause' : 'play'} size={15} />
						</Button>
						<Button
							variant='bare'
							class={iconButton}
							tip='A frame on (Ctrl/⌘: a second)'
							data-tip-key={keyTip('frame-on')}
							aria-label='A frame on'
							onClick={(event) => run(event.ctrlKey || event.metaKey ? 'second-on' : 'frame-on', true)}
						>
							<Icon name='step' size={15} />
						</Button>
						<MenuButton
							size='sm'
							variant='ghost'
							items={() =>
								SPEEDS.map((speed) => ({
									label: `${speed}×`,
									hint: speed === 1 ? 'As the game plays it' : speed < 1 ? 'Slower, to look closely' : 'Faster, to run through it',
									checked: Math.abs(rate() - speed) < 1e-6,
									run: () => rate.set(speed)
								}))
							}
							data-cinematic-speed
							aria-label='How fast it plays'
							data-tip={`How fast it plays here: ${rate()}× (${keyTip('slower') ?? 'Shift+,'} slower, ${keyTip('faster') ?? 'Shift+.'} faster). The game plays it at its own rate`}
						>
							<span class='font-mono text-[12px] tabular-nums'>{rate()}×</span>
						</MenuButton>
						<Button
							variant='bare'
							class={cn(iconButton, { 'text-accent': !!loopOf().on })}
							tip={
								loopOf().on
									? `Looping from ${formatTime(loopFrom(), fps)} to ${formatTime(loopTo(), fps)}. Click to play on to the end`
									: 'Loop: play the stretch between the in point (I) and the out point (O) over and over; the whole of it without them'
							}
							data-tip-key={keyTip('loop')}
							aria-label='Loop'
							aria-pressed={!!loopOf().on}
							onClick={() => run('loop', true)}
							data-cinematic-loop
						>
							<Icon name='loop' size={15} />
						</Button>
					</div>
					{/* what the panel adds for the one who writes it: Insert, the script, copying it as code, subtitles, recording the camera */}
					{props.tools}
					<span class='flex-1' />
					<Show when={Object.keys(def()!.params ?? {}).length}>
						<Popover
							placement='bottom-end'
							trigger={
								<Button
									variant='bare'
									class={iconButton}
									aria-label='Params'
									tip='What the cinematic is handed here, as the game would hand it (params)'
									data-cinematic-params
								>
									<Icon name='params' size={15} />
								</Button>
							}
						>
							<div class='grid w-64 gap-2'>
								<Popover.Title>Params</Popover.Title>
								<For each={Object.entries(def()!.params ?? {})}>
									{([name, param]) => (
										<ParamField name={name} param={param} value={params()[open()]?.[name]} onValue={(value) => props.model.setParam(name, value)} />
									)}
								</For>
							</div>
						</Popover>
					</Show>
					<Button
						variant='bare'
						class={cn(iconButton, { 'text-accent': previewOn() })}
						tip={
							previewOn()
								? 'The view shows the cinematic at the playhead: its camera, its screen, its lines, its units. Click to look at the map as it is'
								: 'The view shows the map as it is. Click to preview the cinematic in it'
						}
						aria-label='Preview in the view'
						aria-pressed={previewOn()}
						onClick={() => previewOn.set(!previewOn())}
						data-cinematic-preview
					>
						<Icon name={previewOn() ? 'shown' : 'hidden'} size={15} />
					</Button>
					<Button
						variant='bare'
						class={cn(iconButton, { 'text-accent': runHooks() })}
						tip={
							runHooks()
								? 'The game’s code runs here too: the hooks of its entry (GameView.cinematics.defs), and the code its refs and conditions name, as in the game. Its errors are in the Console. Click to preview without it'
								: 'Run the game’s code here too: the hooks of the cinematic’s entry (start, end, marker:…, item:…:start…), as in the game. Off, they run only in the game (Play in game)'
						}
						aria-label='Run the game’s hooks here'
						aria-pressed={runHooks()}
						onClick={() => runHooks.set(!runHooks())}
						data-cinematic-hooks
					>
						<Icon name='code' size={15} />
					</Button>
					<Button
						variant='bare'
						class={iconButton}
						tip={
							editor.playing()
								? 'Play it in the game played here now, with its units, from the start'
								: 'Play here, and the cinematic in the game from the start: with the units of the world, its orders sent'
						}
						data-tip-key={keyTip('play-in-game')}
						aria-label='Play in game'
						onClick={playInGame}
						data-cinematic-play-in-game
					>
						<Icon name='play-here' size={15} />
					</Button>
					<Button
						variant='bare'
						class={cn(iconButton, { 'text-accent': exporting() })}
						tip='Export video: an MP4 of the cinematic as the game plays it, 1920×1080 at 60 a second, with its sound. Made frame by frame, slower than it plays'
						aria-label='Export video'
						disabled={exporting()}
						onClick={() => void exportVideo()}
						data-cinematic-export
					>
						<Icon name='film' size={15} />
					</Button>
					<span class='mx-1 h-5 w-px bg-border' />
					<Button
						variant='bare'
						class={iconButton}
						tip='Cut the clips across the playhead in two: those selected, or all of them with nothing selected'
						data-tip-key={keyTip('split')}
						aria-label='Split'
						onClick={() => run('split') || undefined}
					>
						<Icon name='split' size={15} />
					</Button>
					<Button
						variant='bare'
						class={iconButton}
						tip='A marker at the playhead: a named moment, where a hook runs (marker:<name>), a script waits (cut.untilMarker), and the playhead jumps (Shift+←/→)'
						data-tip-key={keyTip('marker')}
						aria-label='Add a marker'
						onClick={() => edit('Add a marker', (current) => addMarker(current, playhead()))}
					>
						<Icon name='marker' size={15} />
					</Button>
					<Button
						variant='bare'
						class={iconButton}
						tip='Zoom out'
						data-tip-key={keyTip('zoom-out')}
						aria-label='Zoom out'
						onClick={() => zoomTo(pps() / 1.25)}
					>
						<Icon name='zoom-out' size={15} />
					</Button>
					<Button
						variant='bare'
						class={iconButton}
						tip='Zoom in'
						data-tip-key={keyTip('zoom-in')}
						aria-label='Zoom in'
						onClick={() => zoomTo(pps() * 1.25)}
					>
						<Icon name='zoom-in' size={15} />
					</Button>
					<Button variant='bare' class={labelButton} tip='The whole of it in view' data-tip-key={keyTip('fit')} onClick={fit}>
						Fit
					</Button>
					<span
						class={cn(iconButton, 'cursor-help')}
						tabindex='0'
						aria-label='How the timeline is used'
						data-tip-rich
						data-tip={HOW}
						data-cinematic-help
					>
						<Icon name='info' size={15} />
					</span>
				</Show>
			</div>
			<Show when={asking()}>
				{(asked) => (
					<form
						class='flex flex-none items-center gap-1.5 border-b border-border px-2 py-1'
						data-cinematic-ask
						onSubmit={(event) => {
							event.preventDefault()
							const { name: typed, done, label } = asked()
							const name = typed.trim()
							const valid = label === 'Marker' ? !!name : CINEMATIC_ID.test(name)
							if (!valid) return editor.say(`"${name}" cannot be its name: words, digits, dots and dashes`)
							setAsking(undefined)
							done(name)
						}}
					>
						<span class='text-muted-foreground'>{asked().label}</span>
						<TextField size='sm' class='w-64' value={asked().name} onValue={(name) => setAsking({ ...asked(), name })} autofocus />
						<Button variant='bare' class={labelButton} type='submit'>
							OK
						</Button>
						<Button variant='bare' class={iconButton} onClick={() => setAsking(undefined)} tip='Cancel' aria-label='Cancel'>
							<Icon name='close' size={14} />
						</Button>
					</form>
				)}
			</Show>
		</>
	)
}

/** A param of the cinematic as the panel hands it: a field of its kind (a name for a unit, a region, a camera) */
function ParamField(props: { name: string; param: ParamDef; value: unknown; onValue: (value: unknown) => void }) {
	const label = () => props.param.label ?? props.name
	const value = () => props.value ?? props.param.default
	const text = (shown: unknown) => (shown === undefined ? '' : typeof shown === 'string' ? shown : JSON.stringify(shown))
	return (
		<Label class='grid gap-0.5' data-tip={props.param.hint} data-param={props.name}>
			<span class='text-[12px] text-muted-foreground'>
				{label()}
				{props.param.required ? ' *' : ''} <span class='text-faint-foreground'>({props.param.kind})</span>
			</span>
			{props.param.kind === 'number' ? (
				<NumberField size='sm' value={typeof value() === 'number' ? (value() as number) : undefined} onValue={props.onValue} aria-label={label()} />
			) : props.param.kind === 'toggle' ? (
				<Toggle on={!!value()} onValue={props.onValue} label={label()} />
			) : props.param.kind === 'choice' ? (
				<Select
					size='sm'
					aria-label={label()}
					value={typeof value() === 'string' ? (value() as string) : undefined}
					options={(props.param.options ?? []).map((option) => ({ value: option, label: option }))}
					onValue={props.onValue}
				/>
			) : (
				<TextField
					size='sm'
					aria-label={label()}
					placeholder={
						props.param.kind === 'point'
							? '{"x": 10, "z": 20}'
							: props.param.kind === 'data' || props.param.kind === 'points'
								? 'JSON'
								: 'Its name on the map'
					}
					value={text(value())}
					onValue={(typed) => {
						// a point, points and data are JSON; a name is as it is typed
						if (props.param.kind === 'point' || props.param.kind === 'points' || props.param.kind === 'data') {
							try {
								props.onValue(typed.trim() ? JSON.parse(typed) : undefined)
							} catch {
								// kept as it was until it reads
							}
						} else props.onValue(typed || undefined)
					}}
				/>
			)}
		</Label>
	)
}
