import type { RalphSafetyConfig } from "@/types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useState } from "react";

interface RalphSafetySettingsProps {
  config: RalphSafetyConfig;
  onConfigChange: (config: RalphSafetyConfig) => void;
  isOpen: boolean;
  onClose: () => void;
}

function SettingRow({
  label,
  enabled,
  children,
}: {
  label: string;
  enabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={enabled ? "" : "opacity-40"}>
      <div className="text-[12px] text-muted-foreground mb-2">{label}</div>
      {children}
    </div>
  );
}

function NumberInput({
  value,
  onChange,
  disabled,
  suffix,
}: {
  value: number;
  onChange: (v: number) => void;
  disabled: boolean;
  suffix?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <Input
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        disabled={disabled}
        className="font-mono bg-muted/30 w-20 h-7 text-xs"
      />
      {suffix && (
        <span className="text-[11px] text-muted-foreground">{suffix}</span>
      )}
    </div>
  );
}

export function RalphSafetySettings({
  config,
  onConfigChange,
  isOpen,
  onClose,
}: RalphSafetySettingsProps) {
  const [draft, setDraft] = useState<RalphSafetyConfig>(config);

  const handleSave = () => {
    onConfigChange(draft);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bg-card border-border/50 max-w-md">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm">
            Safety Configuration
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-2">
          {/* Circuit Breaker */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Circuit Breaker</span>
              <Switch
                checked={draft.circuitBreaker.enabled}
                onCheckedChange={(enabled) =>
                  setDraft({
                    ...draft,
                    circuitBreaker: { ...draft.circuitBreaker, enabled },
                  })
                }
              />
            </div>
            <SettingRow
              label="Max no-progress iterations"
              enabled={draft.circuitBreaker.enabled}
            >
              <NumberInput
                value={draft.circuitBreaker.maxNoProgressCount}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    circuitBreaker: {
                      ...draft.circuitBreaker,
                      maxNoProgressCount: v,
                    },
                  })
                }
                disabled={!draft.circuitBreaker.enabled}
              />
            </SettingRow>
            <SettingRow
              label="Max same-error count"
              enabled={draft.circuitBreaker.enabled}
            >
              <NumberInput
                value={draft.circuitBreaker.maxSameErrorCount}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    circuitBreaker: {
                      ...draft.circuitBreaker,
                      maxSameErrorCount: v,
                    },
                  })
                }
                disabled={!draft.circuitBreaker.enabled}
              />
            </SettingRow>
            <SettingRow
              label="Recovery wait time"
              enabled={draft.circuitBreaker.enabled}
            >
              <NumberInput
                value={draft.circuitBreaker.halfOpenRetryAfterMs / 1000}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    circuitBreaker: {
                      ...draft.circuitBreaker,
                      halfOpenRetryAfterMs: v * 1000,
                    },
                  })
                }
                disabled={!draft.circuitBreaker.enabled}
                suffix="seconds"
              />
            </SettingRow>
          </div>

          {/* Rate Limit */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Rate Limit</span>
              <Switch
                checked={draft.rateLimit.enabled}
                onCheckedChange={(enabled) =>
                  setDraft({
                    ...draft,
                    rateLimit: { ...draft.rateLimit, enabled },
                  })
                }
              />
            </div>
            <SettingRow
              label="Max calls per hour"
              enabled={draft.rateLimit.enabled}
            >
              <NumberInput
                value={draft.rateLimit.maxCallsPerHour}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    rateLimit: { ...draft.rateLimit, maxCallsPerHour: v },
                  })
                }
                disabled={!draft.rateLimit.enabled}
              />
            </SettingRow>
          </div>

          {/* Timeout */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Iteration Timeout</span>
              <Switch
                checked={draft.timeout.enabled}
                onCheckedChange={(enabled) =>
                  setDraft({
                    ...draft,
                    timeout: { ...draft.timeout, enabled },
                  })
                }
              />
            </div>
            <SettingRow
              label="Max iteration duration"
              enabled={draft.timeout.enabled}
            >
              <NumberInput
                value={draft.timeout.maxIterationMs / 60000}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    timeout: { ...draft.timeout, maxIterationMs: v * 60000 },
                  })
                }
                disabled={!draft.timeout.enabled}
                suffix="minutes"
              />
            </SettingRow>
          </div>

          {/* AFK Mode */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">AFK Mode</span>
              <Switch
                checked={draft.afkMode.enabled}
                onCheckedChange={(enabled) =>
                  setDraft({
                    ...draft,
                    afkMode: { ...draft.afkMode, enabled },
                  })
                }
              />
            </div>
            <SettingRow
              label="Max iterations"
              enabled={draft.afkMode.enabled}
            >
              <NumberInput
                value={draft.afkMode.maxIterations}
                onChange={(v) =>
                  setDraft({
                    ...draft,
                    afkMode: { ...draft.afkMode, maxIterations: v },
                  })
                }
                disabled={!draft.afkMode.enabled}
              />
            </SettingRow>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave}>
            Save
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
