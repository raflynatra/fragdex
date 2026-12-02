import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export function AgentIcon({ iconUrl, name }: { iconUrl: string | null; name: string }) {
  return (
    <Avatar title={name}>
      {iconUrl && <AvatarImage src={iconUrl} alt={name} />}
      <AvatarFallback>{name.slice(0, 2)}</AvatarFallback>
    </Avatar>
  )
}
