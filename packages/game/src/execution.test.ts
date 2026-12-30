import { expect, test } from "vitest";

import { metaAddUserToMatch, metaInitialState } from "@lefun/core";

import {
  executeBoardMove,
  executePlayerMove,
  Game,
  GameState,
  parseGame,
  Random,
} from ".";

test("turns are in the order they were begun and ended", () => {
  type GS = GameState<object>;

  const game = {
    minPlayers: 4,
    maxPlayers: 4,
    initialBoards: () => ({ board: {} }),
    playerMoves: {},
    boardMoves: {
      go: {
        execute({ _ }) {
          _.turns.begin(["10", "2"]);
          _.turns.end(["11", "3"]);
        },
      },
    },
  } satisfies Game<GS>;

  // Both the order of the players and the one in which objects would iterate over
  // these ids: the turns must not follow it.
  const userIds = ["2", "3", "10", "11"];
  const meta = metaInitialState({ matchSettings: {}, locale: "en" });
  for (const userId of userIds) {
    metaAddUserToMatch({ meta, userId, ts: new Date(), isBot: false });
  }

  const { beginTurn, endTurn } = executeBoardMove({
    name: "go",
    payload: undefined,
    game: parseGame(game),
    board: {},
    playerboards: {},
    secretboard: null,
    matchData: undefined,
    gameData: undefined,
    now: 0,
    random: new Random(),
    meta,
    isExpiration: false,
  });

  expect([...beginTurn.keys()]).toEqual(["10", "2"]);
  expect([...endTurn]).toEqual(["11", "3"]);
});

test("a move named after an inherited property is unknown", () => {
  const meta = metaInitialState({ matchSettings: {}, locale: "en" });
  metaAddUserToMatch({ meta, userId: "1", ts: new Date(), isBot: false });

  expect(() =>
    executePlayerMove({
      name: "constructor",
      payload: undefined,
      game: parseGame({
        initialBoards: () => ({ board: {} }),
        playerMoves: {},
      }),
      board: {},
      playerboards: {},
      secretboard: null,
      now: 0,
      meta,
      isExpiration: false,
      userId: "1",
      onlyExecuteNow: true,
    }),
  ).toThrow("unknown player move: constructor");
});
