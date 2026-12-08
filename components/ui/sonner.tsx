"use client"

import { CheckCircle, Info, Warning, WarningOctagon } from "@phosphor-icons/react"
import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { Spinner } from "@/components/ui/spinner"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      toastOptions={{ classNames: { toast: "glass-solid" } }}
      icons={{
        success: <CheckCircle className="size-4" weight="bold" />,
        info: <Info className="size-4" weight="bold" />,
        warning: <Warning className="size-4" weight="bold" />,
        error: <WarningOctagon className="size-4" weight="bold" />,
        loading: <Spinner />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
