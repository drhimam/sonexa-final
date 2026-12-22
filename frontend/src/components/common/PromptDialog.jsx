import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function PromptDialog({ open, onOpenChange, title, description, initial = "", uppercase, confirmLabel = "Save", onSubmit, testId = "prompt-dialog" }) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    if (open) setValue(initial);
  }, [open, initial]);
  const submit = async (e) => {
    e.preventDefault();
    if (await onSubmit(value)) onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-[#2E3548] bg-[#12151E]" data-testid={testId}>
        <DialogHeader>
          <DialogTitle className="font-display">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <Input
            autoFocus
            data-testid={`${testId}-input`}
            value={value}
            className={uppercase ? "uppercase tracking-wide" : ""}
            onChange={(e) => setValue(uppercase ? e.target.value.toUpperCase() : e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={!value.trim()} data-testid={`${testId}-submit`}>{confirmLabel}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
