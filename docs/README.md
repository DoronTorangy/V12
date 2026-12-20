# The docs

A VitePress site: `npm run docs:dev`, `npm run docs:build`. This file is not a page of it.

## Where things go

| Folder or file   | What it holds                                                                        |
| ---------------- | ------------------------------------------------------------------------------------ |
| `index.md`       | The landing page.                                                                    |
| `start/`         | Getting started: what V12 is, install, quick start, project layout.                  |
| `how-do-i/`      | One task a page, on the template below.                                              |
| `tutorials/`     | Step by step; each chapter ends in a project that runs.                              |
| top-level pages  | Systems: one feature each (`abilities.md`, `ui.md`, `editor.md`, `water.md`…).       |
| `concepts/`      | How it fits together.                                                                |
| `use-cases/`     | What to make, and which parts do it.                                                 |
| `api/`           | Generated from doc comments (`npm run docs:api`, `scripts/reference.mjs`). Not written by hand. |
| `design/`        | Design notes, off the site.                                                          |

The sidebar is `.vitepress/config.ts`: one block per section, so edits to one section don't touch another.

## The shape of every page

1. A title a game dev would search for ("Abilities", "Add a unit type").
2. One or two sentences: what it is for.
3. The smallest working example, then one line on what it did.
4. Common tasks as `##` headings, each a sentence and a code block.
5. **In the editor**: numbered steps, button names in bold.
6. **Reference** at the bottom: tables, API names, edge cases, long examples.

## The template of a How do I… page

````md
# Add a unit type

One sentence: the answer, and the call or field it comes down to.

```ts
// in src/rules.ts
…a complete snippet that runs in the `empty` starter as it is
```

Done: what you see when it works.

## In the editor

1. Numbered steps, **Button names** in bold.

## Reference

| Field | What it does |
| ----- | ------------ |
````

## Writing

- Plain English, short sentences, "you". A code example before a paragraph; a table before a list of definitions.
- No history, plan ids or internal paths a dev needn't open.
- Every `ts` and `tsx` block is type-checked against the packages (`apps/example/tests/docs.test.ts`); a fragment says `ts no-check`. Names in backticks must be real exports.
