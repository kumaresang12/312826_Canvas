import React, { useState } from 'react';

interface FilterToggleProps {
  options: string[];
  defaultValue: string;
  label?: string;
  onChange?: (value: string) => void;
}

/**
 * FilterToggle — pill-style toggle for "Performance Against" (Ambition / Benchmark / Off).
 * Stateful: tracks selected option locally and calls onChange when it changes.
 */
const FilterToggle: React.FC<FilterToggleProps> = ({
  options,
  defaultValue,
  label = 'Performance Against:',
  onChange,
}) => {
  const [selected, setSelected] = useState(defaultValue);

  const handleSelect = (value: string) => {
    setSelected(value);
    console.log('[Dashboard] filter changed:', value);
    onChange?.(value);
  };

  return (
    <div className="mcp-dashboard__filter-bar" role="group" aria-label={label}>
      <span className="mcp-dashboard__filter-label">{label}</span>
      {options.map((opt) => (
        <button
          key={opt}
          type="button"
          role="radio"
          aria-checked={selected === opt}
          className={
            selected === opt
              ? 'mcp-dashboard__filter-pill mcp-dashboard__filter-pill--active'
              : 'mcp-dashboard__filter-pill'
          }
          onClick={() => handleSelect(opt)}
        >
          {opt}
        </button>
      ))}
    </div>
  );
};

export default FilterToggle;
