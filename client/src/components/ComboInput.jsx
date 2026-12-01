import { useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { t } from "../i18n/index.js";

// A text box with a dropdown of suggestions: pick one, or keep typing anything else.
// Typing filters the list; arrow keys + Enter choose; Escape closes it.
export default function ComboInput({ value, onChange, options, placeholder, required, className = "", inputClassName = "" }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const inputRef = useRef(null);

  const shown = useMemo(() => {
    const q = value.trim().toLowerCase();
    const all = [...new Set(options.filter(Boolean))];
    if (!q || all.some((o) => o.toLowerCase() === q)) return all;
    return all.filter((o) => o.toLowerCase().includes(q));
  }, [value, options]);

  const choose = (o) => {
    onChange(o);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, shown.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && open && active >= 0 && shown[active]) {
      e.preventDefault();
      choose(shown[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <input
        ref={inputRef}
        required={required}
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        // let a click on an option land before the list closes
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        autoComplete="off"
        className={`w-full rounded-lg border border-slate-300 py-2 pl-3 pr-9 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${inputClassName}`}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label={t("Show options")}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setOpen((o) => !o);
          inputRef.current?.focus();
        }}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
      >
        <ChevronDown size={16} className={open ? "rotate-180 transition" : "transition"} />
      </button>
      {open && shown.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-60 w-full min-w-[12rem] overflow-auto rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg dark:border-slate-700 dark:bg-slate-800"
        >
          {shown.map((o, i) => (
            <li
              key={o}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(o)}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-3 py-2 ${
                i === active ? "bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300" : "text-slate-700 dark:text-slate-200"
              } ${o === value ? "font-semibold" : ""}`}
            >
              {o}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
