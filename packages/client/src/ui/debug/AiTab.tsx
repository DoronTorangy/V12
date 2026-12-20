import type { InspectTarget } from '@v12-engine/engine'
import type { AiReport } from '@v12-engine/engine/ai'
import { Key } from '@solid-primitives/keyed'
import { createMemo, createSignal, For, type JSX, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { Button, Label, Toggle } from '#client/ui/kit/index'
import { cn } from '#client/ui/kit/cn'
import { link, quiet, clock, ms, Part } from './ai/shared'
import { Goal } from './ai/Goal'
import { Squad } from './ai/Squad'
import { Micro } from './ai/Micro'
import { Economy } from './ai/Economy'
import { Defence } from './ai/Defence'
import { Scouting } from './ai/Scouting'
import { Waves } from './ai/Waves'
import { Team } from './ai/Team'
import { Plans } from './ai/Plans'

/*
 * The AI tab of the debug panel's inspector (AI plan, E1): what the computer that plays the inspected player is
 * thinking, drawn from its report (`Inspection.ai`, plain data that came back from the simulation with the rest of the
 * inspection; nothing here reaches a brain). Its goals as bars, best first, each with its considerations (the raw
 * answer and how much it mattered) on hover and opened; the units a goal holds selected with a click; the decisions it
 * wrote down, newest first; its squads (whose each is, its units selected with a click, its task and how it goes, the
 * place it is about to look at); its plans (every want with what it waits for, and the purse: what is free, promised and
 * held); what it knows of its rivals; its economy; the milliseconds; and each module's own section, drawn as the
 * inspector draws anything it has no words for. Its fights (C2): each squad in one, its foes and odds, whom it hits
 * (selected with a click), who stepped back or turned to a building; the units that fled and where to; its heroes and
 * what each learns next; who shops for what. Its economy (C4): each base with its workers on each resource against what
 * it wants and what its mines serve, the workers that fled a raid, where the next hall stands; its defence: the raids
 * on now (the intruders selected with a click) with the squad that answers each, the raids each base had, the towers
 * it wants. Its scouting (C3): every place it means to look at with how long since it was in sight, those due, the
 * scout (selected with a click) and where it goes. Its team (C5): the computers of its side, the calls for help on the
 * team's board and who answered, the plan of an attack together. What it plays by (D1): its profile resolved, with
 * what it was seated with. Its waves (D2): the one whose turn it is, each unit type or role of its group free against
 * wanted, when it may go and what it waits for; the waves sent. A switch (E2), where the game's view has an AI overlay
 * (`GameView.hud.debug.ai`), draws its squads, its threat map and what it knows over the ground.
 */

/**
 * The AI tab: the report of the computer that plays the inspected player
 *
 * @beta
 */
export function AiTab(props: {
	client: HudClient
	report: AiReport
	/** Opens something in the inspector */
	open: (target: InspectTarget) => void
	/** Draws a value the tab has no words for, as the inspector draws it */
	tree: (value: unknown) => JSX.Element
}) {
	const report = () => props.report
	const seconds = (tick: number) => tick / (report().tickRate || 1)
	const goals = createMemo(() => [...report().goals].sort((a, b) => b.score - a.score))
	const top = () => Math.max(1, goals()[0]?.score ?? 0)
	const decisions = () => [...report().decisions].reverse()
	const timing = () => report().timing
	// what it is thinking, over the ground (E2): the game's view's AI overlay, made while the switch is on
	const tools = () => props.client.debugTools
	const [shown, setShown] = createSignal(tools().aiOverlay)

	return (
		<div class='grid gap-1.5' data-ai-tab>
			<p class='tabular-nums'>
				<strong>{report().brain}</strong>
				<span class={quiet}>
					{' '}
					· {report().thinks} thinks · {report().goal ? <>on {report().goal}</> : 'nothing worth doing'}
					{report().paused ? ' · paused' : ''}
				</span>
			</p>
			<p class={cn(quiet, 'tabular-nums')} data-tip='Milliseconds of its thinks: for reading, they decide nothing'>
				think {ms(timing()?.last)} · average {ms(timing()?.average)} · longest {ms(timing()?.longest)} · {report().sent} commands its last think
				<Show when={report().budget}>
					{(budget) => (
						<span data-tip='Its budget (F2): how much of a think one tick may do, counted in work, never in milliseconds; and the ticks its last think took'>
							{' '}
							· sliced over {budget().ticks} {budget().ticks === 1 ? 'tick' : 'ticks'}
							{budget().modulesPerTick !== undefined && ` (${budget().modulesPerTick} modules a tick`}
							{budget().unitsPerTick !== undefined && `${budget().modulesPerTick !== undefined ? ', ' : ' ('}${budget().unitsPerTick} units a tick`}
							{(budget().modulesPerTick !== undefined || budget().unitsPerTick !== undefined) && ')'}
						</span>
					)}
				</Show>
			</p>

			<Show when={tools().aiOverlayAvailable}>
				<Label
					class='flex items-center gap-1.5'
					data-ai-overlay-switch
					data-tip='Its squads, its threat map and what it knows, drawn over the ground'
				>
					<Toggle
						on={shown()}
						onValue={(on) => {
							tools().aiOverlay = on
							setShown(tools().aiOverlay)
						}}
					/>
					Show on the map
				</Label>
			</Show>

			<Part title='Goals' count={goals().length}>
				<Show when={goals().length} fallback={<p class={quiet}>It has no goals.</p>}>
					<ul class='grid gap-1' data-ai-goals>
						{/* by id: each poll brings new objects, and a goal opened stays open */}
						<Key each={goals()} by='id'>
							{(goal) => (
								<Goal goal={goal()} top={top()} seconds={seconds} now={report().time} select={(ids) => props.client.controller.select(ids)} />
							)}
						</Key>
					</ul>
				</Show>
			</Part>

			<Part title='Decisions' count={report().decisions.length}>
				<Show when={report().decisions.length} fallback={<p class={quiet}>Nothing decided yet.</p>}>
					<ol class='grid gap-0.5' data-ai-decisions>
						<For each={decisions()}>
							{(decision) => (
								<li class='grid grid-cols-[auto_1fr] gap-x-1.5'>
									<span class={cn(quiet, 'tabular-nums')}>{clock(seconds(decision.tick))}</span>
									<span class={decision.kind === 'goal' ? 'text-foreground' : 'text-accent'}>{decision.line}</span>
								</li>
							)}
						</For>
					</ol>
				</Show>
			</Part>

			<Part title='Squads' count={(report().squads ?? []).length}>
				<Show when={(report().squads ?? []).length} fallback={<p class={quiet}>No squad out.</p>}>
					<ul class='grid gap-1' data-ai-squads>
						<Key each={report().squads ?? []} by='name'>
							{(squad) => (
								<Squad
									squad={squad()}
									seconds={seconds}
									select={(ids) => props.client.controller.select(ids)}
									look={(at) => props.client.camera.lookAt({ x: at[0], z: at[1] })}
								/>
							)}
						</Key>
					</ul>
				</Show>
			</Part>

			<Part title='Plans' count={report().plans.build.wants.length}>
				<Plans plans={report().plans} />
			</Part>

			<Show when={report().micro}>
				{(micro) => (
					<Part title='Fights' count={micro().fights.length}>
						<Micro
							micro={micro()}
							seconds={seconds}
							select={(ids) => props.client.controller.select(ids)}
							look={(at) => props.client.camera.lookAt({ x: at[0], z: at[1] })}
						/>
					</Part>
				)}
			</Show>

			<Show when={report().scouting?.looks.length}>
				<Part title='Scouting' count={report().scouting!.looks.length} shut>
					<Scouting
						scouting={report().scouting!}
						select={(ids) => props.client.controller.select(ids)}
						look={(at) => props.client.camera.lookAt({ x: at[0], z: at[1] })}
					/>
				</Part>
			</Show>

			<Show when={report().waves && (report().waves!.current || report().waves!.sent.length)}>
				<Part title='Waves' count={report().waves!.sent.length}>
					<Waves waves={report().waves!} seconds={seconds} look={(at) => props.client.camera.lookAt({ x: at[0], z: at[1] })} />
				</Part>
			</Show>

			<Show when={report().team}>
				{(team) => (
					<Part title='Team' count={team().requests.length}>
						<Team team={team()} look={(at) => props.client.camera.lookAt({ x: at[0], z: at[1] })} />
					</Part>
				)}
			</Show>

			<Show when={report().knowledge}>
				{(known) => (
					<Part title='What it knows' shut>
						<p class={quiet}>Their bases</p>
						<Show when={known().bases.length} fallback={<p class={quiet}>none found</p>}>
							<ul class='pl-1.5'>
								<For each={known().bases}>
									{(base) => (
										<li class='tabular-nums'>
											player {base.owner}, {base.structures} buildings{' '}
											<Button variant='bare' class={link} onClick={() => props.client.camera.lookAt({ x: base.at[0], z: base.at[1] })}>
												at {base.at[0]}, {base.at[1]}
											</Button>
											<span class={quiet}>
												{' '}
												· seen {base.seen} s ago{base.gone ? ' · gone' : ''}
											</span>
										</li>
									)}
								</For>
							</ul>
						</Show>
						<p class={quiet}>Their army, as last seen</p>
						<Show when={known().army.length} fallback={<p class={quiet}>not seen</p>}>
							<ul class='pl-1.5'>
								<For each={known().army}>
									{(army) => (
										<li class='tabular-nums'>
											{army.count}{' '}
											<Button variant='bare' class={link} onClick={() => props.client.camera.lookAt({ x: army.at[0], z: army.at[1] })}>
												at {army.at[0]}, {army.at[1]}
											</Button>
											<span class={quiet}> · {army.seen} s ago</span>
										</li>
									)}
								</For>
							</ul>
						</Show>
						<p>
							<span class={quiet}>Tech seen</span> {known().tech.length ? known().tech.join(', ') : 'none'}
							<span class={quiet}> · its own losses</span> {known().lost}
						</p>
					</Part>
				)}
			</Show>

			<Part title='Economy' shut>
				<Economy
					economy={report().economy}
					seconds={seconds}
					select={(ids) => props.client.controller.select(ids)}
					look={(at) => props.client.camera.lookAt({ x: at[0], z: at[1] })}
				/>
			</Part>

			<Show when={report().defence}>
				{(defence) => (
					<Part title='Defence' count={defence().raids.length}>
						<Defence
							defence={defence()}
							seconds={seconds}
							select={(ids) => props.client.controller.select(ids)}
							look={(at) => props.client.camera.lookAt({ x: at[0], z: at[1] })}
						/>
					</Part>
				)}
			</Show>

			<Show when={report().told.length}>
				<Part title='Told, not yet taken' count={report().told.length}>
					<ul class='pl-1.5'>
						<For each={report().told}>
							{(told) => (
								<li>
									{told.word} <span class={quiet}>at {clock(seconds(told.tick))}</span>
								</li>
							)}
						</For>
					</ul>
				</Part>
			</Show>

			<Part title='Roles' shut>
				{props.tree(report().roles)}
			</Part>

			<Show when={timing()?.modules || timing()?.longestByModule}>
				<Part title='Milliseconds by module' shut>
					{/* averaged while the world profiles (the Stats window open), the most one pass of each took always */}
					<Show when={timing()?.modules}>
						{(modules) => (
							<>
								<p class={quiet}>averaged, while profiling</p>
								{props.tree({
									...(timing()?.snapshot !== undefined && { 'the picture': timing()!.snapshot }),
									...(timing()?.view !== undefined && { 'reading it': timing()!.view }),
									...(timing()?.knowledge !== undefined && { knowledge: timing()!.knowledge }),
									...modules()
								})}
							</>
						)}
					</Show>
					<Show when={timing()?.longestByModule}>
						{(longest) => (
							<>
								<p class={quiet}>the most one pass took</p>
								{props.tree(longest())}
							</>
						)}
					</Show>
				</Part>
			</Show>

			<Part title='Plays by' shut>
				{/* its profile resolved (D1): the difficulty, the personality, every number and flag; what it was seated with beneath */}
				{props.tree(report().playing ? { ...report().playing, seated: report().profile } : report().profile)}
			</Part>

			<Key each={Object.keys(report().sections)} by={(id) => id}>
				{(id) => (
					<Part title={id()} own>
						{props.tree(report().sections[id()])}
					</Part>
				)}
			</Key>
		</div>
	)
}
