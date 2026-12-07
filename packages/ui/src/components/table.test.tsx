import type { ReactElement } from "react";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { Table, TableBody, TableCell, TableRow } from "@zenvie/ui/table";

describe("the TableCell", () => {
  it("wraps its text, and mutes it, on demand", async () => {
    expect.hasAssertions();

    function cells(): ReactElement {
      return (
        <TableRow>
          <TableCell>Plain</TableCell>
          <TableCell wrap tone="muted">
            Prose
          </TableCell>
        </TableRow>
      );
    }

    await render(
      <Table>
        <TableBody>{cells()}</TableBody>
      </Table>
    );

    const plain = page.getByRole("cell", { name: "Plain" });
    await expect.element(plain).toBeVisible();

    function style(name: string): CSSStyleDeclaration {
      return getComputedStyle(page.getByRole("cell", { name }).element());
    }

    expect(style("Plain").whiteSpace).toBe("nowrap");
    expect(style("Prose").whiteSpace).toBe("normal");
    expect(style("Prose").color).not.toBe(style("Plain").color);
  });
});
