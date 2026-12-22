import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface CustomSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  meta?: string;
}

interface CustomSelectProps {
  id?: string;
  label: string;
  value: string;
  options: CustomSelectOption[];
  placeholder?: string;
  searchable?: boolean;
  compact?: boolean;
  menuAlign?: 'left' | 'right';
  onChange: (value: string) => void;
}

export function CustomSelect({
  id,
  label,
  value,
  options,
  placeholder = 'Select an option',
  searchable,
  compact = false,
  menuAlign = 'left',
  onChange,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showSearch = searchable ?? options.length > 5;
  const selectedOption = options.find((opt) => opt.value === value) ?? options[0];

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(trimmed) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(trimmed))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setQuery('');
      if (showSearch && window.innerWidth >= 1024) {
        window.setTimeout(() => searchInputRef.current?.focus(), 40);
      }
    }
  }, [open, showSearch]);

  return (
    <div ref={wrapperRef} className={`relative ${compact ? 'min-w-0' : 'space-y-1.5'}`}>
      {!compact && (
        <div className="flex items-center justify-between text-xs">
          <label htmlFor={id} className="font-semibold text-[#f3efe6]">
            {label}
          </label>
          {selectedOption?.meta && (
            <span className="font-mono-num text-[#f0b949]/90">{selectedOption.meta}</span>
          )}
        </div>
      )}

      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2.5 rounded-xl border text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-[#f0b949] ${
          compact ? 'min-h-[42px] px-3 py-1.5' : 'min-h-[46px] px-3.5 py-2.5'
        } ${
          open
            ? 'bg-[#1b2230] border-[#f0b949] shadow-[0_0_0_1px_rgba(240,185,73,0.3)]'
            : 'bg-[#111620]/90 border-white/16 hover:border-white/35 hover:bg-[#18202d]'
        }`}
      >
        <div className="min-w-0 flex-1">
          {compact ? (
            <div className="flex items-center gap-1.5 text-[10.5px] leading-none text-[#f3efe6]/60 mb-1">
              <span>{label}</span>
              {selectedOption?.meta && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-[#f0b949]">{selectedOption.meta}</span>
                </>
              )}
            </div>
          ) : null}
          <div
            className={`${compact ? 'text-[12.5px]' : 'text-[13px]'} font-semibold text-[#f5f0e6] truncate leading-tight`}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </div>
          {!compact && selectedOption?.subtitle && (
            <div className="text-[11px] text-[#f3efe6]/58 truncate mt-0.5">
              {selectedOption.subtitle}
            </div>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-[#f0b949] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={label}
          className={`absolute z-[70] mt-1.5 rounded-xl bg-[#131924] border border-[#f0b949]/40 shadow-[0_22px_56px_rgba(0,0,0,0.82)] overflow-hidden animate-modal-rise ${
            compact
              ? `${menuAlign === 'right' ? 'left-0 sm:left-auto sm:right-0 lg:right-auto lg:left-0' : 'left-0'} min-w-[260px] w-full max-w-[calc(100vw-2rem)] sm:w-[320px]`
              : 'left-0 right-0'
          }`}
        >
          {showSearch && (
            <div className="flex items-center gap-2 px-3 py-2 border-b border-white/10 bg-[#0d1219]">
              <Search className="w-3.5 h-3.5 text-[#f3efe6]/45 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Filter ${label.toLowerCase()}...`}
                className="w-full bg-transparent text-xs text-[#f3efe6] placeholder:text-[#f3efe6]/38 focus:outline-none"
              />
            </div>
          )}

          <div className="max-h-[248px] overflow-y-auto divide-y divide-white/6 dark-scroll">
            {filteredOptions.length === 0 ? (
              <div className="px-4 py-4 text-center text-xs text-[#f3efe6]/55">
                No matching options
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const active = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`w-full min-h-[44px] flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                      active
                        ? 'bg-[#f5f0e6] text-[#1e1b17]'
                        : 'text-[#f3efe6] hover:bg-white/8 active:bg-white/12'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-semibold leading-snug line-clamp-2">
                        {opt.label}
                      </div>
                      {opt.subtitle && (
                        <div
                          className={`text-[11px] truncate mt-0.5 ${
                            active ? 'text-[#5b5346]' : 'text-[#f3efe6]/55'
                          }`}
                        >
                          {opt.subtitle}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {opt.meta && (
                        <span
                          className={`text-[11px] font-mono-num ${
                            active ? 'text-[#1e1b17]/80' : 'text-[#f0b949]'
                          }`}
                        >
                          {opt.meta}
                        </span>
                      )}
                      {active && <Check className="w-3.5 h-3.5 text-[#1e1b17] stroke-[2.6]" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
