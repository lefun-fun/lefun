import { enablePatches, produceWithPatches } from "immer";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { GameStateAny, INIT_MOVE, parseGame } from "@lefun/game";

import { Backend, separatePatchesByUser } from "./backend";

enablePatches();

/* Compare two arrays, ignoring order. */
function expectArraysEqual<T>(a: T[], b: T[]) {
  expect(a.length).toBe(b.length);
  for (const aa of a) {
    expect(b).toContainEqual(aa);
  }
}

test("separatePatchesByUser", () => {
  const matchState = {
    board: { x: 123 },
    playerboards: {
      user1: { x: 123 },
      user2: { x: 123 },
    },
  };

  const [, patches] = produceWithPatches(matchState, (draft) => {
    draft.board = { x: 456 };
    draft.playerboards.user1 = { x: 456 };
    draft.playerboards.user2 = { x: 456 };
  });

  expectArraysEqual(patches, [
    {
      op: "replace",
      path: ["playerboards", "user1"],
      value: { x: 456 },
    },
    {
      op: "replace",
      path: ["playerboards", "user2"],
      value: { x: 456 },
    },
    {
      op: "replace",
      path: ["board"],
      value: { x: 456 },
    },
  ]);

  {
    const patchesByUser = {
      user1: [],
      user2: [],
      spectator: [],
    };

    separatePatchesByUser({
      patches,
      userIds: ["user1", "user2"],
      patchesOut: patchesByUser,
    });

    expectArraysEqual(patchesByUser["user1"], [
      {
        op: "replace",
        path: ["board"],
        value: { x: 456 },
      },
      {
        op: "replace",
        path: ["playerboard"],
        value: { x: 456 },
      },
    ]);

    expectArraysEqual(patchesByUser["user2"], [
      {
        op: "replace",
        path: ["board"],
        value: { x: 456 },
      },
      {
        op: "replace",
        path: ["playerboard"],
        value: { x: 456 },
      },
    ]);

    expectArraysEqual(patchesByUser["spectator"], [
      {
        op: "replace",
        path: ["board"],
        value: { x: 456 },
      },
    ]);
  }
});

describe("executeDelayedMove", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", { setItem: () => {}, getItem: () => null });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  type Board = { ends: number; expirations: number };

  const game = parseGame<GameStateAny, any, any>({
    initialBoards: () => ({ board: { ends: 0, expirations: 0 } }),
    playerMoves: {},
    boardMoves: {
      [INIT_MOVE]: {
        execute({ _ }) {
          _.delayMove("end", 1000);
          _.turns.begin("0", {
            expiresIn: 1000,
            onExpiration: { boardMove: "expire" },
          });
        },
      },
      end: {
        execute({ board }) {
          board.ends++;
        },
      },
      expire: {
        execute({ board }) {
          board.expirations++;
        },
      },
    },
    minPlayers: 1,
    maxPlayers: 1,
  });

  const startMatch = () => {
    const backend = new Backend({
      game,
      gameId: "test",
      players: [{ userId: "0", username: "Player 0", isBot: false }],
      matchSettings: {},
      matchPlayersSettings: { "0": {} },
      matchData: undefined,
      gameData: undefined,
      locale: "en",
    });
    backend.makeBoardMove(INIT_MOVE, {}, { isExpiration: false });
    return backend;
  };

  const delayedMoveId = (backend: Backend, name: string) =>
    Object.entries(backend.store.delayedMoves).find(
      ([, move]) => move.name === name,
    )![0];

  test.each([
    ["delayed board move", "end", "ends"],
    ["turn expiration", "expire", "expirations"],
  ] as const)("%s runs once", (_, name, counter) => {
    const backend = startMatch();
    const board = () => backend.store.board as Board;

    backend.executeDelayedMove(delayedMoveId(backend, name));
    expect(board()[counter]).toBe(1);
    expect(Object.values(backend.store.delayedMoves)).toHaveLength(1);

    // Its timeout was cancelled: only the other delayed move runs.
    vi.advanceTimersByTime(2000);
    expect(board()).toEqual({ ends: 1, expirations: 1 });
    expect(backend.store.delayedMoves).toEqual({});
  });
});
