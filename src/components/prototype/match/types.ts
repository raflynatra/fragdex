import type { MatchProto } from "./data"

export type MatchTab = "scoreboard" | "rounds" | "economy"
/** `tabHref`/`roundHref` keep `?m=` and `?v=` so a URL reproduces the view. */
export interface VariantProps { proto: MatchProto; tab: MatchTab; tabHref: (tab: MatchTab) => string; roundHref: (roundNo: number) => string }
export const TABS: { key: MatchTab; label: string }[] = [{ key: "scoreboard", label: "Scoreboard" }, { key: "rounds", label: "Rounds" }, { key: "economy", label: "Economy" }]
