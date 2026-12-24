import type { ComposerProjectCandidate } from "@t3tools/client-runtime/composerThreadItems";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { foldSearchQuery } from "@t3tools/shared/paletteSearch";
import { fileBasename } from "@t3tools/shared/path";

import type { ProjectFaviconProject } from "../ProjectFavicon";

type LinkedProjectCandidate = ComposerProjectCandidate & ProjectFaviconProject;

export interface ComposerLinkedProjectItem {
  readonly id: string;
  readonly type: "linked-project";
  readonly project: LinkedProjectCandidate;
  readonly machine: string;
  readonly label: string;
  readonly description: string;
}

/**
 * Projects on the machines the composer's environment links to. Upstream's folder chip only
 * resolves paths on the thread's own machine, so these insert plain text instead.
 */
export function matchComposerLinkedProjectItems(input: {
  readonly projects: ReadonlyArray<LinkedProjectCandidate>;
  readonly linkedEnvironments: ReadonlyMap<EnvironmentId, string>;
  readonly query: string;
  readonly describe: (machine: string) => string;
}): ComposerLinkedProjectItem[] {
  const query = foldSearchQuery(input.query);
  if (query.length === 0) return [];
  const items: ComposerLinkedProjectItem[] = [];
  for (const project of input.projects) {
    const machine = input.linkedEnvironments.get(project.environmentId);
    if (machine === undefined || project.archivedAt || project.isScratch) continue;
    if (
      !foldSearchQuery(project.title).includes(query) &&
      !foldSearchQuery(fileBasename(project.workspaceRoot)).includes(query)
    ) {
      continue;
    }
    items.push({
      id: `linked-project:${project.environmentId}:${project.id}`,
      type: "linked-project",
      project,
      machine,
      label: project.title,
      description: input.describe(machine),
    });
    if (items.length === 5) break;
  }
  return items;
}

export function formatComposerLinkedProjectMention(item: ComposerLinkedProjectItem): string {
  return `${item.label} (project at ${item.project.workspaceRoot} on ${item.machine})`;
}
