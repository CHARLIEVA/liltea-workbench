import { toServerClock } from "@t3tools/client-runtime/clock";
import type { EnvironmentId, OrchestrationV2ThreadShell } from "@t3tools/contracts";
import type { TimestampFormat } from "@t3tools/contracts/settings";
import { useGT } from "gt-react";
import { FlameIcon } from "lucide-react";

import { cn } from "~/lib/utils";
import { useDeadlinePassed } from "../../hooks/useDeadline";
import { useNowMinute } from "../../hooks/useNowMinute";
import { formatDateTimeTimestamp, formatShortTimestamp } from "../../timestampFormat";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

const ESTIMATED_CACHE_LIFETIME_MS = 30 * 60_000;

export function SidebarPromptCacheStatus({
  cache,
  environmentId,
  timestampFormat,
}: {
  readonly cache: NonNullable<OrchestrationV2ThreadShell["promptCache"]>;
  readonly environmentId: EnvironmentId;
  readonly timestampFormat: TimestampFormat;
}) {
  const gt = useGT();
  const nowMinute = useNowMinute();
  const nowMs = Date.parse(`${nowMinute}:00.000Z`);
  const expiry =
    "expiresAt" in cache
      ? Date.parse(cache.expiresAt)
      : Date.parse(cache.hitAt) + ESTIMATED_CACHE_LIFETIME_MS;
  const localExpiry = Number.isFinite(expiry) ? expiry - toServerClock(environmentId, 0) : null;
  const expired = useDeadlinePassed(localExpiry);

  const minutes =
    localExpiry !== null && !expired
      ? Math.max(1, Math.floor((localExpiry - nowMs) / 60_000))
      : null;

  let label: string;
  let description: string;
  if ("expiresAt" in cache) {
    if (minutes === null) return null;
    label = gt("Cache · about {minutes}m left", { minutes });
    description = gt("Prompt cache is estimated to expire at {time}.", {
      time: formatShortTimestamp(cache.expiresAt, timestampFormat),
    });
  } else {
    const time = formatDateTimeTimestamp(cache.hitAt, timestampFormat);
    if (!time) return null;
    if (minutes !== null) {
      label = gt("Cache · about {minutes}m left", { minutes });
      description = gt("Last cache hit at {time}. The countdown uses a 30-minute estimate.", {
        time,
      });
    } else {
      label = gt("Cache hit · {time}", { time });
      description = gt("The last reported usage included a prompt cache hit. Expiry is unknown.");
    }
  }

  return (
    <SharedTooltipTrigger
      label={
        <>
          <span className="block">{label}</span>
          <span className="block">{description}</span>
        </>
      }
      side="right"
      render={
        <span
          role="img"
          tabIndex={0}
          aria-label={label}
          data-testid="sidebar-prompt-cache-status"
          className={cn(
            "inline-flex shrink-0 items-center gap-0.5 rounded text-xs tabular-nums",
            minutes === null ? "text-secondary-label" : "text-success-foreground",
          )}
        />
      }
    >
      <FlameIcon aria-hidden="true" className="size-3 shrink-0" />
      {minutes !== null && <span aria-hidden>{minutes}m</span>}
    </SharedTooltipTrigger>
  );
}
