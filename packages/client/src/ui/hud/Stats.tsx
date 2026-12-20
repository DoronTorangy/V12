import { createSignal } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { Button, Popover } from '#client/ui/kit/index'
import { debugLazy } from './debugLazy'
import { placed } from './format'
import { Glyph } from './pieces/glyphs'
import { useWords } from '#client/ui/words'

// the window is the debug tools' (`@v12-engine/client/debug`), fetched the first time it is opened (design review U14)
const StatsWindow = debugLazy('StatsWindow')

/** A button that opens a window with how the frame is spent, what is drawn and what memory is used */
export function Stats(props: { client: HudClient; restart: () => void; right?: string }) {
	const [open, setOpen] = createSignal(false)
	const words = useWords()
	return (
		<div class='relative' style={placed(props.right)}>
			{/* the kit's popover (RV65): Escape closes it, not the selection; a click on the map leaves it up, to watch as one plays */}
			<Popover
				open={open()}
				onOpen={setOpen}
				placement='bottom-end'
				class='p-0'
				ark={{ closeOnInteractOutside: false, modal: false }}
				trigger={
					<Button
						variant='face'
						size='square-sm'
						class='leading-none'
						tip={words.text(open() ? 'ui.stats.hide' : 'ui.stats.show')}
						aria-label={words.text('ui.stats.label')}
						aria-pressed={open() ? 'true' : 'false'}
					>
						<Glyph name='stats' size={16} />
					</Button>
				}
			>
				<StatsWindow client={props.client} restart={props.restart} />
			</Popover>
		</div>
	)
}
