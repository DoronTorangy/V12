import type { createRecorder, createScript, createSnippets, createSubtitles } from '#editor/editor/cinematicAuthoring'
import type { CinematicModel } from '#editor/editor/cinematicModel'
import { Button, cn, MenuButton } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { iconButton } from './shared'

/*
 * The Cinematic panel's tools for the one who writes a cinematic, in its bar (CN40-CN43): the Insert menu of templates
 * and snippets, the script view, subtitles and translations, Record. What each does is `editor/cinematicAuthoring.ts`'s
 */

/**
 * What the panel makes beside its model for these tools
 *
 * @internal
 */
export interface CinematicAuthoring {
	/** The Insert menu's templates and snippets */
	snippets: ReturnType<typeof createSnippets>
	/** The script view of the cinematic */
	script: ReturnType<typeof createScript>
	/** The subtitles and their translations */
	subtitles: ReturnType<typeof createSubtitles>
	/** The recorder behind the bar's Record */
	recorder: ReturnType<typeof createRecorder>
}

/**
 * The tools of the bar: Insert, the script, Copy as code, Subtitles, Record
 *
 * @internal
 */
export function CinematicAuthoringTools(props: { model: CinematicModel; authoring: CinematicAuthoring }) {
	return (
		<div class='flex items-center gap-0.5' data-cinematic-authoring>
			<MenuButton
				size='sm'
				variant='ghost'
				items={props.authoring.snippets.menu}
				data-cinematic-insert
				data-tip='Put in at the playhead a template (an intro, an outro, a talk, an explosion) or a snippet of the game’s; save what is selected as one'
			>
				<Icon name='add' size={14} />
				Insert
			</MenuButton>
			<Button
				variant='bare'
				class={cn(iconButton, { 'text-accent': props.authoring.script.shown() })}
				tip={
					props.authoring.script.shown()
						? 'The timeline again'
						: 'The script: every line of the cinematic in the order said, its speaker and words to change where they are'
				}
				data-tip-key={props.model.keyTip('script')}
				aria-label='The script'
				aria-pressed={props.authoring.script.shown()}
				onClick={() => props.model.run('script', true)}
				data-cinematic-script-toggle
			>
				<Icon name='script' size={15} />
			</Button>
			<Button
				variant='bare'
				class={iconButton}
				tip='Copy as code: the script it plays as, a line of the view’s cinematics.defs'
				aria-label='Copy as code'
				onClick={() => props.model.run('copy-code', true)}
				data-cinematic-copy-code
			>
				<Icon name='code' size={15} />
			</Button>
			<MenuButton
				size='sm'
				variant='ghost'
				items={props.authoring.subtitles.menu}
				aria-label='Subtitles and translations'
				data-cinematic-subtitles
				data-tip='The lines as subtitles (.srt, .vtt) or to translate (.csv, .json), a translation read back, every line given a key'
			>
				<Icon name='subtitles' size={15} />
			</MenuButton>
			<Button
				variant='bare'
				class={cn(iconButton, { 'text-danger': props.authoring.recorder.recording() })}
				tip={
					props.authoring.recorder.recording()
						? 'Stop recording (Esc, Space): the take, simplified, is the camera lane’s keys over the stretch played'
						: 'Record a camera move: the cinematic plays from the playhead, its camera lanes muted, while you fly the view; where it looks is keyed every quarter second, the keys a straight line gives dropped, those of the stretch replaced'
				}
				data-tip-key={props.model.keyTip('record')}
				aria-label={props.authoring.recorder.recording() ? 'Stop recording' : 'Record the camera'}
				aria-pressed={props.authoring.recorder.recording()}
				onClick={() => props.model.run('record', true)}
				data-cinematic-record
			>
				<Icon name='record' size={15} />
			</Button>
		</div>
	)
}
