import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { threadWokeAt } from "@t3tools/client-runtime/state/thread-settled";
import {
  AlarmClockIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleDotDashedIcon,
  MessageCircleQuestionIcon,
  ShieldQuestionIcon,
  UserRoundIcon,
} from "lucide-react";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { msg, useGT, useMessages } from "gt-react";
import { createContext, use } from "react";

import { cn } from "../../lib/utils";
import type {
  SidebarProjectGroupMember,
  SidebarProjectSnapshot,
} from "../../sidebarProjectGrouping";
import { useEnvironmentMachines } from "../../state/environments";
import type { SidebarThreadSummary } from "../../types";
import { useUiStateStore } from "../../uiStateStore";
import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import { GitIcon } from "../Icons";
import { getSourceControlPresentationForKind } from "../../sourceControlPresentation";
import {
  resolveThreadListStatus,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { ThreadHoverCard } from "../ThreadHoverCard";
import { selectProjectRailPreviewThreads } from "./projectRail.logic";

const GitHubIcon = getSourceControlPresentationForKind("github").Icon;

const PREVIEW_THREAD_LIMIT = 5;

export interface ProjectRailCardData {
  readonly threads: readonly SidebarThreadSummary[];
  readonly scopeKeyByProjectRef: ReadonlyMap<string, string>;
  readonly now: string;
  /** Scratch projects behind the "No project" entry. */
  readonly noProjectMembers: readonly SidebarProjectGroupMember[];
}

// Read only by an open hover card, so thread updates re-render the card being
// looked at and nothing else on the rail.
export const ProjectRailCardContext = createContext<ProjectRailCardData | null>(null);

// Mirrors the thread row's status icons, so a thread reads the same on the card.
// The switch has no default, so a new upstream status fails the typecheck here.
function resolveStatusBadge(input: {
  readonly status: ThreadListStatus;
  readonly isUnread: boolean;
  readonly isWoke: boolean;
  readonly goalActive: boolean;
}) {
  switch (input.status) {
    case "working":
      return {
        label: input.goalActive
          ? msg({ context: "thread status" })`Goal`
          : msg({ context: "thread status" })`Working`,
        Icon: CircleDashedIcon,
        className: "text-info-foreground",
      };
    case "waiting":
      return {
        label: msg({ context: "thread status" })`Waiting`,
        Icon: CircleDotDashedIcon,
        className: "text-muted-foreground",
      };
    case "approval":
      return {
        label: msg({ context: "thread status" })`Approval`,
        Icon: ShieldQuestionIcon,
        className: "text-warning-foreground",
      };
    case "input":
      return {
        label: msg({ context: "thread status" })`Input`,
        Icon: MessageCircleQuestionIcon,
        className: "text-indigo-600 dark:text-indigo-300",
      };
    case "request":
      return {
        label: msg({ context: "thread status" })`Request`,
        Icon: UserRoundIcon,
        className: "text-guest-foreground",
      };
    case "limited":
      return {
        label: msg({ context: "thread status" })`Limited`,
        Icon: CircleAlertIcon,
        className: "text-warning-foreground",
      };
    case "failed":
      return {
        label: msg({ context: "thread status" })`Failed`,
        Icon: CircleAlertIcon,
        className: "text-error-foreground",
      };
    case "ready":
      if (input.isWoke) {
        return {
          label: msg({ context: "thread status" })`Woke`,
          Icon: AlarmClockIcon,
          className: "text-warning-foreground",
        };
      }
      return input.isUnread
        ? {
            label: msg({ context: "thread status" })`Done`,
            Icon: CircleCheckIcon,
            className: "text-success-foreground",
          }
        : null;
  }
}

function parseTimestampMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function repositoryLabel(project: SidebarProjectSnapshot): string | null {
  const identity = project.repositoryIdentity;
  if (!identity) return null;
  if (identity.owner && identity.name) return `${identity.owner}/${identity.name}`;
  return identity.displayName ?? null;
}

function EnvironmentChip(props: {
  environment: readonly [SidebarProjectGroupMember["environmentId"], string | null];
  machineByEnvironmentId: ReturnType<typeof useEnvironmentMachines>;
}) {
  const [environmentId, label] = props.environment;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <EnvironmentMachineIcon
        kind={props.machineByEnvironmentId.get(environmentId) ?? "server"}
        className="size-3 shrink-0 stroke-muted-foreground"
      />
      <div className="min-w-0 truncate text-foreground/75">{label ?? environmentId}</div>
    </div>
  );
}

function resolvePreview(
  data: ProjectRailCardData,
  scopeKey: string,
  localLastVisitedAtByKey: Readonly<Record<string, string>>,
) {
  const lastVisitedAt = (thread: SidebarThreadSummary) =>
    resolveThreadLastVisitedAt(
      thread.lastVisitedAt,
      localLastVisitedAtByKey[scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))],
    );
  const selected = selectProjectRailPreviewThreads({
    threads: data.threads,
    scopeKey,
    scopeKeyByProjectRef: data.scopeKeyByProjectRef,
    resolveLastVisitedAt: lastVisitedAt,
    now: data.now,
    limit: PREVIEW_THREAD_LIMIT,
  });
  return {
    total: selected.total,
    rows: selected.threads.map(({ thread, isUnread }) => {
      // Same rule as the thread row: a timer wake stays lit until the user visits.
      const wokeAtMs = parseTimestampMs(threadWokeAt(thread, { now: data.now }));
      const visitedMs = parseTimestampMs(lastVisitedAt(thread));
      const isWoke = wokeAtMs !== null && (visitedMs === null || visitedMs < wokeAtMs);
      return {
        thread,
        isUnread,
        badge: resolveStatusBadge({
          status: resolveThreadListStatus(thread),
          isUnread,
          isWoke,
          goalActive: thread.goal?.status === "active",
        }),
      };
    }),
  };
}

/** Hover card for one rail icon: where the project lives and what is open in it. */
export function ProjectRailHoverCard(props: {
  scopeKey: string;
  project: SidebarProjectSnapshot | null;
  onOpenThread: (threadRef: ScopedThreadRef) => void;
}) {
  const data = use(ProjectRailCardContext);
  const localLastVisitedAtByKey = useUiStateStore((store) => store.threadLastVisitedAtById);
  const machineByEnvironmentId = useEnvironmentMachines();
  const gt = useGT();
  const m = useMessages();
  const { project, scopeKey } = props;

  const members = project?.memberProjects ?? data?.noProjectMembers ?? [];
  const environments = [
    ...new Map(members.map((member) => [member.environmentId, member.environmentLabel] as const)),
  ];
  const repository = project ? repositoryLabel(project) : null;

  const preview = data ? resolvePreview(data, scopeKey, localLastVisitedAtByKey) : null;

  return (
    <ThreadHoverCard
      title={project?.displayName ?? gt`No project`}
      footer={
        preview && preview.total > 0 ? (
          <div className="grid gap-1 border-t border-border/60 pt-2 pl-0.5 text-xs">
            {preview.rows.map(({ thread, isUnread, badge }) => (
              <button
                key={scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))}
                type="button"
                onClick={() => props.onOpenThread(scopeThreadRef(thread.environmentId, thread.id))}
                className="-mx-1.5 -my-0.5 flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-0.5 text-left outline-hidden ring-ring hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-inset"
              >
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate",
                    isUnread ? "font-semibold text-foreground" : "text-foreground/75",
                  )}
                >
                  {thread.title}
                </span>
                {badge ? (
                  <span className={cn("inline-flex", badge.className)}>
                    <badge.Icon aria-hidden className="size-3.5 shrink-0" />
                    <span className="sr-only">{m(badge.label)}</span>
                  </span>
                ) : null}
              </button>
            ))}
            {preview.total > preview.rows.length ? (
              <div className="text-muted-foreground">
                {gt`${{ count: preview.total - preview.rows.length }} more`}
              </div>
            ) : null}
          </div>
        ) : null
      }
    >
      {environments.length > 2 ? (
        // Three or more machines collapse to one line: the first and a count.
        <div className="flex min-w-0 items-center gap-1.5">
          <EnvironmentChip
            environment={environments[0]!}
            machineByEnvironmentId={machineByEnvironmentId}
          />
          <span className="shrink-0">
            and <span className="text-foreground/75">+{environments.length - 1} more</span>
          </span>
        </div>
      ) : (
        environments.map((environment) => (
          <EnvironmentChip
            key={environment[0]}
            environment={environment}
            machineByEnvironmentId={machineByEnvironmentId}
          />
        ))
      )}
      {repository ? (
        <div className="flex min-w-0 items-center gap-2">
          {project?.repositoryIdentity?.provider === "github" ? (
            <GitHubIcon className="size-3 shrink-0 text-muted-foreground" />
          ) : (
            <GitIcon className="size-3 shrink-0 text-muted-foreground" />
          )}
          <div className="min-w-0 truncate text-foreground/75">{repository}</div>
        </div>
      ) : null}
    </ThreadHoverCard>
  );
}
