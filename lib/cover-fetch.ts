import type { CoverCandidate } from "@/lib/cover-matching";

export const MAX_COVERS_PER_RUN = 20;
export const COVERS_PER_CHUNK = 5;
export const COVER_SELECTION_EVENT = "tsundoku:cover-fetch-selection";

export function coverSelectionKey(familyId: string): string {
  return `tsundoku:cover-fetch:${familyId}`;
}

export type CoverFetchResult =
  | { id: string; status: "updated"; coverPath: string }
  | {
      id: string;
      status: "needs-review";
      title: string;
      authors: string[];
      candidates: CoverCandidate[];
    }
  | { id: string; status: "no-match" }
  | { id: string; status: "error"; message?: string };

export function planCoverRun(selectedIds: string[]): {
  runIds: string[];
  chunks: string[][];
} {
  const runIds = selectedIds.slice(0, MAX_COVERS_PER_RUN);
  const chunks: string[][] = [];
  for (let index = 0; index < runIds.length; index += COVERS_PER_CHUNK) {
    chunks.push(runIds.slice(index, index + COVERS_PER_CHUNK));
  }
  return { runIds, chunks };
}
