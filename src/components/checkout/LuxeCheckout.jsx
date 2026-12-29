// Checkout, "Luxe" design: the "Stay Pass".
//   left  -> four numbered sections, each with a live status (Complete / N to fix / Optional):
//            I Who's staying · II Little luxuries · III Before you arrive · IV How you'll pay
//   right -> the Stay Pass: a ticket with the hotel, big dates, a perforated tear line, the price and the CTA
//   phone -> the pass moves under the form; a pinned bar keeps the total and the CTA in reach.
// Fields check themselves when left, re-check while being fixed, and show a tick when right; a failed
// submit lists every problem with a link to the field. Same state and booking flow as the Classic page.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle, ArrowLeft, ArrowRight, Baby, BedDouble, Car, Check, ChevronDown, Clock, Coffee, CreditCard, Hotel,
  LockKeyhole, Plus, Shirt, Sparkles, Tag, Users, X,
} from 'lucide-react';
import { addonTotal, addons, getAddon, EARLY_CHECK_IN_ID, LATE_CHECK_OUT_ID } from '../../lib/data/addons.js';
import { cancellationDeadline, formatDate, formatPolicyTime, shortPolicyTime } from '../../lib/utils/date.js';
import { hotelDetailsUrl } from '../../lib/utils/hotelUrls.js';
import { formatCurrency } from '../../lib/utils/pricing.js';
import { EMAIL_MAX, MOBILE_INPUT_PROPS, sanitizeMobileInput, upperAlnum } from '../../lib/utils/validation.js';
import { SPECIAL_REQUESTS_MAX, fieldError, fieldLabel, suggestEmail } from '../../lib/utils/checkoutValidation.js';
import { ARRIVAL_TIMES } from './ExtrasCard.jsx';
import { MEAL_LABELS } from '../../lib/utils/ratePlans.js';
import { PriceBreakdown } from '../booking/PriceBreakdown.jsx';
import '../../styles/checkout-luxe.css';

const TITLES = ['Mr', 'Ms', 'Mrs', 'Dr', 'Mx'];
const ICONS = { coffee: Coffee, car: Car, sparkles: Sparkles, shirt: Shirt, bed: BedDouble, baby: Baby, clock: Clock };
const fieldId = (key) => `lc-${key.replace(/[^a-zA-Z0-9]/g, '-')}`;

function Field({ k, label, hint, error, ok, children, optional, required }) {
  return (
    <div className={`lc-field ${error ? 'is-bad' : ''} ${ok ? 'is-ok' : ''}`}>
      <label htmlFor={fieldId(k)}>{label}{required ? <span className="req-mark" aria-hidden="true">*</span> : null}{optional ? <em> optional</em> : null}</label>
      <div className="lc-control">
        {children}
        {ok ? <Check className="lc-tick" size={16} aria-hidden="true" /> : null}
        {error ? <AlertCircle className="lc-warn" size={16} aria-hidden="true" /> : null}
      </div>
      {error ? <p className="lc-msg" id={`${fieldId(k)}-msg`} role="alert">{error}</p> : hint ? <p className="lc-hint" id={`${fieldId(k)}-msg`}>{hint}</p> : null}
    </div>
  );
}

function Section({ no, title, sub, status, children, id }) {
  return (
    <section className="lc-sec" id={id} aria-labelledby={`${id}-h`}>
      <header className="lc-sec-head">
        <span className="lc-no">{no}</span>
        <div>
          <h2 id={`${id}-h`}>{title}</h2>
          {sub ? <p>{sub}</p> : null}
        </div>
        {status ? <span className={`lc-status is-${status.tone}`}>{status.tone === 'ok' ? <Check size={12} aria-hidden="true" /> : null}{status.text}</span> : null}
      </header>
      <div className="lc-sec-body">{children}</div>
    </section>
  );
}

function Switch({ on }) {
  return <span className={`lc-switch ${on ? 'is-on' : ''}`} aria-hidden="true"><i /></span>;
}

export function LuxeCheckout({
  hotel, room, search, form, errors, setErrors, setField, addGuest, removeGuest, updateAdditionalGuest, wantsGst, setWantsGst,
  addonIds, toggleAddon, earlyCheckIn, setEarlyCheckIn, lateCheckOut, setLateCheckOut, paymentMode, setPaymentMode,
  couponInput, setCouponInput, couponError, setCouponError, applyCoupon, removeCoupon, price, bookingAddons, foundCoupon,
  nights, guests, saving, stayLoading, submitError, submitted, onSubmit, designSwitch,
}) {
  const [touched, setTouched] = useState({});
  const [showPass, setShowPass] = useState(false);
  const vform = useMemo(() => ({ ...form, wantsGst }), [form, wantsGst]);
  const isNow = paymentMode === 'now';
  const self = form.guestType === 'self';
  const canAddGuest = form.additionalGuests.length < Math.max(0, room.maxGuests - 1);

  // Live check: a field shows its problem once left (or after a submit), and re-checks while being fixed.
  const live = (k) => (touched[k] || submitted ? fieldError(k, vform) : undefined) ?? errors[k];
  const shown = (k) => (touched[k] || submitted || errors[k] ? live(k) : undefined);
  const ok = (k, value) => Boolean((touched[k] || submitted) && String(value ?? '').trim() && !fieldError(k, vform));
  const blur = (k) => () => {
    setTouched((t) => ({ ...t, [k]: true }));
    const message = fieldError(k, vform);
    setErrors((e) => ({ ...e, [k]: message }));
  };
  const change = (k, value) => {
    setField(k, value);
    if (touched[k] || submitted) setErrors((e) => ({ ...e, [k]: fieldError(k, { ...vform, [k]: value }) }));
  };
  const a11y = (k) => ({ id: fieldId(k), 'aria-invalid': Boolean(shown(k)), 'aria-describedby': `${fieldId(k)}-msg`, onBlur: blur(k) });

  const guestKeys = ['firstName', 'lastName', 'phone', 'email',
    ...form.additionalGuests.flatMap((g) => [`guest:${g.id}:firstName`, `guest:${g.id}:lastName`]),
    ...(wantsGst ? ['gstNumber', 'gstBusinessName'] : [])];
  const guestBad = guestKeys.filter((k) => fieldError(k, vform));
  const guestStatus = guestBad.length === 0
    ? { tone: 'ok', text: 'Complete' }
    : submitted ? { tone: 'bad', text: `${guestBad.length} to fix` } : { tone: 'todo', text: `${guestBad.length} to fill` };
  const problems = submitted ? Object.entries(errors).filter(([k, v]) => v && k !== 'additionalGuests') : [];
  const emailHint = suggestEmail(form.email);
  const deadline = room.refundable ? cancellationDeadline(search.checkIn, hotel.policies.cancellation) : '';
  const listed = addons.filter((a) => a.inAddonList !== false);
  const early = getAddon(EARLY_CHECK_IN_ID);
  const late = getAddon(LATE_CHECK_OUT_ID);
  const extrasCount = addonIds.length + (earlyCheckIn ? 1 : 0) + (lateCheckOut ? 1 : 0);
  const arrivalOptions = ARRIVAL_TIMES.includes(form.arrivalTime) ? ARRIVAL_TIMES : [form.arrivalTime, ...ARRIVAL_TIMES].filter(Boolean);
  const cta = saving ? 'Confirming…' : isNow ? `Continue to payment · ${formatCurrency(price.total)}` : 'Confirm · pay at the hotel';
  const goTo = (k) => {
    const el = document.getElementById(fieldId(k));
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el.focus({ preventScroll: true });
  };

  return (
    <form className="lc" onSubmit={onSubmit} noValidate>
      <div className="lc-top">
        <Link to={hotelDetailsUrl(hotel, search)} className="lc-back"><ArrowLeft size={16} aria-hidden="true" />Back to {hotel.name}</Link>
        {designSwitch}
      </div>
      <header className="lc-head">
        <p className="lc-eyebrow">Step 2 of 3 · Your details</p>
        <h1>Your stay, <em>almost yours</em></h1>
        <ol className="lc-track" aria-label="Booking steps">
          <li className="is-done"><Check size={12} aria-hidden="true" />Room</li>
          <li className="is-on" aria-current="step">Details</li>
          <li>{isNow ? 'Payment' : 'Confirm'}</li>
        </ol>
      </header>

      <div className="lc-layout">
        <div className="lc-main">
          {problems.length ? (
            <div className="lc-problems" role="alert" tabIndex={-1} id="lc-problems">
              <p><AlertCircle size={18} aria-hidden="true" /><strong>{problems.length === 1 ? 'One thing needs a look' : `${problems.length} things need a look`}</strong></p>
              <ul>
                {problems.map(([k, v]) => (
                  <li key={k}><button type="button" onClick={() => goTo(k)}><b>{fieldLabel(k, form)}:</b> {v}</button></li>
                ))}
              </ul>
            </div>
          ) : null}

          <Section no="I" id="lc-guest" title="Who’s staying" status={guestStatus}
            sub={self ? 'As on your photo ID: the hotel checks it at the desk.' : 'Enter the guest’s details exactly as on their ID.'}>
            <div className="lc-seg" role="radiogroup" aria-label="Who is staying">
              {[['self', 'I’m the guest'], ['someone', 'Booking for someone else']].map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={form.guestType === v} className={form.guestType === v ? 'is-on' : ''}
                  onClick={() => setField('guestType', v)}>{l}</button>
              ))}
            </div>

            <div className="lc-grid lc-grid-name">
              <Field k="title" label="Title">
                <select id={fieldId('title')} value={form.title} onChange={(e) => setField('title', e.target.value)}>
                  {TITLES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <ChevronDown className="lc-caret" size={16} aria-hidden="true" />
              </Field>
              <Field k="firstName" label="First name" required error={shown('firstName')} ok={ok('firstName', form.firstName)}>
                <input {...a11y('firstName')} value={form.firstName} maxLength={60} autoComplete="given-name" placeholder="As on ID"
                  onChange={(e) => change('firstName', e.target.value.replace(/\s{2,}/g, ' '))} />
              </Field>
              <Field k="lastName" label="Last name" required error={shown('lastName')} ok={ok('lastName', form.lastName)}>
                <input {...a11y('lastName')} value={form.lastName} maxLength={60} autoComplete="family-name" placeholder="As on ID"
                  onChange={(e) => change('lastName', e.target.value.replace(/\s{2,}/g, ' '))} />
              </Field>
            </div>
            <div className="lc-grid lc-grid-2">
              <Field k="phone" label={self ? 'Mobile number' : 'Guest mobile'} required error={shown('phone')} ok={ok('phone', form.phone)}
                hint="10 digits. Booking updates come on WhatsApp.">
                <span className="lc-prefix" aria-hidden="true">+91</span>
                <input {...a11y('phone')} {...MOBILE_INPUT_PROPS} className="has-prefix" value={form.phone} placeholder="98765 43210"
                  onChange={(e) => change('phone', sanitizeMobileInput(e.target.value))} />
              </Field>
              <Field k="email" label={self ? 'Email' : 'Guest email'} required error={shown('email')} ok={ok('email', form.email) && !emailHint}
                hint={emailHint ? null : 'Your confirmation and invoice are sent here.'}>
                <input {...a11y('email')} type="email" inputMode="email" value={form.email} maxLength={EMAIL_MAX} autoComplete="email"
                  placeholder="name@example.com" onChange={(e) => change('email', e.target.value.trim())} />
              </Field>
            </div>
            {emailHint && !shown('email') ? (
              <p className="lc-suggest">Did you mean <button type="button" onClick={() => change('email', emailHint)}>{emailHint}</button>?</p>
            ) : null}

            {form.additionalGuests.map((g, i) => (
              <div key={g.id} className="lc-extra-guest">
                <div className="lc-extra-head">
                  <span><Users size={14} aria-hidden="true" />Guest {i + 2}</span>
                  <button type="button" onClick={() => removeGuest(g.id)} aria-label={`Remove guest ${i + 2}`}><X size={14} aria-hidden="true" />Remove</button>
                </div>
                <div className="lc-grid lc-grid-name">
                  <Field k={`guest:${g.id}:title`} label="Title">
                    <select id={fieldId(`guest:${g.id}:title`)} value={g.title} onChange={(e) => updateAdditionalGuest(g.id, { title: e.target.value })}>
                      {TITLES.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <ChevronDown className="lc-caret" size={16} aria-hidden="true" />
                  </Field>
                  {['firstName', 'lastName'].map((part) => {
                    const k = `guest:${g.id}:${part}`;
                    return (
                      <Field key={k} k={k} label={part === 'firstName' ? 'First name' : 'Last name'} required error={shown(k)} ok={ok(k, g[part])}>
                        <input {...a11y(k)} value={g[part]} maxLength={60} placeholder="As on ID"
                          onChange={(e) => {
                            const value = e.target.value.replace(/\s{2,}/g, ' ');
                            updateAdditionalGuest(g.id, { [part]: value });
                            if (touched[k] || submitted) {
                              const next = { ...vform, additionalGuests: form.additionalGuests.map((x) => (x.id === g.id ? { ...x, [part]: value } : x)) };
                              setErrors((er) => ({ ...er, [k]: fieldError(k, next) }));
                            }
                          }} />
                      </Field>
                    );
                  })}
                </div>
              </div>
            ))}
            <div className="lc-row">
              <button type="button" className="lc-ghost" onClick={addGuest} disabled={!canAddGuest}><Plus size={15} aria-hidden="true" />Add a guest name</button>
              <span className="lc-small">{canAddGuest ? `This room sleeps up to ${room.maxGuests}.` : `This room sleeps up to ${room.maxGuests}: every guest is named.`}</span>
            </div>

            <button type="button" className={`lc-toggle ${wantsGst ? 'is-on' : ''}`} aria-pressed={wantsGst}
              onClick={() => {
                const next = !wantsGst;
                setWantsGst(next);
                if (!next) { setField('gstNumber', ''); setField('gstBusinessName', ''); setErrors((e) => ({ ...e, gstNumber: undefined, gstBusinessName: undefined })); }
              }}>
              <span><strong>GST invoice for business</strong><small>Claim input credit: add your company GSTIN.</small></span>
              <Switch on={wantsGst} />
            </button>
            {wantsGst ? (
              <div className="lc-grid lc-grid-2">
                <Field k="gstNumber" label="GSTIN" required error={shown('gstNumber')} ok={ok('gstNumber', form.gstNumber)} hint="15 characters, e.g. 22AAAAA0000A1Z5">
                  <input {...a11y('gstNumber')} value={form.gstNumber} maxLength={15} autoComplete="off" placeholder="22AAAAA0000A1Z5" className="is-mono"
                    onChange={(e) => change('gstNumber', upperAlnum(e.target.value, 15))} />
                </Field>
                <Field k="gstBusinessName" label="Registered business name" required error={shown('gstBusinessName')} ok={ok('gstBusinessName', form.gstBusinessName)}>
                  <input {...a11y('gstBusinessName')} value={form.gstBusinessName} maxLength={150} autoComplete="organization" placeholder="As on the GST certificate"
                    onChange={(e) => change('gstBusinessName', e.target.value)} />
                </Field>
              </div>
            ) : null}
          </Section>

          <Section no="II" id="lc-extras" title="Little luxuries" status={{ tone: extrasCount ? 'ok' : 'opt', text: extrasCount ? `${extrasCount} added` : 'Optional' }}
            sub="Sent straight to the hotel. Extras are added to your total.">
            <p className="lc-label">Travel day</p>
            <div className="lc-tiles">
              {[[early, earlyCheckIn, () => setEarlyCheckIn(!earlyCheckIn), 'Early check-in', 'Room ready from 11 AM'],
                [late, lateCheckOut, () => setLateCheckOut(!lateCheckOut), 'Late check-out', 'Keep the room till 2 PM']].map(([a, on, flip, name, sub]) => (
                <button key={name} type="button" role="switch" aria-checked={on} className={`lc-tile ${on ? 'is-on' : ''}`} onClick={flip}>
                  <span className="lc-tile-icon"><Clock size={18} aria-hidden="true" /></span>
                  <span className="lc-tile-text"><strong>{name}</strong><small>{sub}</small></span>
                  <span className="lc-tile-price">+{formatCurrency(a?.price ?? 0)}</span>
                  <Switch on={on} />
                </button>
              ))}
            </div>
            <p className="lc-label">Add to your stay</p>
            <div className="lc-tiles">
              {listed.map((a) => {
                const on = addonIds.includes(a.id);
                const Icon = ICONS[a.icon] ?? Sparkles;
                return (
                  <button key={a.id} type="button" role="switch" aria-checked={on} className={`lc-tile ${on ? 'is-on' : ''}`} onClick={() => toggleAddon(a.id)}>
                    <span className="lc-tile-icon"><Icon size={18} aria-hidden="true" /></span>
                    <span className="lc-tile-text"><strong>{a.name}</strong><small>{a.description}</small></span>
                    <span className="lc-tile-price">+{formatCurrency(addonTotal(a, nights, guests))}</span>
                    <Switch on={on} />
                  </button>
                );
              })}
            </div>
            <p className="lc-label" id="lc-arrival-label">Arriving around</p>
            <div className="lc-chips" role="radiogroup" aria-labelledby="lc-arrival-label">
              {arrivalOptions.map((t) => (
                <button key={t} type="button" role="radio" aria-checked={form.arrivalTime === t} className={form.arrivalTime === t ? 'is-on' : ''}
                  onClick={() => setField('arrivalTime', t)}>{t}</button>
              ))}
            </div>
            <Field k="specialRequests" label="Note to the hotel" optional error={shown('specialRequests')}
              hint={`${(form.specialRequests ?? '').length} / ${SPECIAL_REQUESTS_MAX} · requests depend on availability`}>
              <textarea {...a11y('specialRequests')} rows={3} value={form.specialRequests} maxLength={SPECIAL_REQUESTS_MAX}
                placeholder="Celebrating an anniversary, a quiet room, a cot for the baby…"
                onChange={(e) => change('specialRequests', e.target.value.slice(0, SPECIAL_REQUESTS_MAX))} />
            </Field>
          </Section>

          <Section no="III" id="lc-policy" title="Before you arrive" status={{ tone: 'opt', text: 'Read' }}>
            <ul className="lc-facts">
              <li><Clock size={16} aria-hidden="true" /><span><b>Check-in</b>{formatPolicyTime(hotel.policies.checkIn)}</span></li>
              <li><Clock size={16} aria-hidden="true" /><span><b>Check-out</b>{formatPolicyTime(hotel.policies.checkOut)}</span></li>
              <li className={room.refundable ? 'is-good' : ''}><Check size={16} aria-hidden="true" />
                <span><b>Cancellation</b>{room.refundable ? `Free until ${deadline ? formatDate(deadline, 'medium') : 'the policy deadline'}` : 'Non-refundable rate'}</span></li>
              {hotel.policies.children ? <li><Users size={16} aria-hidden="true" /><span><b>Children</b>{hotel.policies.children}</span></li> : null}
              {hotel.policies.pets ? <li><Hotel size={16} aria-hidden="true" /><span><b>Pets</b>{hotel.policies.pets}</span></li> : null}
            </ul>
            {hotel.policies.houseRules?.length ? (
              <details className="lc-rules">
                <summary>House rules ({hotel.policies.houseRules.length})<ChevronDown size={16} aria-hidden="true" /></summary>
                <div>{hotel.policies.houseRules.map((r) => <span key={r}>{r}</span>)}</div>
                <p>{hotel.policies.cancellation} Photo ID is needed at check-in.</p>
              </details>
            ) : null}
          </Section>

          <Section no="IV" id="lc-pay" title="How you’ll pay" status={{ tone: 'ok', text: isNow ? 'Pay now' : 'At the hotel' }}>
            <div className="lc-pay" role="radiogroup" aria-label="Payment option">
              {[['now', CreditCard, 'Pay now', 'Card on the next, secure step. Instant confirmation.', 'Fastest'],
                ['later', Hotel, 'Pay at the hotel', 'Confirm today, settle the full amount at check-in.', 'Nothing today']].map(([mode, Icon, t, s, tag]) => (
                <button key={mode} type="button" role="radio" aria-checked={paymentMode === mode} className={paymentMode === mode ? 'is-on' : ''}
                  onClick={() => setPaymentMode(mode)}>
                  <span className="lc-pay-tag">{tag}</span>
                  <Icon size={22} aria-hidden="true" />
                  <strong>{t}</strong>
                  <small>{s}</small>
                  <span className="lc-radio" aria-hidden="true">{paymentMode === mode ? <Check size={12} /> : null}</span>
                </button>
              ))}
            </div>
            <p className="lc-secure"><LockKeyhole size={14} aria-hidden="true" />Your details are encrypted and shared only with {hotel.name}.</p>
          </Section>
        </div>

        <aside className={`lc-side ${showPass ? 'is-open' : ''}`} aria-label="Your stay pass" id="lc-pass">
          <div className="lc-pass">
            <div className="lc-pass-photo">
              <img src={room.image || hotel.images[0]} alt="" loading="lazy" />
              <span>Stay pass</span>
            </div>
            <div className="lc-pass-body">
              <h2>{hotel.name}</h2>
              <p className="lc-pass-room">{room.name} · {room.ratePlanName ?? MEAL_LABELS[room.ratePlan ?? 'EP']}</p>
              <div className="lc-dates">
                <div><small>Check-in</small><b>{formatDate(search.checkIn, 'short')}</b><em>{shortPolicyTime(hotel.policies.checkIn)}</em></div>
                <span className="lc-nights">{price.nights} {price.nights === 1 ? 'night' : 'nights'}<ArrowRight size={14} aria-hidden="true" /></span>
                <div><small>Check-out</small><b>{formatDate(search.checkOut, 'short')}</b><em>{shortPolicyTime(hotel.policies.checkOut)}</em></div>
              </div>
              <p className="lc-pass-who"><Users size={14} aria-hidden="true" />{search.adults} {search.adults === 1 ? 'adult' : 'adults'}{search.kids ? ` · ${search.kids} ${search.kids === 1 ? 'child' : 'children'}` : ''} · {search.rooms} {search.rooms === 1 ? 'room' : 'rooms'}</p>
            </div>
            <div className="lc-tear" aria-hidden="true" />
            <div className="lc-pass-body">
              <PriceBreakdown price={price} addons={bookingAddons} totalLabel="Total"
                totalNote={isNow ? 'Paid on the next step. Nothing charged yet.' : 'Nothing charged today. Pay the hotel at check-in.'} />
              {price.couponCode ? (
                <div className="lc-coupon is-applied">
                  <span><Tag size={14} aria-hidden="true" /><strong>{price.couponCode}</strong>{foundCoupon?.label ? ` · ${foundCoupon.label}` : ''}</span>
                  <button type="button" onClick={removeCoupon}><X size={14} aria-hidden="true" />Remove</button>
                </div>
              ) : (
                <div className="lc-coupon">
                  <label htmlFor="lc-promo" className="lc-sr">Promo code</label>
                  <input id="lc-promo" value={couponInput} placeholder="Promo code" autoComplete="off" aria-invalid={Boolean(couponError)}
                    aria-describedby={couponError ? 'lc-promo-msg' : undefined}
                    onChange={(e) => { setCouponInput(upperAlnum(e.target.value, 20)); setCouponError(''); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (couponInput.trim()) applyCoupon(); } }} />
                  <button type="button" onClick={applyCoupon} disabled={!couponInput.trim()}>Apply</button>
                </div>
              )}
              {couponError ? <p className="lc-msg" id="lc-promo-msg" role="alert">{couponError}</p> : null}
              {price.couponDiscount > 0 ? <p className="lc-saving">You save {formatCurrency(price.couponDiscount)}</p> : null}
              {submitError ? <p className="lc-msg lc-submit-err" role="alert">{submitError}</p> : null}
              <button type="submit" className="lc-cta" disabled={saving || stayLoading} aria-busy={saving}>{cta}{saving ? null : <ArrowRight size={17} aria-hidden="true" />}</button>
              <p className="lc-fine">{room.refundable ? 'Free cancellation on this rate.' : 'Non-refundable rate.'} By continuing you agree to the hotel’s rules and TriponX’s terms.</p>
              <Link to={hotelDetailsUrl(hotel, search)} className="lc-change">Change room</Link>
            </div>
          </div>
        </aside>
      </div>

      <div className="lc-bar">
        <button type="button" className="lc-bar-sum" onClick={() => { setShowPass(true); document.getElementById('lc-pass')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
          <small>Total · {price.nights} {price.nights === 1 ? 'night' : 'nights'}</small>
          <b>{formatCurrency(price.total)}</b>
          <em>See details</em>
        </button>
        <button type="submit" className="lc-cta" disabled={saving || stayLoading}>{saving ? 'Confirming…' : isNow ? 'Continue' : 'Confirm'}<ArrowRight size={16} aria-hidden="true" /></button>
      </div>
    </form>
  );
}
