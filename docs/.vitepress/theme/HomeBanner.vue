<script setup lang="ts">
/**
 * The home page's picture: the V12 shield, made 3D and played live by the engine (the examples' `showcase-banner`,
 * opened bare in a frame: `apps/examples/src/examples/showcase/banner`). The flat logo shows first and stays where
 * the live one cannot be: no WebGPU, motion turned down by the reader, a narrow screen, or the scene failing. Nothing
 * of the engine is fetched until the page has loaded, gone idle and waited a moment more, so that the page's own paint
 * and its scores (first and largest paint, blocking time, layout shift) are the flat logo's: the scene is faded in
 * once it tells it is drawn, and its frame taken away while it is out of sight (a frame not rendered draws nothing).
 * Where it does not start of itself but could (a narrow screen, motion turned down), a button over the logo starts it,
 * saying it is loading until it is drawn: a reader on a phone chooses the download
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { withBase } from 'vitepress'

const SCENE = withBase('/examples/?showcase-banner&bare')

const host = ref<HTMLElement>()
/** Whether the frame is asked for, whether the scene has drawn, and whether it is in sight */
const asked = ref(false)
const drawn = ref(false)
const seen = ref(true)
/** The button's state: not shown, offered, loading, or failed (no drawing within `GIVE_UP` of asking) */
const button = ref<'none' | 'offer' | 'loading' | 'failed'>('none')

let observer: IntersectionObserver | undefined
let idle: number | undefined
let wait: number | undefined
/** How long after the page is idle the scene is asked for: past what a page's scores are measured over */
const AFTER_IDLE = 500
/** How long the button waits for the scene to draw before it says it could not */
const GIVE_UP = 45_000
let giveUp: number | undefined

function told(event: MessageEvent): void {
	if (event.origin !== location.origin) return
	if ((event.data as { v12?: string } | null)?.v12 !== 'drawn') return
	drawn.value = true
	clearTimeout(giveUp)
	button.value = 'none'
}

/** Watches the frame come in and out of sight, and hears the scene say it is drawn */
function watch(): void {
	addEventListener('message', told)
	observer = new IntersectionObserver(([entry]) => (seen.value = !!entry?.isIntersecting))
	if (host.value) observer.observe(host.value)
}

/** The reader asked for the scene: asked now, the button saying it is loading */
function start(): void {
	if (button.value !== 'offer') return
	button.value = 'loading'
	asked.value = true
	giveUp = window.setTimeout(() => {
		button.value = 'failed'
		asked.value = false
	}, GIVE_UP)
}

onMounted(() => {
	if (!('gpu' in navigator)) return
	watch()
	const live = !matchMedia('(prefers-reduced-motion: reduce)').matches && matchMedia('(min-width: 960px)').matches
	if (!live) {
		button.value = 'offer'
		return
	}
	const ask = () => (wait = window.setTimeout(() => (asked.value = true), AFTER_IDLE))
	const whenIdle = () => (idle = 'requestIdleCallback' in window ? requestIdleCallback(ask, { timeout: 4000 }) : window.setTimeout(ask, 1000))
	if (document.readyState === 'complete') whenIdle()
	else addEventListener('load', whenIdle, { once: true })
})

onBeforeUnmount(() => {
	removeEventListener('message', told)
	observer?.disconnect()
	if (idle !== undefined) ('cancelIdleCallback' in window ? cancelIdleCallback(idle) : clearTimeout(idle))
	clearTimeout(wait)
	clearTimeout(giveUp)
})
</script>

<template>
	<div ref="host" class="home-banner" :class="{ drawn }">
		<img class="home-banner-logo image-src" :src="withBase('/logo.svg')" alt="V12 Engine" />
		<iframe
			v-if="asked"
			v-show="seen"
			class="home-banner-scene"
			:src="SCENE"
			title="The V12 shield, live in the engine"
			aria-hidden="true"
			tabindex="-1"
			loading="eager"
		/>
		<button v-if="button !== 'none'" type="button" class="home-banner-play" :class="button" :disabled="button !== 'offer'" @click="start">
			<span v-if="button === 'loading'" class="home-banner-spinner" aria-hidden="true" />
			<span v-else-if="button === 'offer'" aria-hidden="true">▶</span>
			{{ button === 'offer' ? 'Watch it live' : button === 'loading' ? 'Loading the scene…' : 'Could not load it here' }}
		</button>
	</div>
</template>

<style scoped>
.home-banner {
	position: relative;
	width: 100%;
	height: 100%;
}

/* placed and sized by the hero's own rules for its picture (`.image-src`: 192, 256 and 320 pixels as the page widens) */
.home-banner-logo {
	transition: opacity 1.2s ease;
}

.home-banner-scene {
	position: absolute;
	top: 50%;
	left: 50%;
	width: 100%;
	height: 115%;
	transform: translate(-50%, -50%) scale(0.96);
	border: 0;
	pointer-events: none;
	opacity: 0;
	transition:
		opacity 1.6s ease,
		transform 1.6s ease;
	/* the picture's edges fading into the page */
	mask-image: radial-gradient(closest-side, #000 60%, transparent 100%);
}

.drawn .home-banner-scene {
	opacity: 1;
	transform: translate(-50%, -50%) scale(1);
}

/* a narrow page: the hero's picture is pulled up under the bar and down under the title, the logo's square alone clear */
@media (max-width: 959px) {
	.home-banner-scene {
		top: 52%;
		width: 115%;
		height: 72%;
		mask-image: radial-gradient(closest-side, #000 70%, transparent 100%);
	}
}

.drawn .home-banner-logo {
	opacity: 0;
}

/* over the logo's lower half, where a narrow page has room for nothing below it */
.home-banner-play {
	position: absolute;
	top: 50%;
	left: 50%;
	z-index: 1;
	display: inline-flex;
	align-items: center;
	gap: 8px;
	padding: 8px 16px;
	border: 1px solid var(--vp-c-brand-3);
	border-radius: 20px;
	background: rgba(20, 18, 15, 0.82);
	backdrop-filter: blur(6px);
	color: var(--vp-c-brand-1);
	font-size: 14px;
	font-weight: 600;
	white-space: nowrap;
	transform: translate(-50%, 40px);
	transition:
		background 0.2s ease,
		opacity 0.4s ease;
}

.home-banner-play.offer:hover {
	background: rgba(40, 33, 22, 0.92);
}

.home-banner-play:disabled {
	cursor: default;
}

.home-banner-play.failed {
	opacity: 0.7;
}

.home-banner-spinner {
	width: 14px;
	height: 14px;
	border: 2px solid var(--vp-c-brand-soft);
	border-top-color: var(--vp-c-brand-1);
	border-radius: 50%;
	animation: home-banner-spin 0.8s linear infinite;
}

@keyframes home-banner-spin {
	to {
		transform: rotate(360deg);
	}
}
</style>
