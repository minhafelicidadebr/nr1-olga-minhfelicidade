import avatar from "@/assets/estrategia-avatar.png";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

export const ASSISTANT_WINDOW = "absolute inset-x-0 bottom-0 flex h-[min(94dvh,880px)] flex-col overflow-hidden rounded-t-2xl border border-ink-border bg-background shadow-elegant md:inset-x-auto md:bottom-5 md:right-5 md:h-[min(90dvh,880px)] md:w-[min(760px,calc(100vw-40px))] md:rounded-2xl";

export function AssistantIdentity({ subtitle, tags, onClose }: { subtitle: string; tags: string[]; onClose: () => void }) {
  return (
    <header className="relative shrink-0 overflow-hidden bg-ink px-5 pb-4 pt-5 text-ink-foreground">
      <div className="absolute inset-0 hairline-grid opacity-25" aria-hidden />
      <div className="relative flex items-start gap-3">
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-full border border-gold/50">
          <img src={avatar} alt="Avatar da Sra. EstratégIA" className="h-full w-full object-cover" />
          <span className="absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full border-2 border-ink bg-brand-green" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-lg font-semibold">Sra. EstratégIA</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{subtitle}</p>
        </div>
        <Button type="button" size="icon" variant="ghost" onClick={onClose} className="text-ink-muted hover:bg-ink-2 hover:text-ink-foreground" aria-label="Fechar conversa"><X /></Button>
      </div>
      <div className="relative mt-4 flex flex-wrap gap-1.5" aria-label="Temas identificados">
        {tags.map(tag => <span key={tag} className="rounded-full border border-ink-border bg-ink-2/70 px-2.5 py-1 text-[10px] text-ink-muted">{tag}</span>)}
      </div>
    </header>
  );
}