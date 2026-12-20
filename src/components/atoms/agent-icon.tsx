import { CircleHelp } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

/** Agent or weapon icon. With no art (an unknown agent or weapon) it shows a generic glyph, never an empty box. */
export function AgentIcon({ iconUrl, name, size, className, showTitle = true }: { iconUrl: string | null; name: string; size?: "default" | "sm" | "lg"; className?: string; showTitle?: boolean }) {
  return (
    <Avatar title={showTitle ? name : undefined} size={size} className={className}>
      {iconUrl && <AvatarImage src={iconUrl} alt={name} />}
      <AvatarFallback delay={iconUrl ? 600 : undefined}>
        {iconUrl ? name.slice(0, 2) : <CircleHelp className="size-1/2 text-muted-foreground" role="img" aria-label={name} />}
      </AvatarFallback>
    </Avatar>
  )
}
