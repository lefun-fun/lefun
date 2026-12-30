// @vitest-environment jsdom
import { expect, test, vi } from "vitest";

import { metaInitialState } from "@lefun/core";
import { GameState } from "@lefun/game";
import { UIState, useSelector, useSelectorShallow } from "@lefun/ui";

import { render } from ".";

type GS = GameState<{ players: Record<string, number> }>;

const uiState: UIState<GS> = {
  userId: "a",
  users: {},
  board: { players: { a: 1, b: 2 } },
  playerboard: null,
  meta: metaInitialState({ locale: "en" }),
  timeDelta: 0,
  timeLatency: 0,
};

const playersSelector = (state: UIState<GS>) =>
  Object.keys(state.board.players);

test("render a board", () => {
  const Board = () => useSelectorShallow(playersSelector).join();
  expect(render(Board, uiState).container.textContent).toBe("a,b");
});

test("an unstable selector throws", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const Board = () => useSelector(playersSelector).join();
  expect(() => render(Board, uiState)).toThrow("Maximum update depth exceeded");
});
