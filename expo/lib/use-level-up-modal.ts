import { router } from "expo-router";
import { useEffect } from "react";
import { useProgress } from "@/providers/progress-provider";

/**
 * Opens the level-up celebration once `ready` is true (e.g. a quiz session
 * has finished), so it never interrupts a learner mid-question.
 */
export function useLevelUpModal(ready: boolean) {
  const { pendingLevelUp, clearPendingLevelUp } = useProgress();

  useEffect(() => {
    if (!ready || !pendingLevelUp) return;
    const { level, title } = pendingLevelUp;
    const t = setTimeout(() => {
      clearPendingLevelUp();
      router.push({
        pathname: "/level-up",
        params: {
          level: String(level),
          title,
          unlocks: `New title: ${title}|Level ${level} badge|Keep the streak going!`,
        },
      });
    }, 600);
    return () => clearTimeout(t);
  }, [ready, pendingLevelUp, clearPendingLevelUp]);
}
