// Price rows in the TriponX breakdown style (logic from pms-ota's PriceBreakdown / CheckoutPriceSummary).
// Pass `addons` to itemise extras; otherwise a single "Extras" row is shown.
// Every part of the server total has its own row (breakfast, extra beds, Trip Secure, rewards),
// so the rows always add up to the total.
import { formatCurrency } from '../../lib/utils/pricing.js';
import { nightlyRatesLabel } from '../../lib/utils/nightlyRates.js';
import '../../styles/checkout.css';

export function PriceBreakdown({ price, addons, extraBeds, totalLabel = 'You pay', totalNote }) {
  const propertyDiscount = price.propertyDiscount ?? 0;
  const addonsTotal = price.addonsTotal ?? 0;
  const couponDiscount = price.couponDiscount ?? 0;
  const breakfastTotal = price.breakfastTotal ?? 0;
  const lunchTotal = price.lunchTotal ?? 0;
  const dinnerTotal = price.dinnerTotal ?? 0;
  const extraBedTotal = price.extraBedTotal ?? 0;
  const tripSecureTotal = price.tripSecureTotal ?? 0;
  const rewardsDiscount = price.rewardsDiscount ?? 0;
  // Legacy bookings stored a guest service fee inside the total; new prices have none.
  const serviceFee = price.serviceFee ?? 0;
  const nightsText = `${price.nights} ${price.nights === 1 ? 'night' : 'nights'}`;
  const bedWho = [
    extraBeds?.adults ? `${extraBeds.adults} adult` : '',
    extraBeds?.children ? `${extraBeds.children} child` : '',
  ].filter(Boolean).join(' + ');

  return (
    <div className="breakdown co-breakdown">
      <div>
        <span>{nightlyRatesLabel(price, nightsText)}</span>
        <strong>{formatCurrency(price.roomTotal)}</strong>
      </div>
      {propertyDiscount > 0 && <div><span>{price.propertyDiscountLabel || 'Property discount'}</span><strong className="good">−{formatCurrency(propertyDiscount)}</strong></div>}
      {breakfastTotal > 0 && <div><span>Daily breakfast</span><strong>{formatCurrency(breakfastTotal)}</strong></div>}
      {lunchTotal > 0 && <div><span>Daily lunch</span><strong>{formatCurrency(lunchTotal)}</strong></div>}
      {dinnerTotal > 0 && <div><span>Daily dinner</span><strong>{formatCurrency(dinnerTotal)}</strong></div>}
      {extraBedTotal > 0 && <div><span>Extra bed{bedWho ? ` (${bedWho})` : ''}</span><strong>{formatCurrency(extraBedTotal)}</strong></div>}
      {addons
        ? addons.map((a) => <div key={a.id}><span>{a.name}</span><strong>{formatCurrency(a.price)}</strong></div>)
        : addonsTotal > 0 && <div><span>Extras</span><strong>{formatCurrency(addonsTotal)}</strong></div>}
      {serviceFee > 0
        ? <div><span>Taxes &amp; fees</span><strong>{formatCurrency(price.taxes + serviceFee)}</strong></div>
        : <div><span>Taxes (GST)</span><strong>{formatCurrency(price.taxes)}</strong></div>}
      {tripSecureTotal > 0 && <div><span>Trip Secure</span><strong>{formatCurrency(tripSecureTotal)}</strong></div>}
      {couponDiscount > 0 && <div><span>Offer {price.couponCode}</span><strong className="good">−{formatCurrency(couponDiscount)}</strong></div>}
      {rewardsDiscount > 0 && <div><span>TriponX Rewards</span><strong className="good">−{formatCurrency(rewardsDiscount)}</strong></div>}
      <div className="breakdown-total"><span>{totalLabel}</span><span className="price-lg">{formatCurrency(price.total)}</span></div>
      {totalNote && <p className="pay-note">{totalNote}</p>}
    </div>
  );
}
