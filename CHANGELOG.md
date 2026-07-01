# Changelog

Breaking changes in the `@lefun/*` packages, and how to migrate.

## Unreleased

### `beginTurn` and `endTurn` are no longer plain objects

This only concerns you if you call `executePlayerMove` or `executeBoardMove` from
`@lefun/game` yourself. Games don't need to change anything.

In what they return, `beginTurn` is now a `Map` and `endTurn` a `Set`:

```ts
// Before
for (const [userId, { expiresAt }] of Object.entries(beginTurn)) { ... }
for (const userId of Object.keys(endTurn)) { ... }

// After
for (const [userId, { expiresAt }] of beginTurn) { ... }
for (const userId of endTurn) { ... }
```

Look for every use by hand: the old code still compiles, but its loops do nothing.
Also, `JSON.stringify` turns both into `{}`, so convert them first if you serialize
them.
