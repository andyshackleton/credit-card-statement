import { CreditCard, WalletCards } from 'lucide-react';
import { gbp } from './plan';
import { utilisation } from './card-facts.mjs';

const percent = (value) => value.toLocaleString('en-GB', { maximumFractionDigits: 1 }) + '%';
const rateLabels = {
  Purchases: 'Purchase rate',
  'Balance transfer': 'Balance transfer rate',
  'Cash advances': 'Cash advance rate',
};

export function CardFacts({ facts, name, combined = false, previous, embedded = false }) {
  const { limit, balance, interest, rates = [], available, availableConflict, promoEnd, period } = facts;
  const usage = utilisation(balance, limit);
  const prev = previous && utilisation(previous.balance, previous.limit);
  const Icon = combined ? WalletCards : CreditCard;
  const hasLimit = Number.isFinite(limit) && limit > 0;
  const canEstimate = usage && !availableConflict && usage.remaining >= 0 && balance >= 0;
  const shown = available ?? (canEstimate ? usage.remaining : null);
  const heading = combined ? 'Combined credit' : 'Your card';
  const differing =
    usage && available != null && Math.round(available * 100) !== Math.round(usage.remaining * 100);
  return (
    <section aria-label={heading} className={'cardFacts' + (embedded ? ' isInset' : ' pane')}>
      <div className="factsTitle">
        <h2>
          <Icon size={20} aria-hidden="true" />
          {heading}
        </h2>
        {period && (
          <span>
            {name && name + ' · '}
            {period}
          </span>
        )}
      </div>
      {usage ? (
        <>
          <div className="usageHeading">
            <strong>{percent(usage.percent)}</strong>
            <span>
              of your {gbp(limit)} {combined ? 'total limit' : 'credit limit'} used
            </span>
          </div>
          <div
            className="usageTrack"
            role="meter"
            aria-label="Credit limit used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, usage.percent)}
            aria-valuetext={percent(usage.percent) + ' used'}
          >
            <span style={{ width: Math.min(100, usage.percent) + '%' }} />
          </div>
          <div className="usageAmounts">
            <span>
              <b>{gbp(usage.used)}</b> used
            </span>
            {usage.remaining < 0 ? (
              <span>
                <b>{gbp(-usage.remaining)}</b> over limit
              </span>
            ) : (
              shown != null && (
                <span>
                  <b>{gbp(shown)}</b> {available == null ? 'left' : 'available'}
                </span>
              )
            )}
          </div>
          {prev && <p className="usageHint">Last month you used {percent(prev.percent)} of your limit.</p>}
          {differing && usage.remaining >= 0 && (
            <p className="usageHint">
              The available amount shown on your statement differs from what the balance and limit suggest.
            </p>
          )}
          {availableConflict && (
            <p className="usageHint">
              Check your PDF for the available credit. We found conflicting figures.
            </p>
          )}
          {balance < 0 && <p className="usageHint">This statement shows a credit balance.</p>}
        </>
      ) : (
        <p className="usageHint">
          {combined
            ? 'We need a credit limit for every card to show combined usage.'
            : 'We need both the statement balance and credit limit to show usage.'}
        </p>
      )}
      {rates.length > new Set(rates.map((r) => r.label)).size && (
        <p className="usageHint">
          More than one rate appears for the same type of spending. Check your PDF to see which applies.
        </p>
      )}
      {!combined && (
        <dl>
          {!usage && hasLimit && (
            <div>
              <dt>Credit limit</dt>
              <dd>{gbp(limit)}</dd>
            </div>
          )}
          {!usage && available != null && (
            <div>
              <dt>Available credit</dt>
              <dd>{gbp(available)}</dd>
            </div>
          )}
          {rates.map((r, i) => (
            <div key={i}>
              <dt>
                {rateLabels[r.label] || r.label}
                {r.basis && ' (' + r.basis + ')'}
              </dt>
              <dd>{r.value}% a year</dd>
            </div>
          ))}
          {!rates.some((r) => r.label === 'Purchases') && (
            <div>
              <dt>Purchase rate</dt>
              <dd>Unavailable</dd>
            </div>
          )}
          {promoEnd && (
            <div>
              <dt>Offer ends</dt>
              <dd>{promoEnd}</dd>
            </div>
          )}
          {interest != null && (
            <div>
              <dt>Interest this month</dt>
              <dd>{gbp(interest, true)}</dd>
            </div>
          )}
        </dl>
      )}
      {usage && available == null && canEstimate && (
        <p className="usageHint">
          Amount left is estimated from{' '}
          {combined ? 'statement balances and limits.' : 'the statement balance and limit.'}
        </p>
      )}
    </section>
  );
}
