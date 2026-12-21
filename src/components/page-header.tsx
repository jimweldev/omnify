import type { LucideIcon } from "lucide-react"
import { cn } from "cn"

/** The title row every screen starts with: icon tile, title, subtitle, actions. */
export function PageHeader({
  icon: Icon,
  title,
  description,
  children,
  className,
}: {
  icon: LucideIcon
  title: string
  description?: React.ReactNode
  /** Actions, shown on the right. */
  children?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-4", className)}>
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex size-10 flex-none items-center justify-center rounded-xl border bg-card shadow-xs">
          <Icon className="size-5 text-muted-foreground" />
        </div>
        <div className="flex min-w-0 flex-col">
          <h1 className="text-lg leading-6 font-semibold tracking-tight">{title}</h1>
          {description && (
            <p className="truncate text-sm text-muted-foreground">{description}</p>
          )}
        </div>
      </div>
      {children}
    </div>
  )
}
