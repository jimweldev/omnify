import { getSetting, inOrder, setSetting } from "./db";

const KEY = "cube.progress";

export type CaseStatus = "learning" | "known";

export interface CubeProgress {
  /** Lessons that are done. */
  lessons: string[];
  /** By case. New ones are left out. */
  cases: Record<string, CaseStatus>;
}

export const NO_PROGRESS: CubeProgress = { lessons: [], cases: {} };

export const loadProgress = () =>
  inOrder(async (): Promise<CubeProgress> => {
    const saved = await getSetting(KEY);
    return saved ? { ...NO_PROGRESS, ...JSON.parse(saved) } : NO_PROGRESS;
  });

export const saveProgress = (progress: CubeProgress) =>
  inOrder(() => setSetting(KEY, JSON.stringify(progress)));
