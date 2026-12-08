import { NextResponse } from "next/server";
import { SUPPORT_MESSAGE } from "@/lib/exercise/crisis-safety";

/** A situation that needs real support gets a support message, never an exercise. */
export function safetyConcernResponse() {
  return NextResponse.json({ ok: false, safety: "concern", error: SUPPORT_MESSAGE.title });
}
