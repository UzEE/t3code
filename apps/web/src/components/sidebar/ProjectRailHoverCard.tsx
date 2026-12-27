import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { threadWokeAt } from "@t3tools/client-runtime/state/thread-settled";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT } from "gt-react";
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
import { resolveThreadLastVisitedAt } from "../Sidebar.logic";
import { ThreadHoverCard } from "../ThreadHoverCard";
import { selectProjectRailPreviewThreads } from "./projectRail.logic";
import { resolveSidebarThreadStatus, TopStatusIcon } from "./SidebarThreadRow";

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
  gt: ReturnType<typeof useGT>,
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
    rows: selected.threads.map(({ thread, isUnread }) => ({
      thread,
      isUnread,
      badge: resolveSidebarThreadStatus(
        thread,
        lastVisitedAt(thread),
        threadWokeAt(thread, { now: data.now }),
        gt,
      ).topStatus,
    })),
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
  const { project, scopeKey } = props;

  const members = project?.memberProjects ?? data?.noProjectMembers ?? [];
  const environments = [
    ...new Map(members.map((member) => [member.environmentId, member.environmentLabel] as const)),
  ];
  const repository = project ? repositoryLabel(project) : null;

  const preview = data ? resolvePreview(data, scopeKey, localLastVisitedAtByKey, gt) : null;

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
                    <TopStatusIcon icon={badge.icon} />
                    <span className="sr-only">{badge.label}</span>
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
