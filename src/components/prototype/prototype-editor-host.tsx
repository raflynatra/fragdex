"use client"

// Picks the variant from ?variant= (null = prototype off, render children untouched).
import type { ReactNode } from "react"
import { EditorVariantA } from "./editor-variant-a"
import { EditorVariantB } from "./editor-variant-b"
import { EditorVariantC } from "./editor-variant-c"
import type { SeedPlayer } from "./use-stub-editor"

export function PrototypeEditorHost({ variant, seed, children }: { variant: string | undefined; seed: SeedPlayer[]; children: ReactNode }) {
  if (variant === "A") return <EditorVariantA seed={seed}>{children}</EditorVariantA>
  if (variant === "B") return <EditorVariantB seed={seed}>{children}</EditorVariantB>
  if (variant === "C") return <EditorVariantC seed={seed}>{children}</EditorVariantC>
  return <>{children}</>
}
