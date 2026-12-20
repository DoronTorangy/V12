import { createSignal, For, Show } from 'solid-js'
import type { SavesController } from '#client/client/screens/index'
import { Button, IconButton, type Overlays, Popover, TextField, useOverlays } from '#client/ui/kit/index'
import { missionTime } from './format'
import { Glyph } from './pieces/glyphs'
import { madeByItself } from '#client/client/autosave'
import { Words } from '#client/client/language'
import { useWords } from '#client/ui/words'

/**
 * Saving the game being played, and loading one saved before: a button on the HUD that opens a list of this scene's
 * saves, the quick save and the autosaves first, then newest first, with the time in the game each was saved at. One the game no longer loads (saved by a newer
 * version of it, or by one it has no way from: `Rules.saves`) is in the list all the same, with why. The view
 * of the saves of where the game is played (`client.saves`, a `SavesController`)
 *
 * @beta
 */
export function Saves(props: { saves: SavesController }) {
	const { saves } = props
	const [open, setOpen] = createSignal(false)
	const words = useWords()
	return (
		<div class='relative'>
			{/* the kit's popover (RV65): Escape and a press outside close it; read again each time it opens */}
			<Popover
				open={open()}
				onOpen={(opening) => {
					setOpen(opening)
					if (opening) void saves.refresh()
				}}
				placement='bottom-end'
				class='w-[320px] p-3'
				trigger={
					<Button
						variant='face'
						size='square-sm'
						class='leading-none'
						tip={words.text('ui.saves.tip')}
						aria-label={words.text('ui.saves.label')}
						aria-pressed={open() ? 'true' : 'false'}
					>
						<Glyph name='save' size={16} />
					</Button>
				}
			>
				<div role='dialog' aria-label={words.text('ui.saves.label')}>
					<SavesList saves={saves} />
				</div>
			</Popover>
		</div>
	)
}

/**
 * The saves of where the game is played, as a list: a name to save under and Save, then every save with Load and
 * Delete, one not loaded with why. What the HUD's window and the pause menu show (`client.saves`)
 */
export function SavesList(props: { saves: SavesController }) {
	const overlays = useOverlays()
	const { saves } = props
	const [typed, setTyped] = createSignal('')
	const words = useWords()
	const save = () => void saves.save(typed())
	return (
		<div class='grid gap-1.5 text-[13px]' data-saves>
			<div class='flex gap-1.5'>
				<TextField
					size='sm'
					class='min-w-0 flex-1'
					placeholder={saves.defaultName()}
					value={typed()}
					onValue={setTyped}
					onKeyDown={(e) => {
						e.stopPropagation()
						if (e.key === 'Enter') save()
					}}
				/>
				<Button size='sm' disabled={!saves.canSave()} onClick={save}>
					{words.text('ui.saves.save')}
				</Button>
			</div>
			<Show when={saves.said()}>
				<p class='text-muted-foreground'>{saves.said()}</p>
			</Show>
			<Show when={saves.list().length} fallback={<p class='text-muted-foreground'>{words.text('ui.saves.empty')}</p>}>
				<div class='scroll-thin grid max-h-[40vh] gap-1 overflow-y-auto'>
					<For each={madeByItself(saves.list())}>
						{(saved) => (
							<div class='grid gap-0.5' data-save={saved.id} data-refused={saves.problem(saved) ? '' : undefined}>
								<div class='flex items-center gap-1.5'>
									{/* what it looked like as it was saved (SV2) */}
									<Show when={saved.picture}>
										{(picture) => <img class='h-8 w-14 flex-none rounded-sm object-cover' src={picture()} alt='' data-save-picture />}
									</Show>
									<span
										class={`min-w-0 flex-1 truncate ${saves.problem(saved) ? 'text-muted-foreground' : ''}`}
										data-tip={new Date(saved.at).toLocaleString()}
									>
										{saved.name}
									</span>
									<span class='text-muted-foreground tabular-nums'>{missionTime(saved.seconds)}</span>
									<Button size='sm' disabled={!!saves.problem(saved)} onClick={() => void saves.load(saved.id)}>
										{words.text('ui.saves.load')}
									</Button>
									<IconButton
										size='icon-sm'
										variant='danger'
										label={words.text('ui.saves.delete')}
										onClick={() => void askToDelete(overlays, saved.name, () => saves.remove(saved.id), words)}
									>
										×
									</IconButton>
								</div>
								<Show when={saves.problem(saved)}>
									<p class='text-[12px] text-danger' data-tip={saved.problem?.message}>
										{saves.problem(saved)}
									</p>
								</Show>
							</div>
						)}
					</For>
				</div>
			</Show>
		</div>
	)
}

/**
 * A save, a replay, a campaign's save deleted once the player says so: nothing of theirs goes at one stray click (RV90).
 * Asked in `words` (where it is drawn: `useWords()`), the client's English when not given
 */
export async function askToDelete(
	overlays: Pick<Overlays, 'confirm'>,
	name: string,
	remove: () => unknown,
	words: Words = new Words()
): Promise<void> {
	const asked = {
		title: words.text('ui.saves.deleteAsk.title', { name }),
		message: words.text('ui.saves.deleteAsk'),
		yes: words.text('ui.saves.deleteAsk.yes')
	}
	if (await overlays.confirm({ ...asked, danger: true })) await remove()
}
