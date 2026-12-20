# Changesets

What changed, for the changelog and the version. The packages, `@v12-engine/engine`, `@v12-engine/client` and `@v12-engine/create` (the project `npm create @v12-engine` makes, which asks for the other two at its own version), are versioned as one (`fixed` in `config.json`): a change to any moves all three. The apps (`example`, `desktop`) are not versioned.

**With a change that a game made with the packages would notice** (a feature, a fix, something that works otherwise), add a changeset in the same commit:

```sh
npx changeset
```

It asks which packages and how big (patch, minor, major) and writes a file here, `.changeset/<name>.md`, with a line of what changed: the item's sentence, as the commit has it (`… (S12)`). A change that a game does not see (a test, a guide, the example) needs none.

**To make a version**: `npm run version` takes every changeset here, raises the versions, writes each package's `CHANGELOG.md`, and removes the files. That commit is the version.

The packages are published under the `@v12-engine` scope (`access: public`): `npx changeset publish` after `npm run version`, from a built tree.
