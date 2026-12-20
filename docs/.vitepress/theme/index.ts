import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import { h } from 'vue'
import HomeBanner from './HomeBanner.vue'
import './custom.css'

export default {
	extends: DefaultTheme,
	// the home page's picture: the shield live in the engine, the flat logo until it is (`./HomeBanner.vue`)
	Layout: () => h(DefaultTheme.Layout, null, { 'home-hero-image': () => h(HomeBanner) })
} satisfies Theme
