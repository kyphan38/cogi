"use client";

import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
} from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { Button } from "@/components/ui/button";
import { useConfirm, useConfirmChoice } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import {
  getAppSettings,
  getUserContext,
  setLanguageLevel,
  setUserContext,
} from "@/lib/db/settings";
import {
  DEFAULT_LANGUAGE_LEVEL,
  LANGUAGE_LEVEL_DESCRIPTIONS,
  LANGUAGE_LEVELS,
} from "@/lib/adaptive/language-level";
import { exportAllJsonString, importBackupJson } from "@/lib/db/backup";
import { HintsSetting } from "@/components/guide/HintsSetting";
import { themeStore, type Theme } from "@/lib/theme";
import { getFirebaseAuth } from "@/lib/auth/firebase-client";
import { awaitRouterReplace } from "@/lib/nav/await-router-replace";
import { PageHeader } from "@/components/shared/PageHeader";
import { Section } from "@/components/shared/Section";
import { useLocalDraftSync } from "@/lib/storage/use-local-draft";

const THEMES: readonly Theme[] = ["system", "light", "dark"];

export default function SettingsPage() {
  const confirm = useConfirm();
  const confirmChoice = useConfirmChoice();
  const [ctx, setCtx] = useState("");
  const [serverCtx, setServerCtx] = useState("");
  const [ctxLoaded, setCtxLoaded] = useState(false);
  const [languageLevelIndex, setLanguageLevelIndex] = useState(
    LANGUAGE_LEVELS.indexOf(DEFAULT_LANGUAGE_LEVEL),
  );
  const [saved, setSaved] = useState(false);
  const ctxDraft = useLocalDraftSync<string>(
    "settings_ctx",
    ctxLoaded && ctx !== serverCtx,
    ctx,
  );
  useEffect(() => {
    if (ctxLoaded && ctx === serverCtx) ctxDraft.clear();
  }, [ctxLoaded, ctx, serverCtx]); // eslint-disable-line react-hooks/exhaustive-deps
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [backupErr, setBackupErr] = useState<string | null>(null);
  const theme = useSyncExternalStore(
    themeStore.subscribe,
    themeStore.get,
    themeStore.getServer,
  );
  const router = useRouter();

  const signOutAndLeave = async () => {
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
    } catch {
      // Session cookie cleanup is best-effort.
    }
    await signOut(getFirebaseAuth());
    await awaitRouterReplace(router, "/login");
  };

  useEffect(() => {
    void (async () => {
      const [text, s] = await Promise.all([getUserContext(), getAppSettings()]);
      setServerCtx(text);
      const { readLocalDraft } = await import("@/lib/storage/draft-storage");
      const { cogiDraftKey } = await import("@/lib/storage/use-local-draft");
      const draft = readLocalDraft<string>(cogiDraftKey("settings_ctx"));
      setCtx(draft ? draft.data : text);
      setCtxLoaded(true);
      const levelIdx = LANGUAGE_LEVELS.indexOf(
        s.languageLevel ?? DEFAULT_LANGUAGE_LEVEL,
      );
      setLanguageLevelIndex(
        levelIdx >= 0
          ? levelIdx
          : LANGUAGE_LEVELS.indexOf(DEFAULT_LANGUAGE_LEVEL),
      );
    })();
  }, []);

  const save = async () => {
    await setUserContext(ctx);
    setServerCtx(ctx);
    ctxDraft.clear();
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const onLanguageLevelChange = (index: number) => {
    setLanguageLevelIndex(index);
    void setLanguageLevel(LANGUAGE_LEVELS[index]);
  };

  const downloadText = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJson = async () => {
    setBackupErr(null);
    setBackupMsg(null);
    try {
      const json = await exportAllJsonString();
      downloadText(
        `cogi-backup-${new Date().toLocaleDateString("en-CA")}.json`,
        json,
        "application/json",
      );
      setBackupMsg("JSON backup downloaded.");
    } catch (e) {
      setBackupErr(e instanceof Error ? e.message : "Export failed");
    }
  };

  const onImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBackupErr(null);
    setBackupMsg(null);
    void (async () => {
      try {
        const text = await file.text();
        const choice = await confirmChoice({
          title: "Import backup: merge into existing data (recommended) or replace it?",
          confirmLabel: "Merge",
          secondaryLabel: "Replace",
        });
        if (choice === "cancel") return;
        const merge = choice === "confirm" ? "merge" : "replace";
        if (
          merge === "replace" &&
          !(await confirm({
            title: "Delete existing exercise data and replace it from the file?",
            confirmLabel: "Replace",
            destructive: true,
          }))
        ) {
          return;
        }
        await importBackupJson(text, merge);
        setBackupMsg(`Import complete (${merge}).`);
      } catch (err) {
        setBackupErr(err instanceof Error ? err.message : "Import failed");
      }
    })();
  };

  return (
    <main className="mx-auto w-full min-w-0 max-w-3xl px-4 pt-8 pb-24 sm:px-6">
      <div className="max-w-xl">
        <PageHeader title="Settings" />

        <section className="mt-8 grid gap-3">
          <Label htmlFor="language-level">
            Language level: {LANGUAGE_LEVELS[languageLevelIndex]} (
            {LANGUAGE_LEVEL_DESCRIPTIONS[LANGUAGE_LEVELS[languageLevelIndex]]})
          </Label>
          <Slider
            id="language-level"
            min={0}
            max={LANGUAGE_LEVELS.length - 1}
            step={1}
            value={[languageLevelIndex]}
            onValueChange={(v) => {
              const n = Array.isArray(v) ? v[0] : v;
              onLanguageLevelChange(typeof n === "number" ? n : 0);
            }}
          />
          <div className="flex justify-between text-meta text-muted-foreground">
            {LANGUAGE_LEVELS.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
          {/* Sets sentence length and vocabulary in generated exercises, not
              difficulty. Default Intermediate (about IELTS 6.0-6.5). */}
          <p className="text-meta text-muted-foreground">
            Sets how hard the English is. Saves automatically.
          </p>
        </section>

        <section className="mt-10 grid gap-2">
          <Label htmlFor="ctx">Personal context</Label>
          <p className="text-meta text-muted-foreground">
            Used to tailor new exercises.
          </p>
          <Textarea
            id="ctx"
            rows={8}
            value={ctx}
            onChange={(e) => setCtx(e.target.value)}
            placeholder="Role, industry, and topics you care about."
          />
          <div className="mt-2 flex items-baseline gap-5">
            <Button type="button" onClick={() => void save()}>
              Save
            </Button>
            {saved ? (
              <span className="text-body text-muted-foreground">Saved.</span>
            ) : null}
          </div>
        </section>

        <Section className="mt-12" title="Theme">
          {/* The current choice is ink and medium; the others are faint and tappable. */}
          <div
            className="flex gap-4 text-body"
            role="radiogroup"
            aria-label="Theme"
          >
            {THEMES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={theme === t}
                onClick={() => themeStore.set(t)}
                className={
                  theme === t
                    ? "font-medium text-foreground"
                    : "text-faint hover:text-foreground"
                }
              >
                {t}
              </button>
            ))}
          </div>
        </Section>

        <Section className="mt-12" title="Hints">
          <HintsSetting />
        </Section>

        <Section className="mt-12" title="Keyboard">
          <p className="text-body text-muted-foreground">
            <span className="font-medium text-foreground">Delete dialog:</span>{" "}
            press{" "}
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-meta text-foreground">
              Escape
            </kbd>{" "}
            to close, or type{" "}
            <span className="font-mono font-semibold text-foreground">
              Delete
            </span>{" "}
            to confirm.
          </p>
        </Section>

        <Section className="mt-12" title="Data backup">
          <div className="grid gap-3 text-body">
            <button
              type="button"
              onClick={() => void exportJson()}
              className={cn(WORD, "w-fit")}
            >
              Download JSON backup
            </button>
            {/* The file input is hidden; its label is the word you tap. */}
            <label
              htmlFor="import-json"
              className={cn(WORD, "w-fit cursor-pointer")}
            >
              Import JSON backup
            </label>
            <input
              id="import-json"
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={onImportFile}
            />
            {backupMsg ? (
              <p className="text-muted-foreground">{backupMsg}</p>
            ) : null}
            {backupErr ? (
              <p className="font-medium text-destructive">{backupErr}</p>
            ) : null}
          </div>
        </Section>

        <Section className="mt-12" title="Account">
          <button
            type="button"
            onClick={() => void signOutAndLeave()}
            className={WORD}
          >
            Sign out
          </button>
        </Section>
      </div>
    </main>
  );
}

/** A secondary action as a plain word (DESIGN.md "Words as buttons"). */
const WORD =
  "text-body text-muted-foreground hover:text-foreground active:text-foreground";
