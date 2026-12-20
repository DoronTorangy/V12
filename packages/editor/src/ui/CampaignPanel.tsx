import { createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import type { CampaignFileBriefing, CampaignFileMission } from '@v12-engine/client'
import { Button, cn, Label, TextArea } from '@v12-engine/client/kit'
import type { EditorPanelProps } from '#editor/editor/panels'
import { ChoiceRow, TextRow } from './rows'
import { addButton, brushLabel, follow, h3, iconButton, input, listRow, listRowPicked, note, removeButton, rowName, selectionPanel } from './shared'
import { Icon } from './icons'

/** The engine's difficulties, offered for a mission's own beside the campaign's */
const DIFFICULTIES = ['easy', 'normal', 'hard', 'insane']

/** Words over a few lines, as a briefing's are: a change once the field is left */
function WordsRow(props: { label: string; hint: string; value: string | undefined; onChange: (value: string | undefined) => void; data?: string }) {
	return (
		<Label class={brushLabel} data-tip={props.hint} data-campaign-words={props.data}>
			<span class={rowName}>{props.label}</span>
			<TextArea
				variant='bare'
				class={`${input} h-16 resize-y`}
				value={props.value ?? ''}
				onChange={(e) => props.onChange(e.currentTarget.value.trim() || undefined)}
			/>
		</Label>
	)
}

/**
 * The Campaign panel (campaign plan EQ8): the game's `campaign.json`, what `defineCampaign({ file })` reads. The
 * campaign's name and menu words, its chapters (a name and a picture each), and its missions in the order they are
 * played: the one picked with its id, name, map (opened in a tab of its own), chapter, words for the menu, picture,
 * briefing, loading screen, debrief and a difficulty of its own. The pictures take an image dropped from the Assets
 * panel. Each change a step of the history, written into the file (saved with the map, Ctrl+S); in code,
 * `editor.campaign`
 */
export function CampaignPanel(props: EditorPanelProps) {
	const client = follow(props.editor, 'files')
	const campaign = () => client().campaign
	const file = () => campaign().file()
	const picked = props.panel.state<string | undefined>('picked', undefined)
	const [maps, setMaps] = createSignal<string[]>([])
	const run = (what: string, work: Promise<unknown>) => void props.panel.run(what, work)
	let unwatch: (() => void) | undefined
	onCleanup(() => unwatch?.())
	onMount(() => {
		void props.panel.run('reading campaign.json', props.editor.campaign.load()).then(() => {
			// read again as it changes on disk
			unwatch = props.editor.files.watch(props.editor.campaign.path(), (text) => void props.editor.campaign.load(text ?? ''))
		})
		void props.editor.campaign.maps().then(setMaps)
	})
	const mission = (): CampaignFileMission | undefined => {
		const missions = file()?.missions ?? []
		return missions.find((each) => each.id === picked()) ?? missions[0]
	}
	const set = (change: Partial<CampaignFileMission>, merge?: string) => {
		const id = mission()?.id
		if (!id) return
		run('writing campaign.json', props.editor.campaign.setMission(id, change, merge))
		if (change.id) picked.set(change.id)
	}
	const add = () =>
		void props.panel
			.run('writing campaign.json', props.editor.campaign.addMission({}, mission() && props.editor.campaign.chapterOf(mission()!.id)?.id))
			.then((id) => id && picked.set(id))
	const briefing = (): Extract<CampaignFileBriefing, { text: string }> | undefined => {
		const now = mission()?.briefing
		return now && 'text' in now ? now : undefined
	}
	const cinematic = () => {
		const now = mission()?.briefing
		return now && 'cinematic' in now ? now.cinematic : undefined
	}
	const brief = (change: Partial<Extract<CampaignFileBriefing, { text: string }>>) => set({ briefing: { text: '', ...briefing(), ...change } })
	const mapOptions = () => [...new Set([...maps(), ...(mission()?.map ? [mission()!.map] : [])])].sort().map((name) => ({ value: name, label: name }))
	const chapterOptions = () => [
		{ value: '', label: 'None' },
		...(file()?.chapters ?? []).map((chapter) => ({ value: chapter.id, label: chapter.name }))
	]
	const difficultyOptions = () => [
		{ value: '', label: 'The campaign’s' },
		...[...new Set([...(file()?.difficulties ?? []), ...DIFFICULTIES])].map((name) => ({ value: name, label: name[0].toUpperCase() + name.slice(1) }))
	]
	return (
		<aside class={selectionPanel} data-campaign-panel>
			<Show when={campaign().error()}>
				<p class={`${note} mt-2! text-danger!`} data-campaign-error>
					{campaign().path()} does not read: {campaign().error()}
				</p>
			</Show>
			<Show
				when={file()}
				fallback={
					<>
						<p class={note}>
							The game has no campaign.json: its missions in order, each with its map, briefing and debrief, read by defineCampaign({'{ file }'})
						</p>
						<Button
							variant='bare'
							class={`${addButton} mt-2 w-full`}
							data-campaign-create
							tip='Writes a campaign.json for this game: its chapters and missions are set here'
							onClick={() => run('writing campaign.json', props.editor.campaign.create())}
						>
							<Icon name='add' size={14} /> Make a campaign
						</Button>
					</>
				}
			>
				{(campaignFile) => (
					<>
						<TextRow
							label='Name'
							hint='Its name, on its menu and its screens'
							value={campaignFile().name}
							onChange={(name) => name && run('writing campaign.json', props.editor.campaign.set({ name }))}
						/>
						<TextRow
							label='Id'
							hint='What its scenes and its progress are known by (`<id>-mission`): change it, and the progress kept so far is another campaign’s'
							value={campaignFile().id}
							onChange={(id) => id && run('writing campaign.json', props.editor.campaign.set({ id }))}
						/>
						<TextRow
							label='Title'
							hint='The words at the top of its menu: its name when empty'
							value={campaignFile().menu?.title}
							onChange={(title) => run('writing campaign.json', props.editor.campaign.set({ menu: { ...campaignFile().menu, title } }))}
						/>
						<TextRow
							label='Under it'
							hint='The words under the title of its menu'
							value={campaignFile().menu?.subtitle}
							onChange={(subtitle) => run('writing campaign.json', props.editor.campaign.set({ menu: { ...campaignFile().menu, subtitle } }))}
						/>

						<h3 class={h3}>Chapters</h3>
						<Show when={!campaignFile().chapters?.length}>
							<p class={note}>The missions under headings on the menu, each with a picture: one list when there are none</p>
						</Show>
						<For each={campaignFile().chapters ?? []}>
							{(chapter) => (
								<div class='mb-1.5 grid gap-0.5 rounded border border-border p-2' data-campaign-chapter={chapter.id}>
									<div class='flex items-center gap-1'>
										<div class='min-w-0 flex-1'>
											<TextRow
												label='Name'
												value={chapter.name}
												onChange={(name) => name && run('writing campaign.json', props.editor.campaign.setChapter(chapter.id, { name }))}
											/>
										</div>
										<Button
											variant='bare'
											class={removeButton}
											aria-label={`Take ${chapter.name} away`}
											data-tip='Take this chapter away: its missions stay, in none'
											onClick={() => run('writing campaign.json', props.editor.campaign.removeChapter(chapter.id))}
										>
											<Icon name='delete' size={14} />
										</Button>
									</div>
									<TextRow
										label='Picture'
										hint='Its picture on the menu, by its path in images/: drop one from the Assets panel'
										value={chapter.picture}
										accepts={['image']}
										placeholder='none'
										onChange={(picture) => run('writing campaign.json', props.editor.campaign.setChapter(chapter.id, { picture }))}
									/>
								</div>
							)}
						</For>
						<Button
							variant='bare'
							class={`${addButton} w-full`}
							data-campaign-add-chapter
							onClick={() => run('writing campaign.json', props.editor.campaign.addChapter())}
						>
							<Icon name='add' size={14} /> Add a chapter
						</Button>

						<h3 class={h3}>Missions</h3>
						<div class='-mx-3' role='list' aria-label='Missions'>
							<For
								each={campaignFile().missions}
								fallback={<p class={`${note} px-3`}>None yet: each is a map of the game’s, played in this order</p>}
							>
								{(each, index) => (
									<Button
										variant='bare'
										role='listitem'
										aria-current={mission()?.id === each.id}
										class={cn(listRow, mission()?.id === each.id && listRowPicked)}
										data-campaign-mission={each.id}
										onClick={() => picked.set(each.id)}
									>
										<span class='w-4 flex-none text-faint-foreground'>{index() + 1}</span>
										<span class='min-w-0 flex-1 truncate'>{each.name}</span>
										<small class='truncate text-faint-foreground'>{each.map}</small>
									</Button>
								)}
							</For>
						</div>
						<Button variant='bare' class={`${addButton} mt-1 w-full`} data-campaign-add-mission onClick={add}>
							<Icon name='add' size={14} /> Add a mission
						</Button>

						<Show when={mission()}>
							{(shown) => {
								const index = () => campaignFile().missions.findIndex((each) => each.id === shown().id)
								return (
									<div class='mt-3 grid gap-0.5' data-campaign-picked={shown().id}>
										<div class='mb-1 flex items-center gap-1'>
											<span class='min-w-0 flex-1 truncate font-semibold'>{shown().name}</span>
											<Button
												variant='bare'
												class={`${listRow} h-7! w-auto! px-2!`}
												tip='Open its map, in a tab of its own: the map open now is kept in its tab'
												disabled={!shown().map}
												data-campaign-open-map
												onClick={() => run('opening the map', props.editor.campaign.openMap(shown().id))}
											>
												<Icon name='open-data' size={13} /> Open its map
											</Button>
											<Button
												variant='bare'
												class={iconButton}
												aria-label='Earlier'
												tip='Played earlier'
												disabled={index() <= 0}
												onClick={() => run('writing campaign.json', props.editor.campaign.moveMission(index(), index() - 1))}
											>
												<Icon name='up' size={13} />
											</Button>
											<Button
												variant='bare'
												class={iconButton}
												aria-label='Later'
												tip='Played later'
												disabled={index() >= campaignFile().missions.length - 1}
												onClick={() => run('writing campaign.json', props.editor.campaign.moveMission(index(), index() + 1))}
											>
												<Icon name='down' size={13} />
											</Button>
											<Button
												variant='bare'
												class={removeButton}
												aria-label={`Take ${shown().name} away`}
												tip='Take this mission away from the campaign: its map stays'
												data-campaign-remove-mission
												onClick={() => run('writing campaign.json', props.editor.campaign.removeMission(shown().id))}
											>
												<Icon name='delete' size={13} />
											</Button>
										</div>
										<TextRow
											label='Id'
											hint='What the code knows it by (its start, carry and next in defineCampaign), and the progress: letters, numbers and dashes'
											value={shown().id}
											onChange={(id) => id && set({ id })}
										/>
										<TextRow
											label='Name'
											hint='Its name, on the menu and its screens'
											value={shown().name}
											onChange={(name) => name && set({ name })}
										/>
										<ChoiceRow
											label='Map'
											hint='The map it is played on: a map file of the game’s (maps/<name>.vgmap.json)'
											value={shown().map}
											options={mapOptions()}
											onChange={(map) => set({ map })}
										/>
										<ChoiceRow
											label='Chapter'
											hint='The heading it is under on the menu'
											value={campaign().chapterOf(shown().id)?.id ?? ''}
											options={chapterOptions()}
											onChange={(chapter) => run('writing campaign.json', props.editor.campaign.putInChapter(shown().id, chapter || undefined))}
										/>
										<ChoiceRow
											label='Difficulty'
											hint='The difficulty it is played on whatever the campaign’s: a first mission that teaches, always easy'
											value={shown().difficulty ?? ''}
											options={difficultyOptions()}
											onChange={(difficulty) => set({ difficulty: difficulty || undefined })}
										/>
										<WordsRow
											label='On the menu'
											hint='What it is about, under its name on the menu'
											value={shown().description}
											onChange={(description) => set({ description })}
										/>
										<TextRow
											label='Picture'
											hint='Its picture on the menu, by its path in images/: drop one from the Assets panel'
											value={shown().picture}
											accepts={['image']}
											placeholder='none'
											onChange={(picture) => set({ picture })}
										/>

										<h3 class={h3}>Briefing</h3>
										<TextRow
											label='A cinematic'
											hint='A cinematic of the game’s by its id, played as the mission starts, in the place of the words below'
											value={cinematic()}
											placeholder='none: the words below'
											onChange={(id) => set({ briefing: id ? { cinematic: id } : briefing() })}
										/>
										<Show when={!cinematic()}>
											<WordsRow
												label='Words'
												hint='What the player is told before it, on a screen of its own (Begin goes on): straight into it when empty'
												value={briefing()?.text}
												data='briefing'
												onChange={(text) => brief({ text: text ?? '' })}
											/>
											<WordsRow
												label='What it asks'
												hint='What the briefing lists the mission asks, a line each'
												value={briefing()?.objectives?.join('\n')}
												onChange={(text) =>
													brief({
														objectives: text
															? text
																	.split('\n')
																	.map((line) => line.trim())
																	.filter(Boolean)
															: undefined
													})
												}
											/>
											<TextRow
												label='Picture'
												hint='The briefing’s picture, by its path in images/: drop one from the Assets panel'
												value={briefing()?.picture}
												accepts={['image']}
												placeholder='none'
												onChange={(picture) => brief({ picture })}
											/>
											<TextRow
												label='Voice'
												hint='A sound of the game’s, by its name, read out as the briefing shows'
												value={briefing()?.voice}
												accepts={['sound']}
												placeholder='none'
												onChange={(voice) => brief({ voice })}
											/>
										</Show>

										<h3 class={h3}>Loading</h3>
										<WordsRow
											label='Words'
											hint='What its loading screen says: the map’s words over its preview when empty'
											value={shown().loading?.text}
											onChange={(text) => set({ loading: { ...shown().loading, text } })}
										/>
										<TextRow
											label='Picture'
											hint='Its loading screen’s picture, by its path in images/ (a picture of the view, View › A picture of the view…): the map’s preview when empty'
											value={shown().loading?.picture}
											accepts={['image']}
											placeholder='the map’s preview'
											onChange={(picture) => set({ loading: { ...shown().loading, picture } })}
										/>

										<h3 class={h3}>Debrief</h3>
										<WordsRow
											label='Words'
											hint='What the player is told once it is won, with its time and stats (and the code’s rating): straight on when empty'
											value={shown().debrief?.text}
											data='debrief'
											onChange={(text) => set({ debrief: { text } })}
										/>
										<p class={note}>
											What is code stays code: a mission’s start, what it carries on, where it leads, its rating, given by its id to defineCampaign
										</p>
									</div>
								)
							}}
						</Show>
					</>
				)}
			</Show>
		</aside>
	)
}
