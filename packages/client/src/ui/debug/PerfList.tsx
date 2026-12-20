import { Key } from '@solid-primitives/keyed'
import type { SystemTiming } from '@v12-engine/engine'
import type { ComputerTiming } from '@v12-engine/engine/ai'
import { For, Show } from 'solid-js'
import type { FirstSeenEvent } from '#client/client/debug/FirstSeen'
import type { PerfSample } from '#client/client/debug/PerfStats'
import { DETAIL_KINDS } from '#client/client/WorldDetail'
import { formatNumber } from '#client/client/formatNumber'

const statTerm = 'text-muted-foreground'
const statSub = 'pl-3 text-[12px] text-muted-foreground'
const statSubSub = 'pl-6 text-[12px] text-muted-foreground'
const statValue = 'text-right tabular-nums'
const statList = 'grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 border-t border-border py-1.5'

const ms = (value: number | undefined) => (value === undefined ? 'n/a' : `${value.toFixed(2)} ms`)
const count = (value: number) => formatNumber(value)

/** What the frame time is, and why the CPU's and the GPU's need not add up to it */
const FRAME_TIP =
	'From one frame to the next, the wait for the screen (vsync) in it: at 120 Hz no frame is shorter than 8.33 ms, however little the CPU and the GPU take'
const CPU_TIP =
	'What the processor spends on a frame: the simulation, the client’s frame and the renderer’s. The card draws a frame while the processor makes the next, so the CPU and the GPU overlap: they need not add up to the frame time'
const GPU_TIP =
	'What the card spends on a frame: from its first pass’s start to its last pass’s end, as the card stamps them (timed while this is open). It overlaps the CPU’s time of the next frame'
/** What each part of the renderer's frame is (`FRAME_PARTS`) */
const DRAWING_TIPS: Record<string, string> = {
	'side views': 'The other views drawn with every frame: a portrait, a minimap of the world',
	culling: 'The copies the main view keeps: what is in view, of every batch that moved or changed',
	picture: 'The passes after the view set up: the temporal blend, the occlusion, the glow, the finish',
	cascades: 'The sun’s shadows: each cascade’s box, and the copies it keeps',
	uniforms: 'The frame’s numbers for the shaders: the camera, the sun, the lamps binned for the view',
	uploads: 'The copies kept sent to the card',
	encoding: 'The frame’s passes recorded into a command buffer and submitted to the card'
}

/** The causes of a frame over the budget shown under it, the longest first: the rest added up */
const FIRST_SEEN_SHOWN = 4

/** A shader or a model made the first time, in a few words: its name, its material or unit, what made it */
function causeLabel(cause: FirstSeenEvent): string {
	const what = cause.kind === 'shader' ? `shader ${cause.name}${cause.material ? ` (${cause.material})` : ''}` : `model ${cause.name}`
	return `${what}${cause.unit ? `, ${cause.unit}` : ''}: ${cause.cause}`
}

/** Its details, for the tip: the mesh, the colour, how long it took to compile, whether it was the first of its kind */
function causeTip(cause: FirstSeenEvent): string {
	const parts = [
		cause.mesh && `mesh ${cause.mesh}`,
		cause.color && `colour ${cause.color}`,
		cause.readyMs !== undefined && `compiled in ${cause.readyMs.toFixed(0)} ms`
	]
	if (cause.kind === 'model') parts.push(cause.first ? 'the first of its file and colour' : 'one more of its file and colour')
	return parts.filter(Boolean).join(', ')
}

/**
 * What the performance list is given: a sample of the frame, and what the simulation and the computer players cost
 *
 * @beta
 */
export interface PerfListProps {
	/** The frame's measurements, as the performance sampler took them */
	sample: PerfSample
	/** The simulation's own systems, timed per tick where it runs in this tab */
	systems?: readonly SystemTiming[]
	/** The computer players, timed per think where the simulation runs in this tab: a row each, its modules under it */
	computers?: readonly ({ name: string } & ComputerTiming)[]
	/**
	 * What the frame's own work is called, besides the simulation and the renderer's: `client` for a game's, `editor` for
	 * an editor's. With no simulation (`simulation: false`), it is the only other part of the CPU's
	 */
	work?: string
	/** Whether there is a simulation stepped each frame: a game's. Yes when left out */
	simulation?: boolean
	/** Counts of the one who measures, under the memory: a game's entities, a map's objects */
	counts?: readonly { label: string; value: number }[]
}

/**
 * How the frame is spent, what is drawn and what memory is used, from a `PerfSample`: the game's stats window and the
 * editor's Metrics panel
 *
 * @beta
 */
export function PerfList(props: PerfListProps) {
	const s = () => props.sample
	return (
		<>
			<dl class={statList}>
				<dt class={statTerm}>FPS</dt>
				<dd class={statValue}>{Math.round(s().fps)}</dd>
				<dt class={statTerm} data-tip={FRAME_TIP}>
					Frame time
				</dt>
				<dd class={statValue}>{ms(s().frameTime)}</dd>
				<dt class={statSub} data-tip='Frames of the last second over 20 ms, and the slowest: what hitches, which an average hides'>
					slow frames
				</dt>
				<dd class={statValue}>
					{s().slowFrames} (slowest {ms(s().slowestFrame)})
				</dd>
				<dt class={statTerm} data-tip={CPU_TIP}>
					CPU
				</dt>
				<dd class={statValue}>{ms(s().cpuTime)}</dd>
				<Show when={props.simulation !== false}>
					<dt class={statSub}>simulation</dt>
					<dd class={statValue}>{ms(s().simulationTime)}</dd>
				</Show>
				<dt class={statSub}>{props.work ?? 'client'}</dt>
				<dd class={statValue}>{ms(s().clientTime)}</dd>
				<Show when={s().workerTick !== undefined}>
					<dt class={statTerm} data-tip='The simulation runs in a worker: its ticks are not part of the frame'>
						Worker tick
					</dt>
					<dd class={statValue}>
						{ms(s().workerTick)} (most {ms(s().workerTickMax)})
					</dd>
				</Show>
				<Show when={s().drawing}>
					{(drawing) => (
						<>
							<dt class={statSub} data-tip='The renderer’s own frame after the game’s phases: what it culls, sends and encodes for the card'>
								drawing
							</dt>
							<dd class={statValue}>{ms(s().sceneTime)}</dd>
							<For each={drawing()}>
								{(part) => (
									<>
										<dt class={statSubSub} data-perf-drawing={part.name} data-tip={DRAWING_TIPS[part.name]}>
											{part.name}
										</dt>
										<dd class={statValue}>{ms(part.ms)}</dd>
									</>
								)}
							</For>
						</>
					)}
				</Show>
				<dt class={statTerm} data-tip={GPU_TIP}>
					GPU
				</dt>
				<dd class={statValue} data-tip={s().gpuTime === undefined ? 'The browser does not tell how long the GPU takes' : undefined}>
					{ms(s().gpuTime)}
				</dd>
				<For each={s().gpuPasses ?? []}>
					{(pass) => (
						<>
							<dt class={statSub} data-tip='A run of passes the GPU had in hand at once, named for the longest of them: these add up to the GPU line'>
								{pass.name}
							</dt>
							<dd class={statValue}>{ms(pass.ms)}</dd>
						</>
					)}
				</For>
			</dl>
			<Show when={s().phases.length}>
				<dl class={statList} data-perf-phases>
					<dt
						class={statTerm}
						data-tip='What each phase of the frame takes on the CPU, averaged over the last second; a part is inside its phase, not beside it'
					>
						Phases, per frame
					</dt>
					<dd />
					<For each={s().phases}>
						{(phase) => (
							<>
								<dt class={phase.of ? statSubSub : statSub}>{phase.name}</dt>
								<dd class={statValue}>{ms(phase.ms)}</dd>
							</>
						)}
					</For>
					<dt class={statTerm} data-tip='The latest frames over 33 ms, and the phase that took most of each (its part after it)'>
						Hitches
					</dt>
					<dd class={statValue}>{s().hitches.length ? `${s().hitches.length} latest` : 'none'}</dd>
					<For each={[...s().hitches].reverse()}>
						{(hitch) => (
							<>
								<dt class={statSub} data-perf-hitch>
									{hitch.phase}
									{hitch.part ? ` / ${hitch.part}` : ''}
								</dt>
								<dd class={statValue}>
									{hitch.frameMs.toFixed(0)} ms, {hitch.ago.toFixed(0)} s ago
								</dd>
							</>
						)}
					</For>
				</dl>
			</Show>
			<Show when={s().firstSeen}>
				{(seen) => (
					<dl class={statList} data-perf-first-seen>
						<dt
							class={statTerm}
							data-tip={`The latest frames over ${seen().overMs} ms, each with what was compiled and built in it the first time it was drawn, the longest first (client.firstSeen): what a warm-up (GameView.world.warm) can make ahead`}
						>
							First seen
						</dt>
						<dd class={statValue}>{seen().hitches.length ? `${seen().hitches.length} over ${seen().overMs} ms` : 'none'}</dd>
						<For each={[...seen().hitches].reverse()}>
							{(hitch) => (
								<>
									<dt class={statSub} data-first-seen-hitch>
										{hitch.causes.length ? `${hitch.causes.length} made` : 'nothing made'}
									</dt>
									<dd class={statValue}>
										{hitch.frameMs.toFixed(0)} ms, {((performance.now() - hitch.at) / 1000).toFixed(0)} s ago
									</dd>
									<For each={hitch.causes.slice(0, FIRST_SEEN_SHOWN)}>
										{(cause) => (
											<>
												<dt class={statSubSub} data-first-seen-cause={cause.kind} data-tip={causeTip(cause)}>
													{causeLabel(cause)}
												</dt>
												<dd class={statValue}>{ms(cause.ms)}</dd>
											</>
										)}
									</For>
									<Show when={hitch.causes.length > FIRST_SEEN_SHOWN}>
										<dt class={statSubSub}>and {hitch.causes.length - FIRST_SEEN_SHOWN} more</dt>
										<dd class={statValue}>{ms(hitch.causes.slice(FIRST_SEEN_SHOWN).reduce((sum, cause) => sum + cause.ms, 0))}</dd>
									</Show>
								</>
							)}
						</For>
						<dt class={statSub} data-tip='Shaders compiled and models built since the game began, and of them by a warm-up'>
							made so far
						</dt>
						<dd class={statValue}>
							{count(seen().shaders.count)} shaders ({count(seen().shaders.warm)} warm), {count(seen().models.count)} models (
							{count(seen().models.warm)} warm)
						</dd>
					</dl>
				)}
			</Show>
			<Show when={s().budget}>
				{(budget) => (
					<dl class={statList} data-perf-budget>
						<dt
							class={statTerm}
							data-tip='The work done in pieces (the units’ skeletons asked for, debris, the switches of level, the scenery’s merging, the grass laid) draws from one budget a frame (GameView.world.frameBudget): what it took a frame over the last second, of the total, and the most one frame took'
						>
							Frame budget
						</dt>
						<dd class={statValue}>
							{ms(budget().ms)} of {budget().total === Infinity ? 'no limit' : ms(budget().total)}, at most {ms(budget().longest)}
						</dd>
						<For each={budget().works}>
							{(work) => (
								<>
									<dt
										class={statSub}
										data-perf-budget-work={work.name}
										data-tip='What it took a frame, the most it may take, and in how many frames of the last second it waited for want of room (in the order it has the room in)'
									>
										{work.name}
									</dt>
									<dd class={statValue}>
										{ms(work.ms)} of {ms(work.most)}
										{work.waited ? `, waited in ${work.waited}` : ''}
									</dd>
								</>
							)}
						</For>
					</dl>
				)}
			</Show>
			<Show when={props.systems?.length}>
				<dl class={statList}>
					<dt class={statTerm} data-tip='What each system of the simulation takes, per tick, in the order they run'>
						Systems, per tick
					</dt>
					<dd />
					<Key each={props.systems ?? []} by={(system) => system.name}>
						{(system) => (
							<>
								<dt class={statSub} data-tip={`Runs in the ${system().phase} phase`}>
									{system().name}
								</dt>
								<dd class={statValue}>{ms(system().ms)}</dd>
							</>
						)}
					</Key>
				</dl>
			</Show>
			<Show when={props.computers?.length}>
				<dl class={statList}>
					<dt class={statTerm} data-tip='What each computer player takes a think, averaged (the longest after it), and what of it each part takes'>
						Computers, per think
					</dt>
					<dd />
					<For each={props.computers ?? []}>
						{(computer) => (
							<>
								<dt class={statSub}>{computer.name}</dt>
								<dd class={statValue}>
									{ms(computer.average)} (most {ms(computer.longest)})
								</dd>
								<Show when={computer.snapshot !== undefined}>
									<dt class={statSubSub} data-tip='Taking the picture of the game its seat sees: the part of a think the computer does not choose'>
										snapshot
									</dt>
									<dd class={statValue}>{ms(computer.snapshot)}</dd>
								</Show>
								<Show when={computer.view !== undefined}>
									<dt class={statSubSub} data-tip='Reading the picture into its view: every unit to its sets and its cell, the ledger'>
										view
									</dt>
									<dd class={statValue}>{ms(computer.view)}</dd>
								</Show>
								<For each={Object.entries(computer.modules ?? {})}>
									{([id, time]) => (
										<>
											<dt class={statSubSub}>{id}</dt>
											<dd class={statValue}>{ms(time)}</dd>
										</>
									)}
								</For>
							</>
						)}
					</For>
				</dl>
			</Show>
			<dl class={statList}>
				<dt class={statTerm}>Draw calls</dt>
				<dd class={statValue}>{count(s().drawCalls)}</dd>
				<dt class={statTerm}>Meshes drawn</dt>
				<dd class={statValue}>
					{count(s().activeMeshes)} / {count(s().meshes)}
				</dd>
				<dt class={statTerm}>Triangles drawn</dt>
				<dd class={statValue}>{count(s().activeTriangles)}</dd>
				<dt class={statTerm}>Vertices</dt>
				<dd class={statValue}>{count(s().vertices)}</dd>
				<dt class={statTerm}>Textures</dt>
				<dd class={statValue}>{count(s().textures)}</dd>
				<dt class={statTerm}>Materials</dt>
				<dd class={statValue}>{count(s().materials)}</dd>
				<dt class={statTerm}>Particles</dt>
				<dd class={statValue}>{count(s().particles)}</dd>
				<dt class={statTerm} data-tip='Clips playing, and the animations they run: one for every bone or node a clip moves'>
					Clips playing
				</dt>
				<dd class={statValue}>
					{count(s().clips)} ({count(s().animations)} animations)
				</dd>
			</dl>
			<Show when={s().scenery}>
				{(scenery) => (
					<dl class={statList}>
						<dt class={statTerm} data-tip='Doodads merged by chunks of the map: what of a chunk has one material is one mesh'>
							Scenery merged
						</dt>
						<dd class={statValue}>
							{count(scenery().merged)} in {count(scenery().chunkMeshes)} meshes
						</dd>
						<dt class={statSub}>chunks</dt>
						<dd class={statValue}>{count(scenery().chunks)}</dd>
						<dt class={statTerm} data-tip="Doodads drawn as copies of their model's mesh: many of a model, what glows, what just changed">
							Scenery as copies
						</dt>
						<dd class={statValue}>
							{count(scenery().copies)} in {count(scenery().copyMeshes)} meshes
						</dd>
						<dt class={statTerm} data-tip='Doodads on a mesh of their own, taken out by code (lift)'>
							Scenery on its own
						</dt>
						<dd class={statValue}>{count(scenery().own)}</dd>
					</dl>
				)}
			</Show>
			<Show when={s().detail?.things ? s().detail : undefined}>
				{(detail) => (
					<dl class={statList}>
						<dt class={statTerm} data-tip='Things drawn by levels of detail: at full, lighter, or not at all past a distance'>
							Detail levels
						</dt>
						<dd class={statValue}>
							{count(detail().things)} things, {count(detail().switches)} switches/s
						</dd>
						<For each={DETAIL_KINDS.filter((kind) => detail().levels[kind].length)}>
							{(kind) => (
								<>
									<dt class={statSub}>{kind}</dt>
									<dd class={statValue}>
										{detail()
											.levels[kind].map((n, level) => `${count(n)} at ${level ? level : 'full'}`)
											.join(', ')}
										{detail().hidden[kind] ? `, ${count(detail().hidden[kind])} not drawn` : ''}
									</dd>
								</>
							)}
						</For>
						<Show when={detail().files.loaded + detail().files.loading + detail().files.failed}>
							<dt
								class={statSub}
								data-tip='The levels’ files: loaded, loading (drawn at the nearest level there is meanwhile), and those that did not load'
							>
								level files
							</dt>
							<dd class={statValue}>
								{count(detail().files.loaded)} loaded, {count(detail().files.loading)} loading
								{detail().files.failed ? `, ${count(detail().files.failed)} missing` : ''}
							</dd>
						</Show>
						<Show when={detail().files.impostors}>
							<dt class={statSub} data-tip='Pictures of models for the distance (impostors): how many, and their atlases on the graphics card'>
								pictures
							</dt>
							<dd class={statValue}>
								{count(detail().files.impostors)}, {Math.round(detail().files.impostorBytes / 1024 / 1024)} MB
							</dd>
						</Show>
						<Show when={detail().files.budget}>
							<dt
								class={statSub}
								data-tip='What the levels’ files and the pictures take, of the budget (GameView.world.detail.budgetMB); models refused a picture for want of room'
							>
								memory
							</dt>
							<dd class={statValue}>
								{Math.round((detail().files.bytes + detail().files.impostorBytes) / 1024 / 1024)} of {Math.round(detail().files.budget / 1024 / 1024)}{' '}
								MB
								{detail().files.refused ? `, ${count(detail().files.refused)} refused a picture` : ''}
							</dd>
						</Show>
						<dt class={statSub} data-tip='Their triangles as drawn now, in view or not, against all at full'>
							triangles
						</dt>
						<dd class={statValue}>
							{count(detail().triangles)} / {count(detail().fullTriangles)}
						</dd>
						<dt class={statSub} data-tip='Their shadows’ triangles, cast at their own levels (the shadows’ bias)'>
							shadow triangles
						</dt>
						<dd class={statValue}>{count(detail().shadowTriangles)}</dd>
					</dl>
				)}
			</Show>
			<dl class={statList}>
				<dt class={statTerm}>JS memory</dt>
				<dd class={statValue}>{s().heapUsed === undefined ? 'n/a' : `${Math.round(s().heapUsed!)} / ${Math.round(s().heapLimit!)} MB`}</dd>
				<For each={props.counts ?? []}>
					{(item) => (
						<>
							<dt class={statTerm}>{item.label}</dt>
							<dd class={statValue}>{count(item.value)}</dd>
						</>
					)}
				</For>
			</dl>
		</>
	)
}
