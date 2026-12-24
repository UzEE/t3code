import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import { expect, it } from "vite-plus/test";

import {
  formatComposerLinkedProjectMention,
  matchComposerLinkedProjectItems,
} from "./composerLinkedProjectMentions";

it("offers projects on linked machines only, as plain text naming the machine", () => {
  const linked = EnvironmentId.make("env-linked");
  const project = {
    id: ProjectId.make("api"),
    environmentId: linked,
    title: "Billing API",
    workspaceRoot: "/srv/billing-api",
    faviconPath: null,
    projectIcon: null,
  };
  const items = matchComposerLinkedProjectItems({
    projects: [
      project,
      { ...project, id: ProjectId.make("own"), environmentId: EnvironmentId.make("env-own") },
      { ...project, id: ProjectId.make("archived"), archivedAt: "2026-10-01T00:00:00.000Z" },
      { ...project, id: ProjectId.make("scratch"), isScratch: true as const },
    ],
    linkedEnvironments: new Map([[linked, "Mac"]]),
    query: "billing",
    describe: (machine) => `Project on ${machine}`,
  });

  expect(items.map((item) => [item.id, item.description])).toEqual([
    ["linked-project:env-linked:api", "Project on Mac"],
  ]);
  expect(formatComposerLinkedProjectMention(items[0]!)).toBe(
    "Billing API (project at /srv/billing-api on Mac)",
  );
});
