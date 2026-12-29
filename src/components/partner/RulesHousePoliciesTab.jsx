import { Check, Save } from 'lucide-react';
import { PAYMENT_METHODS_AT_HOTEL } from '../../lib/api/properties.js';

// Rules & Policies > House Policies: early check-in, late check-out, minimum check-in age,
// security deposit and the payment methods accepted at the hotel. Rules: housePoliciesErrors.

const AGES = Array.from({ length: 8 }, (_, index) => String(18 + index));

function YesNo({ value, onChange, invalid, label }) {
  return (
    <div className="rpw-yesno" role="radiogroup" aria-label={label} aria-invalid={invalid || undefined}>
      {[['yes', 'Yes'], ['no', 'No']].map(([option, text]) => (
        <button type="button" key={option} role="radio" aria-checked={value === option} className={value === option ? 'is-selected' : ''} onClick={() => onChange(option)}>
          {value === option ? <Check size={13} aria-hidden="true" /> : null}{text}
        </button>
      ))}
    </div>
  );
}

function RuleField({ id, label, error, hint, required = false, children }) {
  return (
    <div className={`rpw-rule-field ${error ? 'has-error' : ''}`} id={`house-${id}`}>
      <span>{label}{required ? <span className="req-mark" aria-hidden="true">*</span> : null}</span>
      {children}
      {hint && !error ? <small className="rpw-muted">{hint}</small> : null}
      {error ? <small className="rpw-field-error" role="alert">{error}</small> : null}
    </div>
  );
}

const money = (value) => value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1').slice(0, 9);

export default function RulesHousePoliciesTab({ form, errors, dirty, onChange, onSave, onDiscard, saving }) {
  const fee = (key, label, hint, min = '0') => (
    <RuleField id={key} label={label} required error={errors[key]} hint={hint}>
      <input type="text" inputMode="decimal" value={form[key]} aria-invalid={Boolean(errors[key])} placeholder={min === '0' ? '0' : 'e.g. 2000'}
        onChange={(event) => onChange(key, money(event.target.value))} />
    </RuleField>
  );
  const methods = form.paymentMethodsAtHotel ?? [];

  return (
    <div className="rpw-tab-panel">
      <section className="rpw-card rpw-rule-section">
        <div className="rpw-card-head">
          <div>
            <h3>Check-in &amp; Check-out</h3>
            <p>Can guests arrive early or leave late? Enter 0 when it is free (subject to availability).</p>
          </div>
        </div>
        <div className="rpw-rule-section-body">
          <RuleField id="earlyCheckInAllowed" label="Is early check-in allowed?" required error={errors.earlyCheckInAllowed}>
            <YesNo label="Is early check-in allowed?" value={form.earlyCheckInAllowed} invalid={Boolean(errors.earlyCheckInAllowed)} onChange={(value) => onChange('earlyCheckInAllowed', value)} />
          </RuleField>
          {form.earlyCheckInAllowed === 'yes' ? fee('earlyCheckInFee', 'Early check-in fee (₹)', '0 = free, subject to availability.') : <span aria-hidden="true" />}
          <RuleField id="lateCheckOutAllowed" label="Is late check-out allowed?" required error={errors.lateCheckOutAllowed}>
            <YesNo label="Is late check-out allowed?" value={form.lateCheckOutAllowed} invalid={Boolean(errors.lateCheckOutAllowed)} onChange={(value) => onChange('lateCheckOutAllowed', value)} />
          </RuleField>
          {form.lateCheckOutAllowed === 'yes' ? fee('lateCheckOutFee', 'Late check-out fee (₹)', '0 = free, subject to availability.') : <span aria-hidden="true" />}
        </div>
      </section>

      <section className="rpw-card rpw-rule-section">
        <div className="rpw-card-head">
          <div>
            <h3>Guest age &amp; deposit</h3>
            <p>The youngest age a guest can check in at, and a refundable deposit taken at the property.</p>
          </div>
        </div>
        <div className="rpw-rule-section-body">
          <RuleField id="minCheckInAge" label="Minimum check-in age" required error={errors.minCheckInAge} hint="The primary guest must be at least this old.">
            <select value={form.minCheckInAge} aria-invalid={Boolean(errors.minCheckInAge)} onChange={(event) => onChange('minCheckInAge', event.target.value)}>
              <option value="">Choose an age</option>
              {AGES.map((age) => <option key={age} value={age}>{age} years</option>)}
            </select>
          </RuleField>
          <span aria-hidden="true" />
          <RuleField id="securityDepositRequired" label="Is a security deposit required?" required error={errors.securityDepositRequired}>
            <YesNo label="Is a security deposit required?" value={form.securityDepositRequired} invalid={Boolean(errors.securityDepositRequired)} onChange={(value) => onChange('securityDepositRequired', value)} />
          </RuleField>
          {form.securityDepositRequired === 'yes' ? fee('securityDepositAmount', 'Security deposit (₹)', 'Refundable, ₹1 to ₹1,00,000.', '1') : <span aria-hidden="true" />}
        </div>
      </section>

      <section className="rpw-card rpw-rule-section">
        <div className="rpw-card-head">
          <div>
            <h3>Payment at the hotel</h3>
            <p>How guests can pay at the property (extras, deposit, pay-at-hotel bookings).</p>
          </div>
        </div>
        <div className="rpw-rule-section-body">
          <RuleField id="paymentMethodsAtHotel" label="Payment methods accepted" required error={errors.paymentMethodsAtHotel} hint="Choose at least one.">
            <div className="rpw-multichoice" role="group" aria-label="Payment methods accepted">
              {PAYMENT_METHODS_AT_HOTEL.map(([code, text]) => {
                const checked = methods.includes(code);
                return (
                  <button type="button" key={code} aria-pressed={checked} className={checked ? 'is-selected' : ''}
                    onClick={() => onChange('paymentMethodsAtHotel', checked ? methods.filter((item) => item !== code) : [...methods, code])}>
                    {checked ? <Check size={12} aria-hidden="true" /> : null}{text}
                  </button>
                );
              })}
            </div>
          </RuleField>
        </div>
      </section>

      <div className="rpw-save-bar">
        {dirty ? <button type="button" className="rpw-btn" onClick={onDiscard} disabled={saving}>Discard changes</button> : null}
        <button type="button" className="rpw-btn is-primary" onClick={onSave} disabled={saving || !dirty}><Save size={15} aria-hidden="true" />{saving ? 'Saving…' : dirty ? 'Save house policies' : 'Saved'}</button>
      </div>
    </div>
  );
}
