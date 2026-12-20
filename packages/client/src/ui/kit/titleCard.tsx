import { onCleanup } from 'solid-js'
import { mountTitleCard, type TitleCardProps } from '#client/client/cinematics/titleCard'

/**
 * A title card over what it is put in (campaign plan CI3): a title, words under it, a look of those registered
 * (`registerTitleLook` of `@v12-engine/client`), faded in and out. What a cinematic's `ui` lane shows as its part `title`
 *
 * @beta
 */
export function TitleCard(props: TitleCardProps) {
	return (
		<div
			class='pointer-events-none absolute inset-0'
			ref={(element) => {
				const remove = mountTitleCard(element, props)
				onCleanup(remove)
			}}
		/>
	)
}
