import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { expect, test, vi } from "vitest";

import { setMakeMove, useMakeMove } from ".";

test.each([0, "", false])("makeMove sends the falsy payload %j", (payload) => {
  const hostMakeMove = vi.fn();
  setMakeMove(hostMakeMove);

  renderToString(
    createElement(() => {
      useMakeMove()("move", payload);
      return null;
    }),
  );

  expect(hostMakeMove).toHaveBeenCalledWith("move", payload);
});
