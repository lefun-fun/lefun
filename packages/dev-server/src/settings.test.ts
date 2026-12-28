import { expect, test } from "vitest";

import { parseGame } from "@lefun/game";

import { validMatchSettings } from "./settings";

const { gameSettings } = parseGame({
  initialBoards: () => ({ board: {} }),
  playerMoves: {},
  minPlayers: 1,
  maxPlayers: 1,
  gameSettings: [
    {
      key: "language",
      options: [{ value: "en_US", isDefault: true }, { value: "fr_CA" }],
    },
    { key: "speed", options: [{ value: "slow" }, { value: "fast" }] },
  ],
});

test.each([
  ["no settings", undefined, { language: "en_US", speed: "slow" }],
  [
    "valid",
    { language: "fr_CA", speed: "fast" },
    { language: "fr_CA", speed: "fast" },
  ],
  ["missing", { speed: "fast" }, { language: "en_US", speed: "fast" }],
  [
    "renamed option",
    { language: "fr", speed: "fast" },
    { language: "en_US", speed: "fast" },
  ],
  [
    "removed setting",
    { language: "fr_CA", speed: "fast", old: "x" },
    { language: "fr_CA", speed: "fast" },
  ],
])("validMatchSettings: %s", (_, matchSettings, expected) => {
  expect(validMatchSettings({ gameSettings, matchSettings })).toEqual(expected);
});

test("validMatchSettings: no game settings", () => {
  expect(
    validMatchSettings({ gameSettings: undefined, matchSettings: { a: "b" } }),
  ).toEqual({});
});
