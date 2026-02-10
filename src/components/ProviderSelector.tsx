import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Provider } from "@/types";

interface ProviderSelectorProps {
  value: Provider;
  onChange: (provider: Provider) => void;
  disabled?: boolean;
  compact?: boolean;
}

const PROVIDERS: { value: Provider; label: string; icon: string }[] = [
  { value: "claude_code", label: "Claude Code", icon: "/logos/claude-icon.svg" },
  { value: "amp", label: "Amp", icon: "/logos/amp-icon.svg" },
  { value: "codex", label: "Codex CLI", icon: "/logos/codex-icon.svg" },
];

export function ProviderSelector({ value, onChange, disabled, compact }: ProviderSelectorProps) {
  const selectedProvider = PROVIDERS.find((p) => p.value === value) || PROVIDERS[0];

  if (compact) {
    return (
      <Select value={value} onValueChange={(v) => onChange(v as Provider)} disabled={disabled}>
        <SelectTrigger className="h-6 border-0 bg-transparent text-xs gap-1.5 px-1.5 hover:bg-muted/50 rounded font-mono shadow-none focus:ring-0 w-auto">
          <SelectValue>
            <div className="flex items-center gap-1.5">
              <img
                src={selectedProvider.icon}
                alt={selectedProvider.label}
                className="w-3.5 h-3.5 rounded shrink-0"
              />
              <span className="text-muted-foreground">{selectedProvider.label}</span>
            </div>
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {PROVIDERS.map((provider) => (
            <SelectItem key={provider.value} value={provider.value}>
              <div className="flex items-center gap-2">
                <img
                  src={provider.icon}
                  alt={provider.label}
                  className="w-4 h-4 rounded shrink-0"
                />
                <span>{provider.label}</span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  return (
    <Select value={value} onValueChange={(v) => onChange(v as Provider)} disabled={disabled}>
      <SelectTrigger className="h-8 w-full text-xs bg-transparent border-border/50 hover:border-border font-mono">
        <SelectValue>
          <div className="flex items-center gap-2">
            <img
              src={selectedProvider.icon}
              alt={selectedProvider.label}
              className="w-4 h-4 rounded shrink-0"
            />
            <span>{selectedProvider.label}</span>
          </div>
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {PROVIDERS.map((provider) => (
          <SelectItem key={provider.value} value={provider.value}>
            <div className="flex items-center gap-2">
              <img
                src={provider.icon}
                alt={provider.label}
                className="w-4 h-4 rounded shrink-0"
              />
              <span>{provider.label}</span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
