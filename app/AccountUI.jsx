import { useRef, useEffect } from 'react';
import { X } from 'lucide-react';
import { gbp } from './plan';

export function Trend({ series, metric, selected, select, labels }) {
  const values = series.map((r) => r[metric]);
  const lo = Math.min(...values),
    hi = Math.max(...values),
    range = Math.max(1, hi - lo);
  const x = (i) => (100 * i) / (series.length - 1),
    y = (i) => 12 + ((hi - values[i]) * 68) / range;
  const path = values.map((_, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(i)).join(' ');
  return (
    <div className="portfolioPlot" role="group" aria-label="Select statement month">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="chartTint" x2="0" y2="1">
            <stop stopColor="#ad76d0" stopOpacity=".4" />
            <stop offset="1" stopColor="#d6b6eb" stopOpacity=".06" />
          </linearGradient>
        </defs>
        {[12, 35, 57, 80].map((n) => (
          <path
            key={n}
            d={'M0 ' + n + 'H100'}
            stroke="#e9e3ef"
            strokeDasharray="4 5"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path d={path + 'V100H0Z'} fill="url(#chartTint)" />
        <path
          d={path}
          stroke="var(--accent)"
          style={{ strokeWidth: 3 }}
          fill="none"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {values.map((value, i) => (
        <button
          key={i}
          aria-pressed={selected === i}
          aria-label={labels[i] + ' ' + gbp(value)}
          onClick={() => select(i)}
          style={{
            left: x(i) + '%',
            width: 'min(76px, ' + 100 / (values.length - 1) + '%)',
            '--point': y(i) + '%',
          }}
        >
          <i />
          <span>{labels[i].slice(0, 3)}</span>
        </button>
      ))}
    </div>
  );
}

export function Popup({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className="accountDialog"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      aria-labelledby="dialogTitle"
    >
      <div>
        <div className="spread">
          <h2 id="dialogTitle">{title}</h2>
          <button aria-label="Close" className="closeAccount" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Brand({ exit }) {
  return (
    <button className="logo" onClick={exit} aria-label="Back to Statement Check">
      <img alt="Statement Check" src="/statement-check-02a.svg" width="600" height="100" />
    </button>
  );
}
