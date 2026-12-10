import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export function AgentIcon({ iconUrl, name, size, className, showTitle = true }: { iconUrl: string | null; name: string; size?: "default" | "sm" | "lg"; className?: string; showTitle?: boolean }) {
  return (
    <Avatar title={showTitle ? name : undefined} size={size} className={className}>
      {iconUrl && <AvatarImage src={iconUrl} alt={name} />}
      <AvatarFallback>{name.slice(0, 2)}</AvatarFallback>
    </Avatar>
  )
}
