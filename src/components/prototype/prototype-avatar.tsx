import { Avatar, AvatarFallback } from "@/components/ui/avatar"

/** Tiny shared atom for the prototypes. */
export function ProtoAvatar({ name, isAdmin }: { name: string; isAdmin?: boolean }) {
  return (
    <Avatar className={isAdmin ? "ring-2 ring-primary" : undefined}>
      <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
    </Avatar>
  )
}
