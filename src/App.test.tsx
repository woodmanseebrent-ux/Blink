import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

describe("Blink app expense controls", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("confirm", () => true);
  });

  it("adds and edits an expense amount and due date", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Expenses/ }));
    await user.type(screen.getByLabelText("Expense name"), "Insurance");
    await user.type(screen.getByLabelText("Expense amount"), "120");
    await user.clear(screen.getByLabelText("Expense due date"));
    await user.type(screen.getByLabelText("Expense due date"), "2026-08-01");
    await user.click(screen.getByRole("button", { name: "Add expense" }));

    expect(screen.getByText("Insurance")).toBeInTheDocument();
    expect(screen.getByText("$120.00 due 2026-08-01")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.clear(screen.getByLabelText("Edit Insurance amount"));
    await user.type(screen.getByLabelText("Edit Insurance amount"), "150");
    await user.clear(screen.getByLabelText("Edit Insurance due date"));
    await user.type(screen.getByLabelText("Edit Insurance due date"), "2026-09-01");
    await user.click(screen.getByRole("button", { name: "Save expense" }));

    expect(screen.getByText("$150.00 due 2026-09-01")).toBeInTheDocument();
  });

  it("supports a custom number of recurrence weeks", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: /Expenses/ }));
    await user.selectOptions(screen.getByLabelText("Expense recurrence"), "custom");

    expect(screen.getByLabelText("Custom weeks")).toBeInTheDocument();
  });
});
