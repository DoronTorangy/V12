/** The frame's styles (`./shell.ts`), put on the page once */
export const STYLE = `
.vx-root {
	--vx-bg: #101114;
	--vx-panel: #16181d;
	--vx-line: #262a33;
	--vx-text: #d7dbe3;
	--vx-dim: #8a91a0;
	--vx-accent: #f2b84b;
	--vx-accent-dim: rgba(242, 184, 75, 0.14);
	--vx-side: 280px;
	position: absolute;
	inset: 0;
	display: flex;
	background: var(--vx-bg);
	color: var(--vx-text);
	font: 13px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif;
}
.vx-side *, .vx-card, .vx-card *, .vx-index * { box-sizing: border-box; }
.vx-side {
	width: var(--vx-side);
	flex: none;
	display: flex;
	flex-direction: column;
	border-right: 1px solid var(--vx-line);
	background: var(--vx-panel);
	transition: margin-left 160ms ease;
	z-index: 2;
}
.vx-collapsed .vx-side { margin-left: calc(-1 * var(--vx-side) + 34px); }
.vx-collapsed .vx-side > :not(.vx-top) { visibility: hidden; }
.vx-collapsed .vx-top > :not(.vx-fold) { visibility: hidden; }
.vx-top { display: flex; align-items: center; gap: 4px; padding: 10px 8px 8px 14px; }
.vx-brand {
	flex: 1;
	text-align: left;
	background: none;
	border: 0;
	color: var(--vx-text);
	font: 700 16px/1 system-ui, sans-serif;
	letter-spacing: 0.02em;
	cursor: pointer;
	padding: 4px 0;
}
.vx-brand span { color: var(--vx-accent); font-weight: 500; }
.vx-icon {
	width: 26px;
	height: 26px;
	border-radius: 6px;
	border: 1px solid var(--vx-line);
	background: transparent;
	color: var(--vx-dim);
	cursor: pointer;
	font-size: 14px;
	line-height: 1;
}
.vx-icon:hover { color: var(--vx-text); border-color: var(--vx-dim); }
.vx-search {
	margin: 0 12px 8px;
	padding: 7px 10px;
	border-radius: 6px;
	border: 1px solid var(--vx-line);
	background: var(--vx-bg);
	color: var(--vx-text);
	font: inherit;
	outline: none;
}
.vx-search:focus { border-color: var(--vx-accent); }
.vx-list { flex: 1; overflow-y: auto; padding: 0 6px 24px; scrollbar-width: thin; }
.vx-section h3 {
	margin: 14px 8px 4px;
	font-size: 11px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.08em;
	color: var(--vx-dim);
}
.vx-link {
	display: block;
	padding: 4px 8px;
	border-radius: 5px;
	color: var(--vx-text);
	text-decoration: none;
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
}
.vx-link:hover { background: rgba(255, 255, 255, 0.05); }
.vx-link.vx-on { background: var(--vx-accent-dim); color: var(--vx-accent); }
.vx-content { position: relative; flex: 1; min-width: 0; overflow: hidden; }
.vx-game { position: absolute; inset: 0; }
.vx-example-note { position: absolute; left: 50%; top: 40px; transform: translateX(-50%); max-width: 60%; z-index: 5; pointer-events: none; padding: 6px 12px; border-radius: 6px; background: rgba(20, 16, 10, 0.82); color: #ffd99a; font: 12px/1.4 system-ui, sans-serif; }
.vx-card {
	position: absolute;
	top: 84px;
	right: 12px;
	width: 290px;
	max-height: calc(100% - 300px);
	min-height: 120px;
	overflow-y: auto;
	z-index: 30;
	padding: 12px 14px;
	border-radius: 10px;
	border: 1px solid var(--vx-line);
	background: rgba(16, 17, 20, 0.88);
	backdrop-filter: blur(6px);
	box-shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
	scrollbar-width: thin;
}
.vx-card-head { display: flex; align-items: center; gap: 8px; }
.vx-card h2 { flex: 1; margin: 0; font-size: 15px; font-weight: 650; }
.vx-card-folded > :not(.vx-card-head) { display: none; }
.vx-card-folded { min-height: 0; }
.vx-summary { margin: 6px 0 10px; color: var(--vx-dim); }
.vx-hint {
	margin: 8px 0 0;
	padding: 6px 8px;
	min-height: 2.9em;
	border-radius: 6px;
	background: rgba(255, 255, 255, 0.04);
	color: var(--vx-text);
	font-size: 12px;
}
.vx-root :focus:not(:focus-visible) { outline: none; }
.vx-root :focus-visible { outline: 2px solid var(--vx-accent); outline-offset: 1px; }
.vx-loading {
	position: absolute;
	inset: 0;
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 14px;
	background: var(--vx-bg);
	color: var(--vx-dim);
}
.vx-loading strong { color: var(--vx-text); font-size: 15px; font-weight: 600; }
.vx-spinner {
	width: 28px;
	height: 28px;
	border-radius: 50%;
	border: 3px solid var(--vx-line);
	border-top-color: var(--vx-accent);
	animation: vx-spin 0.8s linear infinite;
}
@keyframes vx-spin { to { transform: rotate(360deg); } }
.vx-bar { width: 220px; height: 4px; border-radius: 2px; background: var(--vx-line); overflow: hidden; }
.vx-bar > div { height: 100%; width: 0; background: var(--vx-accent); transition: width 120ms linear; }
.vx-where { margin: 10px 0 0; font-size: 11px; color: var(--vx-dim); }
.vx-where code { color: var(--vx-text); }
.vx-controls { display: flex; flex-direction: column; gap: 6px; }
.vx-controls:empty { display: none; }
.vx-wait { color: var(--vx-dim); font-style: italic; }
.vx-control label { display: flex; align-items: center; gap: 6px; }
.vx-value { margin-left: auto; color: var(--vx-accent); font-variant-numeric: tabular-nums; }
.vx-slider input, .vx-select select { width: 100%; }
.vx-select select {
	margin-top: 2px;
	padding: 4px;
	border-radius: 5px;
	border: 1px solid var(--vx-line);
	background: var(--vx-bg);
	color: var(--vx-text);
}
.vx-slider input { accent-color: var(--vx-accent); }
.vx-toggle input { accent-color: var(--vx-accent); }
.vx-button {
	width: 100%;
	padding: 6px 10px;
	border-radius: 6px;
	border: 1px solid #4a3d22;
	background: #2a2416;
	color: #f1e4c3;
	font: 600 12.5px system-ui, sans-serif;
	cursor: pointer;
	text-align: left;
}
.vx-button:hover { border-color: var(--vx-accent); }
.vx-button:active { transform: translateY(1px); }
.vx-index { position: absolute; inset: 0; overflow-y: auto; padding: 32px 40px 60px; }
.vx-index h1 { margin: 0 0 4px; font-size: 26px; }
.vx-index > p { margin: 0 0 22px; color: var(--vx-dim); max-width: 760px; }
.vx-index h2 { margin: 26px 0 2px; font-size: 16px; }
.vx-index h2 + p { margin: 0 0 10px; color: var(--vx-dim); }
.vx-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px; }
.vx-tile {
	display: block;
	padding: 12px;
	border-radius: 8px;
	border: 1px solid var(--vx-line);
	background: var(--vx-panel);
	color: inherit;
	text-decoration: none;
}
.vx-tile:hover { border-color: var(--vx-accent); }
.vx-tile strong { display: block; margin-bottom: 3px; }
.vx-tile span { color: var(--vx-dim); font-size: 12px; }
@media (max-width: 760px) {
	.vx-root { --vx-side: 220px; }
	.vx-card { width: auto; left: 12px; top: 56px; max-height: 40%; }
	.vx-index { padding: 20px 16px 40px; }
}
`
