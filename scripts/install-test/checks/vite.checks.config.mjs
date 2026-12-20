// The page built as the install test opens it in a browser: the project's own (`index.html`) and the campaign
// (`campaign.html`), with no plugin. The project's own config is for its dev server: it is built with it by `npm run build`
import { defineConfig } from 'vite'

// `manifest`: what each page loads at start, for the install test to look at (`eager.mjs`)
export default defineConfig({
	build: { manifest: true, rolldownOptions: { input: { index: 'index.html', campaign: 'campaign.html' } } },
	logLevel: 'warn'
})
