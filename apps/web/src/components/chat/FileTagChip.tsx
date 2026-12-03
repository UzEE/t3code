import type { ReactNode } from "react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useProjects } from "~/state/entities";
import { ContextChipLabel } from "../ContextChip";
import { ProjectFavicon } from "../ProjectFavicon";
import { WorkspaceEntryIcon } from "./WorkspaceEntryIcon";

const withoutTrailingSeparators = (path: string) => path.replace(/(?<=.)[\\/]+$/u, "");

export function FileTagChipContent(props: {
  icon?: ReactNode;
  path: string;
  label: string;
  theme: "light" | "dark";
  environmentId?: EnvironmentId | null | undefined;
  cwd?: string | undefined;
}) {
  const projects = useProjects();
  const path = withoutTrailingSeparators(props.path);
  const project = props.environmentId
    ? projects.find(
        (candidate) =>
          candidate.environmentId === props.environmentId &&
          (candidate.workspaceRoot === props.path || candidate.workspaceRoot === path),
      )
    : undefined;
  return (
    <>
      {props.icon ??
        (project ? (
          <ProjectFavicon project={project} className="size-4 shrink-0" />
        ) : (
          <WorkspaceEntryIcon
            path={props.path}
            environmentId={props.environmentId}
            cwd={props.cwd}
            theme={props.theme}
          />
        ))}
      <ContextChipLabel>{props.label}</ContextChipLabel>
    </>
  );
}
