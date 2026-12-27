"use client";

import { startTransition, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useFlip } from "@/lib/hooks/useFlip";
import { useRowMotion } from "@/lib/hooks/useRowMotion";
import { useToast } from "@/components/ui/toast";
import {
  getExercise,
  deleteExercise,
  subscribeCompletedExercises,
  type CompletedExerciseFilter,
} from "@/lib/db/exercises";
import type { Exercise, ThinkingType } from "@/lib/types/exercise";
import { logFirestoreQueryError } from "@/lib/db/firestore";
import { EXERCISES_KEPT } from "@/lib/db/kept-keys";
import { computeStreak } from "@/lib/exercise/streak";
import { keepValue, keptValue } from "@/shared/data/kept";

const KEPT = `${EXERCISES_KEPT}history`;
const NONE: Exercise[] = [];

export type ThinkingTypeFilter = "all" | ThinkingType | "geo" | "quick";

/** State, data loading, filters and delete of the History page. */
export function useHistoryPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { show: showToast } = useToast();
  // The last visit's list, until the first snapshot of this one.
  const [kept] = useState(() => keptValue<Exercise[] | null>(KEPT, null));
  const [rows, setRows] = useState<Exercise[]>(kept ?? NONE);
  const [streakDays, setStreakDays] = useState(() => (kept ? computeStreak(kept) : 0));

  const [typeFilter, setTypeFilter] = useState<ThinkingTypeFilter>("all");
  const [domainQ, setDomainQ] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  // Filters are rarely used: closed behind a word, open while any is set.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersActive =
    typeFilter !== "all" || domainQ !== "" || fromDate !== "" || toDate !== "";
  const showFilters = filtersOpen || filtersActive;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailEx, setDetailEx] = useState<Exercise | null>(null);
  const [detailError, setDetailError] = useState(false);
  const [detailAttempt, setDetailAttempt] = useState(0);

  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deletePhrase, setDeletePhrase] = useState("");
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);

  /** First Firestore snapshot for the filtered list (avoid flashing "no matches" while subscribing). */
  const [filteredListReady, setFilteredListReady] = useState(kept !== null);
  /** This visit's first snapshot is in: from now on a changed row may animate. */
  const [answered, setAnswered] = useState(false);

  const [allCompletedRows, setAllCompletedRows] = useState<Exercise[]>(kept ?? NONE);

  // A row a live update removes (a delete) slides out; a new filter or a big swap
  // of the list plays nothing.
  const { shown, goingIds } = useRowMotion(
    rows,
    `${typeFilter}|${domainQ}|${fromDate}|${toDate}`,
    answered,
    // Same order the list query uses: newest first.
    (a, b) => b.createdAt.localeCompare(a.createdAt),
  );
  // The rows below one that leaves slide up to its place.
  const flip = useFlip(shown.map((ex) => ex.id));

  const openExerciseId = searchParams.get("openExercise")?.trim() || null;

  useEffect(() => {
    if (!openExerciseId) return;
    setSelectedId(openExerciseId);
  }, [openExerciseId]);

  const clearHistoryFilters = () => {
    setTypeFilter("all");
    setDomainQ("");
    setFromDate("");
    setToDate("");
    router.replace("/exercise/history");
  };

  const openExerciseMissing = useMemo(
    () =>
      !!openExerciseId &&
      allCompletedRows.length > 0 &&
      !allCompletedRows.some((r) => r.id === openExerciseId),
    [openExerciseId, allCompletedRows],
  );

  const openExerciseHiddenByFilters = useMemo(
    () =>
      !!openExerciseId &&
      !openExerciseMissing &&
      filteredListReady &&
      !rows.some((r) => r.id === openExerciseId),
    [openExerciseId, openExerciseMissing, filteredListReady, rows],
  );

  useEffect(() => {
    const filter: CompletedExerciseFilter = {
      type: typeFilter,
      domainContains: domainQ.trim() || undefined,
      completedAfter: fromDate ? `${fromDate}T00:00:00.000Z` : undefined,
      completedBefore: toDate ? `${toDate}T23:59:59.999Z` : undefined,
    };
    const unsubscribe = subscribeCompletedExercises(
      filter,
      (list) => {
        startTransition(() => {
          setFilteredListReady(true);
          setAnswered(true);
          setRows(list);
        });
      },
      (error) => {
        logFirestoreQueryError(
          "HistoryPage",
          "subscribeCompletedExercises(filtered)",
          error,
        );
      },
    );
    return () => unsubscribe();
  }, [typeFilter, domainQ, fromDate, toDate]);

  useEffect(() => {
    const unsubscribe = subscribeCompletedExercises(
      undefined,
      (list) => {
        keepValue(KEPT, list);
        startTransition(() => {
          setAllCompletedRows(list);
          setStreakDays(computeStreak(list));
        });
      },
      (error) => {
        logFirestoreQueryError(
          "HistoryPage",
          "subscribeCompletedExercises(all)",
          error,
        );
      },
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!selectedId) {
      startTransition(() => {
        setDetailEx(null);
        setDetailError(false);
      });
      return;
    }
    let cancelled = false;
    startTransition(() => {
      setDetailError(false);
    });
    void (async () => {
      try {
        const ex = await getExercise(selectedId);
        if (cancelled) return;
        startTransition(() => {
          setDetailEx(ex ?? null);
          setDetailError(!ex);
        });
      } catch {
        if (cancelled) return;
        startTransition(() => {
          setDetailEx(null);
          setDetailError(true);
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, detailAttempt]);

  const retryDetail = () => {
    setDetailError(false);
    setDetailAttempt((n) => n + 1);
  };

  const openFromActivity = (id: string) => {
    setSelectedId(id);
  };

  const closeReview = () => {
    setSelectedId(null);
    if (openExerciseId && typeof window !== "undefined" && window.location.pathname === "/exercise/history") {
      const next = new URLSearchParams(searchParams.toString());
      next.delete("openExercise");
      const qs = next.toString();
      router.replace(qs ? `/exercise/history?${qs}` : "/exercise/history", { scroll: false });
    }
  };

  const selected = useMemo(
    () => rows.find((r) => r.id === selectedId) ?? null,
    [rows, selectedId],
  );

  const openDeleteDialog = (ex: Exercise) => {
    setPendingDelete({ id: ex.id, title: ex.title });
    setDeletePhrase("");
    setDeleteErr(null);
  };

  const closeDeleteDialog = () => {
    setPendingDelete(null);
    setDeletePhrase("");
    setDeleteErr(null);
    setDeleteSubmitting(false);
  };

  const confirmDeleteExercise = async () => {
    if (!pendingDelete || deletePhrase !== "Delete") return;
    setDeleteErr(null);
    setDeleteSubmitting(true);
    try {
      await deleteExercise(pendingDelete.id);
      if (selectedId === pendingDelete.id) {
        closeReview();
      }
      closeDeleteDialog();
      showToast("Exercise removed from your account.", "success");
    } catch (e) {
      setDeleteErr(e instanceof Error ? e.message : "Delete failed");
    } finally {
      setDeleteSubmitting(false);
    }
  };

  return {
    rows,
    setRows,
    streakDays,
    setStreakDays,
    typeFilter,
    setTypeFilter,
    domainQ,
    setDomainQ,
    fromDate,
    setFromDate,
    toDate,
    setToDate,
    filtersOpen,
    setFiltersOpen,
    selectedId,
    setSelectedId,
    closeReview,
    openFromActivity,
    detailEx,
    setDetailEx,
    detailError,
    retryDetail,
    pendingDelete,
    setPendingDelete,
    deletePhrase,
    setDeletePhrase,
    deleteSubmitting,
    setDeleteSubmitting,
    deleteErr,
    setDeleteErr,
    filteredListReady,
    setFilteredListReady,
    allCompletedRows,
    setAllCompletedRows,
    showToast,
    shown,
    goingIds,
    router,
    searchParams,
    filtersActive,
    showFilters,
    flip,
    openExerciseId,
    clearHistoryFilters,
    openExerciseMissing,
    openExerciseHiddenByFilters,
    selected,
    openDeleteDialog,
    closeDeleteDialog,
    confirmDeleteExercise,
  };
}
