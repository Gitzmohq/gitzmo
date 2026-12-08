import { Check, ChevronDown } from "lucide-react";
import {
  type ButtonHTMLAttributes,
  createContext,
  type HTMLAttributes,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "#/lib/utils";

type SelectContextValue = {
  value?: string;
  open: boolean;
  disabled?: boolean;
  contentId: string;
  labels: Map<string, string>;
  setLabel: (value: string, label: string) => void;
  setOpen: (open: boolean) => void;
  onValueChange?: (value: string) => void;
};

const SelectContext = createContext<SelectContextValue | null>(null);

function useSelectContext(component: string) {
  const ctx = useContext(SelectContext);
  if (!ctx) throw new Error(`${component} must be used within <Select>`);
  return ctx;
}

export function Select(props: {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const [uncontrolled, setUncontrolled] = useState(props.defaultValue);
  const value = props.value ?? uncontrolled;
  const [open, setOpen] = useState(false);
  const [labels, setLabels] = useState(() => new Map<string, string>());
  const contentId = useId();
  const onValueChangeRef = useRef(props.onValueChange);
  onValueChangeRef.current = props.onValueChange;
  const isControlled = props.value !== undefined;

  const setLabel = useCallback((itemValue: string, label: string) => {
    setLabels((prev) => {
      if (prev.get(itemValue) === label) return prev;
      const next = new Map(prev);
      next.set(itemValue, label);
      return next;
    });
  }, []);

  const handleValueChange = useCallback(
    (next: string) => {
      if (!isControlled) setUncontrolled(next);
      onValueChangeRef.current?.(next);
    },
    [isControlled],
  );

  const ctx = useMemo<SelectContextValue>(
    () => ({
      value,
      open,
      disabled: props.disabled,
      contentId,
      labels,
      setLabel,
      setOpen,
      onValueChange: handleValueChange,
    }),
    [value, open, props.disabled, contentId, labels, setLabel, handleValueChange],
  );

  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <SelectContext.Provider value={ctx}>
      <div className="gz-select" ref={rootRef}>
        {props.children}
      </div>
    </SelectContext.Provider>
  );
}

export function SelectTrigger({
  className,
  children,
  id,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const ctx = useSelectContext("SelectTrigger");

  return (
    <button
      {...props}
      id={id}
      type="button"
      role="combobox"
      className={cn("gz-select-trigger", className)}
      aria-expanded={ctx.open}
      aria-controls={ctx.contentId}
      aria-haspopup="listbox"
      disabled={ctx.disabled || props.disabled}
      onClick={(event) => {
        props.onClick?.(event);
        if (event.defaultPrevented || ctx.disabled) return;
        ctx.setOpen(!ctx.open);
      }}
    >
      {children}
      <ChevronDown size={16} aria-hidden="true" className="gz-select-chevron" />
    </button>
  );
}

export function SelectValue(props: { placeholder?: string; className?: string }) {
  const ctx = useSelectContext("SelectValue");
  const label = ctx.value ? ctx.labels.get(ctx.value) : undefined;
  const showPlaceholder = !label;
  return (
    <span
      className={cn("gz-select-value", showPlaceholder && "is-placeholder", props.className)}
      data-placeholder={showPlaceholder ? "" : undefined}
    >
      {label ?? props.placeholder ?? ""}
    </span>
  );
}

export function SelectContent({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  const ctx = useSelectContext("SelectContent");
  if (!ctx.open) {
    return (
      <div hidden aria-hidden="true">
        {children}
      </div>
    );
  }
  return (
    <div
      {...props}
      id={ctx.contentId}
      role="listbox"
      className={cn("gz-select-content is-popper", className)}
    >
      <div className="gz-select-viewport">{children}</div>
    </div>
  );
}

export function SelectItem({
  value,
  children,
  className,
  disabled,
  ...props
}: {
  value: string;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
} & HTMLAttributes<HTMLDivElement>) {
  const ctx = useSelectContext("SelectItem");
  const selected = ctx.value === value;
  const label = typeof children === "string" ? children : String(children);

  useLayoutEffect(() => {
    ctx.setLabel(value, label);
  }, [ctx.setLabel, value, label]);

  return (
    <div
      {...props}
      role="option"
      aria-selected={selected}
      data-highlighted={selected ? "" : undefined}
      data-disabled={disabled ? "" : undefined}
      className={cn("gz-select-item", selected && "is-selected", className)}
      onClick={(event) => {
        props.onClick?.(event);
        if (event.defaultPrevented || disabled) return;
        ctx.onValueChange?.(value);
        ctx.setOpen(false);
      }}
      onKeyDown={(event) => {
        props.onKeyDown?.(event);
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (disabled) return;
          ctx.onValueChange?.(value);
          ctx.setOpen(false);
        }
      }}
      tabIndex={disabled ? -1 : 0}
    >
      <span className="gz-select-item-indicator">
        {selected ? <Check size={14} aria-hidden="true" /> : null}
      </span>
      <span>{children}</span>
    </div>
  );
}

export function SelectGroup({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLFieldSetElement>) {
  return (
    <fieldset {...props} className={cn("gz-select-group", className)}>
      {children}
    </fieldset>
  );
}

export function SelectLabel({ children, className, ...props }: HTMLAttributes<HTMLLegendElement>) {
  return (
    <legend {...props} className={cn("gz-select-label", className)}>
      {children}
    </legend>
  );
}

export function SelectSeparator({ className, ...props }: HTMLAttributes<HTMLHRElement>) {
  return <hr {...props} className={cn("gz-select-separator", className)} />;
}
