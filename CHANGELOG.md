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

### `randomInt` and `dice` throw on invalid arguments

They used to return a number anyway, which could hide bugs. Now these throw a
`RangeError`:

```ts
random.randomInt(5, 5); // empty range: the upper bound is excluded
random.randomInt(0); // same thing, the lower bound is 0
random.randomInt(5, 3);
random.randomInt(2.5);
random.dice(0);
```

Check the calls where the bounds are computed. For instance,
`random.randomInt(deck.length)` now throws when the deck is empty.

### Plain objects can't be used as a `Random`

This only concerns tests that pass their own fake object as `random`: it no longer
type-checks. Use `RandomMock`, or extend `Random`.

### `makeMove` sends `0`, `""` and `false` as they are

In game UIs, `makeMove("pick", 0)` used to send `null` instead of `0`, and the same for
`""` and `false`. If one of your moves worked around that, it can stop.

### `meta.settings` is gone

It only held `botMoveDuration`, to override the bots' speed for a single match. Use the
`botMoveDuration` of the game, or the `duration` returned with a bot's move.

Not to be confused with `meta.matchSettings`, which doesn't change.

### `reward` is gone

Moves could call `reward` to help train bots, but it has done nothing since v2.5.3.
Remove it from your moves. To train bots, compute the rewards from the board once the
match is over.

The type of the `REWARDS` items in `MatchTester`'s `botTrainingLog` is gone too: they
stopped being logged in the same version.

### `setUseSelectorShallow` is gone

This only concerns hosts: `@lefun/ui` now builds `useSelectorShallow` on top of the
`useSelector` that you provide with `setUseSelector`. Remove the call. Games don't need
to change anything.

### `@lefun/ui-testing` catches unstable selectors

`render` now throws "Maximum update depth exceeded" if a selector passed to
`useSelector` makes a new array or object every time, for instance
`Object.keys(state.board.players)`. This also crashes in the dev server. Use
`useSelectorShallow` instead.

### Nothing about training bots anymore

`@lefun/game` only defines what's needed to run bots. These are gone:

- `training`, `logBoardToTrainingLog` and `botTrainingLog` in `MatchTester`, and the
  `BotTrainingLogItem` type
- `withInfo` and `verbose` in what bots receive, `autoMoveInfo` in what they return, and
  the `AutoMoveInfo` type
- `logBoard` in the game definition

If you train bots, define these in your own code. Your bots can still take more options
and return more than `move` and `duration`: wrap them in the `getAgent` that you pass to
`MatchTester` to log what you need.
