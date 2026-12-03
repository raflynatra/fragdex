import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export function AgentIcon({ iconUrl, name, size }: { iconUrl: string | null; name: string; size?: "default" | "sm" | "lg" }) {
  return (
    <Avatar title={name} size={size}>
      {iconUrl && <AvatarImage src={iconUrl} alt={name} />}
      <AvatarFallback>{name.slice(0, 2)}</AvatarFallback>
    </Avatar>
  )
}
