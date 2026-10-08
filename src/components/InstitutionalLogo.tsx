import logo from "@/assets/ifpt-logo-horizontal.png.asset.json";
import { cn } from "@/lib/utils";

export function InstitutionalLogo({ className }: { className?: string }) {
  return <img src={logo.url} width={868} height={221} alt="Instituto Felicidade Para Todos" className={cn("h-auto w-64 max-w-full object-contain", className)} />;
}