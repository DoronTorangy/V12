import { createSignal, For, onMount, Show } from 'solid-js'
import type { CampaignProgress } from '@v12-engine/engine'
import type { CampaignMenuProps } from './campaign'
import type { CampaignMissionInfo } from '#client/client/screens/index'
import { missionTime } from '#client/ui/hud/format'
import { Button, Collapsible, Label, Panel, ScrollArea, Select, Text, useOverlays } from '#client/ui/kit/index'
import { askToDelete } from '#client/ui/hud/Saves.tsx'
import { menuEntry, motion } from '#client/ui/kit/classes'
import { useWords } from '#client/ui/words'

export { missionTime }

/** A difficulty's name as the menu shows it: its first letter up */
const difficultyName = (difficulty: string) => difficulty.charAt(0).toUpperCase() + difficulty.slice(1)

/**
 * A campaign's menu: the mission it is at, to go on with; the difficulty, where it offers more than one; every
 * mission, by chapter (each a fold with its picture, the one being played open), with its picture and how long the ones
 * won took and the best time; and starting over, which asks once more before it
 * forgets everything (but the difficulty). Its parts come in one after another (`classes.motion.stagger`)
 *
 * @beta
 */
export function CampaignMenu(props: CampaignMenuProps) {
	const overlays = useOverlays()
	const words = useWords()
	const { campaign } = props
	const { saves } = campaign
	const [sure, setSure] = createSignal(false)
	onMount(() => void saves.refresh())
	const progress = () => campaign.progress()
	const at = () => campaign.next()
	const won = (id: string) => campaign.won(id)
	const reached = (id: string) => campaign.reached(id)
	const anyWon = () => Object.keys(progress().done).length > 0
	return (
		<main
			// what is in it comes in one after another (UX1)
			class={`grid h-full place-content-center justify-items-center gap-7 bg-panel-deep ${motion.stagger}`}
			style={props.background ? { background: props.background } : undefined}
			data-scene='campaign'
			// the client's ground for what is in it, as a game's element has (`GameMount`): its bare buttons have no page's look
			data-vg
		>
			<div class='text-center'>
				<h1 class='font-display text-[52px] leading-none font-bold text-accent'>{words.text(props.title ?? campaign.name)}</h1>
				<Show when={props.subtitle}>
					<p class='mt-2 text-[17px] text-muted-foreground'>{words.text(props.subtitle!)}</p>
				</Show>
			</div>
			<Button variant='bare' class={`${menuEntry} w-[420px] py-3`} onClick={() => campaign.play(at().id)}>
				<span class='block text-[13px] text-muted-foreground'>
					{words.text(campaign.complete() ? 'ui.campaign.again' : anyWon() ? 'ui.campaign.goOn' : 'ui.campaign.begin')}
				</span>
				<span class='font-display text-[22px] font-bold'>{words.text(at().name)}</span>
				<Show when={at().description}>
					<span class='mt-1 block text-[13px] text-muted-foreground'>{words.text(at().description!)}</span>
				</Show>
			</Button>
			<Show when={campaign.difficulties.length > 1}>
				<Label class='flex w-[420px] items-center gap-3' data-difficulty={campaign.difficulty()}>
					<Text kind='heading'>{words.text('ui.campaign.difficulty')}</Text>
					<Select
						size='sm'
						class='flex-1'
						aria-label={words.text('ui.campaign.difficulty')}
						value={campaign.difficulty()}
						options={campaign.difficulties.map((difficulty) => ({ value: difficulty, label: words.text(difficultyName(difficulty)) }))}
						onValue={(difficulty) => campaign.setDifficulty(difficulty)}
					/>
				</Label>
			</Show>
			<Panel class='grid w-[420px] gap-1 px-4 py-3'>
				<Text kind='heading' class='mb-1'>
					{words.text('ui.campaign.missions')}
				</Text>
				<For each={campaign.chapters}>
					{(chapter) => (
						<Collapsible.Root
							defaultOpen={chapter.missions.some((id) => reached(id) && !won(id)) || campaign.chapters.length === 1}
							data-chapter={chapter.id}
						>
							<Show when={campaign.chapters.length > 1}>
								<Collapsible.Trigger class='mt-1 flex w-full cursor-pointer items-center gap-2 text-start'>
									<Show when={chapter.picture && props.picture}>
										<img class='h-9 w-16 rounded-sm object-cover' src={props.picture!(chapter.picture!)} alt='' data-chapter-picture />
									</Show>
									<span class='flex-1 font-display text-[17px] font-bold'>{words.text(chapter.name)}</span>
									<Text kind='note'>
										{chapter.missions.filter((id) => won(id)).length}/{chapter.missions.length}
									</Text>
									<Collapsible.Indicator>▶</Collapsible.Indicator>
								</Collapsible.Trigger>
							</Show>
							<Collapsible.Content class='grid gap-1'>
								<For each={chapter.missions.map((id) => campaign.missions.find((mission) => mission.id === id)!).filter(Boolean)}>
									{(mission) => (
										<MissionRow
											mission={mission}
											picture={props.picture}
											won={won(mission.id)}
											reached={reached(mission.id)}
											play={() => campaign.play(mission.id)}
										/>
									)}
								</For>
							</Collapsible.Content>
						</Collapsible.Root>
					)}
				</For>
				<Show when={anyWon()}>
					<Text kind='note' as='p' class='mt-1 text-end'>
						{words.text('ui.campaign.total', { time: missionTime(campaign.total()) })}
					</Text>
				</Show>
			</Panel>
			<Show when={saves.list().length}>
				<Panel class='grid w-[420px] gap-1 px-4 py-3'>
					<Text kind='heading' class='mb-1'>
						{words.text('ui.campaign.saves')}
					</Text>
					<ScrollArea class='grid max-h-[28vh] gap-1'>
						<For each={saves.list()}>
							{(saved) => (
								<div class='grid min-w-0 gap-0.5' data-save={saved.id} data-refused={saves.problem(saved) ? '' : undefined}>
									<div class='flex items-center gap-2 text-[15px]'>
										<Show when={saved.picture}>
											{(picture) => <img class='h-9 w-16 flex-none rounded-sm object-cover' src={picture()} alt='' data-save-picture />}
										</Show>
										<Button
											variant='bare'
											class='min-w-0 flex-1 truncate text-start hover:text-accent disabled:opacity-40 disabled:hover:text-inherit'
											disabled={!!saves.problem(saved)}
											tip={saves.problem(saved) ? undefined : words.text('ui.campaign.load')}
											onClick={() => void saves.load(saved.id)}
										>
											{saved.name}
										</Button>
										<Text kind='note'>{new Date(saved.at).toLocaleDateString()}</Text>
										<Button
											variant='bare'
											class='text-muted-foreground hover:text-accent'
											tip={words.text('ui.campaign.delete')}
											onClick={() => void askToDelete(overlays, saved.name, () => saves.remove(saved.id))}
										>
											×
										</Button>
									</div>
									<Show when={saves.problem(saved)}>
										<p class='truncate text-[12px] text-danger' data-tip={saved.problem?.message}>
											{saves.problem(saved)}
										</p>
									</Show>
								</div>
							)}
						</For>
					</ScrollArea>
				</Panel>
			</Show>
			<div class='flex gap-2'>
				<Show when={anyWon()}>
					<Button
						variant={sure() ? 'danger' : 'default'}
						onClick={() => (sure() ? (campaign.startOver(), setSure(false)) : setSure(true))}
						onMouseLeave={() => setSure(false)}
					>
						{words.text(sure() ? 'ui.campaign.forget' : 'ui.campaign.startOver')}
					</Button>
				</Show>
				<Button onClick={() => campaign.leave()}>{words.text('ui.back')}</Button>
			</div>
		</main>
	)
}

/** A mission of the menu's: its picture, whether it was won, playing it where it is reached, how long it took and the best */
function MissionRow(props: {
	mission: CampaignMissionInfo
	picture?: (path: string) => string
	won: CampaignProgress['done'][string] | undefined
	reached: boolean
	play: () => void
}) {
	const words = useWords()
	return (
		<div class='flex items-center gap-2 text-[15px]' data-mission={props.mission.id}>
			<span class={props.won ? 'text-accent' : 'text-muted-foreground'}>{props.won ? '✓' : '·'}</span>
			<Show when={props.mission.picture && props.picture}>
				<img
					class={`h-7 w-12 flex-none rounded-sm object-cover ${props.reached ? '' : 'opacity-40 grayscale'}`}
					src={props.picture!(props.mission.picture!)}
					alt=''
					data-mission-picture
				/>
			</Show>
			<Button
				variant='bare'
				class='flex-1 text-start hover:text-accent disabled:opacity-40 disabled:hover:text-inherit'
				disabled={!props.reached}
				tip={props.reached ? words.text(props.mission.description ?? 'ui.campaign.play') : words.text('ui.campaign.notReached')}
				onClick={props.play}
			>
				{words.text(props.mission.name)}
			</Button>
			<Show when={props.won} fallback={<Text kind='note'>{words.text(props.reached ? 'ui.campaign.notWon' : 'ui.campaign.locked')}</Text>}>
				{(result) => (
					<span class='tabular-nums' data-tip={words.text('ui.campaign.wonAt', { when: new Date(result().finished).toLocaleString() })}>
						{missionTime(result().seconds)}
						<Show when={result().best < result().seconds}>
							<Text kind='note' class='ms-1.5'>
								{words.text('ui.campaign.best', { time: missionTime(result().best) })}
							</Text>
						</Show>
					</span>
				)}
			</Show>
		</div>
	)
}
