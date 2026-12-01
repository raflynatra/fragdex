// Rank colour per tier group: Iron, Bronze, Silver, Gold, Platinum, Diamond, Ascendant, Immortal, Radiant (tier ids 3-27, three per group).
const GROUP_COLOURS = ["#8a8f98", "#b0793d", "#c3ccd6", "#e8c34f", "#46b8c9", "#b07cf0", "#3fcf8e", "#e05266", "#f5e9a8"]

export function rankColour(tierId: number): string {
  return GROUP_COLOURS[Math.min(Math.max(Math.floor((tierId - 3) / 3), 0), GROUP_COLOURS.length - 1)]
}
