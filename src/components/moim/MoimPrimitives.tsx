"use client";

import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PurpleButton({
  children,
  className,
  variant = "tintBrand",
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      variant={variant}
      className={cn("h-12 rounded-xl px-7 text-base font-semibold", className)}
      {...props}
    >
      {children}
    </Button>
  );
}

export function MoimShell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <main
      className={cn("min-h-screen bg-white text-brand-text-primary", className)}
    >
      {children}
    </main>
  );
}

export function EmptyAvatar({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-bg-muted text-sm font-bold text-brand-purple">
      {children}
    </span>
  );
}
