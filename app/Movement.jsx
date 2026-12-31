import { gbp } from './plan';

export function Movement({ outgoing, paid }) {
  const total = Math.round(outgoing * 100) / 100;
  if (!Number.isFinite(total) || !Number.isFinite(paid) || total < 0 || paid < 0 || !Math.max(total, paid))
    return null;
  return (
    <div className="freeBars">
      {[
        ['Spending and charges', total],
        ['Payments', paid],
      ].map(([name, value]) => (
        <div key={name}>
          <div className="spread">
            <span>{name}</span>
            <b>{gbp(value)}</b>
          </div>
          <div className="barTrack" aria-hidden="true">
            <i style={{ width: (100 * value) / Math.max(total, paid) + '%' }} />
          </div>
        </div>
      ))}
    </div>
  );
}
