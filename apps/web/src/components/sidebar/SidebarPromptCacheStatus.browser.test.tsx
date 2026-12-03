import { EnvironmentId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";

import { act, fakeTimers, render } from "../../../test/render";
import { SidebarPromptCacheStatus } from "./SidebarPromptCacheStatus";

it("removes the countdown at the exact expiry before the next minute tick", async () => {
  const now = Date.parse("2026-12-03T07:00:00.000Z");
  using _timers = fakeTimers({ now });
  await using screen = await render(
    <SidebarPromptCacheStatus
      environmentId={EnvironmentId.make("cache-test")}
      timestampFormat="24-hour"
      cache={{ expiresAt: new Date(now + 10_000).toISOString() }}
    />,
    { router: false },
  );
  const status = screen.getByTestId("sidebar-prompt-cache-status");
  await expect.element(status).toHaveAccessibleName("Cache · about 1m left");
  expect(status.element().textContent).toBe("");
  await act(() => vi.advanceTimersByTime(10_000));
  await expect.element(status).not.toBeInTheDocument();
});

it("keeps the estimate off the row and turns the flame gray after 30 minutes", async () => {
  const now = Date.parse("2026-12-03T07:00:00.000Z");
  using _timers = fakeTimers({ now });
  await using screen = await render(
    <SidebarPromptCacheStatus
      environmentId={EnvironmentId.make("cache-test")}
      timestampFormat="24-hour"
      cache={{ hitAt: new Date(now).toISOString() }}
    />,
    { router: false },
  );
  const status = screen.getByTestId("sidebar-prompt-cache-status");
  await expect.element(status).toHaveAccessibleName("Cache · about 30m left");
  expect(status.element().textContent).toBe("");
  expect(status.element()).toHaveClass("text-success-foreground");
  await act(() => vi.advanceTimersByTime(30 * 60_000 - 1));
  await expect.element(status).toHaveAccessibleName("Cache · about 1m left");
  await act(() => vi.advanceTimersByTime(1));
  await expect.element(status).toBeVisible();
  expect(status.element().textContent).toBe("");
  expect(status.element()).toHaveClass("text-secondary-label");
});
