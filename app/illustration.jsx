import { ReceiptText, ShoppingBag, Percent, Wallet, CalendarDays, TrendingUp } from 'lucide-react';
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
      <button className="receipt" onClick={open} aria-label="Open the sample statement report">
        <span className="spread over">
          <span>Statement balance</span>
          <span className="example">Sample report</span>
        </span>
        <span className="spread total">
          <strong>
            £2,400<span>.00</span>
          </strong>
          <span className="delta">
            <TrendingUp size={17} /> £250 higher
          </span>
        </span>
        <span className="items">
          {[
            [ReceiptText, 'Previous balance', '£2,150.00'],
            [ShoppingBag, 'Spending after refunds', '+£570.60'],
            [Percent, 'Interest and fees', '+£29.40'],
            [Wallet, 'Payment received', '−£350.00'],
          ].map(([Icon, label, amount], i) => (
            <span key={i}>
              <i>
                <Icon size={17} />
              </i>
              {label}
              <b>{amount}</b>
            </span>
          ))}
        </span>
        <span className="minimum">
          <CalendarDays size={19} />
          Minimum due <b>£62 by 25 Jan</b>
        </span>
      </button>
    </div>
  );
}
