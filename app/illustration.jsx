import { ArrowRight, TrendingDown } from 'lucide-react';
import { history } from './journey.mjs';
import { gbp } from './plan';
const last = history[history.length - 1];
const trend = history.map((row, i) => [6 + 60 * i, 10 + (history[0].closing - row.closing) / 13]);
const path = 'M' + trend.join(' L');
function Card() {
  return (
    <div className="plastic" aria-hidden="true">
      <svg viewBox="0 0 360 220" fill="none" width="100%">
        <defs>
          <linearGradient id="metal" x2=".8" y2="1">
            <stop stopColor="#fffcde" />
            <stop offset=".36" stopColor="#e0b56a" />
            <stop offset=".7" stopColor="#f9e3a6" />
            <stop offset="1" stopColor="#b08a51" />
          </linearGradient>
          <linearGradient id="waves">
            <stop stopColor="#f3d6ff" stopOpacity=".05" />
            <stop offset=".52" stopColor="#f8dbff" stopOpacity=".6" />
            <stop offset="1" stopColor="#e0bafe" stopOpacity=".26" />
          </linearGradient>
          <filter id="grain">
            <feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="3" stitchTiles="stitch" />
          </filter>
        </defs>
        <rect width="360" height="220" filter="url(#grain)" opacity=".19" />
        <g stroke="url(#waves)" strokeWidth=".8">
          {Array.from({ length: 60 }, (_, n) => (
            <path
              key={n}
              d={`M-20 ${80 + n * 2.8} C110 ${200 - n * 1.8} 138 ${-120 + n * 6.2} 265 ${2 + n * 2} S375 ${38 - n * 1.7} 398 ${-92 + n * 1.9}`}
            />
          ))}
        </g>
        <g transform="translate(27 28)" stroke="#9f804e" strokeWidth=".9">
          <rect width="44" height="34" rx="6" fill="url(#metal)" />
          <path d="M0 11h13l4-4V0m10 0v7l4 4h13M0 23h13l4 4v7m10 0v-7l4-4h13M13 11v12m18-12v12M17 7h10M17 27h10" />
        </g>
        <g stroke="white" strokeWidth="2.6" strokeLinecap="round">
          {[0, 1, 2, 3].map((i) => (
            <path key={i} d={`M${301 + i * 5} ${34 - i * 3}q${4 + i * 2} ${5 + i * 3} 0 ${10 + 6 * i}`} />
          ))}
        </g>
      </svg>
    </div>
  );
}
export function Illustration({ open }) {
  return (
    <div className="scene">
      <Card />
      <button
        className="receipt trendReceipt"
        onClick={open}
        aria-label="Explore six sample statements in My Progress"
      >
        <span className="spread over">
          <span>December balance</span>
          <span className="example">Sample</span>
        </span>
        <span className="spread total">
          <strong>
            {gbp(last.closing)}
            <span>.00</span>
          </strong>
          <span className="delta">
            <TrendingDown size={17} />
            {gbp(history[0].opening - last.closing)} lower since July
          </span>
        </span>
        <svg className="spark" viewBox="0 0 312 114" aria-hidden="true">
          <defs>
            <linearGradient id="fade" x2="0" y2="1">
              <stop stopColor="#a671ca" stopOpacity=".34" />
              <stop offset="1" stopColor="#a671ca" stopOpacity=".02" />
            </linearGradient>
          </defs>
          {[14, 57, 100].map((y) => (
            <path key={y} d={'M6 ' + y + 'h300'} stroke="#ebe3f0" strokeDasharray="3 4" />
          ))}
          <path d={path + ' V114 H6Z'} fill="url(#fade)" />
          <path
            d={path}
            fill="none"
            stroke="currentColor"
            style={{ strokeWidth: 3 }}
            strokeLinejoin="round"
          />
          {trend.map(([x, y], i) => (
            <circle
              key={x}
              cx={x}
              cy={y}
              r={i === 5 ? 5 : 3.8}
              stroke="currentColor"
              fill={i === 5 ? 'currentColor' : 'white'}
            />
          ))}
        </svg>
        <span className="spread sparkAxis">
          {history.map((row) => (
            <span key={row.name}>{row.name.slice(0, 3)}</span>
          ))}
        </span>
        <span className="spread sparkLink">
          Why did my balance go up in December?
          <ArrowRight size={17} />
        </span>
      </button>
    </div>
  );
}
