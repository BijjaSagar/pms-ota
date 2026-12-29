// Dynamic Payment Checkout (/payment and /payment/:reference)
// Backed 100% by PostgreSQL via /api/v1/me/payments/* (Classic & Luxe themes).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  BedDouble,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  CreditCard,
  Gift,
  Info,
  Landmark,
  Loader2,
  Lock,
  Mail,
  QrCode,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { DesignSwitch, useDesign } from '../components/hotels/DesignSwitch.jsx';
import {
  applyPaymentGiftCard,
  completeBookingPayment,
  createUpiShareLink,
  getPaymentSession,
  removePaymentGiftCard,
} from '../lib/api/paymentCheckout.js';
import { useTrips } from '../lib/context/useTrips.js';
import { trackFormSubmit } from '../lib/analytics/monitoringTracker.js';
import { newIdempotencyKey } from '../lib/api/bookings.js';
import '../styles/payment-ui.css';
import { toUserMessage } from '../lib/api/userMessage.js';

const inr = (amount) => `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;

const CARD_MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];
const CARD_YEARS = ['26', '27', '28', '29', '30', '31', '32', '33', '34', '35', '36'];
const CARD_NETWORKS = ['VISA', 'Mastercard', 'RuPay', 'AMEX'];
const SECURITY_BADGES = ['PCI-DSS', '256-bit SSL', 'Verified by VISA', 'MasterCard SecureCode', 'SafeKey'];

const PAYMENT_SECTIONS = [
  { id: 'upi', title: 'UPI Options', subtitle: 'Pay Directly From Your Bank Account', Icon: Smartphone },
  { id: 'cards', title: 'Credit & Debit Cards', subtitle: 'Visa, Mastercard, Amex, RuPay and more', Icon: CreditCard },
  { id: 'emi', title: 'EMI', subtitle: 'Credit / Debit Card and Cardless EMI available', Icon: Clock, badge: 'NO COST EMI' },
  { id: 'netbanking', title: 'Net Banking', subtitle: 'All Major Indian Banks Available', Icon: Landmark },
  { id: 'paylater', title: 'Pay Later', subtitle: 'LazyPay, Amazon Pay Later, Simpl', Icon: Clock },
  { id: 'wallets', title: 'Gift Cards & e-Wallets', subtitle: 'TriponX Gift Cards & Amazon Pay', Icon: Wallet },
];

function formatTimer(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const mins = String(Math.floor(s / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function formatCardNumber(value) {
  return value
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');
}

function detectNetwork(digits) {
  if (digits.startsWith('4')) return 'VISA';
  if (digits.startsWith('5') || digits.startsWith('2')) return 'Mastercard';
  if (digits.startsWith('3')) return 'AMEX';
  if (digits.startsWith('6')) return 'RuPay';
  return 'CARD';
}

function computeClientTenures(principal, bank) {
  const noCost = Boolean(bank?.noCost);
  const bankRate = Number(bank?.minInterestRate ?? 15);
  return [3, 6, 9, 12].map((months) => {
    const isNoCost = noCost && months <= 6;
    const annualRate = isNoCost ? 0 : bankRate > 0 ? bankRate : 15;
    if (annualRate === 0 || principal <= 0) {
      return {
        id: `t-${months}`,
        months,
        monthly: Math.max(1, Math.round(principal / months)),
        interestLabel: '0% p.a.',
        total: Math.round(principal),
        noCost: true,
      };
    }
    const r = annualRate / 12 / 100;
    const factor = Math.pow(1 + r, months);
    const monthly = Math.round((principal * r * factor) / (factor - 1));
    return {
      id: `t-${months}`,
      months,
      monthly,
      interestLabel: `${annualRate}% p.a.`,
      total: monthly * months,
      noCost: false,
    };
  });
}

export default function PaymentPage() {
  const { reference: routeReference } = useParams();
  const navigate = useNavigate();
  const { refresh: refreshTrips } = useTrips();
  const [design, setDesign] = useDesign();
  const isLuxe = design === 'luxe';

  // Live session state from PostgreSQL
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [remainingSecs, setRemainingSecs] = useState(0);
  const payAttemptKeyRef = useRef(null);

  // Shared UI & feedback states
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [giftCode, setGiftCode] = useState('');
  const [giftPin, setGiftPin] = useState('');
  const [giftBusy, setGiftBusy] = useState(false);
  const [activeView, setActiveView] = useState('list'); // 'list' | 'upi' | 'cards' | 'emi' | 'netbanking' | 'paylater' | 'wallets'
  const [qrRevealed, setQrRevealed] = useState(false);
  const [upiQrRevealed, setUpiQrRevealed] = useState(false);
  const [shareLinkData, setShareLinkData] = useState(null);
  const [shareLinkBusy, setShareLinkBusy] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [cardKnowMore, setCardKnowMore] = useState(false);
  const [cvvInfoOpen, setCvvInfoOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  // Method form states
  const [cardForm, setCardForm] = useState({ number: '', month: '', year: '', cvv: '' });
  const [emiMode, setEmiMode] = useState('credit');
  const [emiStep, setEmiStep] = useState(1);
  const [emiSearch, setEmiSearch] = useState('');
  const [selectedEmiBank, setSelectedEmiBank] = useState('');
  const [selectedEmiTenure, setSelectedEmiTenure] = useState('t-3');
  const [emiCardForm, setEmiCardForm] = useState({ number: '', month: '', year: '', cvv: '', mobile: '' });
  const [nbSearch, setNbSearch] = useState('');
  const [selectedNbBank, setSelectedNbBank] = useState('');
  const [selectedPayLater, setSelectedPayLater] = useState('lazypay');
  const [selectedWalletChoice, setSelectedWalletChoice] = useState('amazon-pay');
  const [walletGiftNum, setWalletGiftNum] = useState('');
  const [walletGiftPin, setWalletGiftPin] = useState('');

  const loadSession = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await getPaymentSession(routeReference);
      setSession(data);
      setRemainingSecs(data?.remainingSeconds ?? 0);
      if (data?.upi?.shareLink) setShareLinkData(data.upi.shareLink);
      if (data?.payLater?.providers?.[0]?.id) {
        setSelectedPayLater(data.payLater.providers[0].id);
      }
    } catch (err) {
      setLoadError(toUserMessage(err, { fallback: 'Could not load your payment session.' }));
    } finally {
      setLoading(false);
    }
  }, [routeReference]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Live countdown ticker
  useEffect(() => {
    if (remainingSecs <= 0) return undefined;
    const id = setInterval(() => {
      setRemainingSecs((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [remainingSecs > 0]);

  const booking = session?.booking;
  const price = session?.price;
  const bookingRef = booking?.reference;

  // Derived EMI & Net Banking lists from live DB payload
  const emiBanks = useMemo(
    () => session?.emi?.banksByMode?.[emiMode] ?? [],
    [session, emiMode],
  );
  const filteredEmiBanks = useMemo(
    () =>
      emiBanks.filter((b) =>
        b.name.toLowerCase().includes(emiSearch.trim().toLowerCase()),
      ),
    [emiBanks, emiSearch],
  );
  const activeEmiBankObj = useMemo(
    () => emiBanks.find((b) => b.id === selectedEmiBank) || null,
    [emiBanks, selectedEmiBank],
  );
  const emiTenures = useMemo(
    () => computeClientTenures(price?.totalDue ?? 0, activeEmiBankObj),
    [price?.totalDue, activeEmiBankObj],
  );
  const activeEmiTenureObj = useMemo(
    () => emiTenures.find((t) => t.id === selectedEmiTenure) || emiTenures[0],
    [emiTenures, selectedEmiTenure],
  );

  const popularBanks = session?.netbanking?.popularBanks ?? [];
  const allNbBanks = session?.netbanking?.allBanks ?? [];
  const filteredNbBanks = useMemo(
    () =>
      allNbBanks.filter((b) =>
        b.name.toLowerCase().includes(nbSearch.trim().toLowerCase()),
      ),
    [allNbBanks, nbSearch],
  );
  const activeNbBankObj = useMemo(
    () => allNbBanks.find((b) => b.id === selectedNbBank) || null,
    [allNbBanks, selectedNbBank],
  );

  const rawCardDigits = cardForm.number.replace(/\D/g, '');
  const detectedNetwork = detectNetwork(rawCardDigits);
  const isCardFormReady =
    rawCardDigits.length >= 12 &&
    Boolean(cardForm.month) &&
    Boolean(cardForm.year) &&
    cardForm.cvv.replace(/\D/g, '').length >= 3;

  const isEmiStep3Ready =
    emiMode === 'cardless'
      ? emiCardForm.mobile.replace(/\D/g, '').length >= 10
      : emiCardForm.number.replace(/\D/g, '').length >= 12 &&
        Boolean(emiCardForm.month) &&
        Boolean(emiCardForm.year) &&
        emiCardForm.cvv.replace(/\D/g, '').length >= 3;

  const clearAlerts = () => {
    setActionError('');
    setActionNotice('');
  };

  const handleApplyGiftCard = async () => {
    if (!bookingRef || giftBusy) return;
    if (!giftCode.trim() || !giftPin.trim()) {
      setActionError('Enter both Gift Card code and PIN.');
      return;
    }
    clearAlerts();
    setGiftBusy(true);
    try {
      const updated = await applyPaymentGiftCard(bookingRef, {
        code: giftCode.trim(),
        pin: giftPin.trim(),
      });
      setSession(updated);
      setActionNotice(`Gift Card ${updated.appliedGiftCard?.code} applied (-${inr(updated.price.giftCardDiscount)}).`);
      setGiftCode('');
      setGiftPin('');
    } catch (err) {
      setActionError(toUserMessage(err, { fallback: 'Could not apply Gift Card.' }));
    } finally {
      setGiftBusy(false);
    }
  };

  const handleRemoveGiftCard = async () => {
    if (!bookingRef || giftBusy) return;
    clearAlerts();
    setGiftBusy(true);
    try {
      const updated = await removePaymentGiftCard(bookingRef);
      setSession(updated);
      setActionNotice('Gift Card removed.');
    } catch (err) {
      setActionError(toUserMessage(err, { fallback: 'Could not remove Gift Card.' }));
    } finally {
      setGiftBusy(false);
    }
  };

  const handleGenerateShareLink = async () => {
    if (!bookingRef || shareLinkBusy) return;
    clearAlerts();
    setShareLinkBusy(true);
    try {
      const link = await createUpiShareLink(bookingRef);
      setShareLinkData(link);
      setActionNotice(`Payment link generated for ${inr(link.amount)} (valid for ${link.validMinutes} mins).`);
    } catch (err) {
      setActionError(toUserMessage(err, { fallback: 'Could not generate payment link.' }));
    } finally {
      setShareLinkBusy(false);
    }
  };

  const handleCopyShareLink = () => {
    if (!shareLinkData?.url) return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(shareLinkData.url).catch(() => {});
    }
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const submitPayment = async (payload) => {
    if (!bookingRef || paying) return;
    clearAlerts();
    setPaying(true);
    // One key per payment attempt; a retry of a failed or lost request reuses it.
    payAttemptKeyRef.current ??= newIdempotencyKey();
    // Monitoring: method and outcome only; card, UPI and bank details are never sent.
    const method = String(payload?.method || 'UNKNOWN').slice(0, 40);
    try {
      const result = await completeBookingPayment(bookingRef, payload, { idempotencyKey: payAttemptKeyRef.current });
      payAttemptKeyRef.current = null;
      trackFormSubmit({
        formName: 'PAYMENT', moduleName: 'PAYMENT', success: true,
        recordType: 'BOOKING', recordId: result?.bookingReference ?? bookingRef, reason: method,
      });
      await refreshTrips?.().catch(() => {});
      navigate(`/confirmation/${encodeURIComponent(result?.bookingReference ?? bookingRef)}`, { replace: true });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      // Paid already (an earlier attempt went through, e.g. its answer was lost): that is a success.
      if (err?.status === 409 && (err.code === 'ALREADY_PAID' || err.alreadyPaid || err.body?.alreadyPaid === true)) {
        payAttemptKeyRef.current = null;
        const reference = err.body?.bookingReference || err.body?.reference || bookingRef;
        trackFormSubmit({
          formName: 'PAYMENT', moduleName: 'PAYMENT', success: true,
          recordType: 'BOOKING', recordId: reference, reason: `${method}_ALREADY_PAID`,
        });
        await refreshTrips?.().catch(() => {});
        navigate(`/confirmation/${encodeURIComponent(reference)}`, { replace: true });
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      trackFormSubmit({
        formName: 'PAYMENT', moduleName: 'PAYMENT', success: false,
        recordType: 'BOOKING', recordId: bookingRef, reason: `${method}_API_${err?.status ?? 'ERROR'}`,
      });
      setActionError(toUserMessage(err, { fallback: 'Payment could not be completed. Please try again.' }));
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className={`pay-page ${isLuxe ? 'pay-luxe' : ''}`}>
        <div className="pay-card pay-state-box">
          <Loader2 size={26} className="pay-spin" aria-hidden="true" />
          <h2>Loading your secure payment session…</h2>
          <p>Fetching live booking total, banks, and available offers.</p>
        </div>
      </div>
    );
  }

  if (loadError || !session || !booking || !price) {
    return (
      <div className={`pay-page ${isLuxe ? 'pay-luxe' : ''}`}>
        <div className="pay-card pay-state-box">
          <AlertCircle size={28} aria-hidden="true" />
          <h2>No pending payment found</h2>
          <p>{loadError || 'Start a hotel booking from the catalogue to proceed to payment.'}</p>
          <div className="pay-pl-actions">
            <Link to="/hotels" className="pay-submit-btn" style={{ textDecoration: 'none' }}>
              Browse Hotels
            </Link>
            <Link to="/trips" className="pay-pl-secondary-btn" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
              View My Trips
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Cancelled, released (hold ended) or otherwise not payable: say so instead of offering payment options.
  if (session.payable === false && booking.paymentStatus !== 'PAID') {
    return (
      <div className={`pay-page ${isLuxe ? 'pay-luxe' : ''}`}>
        <div className="pay-card pay-state-box" role="status">
          <AlertCircle size={28} aria-hidden="true" />
          <h2>This booking can’t be paid</h2>
          <p>{session.notPayableReason || 'This booking can’t be paid online.'}</p>
          <div className="pay-pl-actions">
            <Link to="/hotels" className="pay-submit-btn" style={{ textDecoration: 'none' }}>
              Browse Hotels
            </Link>
            <Link to="/trips" className="pay-pl-secondary-btn" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
              View My Trips
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (booking.paymentStatus === 'PAID') {
    return (
      <div className={`pay-page ${isLuxe ? 'pay-luxe' : ''}`}>
        <div className="pay-card pay-state-box">
          <CheckCircle2 size={32} aria-hidden="true" />
          <h2>Payment already completed</h2>
          <p>Booking <strong>{booking.reference}</strong> at {booking.hotelName} is confirmed and paid.</p>
          <Link
            to={`/confirmation/${encodeURIComponent(booking.reference)}`}
            className="pay-submit-btn"
            style={{ textDecoration: 'none' }}
          >
            View Confirmation
          </Link>
        </div>
      </div>
    );
  }

  const upiApps = session.upi?.apps ?? [];
  const payLaterProviders = session.payLater?.providers ?? [];
  const walletProviders = session.wallets?.providers ?? [];
  const firstWallet = walletProviders[0] || { id: 'amazon-pay', name: 'Amazon Pay', note: 'Pay using your Amazon Pay balance' };

  return (
    <div className={`pay-page ${isLuxe ? 'pay-luxe' : ''}`}>
      {/* Top utility bar */}
      <div className="pay-topbar">
        <Link to="/checkout" className="pay-back">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Review Booking
        </Link>
        <div className="pay-topbar-right">
          <DesignSwitch value={design} onChange={setDesign} />
          <span
            className={`pay-timer-pill ${remainingSecs <= 0 ? 'is-expired' : ''}`}
            aria-label={remainingSecs > 0 ? 'Time left to pay while your room is held' : 'Your room hold has ended'}
            title={remainingSecs > 0 ? 'Your room is held for you until this timer ends' : 'Your room hold has ended'}
          >
            <Clock size={13} aria-hidden="true" />
            {remainingSecs > 0 ? formatTimer(remainingSecs) : 'Hold ended'}
          </span>
          <span className="pay-safe-badge">
            <ShieldCheck size={14} aria-hidden="true" />
            Safe &amp; Secured
          </span>
        </div>
      </div>

      {/* Main two-column layout */}
      <div className="pay-layout">
        {/* ================= LEFT COLUMN ================= */}
        <div className="pay-left">
          {/* 1. Compact Hotel Summary Card */}
          <section className="pay-card" aria-label="Booking summary">
            <div className="pay-summary-top">
              <div className="pay-summary-left">
                <img
                  className="pay-thumb"
                  src={booking.thumbnail || '/hotel-placeholder.svg'}
                  alt={booking.hotelName}
                />
                <div style={{ minWidth: 0 }}>
                  <h1 className="pay-hotel-title">{booking.hotelName}</h1>
                  <div className="pay-stay-line">
                    <span>
                      <CalendarDays size={14} aria-hidden="true" />
                      {booking.checkInLabel} – {booking.checkOutLabel}
                    </span>
                    <span>
                      <BedDouble size={14} aria-hidden="true" />
                      {booking.roomsLabel} | {booking.guestsLabel} | {booking.nightsLabel}
                    </span>
                  </div>
                  <p className="pay-cancel-note">{booking.cancellationNote}</p>
                </div>
              </div>

              <button
                type="button"
                className="pay-view-btn"
                aria-expanded={detailsOpen}
                onClick={() => setDetailsOpen((v) => !v)}
              >
                View Details
                {detailsOpen ? <ChevronUp size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
              </button>
            </div>

            {detailsOpen && (
              <div className="pay-details-drawer">
                <div>
                  <span>Booking Reference</span>
                  <strong>{booking.reference}</strong>
                </div>
                <div>
                  <span>Room &amp; Plan</span>
                  <strong>{booking.roomType}</strong>
                </div>
                <div>
                  <span>Check-in / Check-out</span>
                  <strong>{booking.checkInTime} / {booking.checkOutTime}</strong>
                </div>
                <div>
                  <span>Property Address</span>
                  <strong>{booking.address}</strong>
                </div>
              </div>
            )}

            <div className="pay-guest-strip">
              <span>
                <User size={14} aria-hidden="true" />
                {booking.primaryGuest}
              </span>
              <span>
                <Mail size={14} aria-hidden="true" />
                {booking.contactEmail}
                {booking.contactPhone ? `, ${booking.contactPhone}` : ''}
              </span>
            </div>
          </section>

          {/* 2. Member / Account Banner */}
          <section className="pay-card pay-banner" aria-label="Account and saved options">
            <div>
              <h2>Signed in as {session.user?.email || booking.contactEmail}</h2>
              <p>Your booking ({booking.reference}) is linked to your TriponX account and Rewards wallet.</p>
            </div>
            <Link to="/profile" className="pay-cta-sm" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>
              Profile
            </Link>
          </section>

          {/* 3. Add a Gift Card */}
          <section className="pay-card" aria-label="Gift card">
            <button
              type="button"
              className="pay-gift-bar"
              aria-expanded={giftOpen}
              onClick={() => setGiftOpen((v) => !v)}
            >
              <span className="pay-gift-left">
                <span className="pay-gift-icon" aria-hidden="true">
                  <Gift size={15} />
                </span>
                <span className="pay-gift-label">
                  {session.appliedGiftCard
                    ? `Gift Card Applied: ${session.appliedGiftCard.code} (-${inr(session.appliedGiftCard.appliedAmount)})`
                    : 'Add a Gift Card'}
                </span>
              </span>
              {giftOpen ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
            </button>

            {giftOpen && (
              <div className="pay-gift-section-body">
                {session.appliedGiftCard ? (
                  <div className="pay-gift-applied-row">
                    <span>
                      Applied <strong>{session.appliedGiftCard.code}</strong> · Saved{' '}
                      <strong>{inr(session.appliedGiftCard.appliedAmount)}</strong>
                    </span>
                    <button
                      type="button"
                      className="pay-emi-change-btn"
                      disabled={giftBusy}
                      onClick={handleRemoveGiftCard}
                    >
                      <X size={13} aria-hidden="true" /> Remove
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="pay-gift-form">
                      <input
                        type="text"
                        className="pay-input"
                        value={giftCode}
                        placeholder="Gift Card code (e.g. TRIPONX1000)"
                        onChange={(e) => setGiftCode(e.target.value)}
                      />
                      <input
                        type="password"
                        className="pay-input"
                        value={giftPin}
                        placeholder="6-digit PIN"
                        maxLength={12}
                        onChange={(e) => setGiftPin(e.target.value)}
                      />
                      <button
                        type="button"
                        className="pay-cta-sm"
                        disabled={giftBusy}
                        onClick={handleApplyGiftCard}
                      >
                        {giftBusy ? 'Applying…' : 'Apply'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Inline Error / Success Banner */}
          {actionError && (
            <div className="pay-alert-error" role="alert">
              <AlertCircle size={15} aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          )}
          {actionNotice && (
            <div className="pay-demo-toast" role="status">
              <CheckCircle2 size={15} aria-hidden="true" />
              <span>{actionNotice}</span>
            </div>
          )}

          {/* 4. Payment Options OR Dedicated Sub-Views */}
          {activeView === 'wallets' ? (
            <section className="pay-upi-wrap" aria-labelledby="pay-wallets-heading">
              <button
                type="button"
                className="pay-all-back"
                onClick={() => {
                  setActiveView('list');
                  clearAlerts();
                }}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                All Payment Options
              </button>

              <div className="pay-card pay-wl-stage">
                <div className="pay-emi-header">
                  <div>
                    <span className="pay-upi-eyebrow">Digital Balance &amp; Vouchers</span>
                    <h2 id="pay-wallets-heading">E-Wallets &amp; Gift Cards</h2>
                  </div>
                  <span className="pay-nb-count-pill">
                    <Gift size={13} aria-hidden="true" />
                    Instant Redemption
                  </span>
                </div>

                <div className="pay-wl-body">
                  <div className="pay-wl-grid" role="radiogroup" aria-label="Select e-wallet or gift card">
                    <div className="pay-wl-group">
                      <span className="pay-nb-label">Select an E-wallet</span>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selectedWalletChoice === firstWallet.id}
                        className={`pay-wl-card ${selectedWalletChoice === firstWallet.id ? 'is-selected' : ''}`}
                        onClick={() => setSelectedWalletChoice(firstWallet.id)}
                      >
                        <span className={`pay-emi-radio ${selectedWalletChoice === firstWallet.id ? 'is-selected' : ''}`} />
                        <span className="pay-wl-badge pay-wl-badge-wallet" aria-hidden="true">
                          <Wallet size={17} />
                        </span>
                        <span className="pay-wl-copy">
                          <strong>{firstWallet.name}</strong>
                          <small>{firstWallet.note}</small>
                        </span>
                      </button>
                    </div>

                    <div className="pay-wl-group">
                      <span className="pay-nb-label">Select a Gift Card</span>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selectedWalletChoice === 'gift-card'}
                        className={`pay-wl-card ${selectedWalletChoice === 'gift-card' ? 'is-selected' : ''}`}
                        onClick={() => setSelectedWalletChoice('gift-card')}
                      >
                        <span className={`pay-emi-radio ${selectedWalletChoice === 'gift-card' ? 'is-selected' : ''}`} />
                        <span className="pay-wl-badge pay-wl-badge-gift" aria-hidden="true">
                          <Gift size={17} />
                        </span>
                        <span className="pay-wl-copy">
                          <strong>Gift Card</strong>
                          <small>Redeem TriponX e-Gift Card voucher</small>
                        </span>
                      </button>
                    </div>
                  </div>

                  {selectedWalletChoice === 'gift-card' && (
                    <div className="pay-wl-gift-drawer">
                      <div className="pay-field">
                        <label htmlFor="pay-wl-gc-num">Gift Card Code <span className="req-mark" aria-hidden="true">*</span></label>
                        <input
                          id="pay-wl-gc-num"
                          type="text"
                          className="pay-input"
                          placeholder="Enter Gift Card code (e.g. TRIPONX1000)"
                          value={walletGiftNum}
                          onChange={(e) => setWalletGiftNum(e.target.value)}
                        />
                      </div>
                      <div className="pay-field">
                        <label htmlFor="pay-wl-gc-pin">6-digit PIN <span className="req-mark" aria-hidden="true">*</span></label>
                        <input
                          id="pay-wl-gc-pin"
                          type="password"
                          maxLength={12}
                          className="pay-input"
                          placeholder="••••••"
                          value={walletGiftPin}
                          onChange={(e) => setWalletGiftPin(e.target.value)}
                        />
                      </div>
                    </div>
                  )}

                  <div className="pay-nb-action-bar">
                    <span className="pay-nb-selected-hint">
                      Selected: <strong>{selectedWalletChoice === 'gift-card' ? 'TriponX Gift Card' : firstWallet.name}</strong>
                    </span>
                    <button
                      type="button"
                      className="pay-cards-pay-btn pay-nb-pay-btn is-ready"
                      disabled={paying}
                      onClick={() => {
                        if (selectedWalletChoice === 'gift-card') {
                          submitPayment({
                            method: 'GIFT_CARD',
                            ...(walletGiftNum.trim() ? { giftCardCode: walletGiftNum.trim() } : {}),
                            ...(walletGiftPin.trim() ? { giftCardPin: walletGiftPin.trim() } : {}),
                          });
                        } else {
                          submitPayment({ method: 'WALLET', providerCode: selectedWalletChoice });
                        }
                      }}
                    >
                      <Lock size={14} aria-hidden="true" />
                      {paying ? 'Processing…' : `Pay Now · ${inr(price.totalDue)}`}
                    </button>
                  </div>
                </div>

                <div className="pay-upi-footer">
                  <span>Wallet balances &amp; gift vouchers are redeemed securely at checkout.</span>
                  <span className="pay-upi-powered-sm">INSTANT REFUND</span>
                </div>
              </div>
            </section>
          ) : activeView === 'paylater' ? (
            <section className="pay-upi-wrap" aria-labelledby="pay-pl-heading">
              <button
                type="button"
                className="pay-all-back"
                onClick={() => {
                  setActiveView('list');
                  clearAlerts();
                }}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                All Payment Options
              </button>

              <div className="pay-card pay-pl-stage">
                <div className="pay-emi-header">
                  <div>
                    <span className="pay-upi-eyebrow">Buy Now, Pay Later</span>
                    <h2 id="pay-pl-heading">Pay Later</h2>
                  </div>
                  <div className="pay-card-networks" aria-label="Pay Later partners">
                    {payLaterProviders.map((prov) => (
                      <span key={prov.id} className="pay-card-net-pill">{prov.name}</span>
                    ))}
                  </div>
                </div>

                <div className="pay-pl-body">
                  {!session.payLater?.eligible ? (
                    <div className="pay-pl-empty-card">
                      <div className="pay-pl-emblem" aria-hidden="true">
                        <span className="pay-pl-emblem-ring" />
                        <Smartphone size={28} strokeWidth={1.7} />
                      </div>
                      <span className="pay-pl-tag">Verification Needed</span>
                      <h3>Oh No! Mobile Number Not Verified</h3>
                      <p>Add a verified mobile number in your profile section to use Pay Later.</p>
                      <div className="pay-pl-actions">
                        <Link to="/profile" className="pay-submit-btn" style={{ textDecoration: 'none' }}>
                          Verify Mobile in Profile
                        </Link>
                        <button
                          type="button"
                          className="pay-pl-secondary-btn"
                          onClick={() => {
                            setActiveView('list');
                            clearAlerts();
                          }}
                        >
                          Choose Another Option
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="pay-emi-tenure-list" role="radiogroup" aria-label="Select Pay Later provider">
                        {payLaterProviders.map((prov) => {
                          const isSelected = selectedPayLater === prov.id;
                          return (
                            <button
                              key={prov.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              className={`pay-emi-tenure-row ${isSelected ? 'is-selected' : ''}`}
                              onClick={() => setSelectedPayLater(prov.id)}
                            >
                              <span className="pay-emi-tenure-left">
                                <span className={`pay-emi-radio ${isSelected ? 'is-selected' : ''}`} />
                                <span>
                                  <strong>{prov.name}</strong>
                                  <small>{prov.note}</small>
                                </span>
                              </span>
                              <ChevronRight size={15} aria-hidden="true" />
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        className="pay-cards-pay-btn is-ready"
                        disabled={paying}
                        onClick={() => submitPayment({ method: 'PAY_LATER', providerCode: selectedPayLater })}
                      >
                        <Lock size={14} aria-hidden="true" />
                        {paying ? 'Processing…' : `Confirm Pay Later · ${inr(price.totalDue)}`}
                      </button>
                    </>
                  )}

                  <div className="pay-pl-partners-strip">
                    {payLaterProviders.map((prov) => (
                      <div key={prov.id} className="pay-pl-partner-pill">
                        <strong>{prov.name}</strong>
                        <span>{prov.note}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pay-upi-footer">
                  <span>Instant credit eligibility unlocks once your mobile number is verified.</span>
                  <span className="pay-upi-powered-sm">0% INTEREST OPTIONS</span>
                </div>
              </div>
            </section>
          ) : activeView === 'netbanking' ? (
            <section className="pay-upi-wrap" aria-labelledby="pay-nb-heading">
              <button
                type="button"
                className="pay-all-back"
                onClick={() => {
                  setActiveView('list');
                  setNbSearch('');
                  clearAlerts();
                }}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                All Payment Options
              </button>

              <div className="pay-card pay-nb-stage">
                <div className="pay-emi-header">
                  <div>
                    <span className="pay-upi-eyebrow">Direct Bank Portal</span>
                    <h2 id="pay-nb-heading">Net Banking</h2>
                  </div>
                  <span className="pay-nb-count-pill">
                    <Landmark size={13} aria-hidden="true" />
                    {session.netbanking?.totalCount || allNbBanks.length} Banks Available
                  </span>
                </div>

                <div className="pay-nb-body">
                  <div className="pay-nb-section">
                    <span className="pay-nb-label">Popular Banks</span>
                    <div className="pay-nb-popular-grid" role="radiogroup" aria-label="Popular banks">
                      {popularBanks.map((bank) => {
                        const isSelected = selectedNbBank === bank.id;
                        return (
                          <button
                            key={bank.id}
                            type="button"
                            role="radio"
                            aria-checked={isSelected}
                            className={`pay-nb-popular-tile ${isSelected ? 'is-selected' : ''}`}
                            onClick={() => setSelectedNbBank(bank.id)}
                          >
                            <span className="pay-emi-bank-badge">{bank.code}</span>
                            <span>{bank.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pay-nb-section">
                    <div className="pay-emi-search-wrap">
                      <Search size={15} aria-hidden="true" />
                      <input
                        type="text"
                        className="pay-emi-search"
                        placeholder="Search Bank Here"
                        value={nbSearch}
                        onChange={(e) => setNbSearch(e.target.value)}
                      />
                    </div>

                    <div className="pay-emi-bank-box">
                      <div className="pay-emi-bank-box-head">ALL BANKS ({filteredNbBanks.length})</div>
                      <div className="pay-nb-bank-grid" role="radiogroup" aria-label="All net banking banks">
                        {filteredNbBanks.length === 0 ? (
                          <p className="pay-emi-empty" style={{ gridColumn: '1 / -1' }}>
                            No banks match &ldquo;{nbSearch}&rdquo;
                          </p>
                        ) : (
                          filteredNbBanks.map((bank) => {
                            const isSelected = selectedNbBank === bank.id;
                            return (
                              <button
                                key={bank.id}
                                type="button"
                                role="radio"
                                aria-checked={isSelected}
                                className={`pay-nb-bank-item ${isSelected ? 'is-selected' : ''}`}
                                onClick={() => setSelectedNbBank(bank.id)}
                              >
                                <span className={`pay-emi-radio ${isSelected ? 'is-selected' : ''}`} />
                                <span className="pay-emi-bank-badge">{bank.code}</span>
                                <span className="pay-emi-bank-name">{bank.name}</span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pay-nb-action-bar">
                    <span className="pay-nb-selected-hint">
                      {activeNbBankObj ? (
                        <>Selected: <strong>{activeNbBankObj.name}</strong></>
                      ) : (
                        'Select your bank to continue to payment'
                      )}
                    </span>
                    <button
                      type="button"
                      className={`pay-cards-pay-btn pay-nb-pay-btn ${activeNbBankObj ? 'is-ready' : ''}`}
                      disabled={!activeNbBankObj || paying}
                      onClick={() => submitPayment({ method: 'NETBANKING', bankCode: activeNbBankObj.id })}
                    >
                      <Lock size={14} aria-hidden="true" />
                      {paying ? 'Processing…' : 'Pay on Bank Page'}
                    </button>
                  </div>
                </div>

                <div className="pay-upi-footer">
                  <span>You will be redirected to your bank&apos;s secure net banking portal.</span>
                  <span className="pay-upi-powered-sm">256-BIT ENCRYPTED</span>
                </div>
              </div>
            </section>
          ) : activeView === 'emi' ? (
            <section className="pay-upi-wrap" aria-labelledby="pay-emi-heading">
              <button
                type="button"
                className="pay-all-back"
                onClick={() => {
                  setActiveView('list');
                  clearAlerts();
                }}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                All Payment Options
              </button>

              <div className="pay-card pay-emi-stage">
                <div className="pay-emi-header">
                  <div>
                    <span className="pay-upi-eyebrow">Easy Monthly Instalments</span>
                    <h2 id="pay-emi-heading">EMI</h2>
                  </div>
                  <div className="pay-emi-tabs" role="tablist" aria-label="EMI payment type">
                    {(session.emi?.modes ?? []).map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        role="tab"
                        aria-selected={emiMode === mode.id}
                        className={`pay-emi-tab ${emiMode === mode.id ? 'is-active' : ''}`}
                        onClick={() => {
                          setEmiMode(mode.id);
                          setSelectedEmiBank('');
                          setEmiSearch('');
                          setEmiStep(1);
                          clearAlerts();
                        }}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pay-emi-stepper">
                  {/* STEP 1 */}
                  <div className={`pay-emi-step ${emiStep === 1 ? 'is-active' : ''} ${emiStep > 1 ? 'is-done' : ''}`}>
                    <div className="pay-emi-step-rail" aria-hidden="true">
                      <span className="pay-emi-step-dot">{emiStep > 1 ? <Check size={13} /> : '1'}</span>
                      <span className="pay-emi-step-line" />
                    </div>
                    <div className="pay-emi-step-content">
                      <div className="pay-emi-step-head">
                        <div>
                          <h3>Select your bank</h3>
                          <p>Below is the list of banks and their starting interest rates</p>
                        </div>
                        {emiStep > 1 && activeEmiBankObj && (
                          <button type="button" className="pay-emi-change-btn" onClick={() => setEmiStep(1)}>
                            Change
                          </button>
                        )}
                      </div>

                      {emiStep > 1 && activeEmiBankObj ? (
                        <div className="pay-emi-done-chip">
                          <span className="pay-emi-bank-badge">{activeEmiBankObj.code}</span>
                          <strong>{activeEmiBankObj.name}</strong>
                          {activeEmiBankObj.noCost && <span className="pay-emi-nocost">NO COST EMI</span>}
                        </div>
                      ) : (
                        <>
                          <div className="pay-emi-search-wrap">
                            <Search size={15} aria-hidden="true" />
                            <input
                              type="text"
                              className="pay-emi-search"
                              placeholder="Search here"
                              value={emiSearch}
                              onChange={(e) => setEmiSearch(e.target.value)}
                            />
                          </div>

                          <div className="pay-emi-bank-box">
                            <div className="pay-emi-bank-box-head">ALL BANKS</div>
                            <div className="pay-emi-bank-list" role="radiogroup" aria-label="Select EMI bank">
                              {filteredEmiBanks.length === 0 ? (
                                <p className="pay-emi-empty">No banks match &ldquo;{emiSearch}&rdquo;</p>
                              ) : (
                                filteredEmiBanks.map((bank) => {
                                  const isSelected = selectedEmiBank === bank.id;
                                  return (
                                    <button
                                      key={bank.id}
                                      type="button"
                                      role="radio"
                                      aria-checked={isSelected}
                                      className={`pay-emi-bank-row ${isSelected ? 'is-selected' : ''}`}
                                      onClick={() => setSelectedEmiBank(bank.id)}
                                    >
                                      <span className={`pay-emi-radio ${isSelected ? 'is-selected' : ''}`} />
                                      <span className="pay-emi-bank-badge">{bank.code}</span>
                                      <span className="pay-emi-bank-name">{bank.name}</span>
                                      {bank.noCost ? (
                                        <span className="pay-emi-nocost">NO COST EMI</span>
                                      ) : (
                                        <span className="pay-emi-rate">from {bank.rate}</span>
                                      )}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            className={`pay-cards-pay-btn ${selectedEmiBank ? 'is-ready' : ''}`}
                            disabled={!selectedEmiBank}
                            onClick={() => setEmiStep(2)}
                          >
                            Next
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* STEP 2 */}
                  <div className={`pay-emi-step ${emiStep === 2 ? 'is-active' : ''} ${emiStep > 2 ? 'is-done' : ''}`}>
                    <div className="pay-emi-step-rail" aria-hidden="true">
                      <span className="pay-emi-step-dot">{emiStep > 2 ? <Check size={13} /> : '2'}</span>
                      <span className="pay-emi-step-line" />
                    </div>
                    <div className="pay-emi-step-content">
                      <div className="pay-emi-step-head">
                        <div>
                          <h3>Select tenure</h3>
                          {emiStep >= 2 && <p>Choose a comfortable monthly instalment plan</p>}
                        </div>
                        {emiStep > 2 && (
                          <button type="button" className="pay-emi-change-btn" onClick={() => setEmiStep(2)}>
                            Change
                          </button>
                        )}
                      </div>

                      {emiStep > 2 && activeEmiTenureObj && (
                        <div className="pay-emi-done-chip">
                          <strong>{activeEmiTenureObj.months} Months · {inr(activeEmiTenureObj.monthly)}/mo</strong>
                          <span className="pay-emi-rate">{activeEmiTenureObj.interestLabel}</span>
                        </div>
                      )}

                      {emiStep === 2 && (
                        <>
                          <div className="pay-emi-tenure-list" role="radiogroup" aria-label="Select EMI tenure">
                            {emiTenures.map((plan) => {
                              const isSelected = selectedEmiTenure === plan.id;
                              return (
                                <button
                                  key={plan.id}
                                  type="button"
                                  role="radio"
                                  aria-checked={isSelected}
                                  className={`pay-emi-tenure-row ${isSelected ? 'is-selected' : ''}`}
                                  onClick={() => setSelectedEmiTenure(plan.id)}
                                >
                                  <span className="pay-emi-tenure-left">
                                    <span className={`pay-emi-radio ${isSelected ? 'is-selected' : ''}`} />
                                    <span>
                                      <strong>{plan.months} Months</strong>
                                      <small>{plan.noCost ? 'No Cost EMI · 0% interest' : `Interest ${plan.interestLabel}`}</small>
                                    </span>
                                  </span>
                                  <span className="pay-emi-tenure-right">
                                    <strong>{inr(plan.monthly)}/mo</strong>
                                    <small>Total {inr(plan.total)}</small>
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          <button type="button" className="pay-cards-pay-btn is-ready" onClick={() => setEmiStep(3)}>
                            Next
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* STEP 3 */}
                  <div className={`pay-emi-step is-last ${emiStep === 3 ? 'is-active' : ''}`}>
                    <div className="pay-emi-step-rail" aria-hidden="true">
                      <span className="pay-emi-step-dot">3</span>
                    </div>
                    <div className="pay-emi-step-content">
                      <div className="pay-emi-step-head">
                        <div>
                          <h3>{emiMode === 'cardless' ? 'Provide mobile details' : 'Provide card details'}</h3>
                          {emiStep === 3 && (
                            <p>
                              {emiMode === 'cardless'
                                ? 'Enter your registered mobile number to verify eligibility'
                                : `Enter your ${activeEmiBankObj?.name || 'selected bank'} card details`}
                            </p>
                          )}
                        </div>
                      </div>

                      {emiStep === 3 && (
                        <div className="pay-emi-card-form">
                          {emiMode === 'cardless' ? (
                            <div className="pay-field">
                              <label htmlFor="pay-emi-mobile">Registered Mobile Number <span className="req-mark" aria-hidden="true">*</span></label>
                              <input
                                id="pay-emi-mobile"
                                type="tel"
                                inputMode="numeric"
                                className="pay-input"
                                placeholder="10-digit mobile number"
                                value={emiCardForm.mobile}
                                onChange={(e) =>
                                  setEmiCardForm((f) => ({ ...f, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) }))
                                }
                              />
                            </div>
                          ) : (
                            <>
                              <div className="pay-field">
                                <label htmlFor="pay-emi-cardno">Card Number <span className="req-mark" aria-hidden="true">*</span></label>
                                <input
                                  id="pay-emi-cardno"
                                  type="text"
                                  inputMode="numeric"
                                  className="pay-input"
                                  placeholder="Enter card number"
                                  value={emiCardForm.number}
                                  onChange={(e) =>
                                    setEmiCardForm((f) => ({ ...f, number: formatCardNumber(e.target.value) }))
                                  }
                                />
                              </div>

                              <div className="pay-cards-meta-row">
                                <div className="pay-field">
                                  <label htmlFor="pay-emi-mm">Month <span className="req-mark" aria-hidden="true">*</span></label>
                                  <select
                                    id="pay-emi-mm"
                                    className="pay-input pay-select"
                                    value={emiCardForm.month}
                                    onChange={(e) => setEmiCardForm((f) => ({ ...f, month: e.target.value }))}
                                  >
                                    <option value="">MM</option>
                                    {CARD_MONTHS.map((m) => (
                                      <option key={m} value={m}>{m}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="pay-field">
                                  <label htmlFor="pay-emi-yy">Year <span className="req-mark" aria-hidden="true">*</span></label>
                                  <select
                                    id="pay-emi-yy"
                                    className="pay-input pay-select"
                                    value={emiCardForm.year}
                                    onChange={(e) => setEmiCardForm((f) => ({ ...f, year: e.target.value }))}
                                  >
                                    <option value="">YY</option>
                                    {CARD_YEARS.map((y) => (
                                      <option key={y} value={y}>20{y}</option>
                                    ))}
                                  </select>
                                </div>
                                <div className="pay-field">
                                  <label htmlFor="pay-emi-cvv">CVV <span className="req-mark" aria-hidden="true">*</span></label>
                                  <input
                                    id="pay-emi-cvv"
                                    type="password"
                                    inputMode="numeric"
                                    className="pay-input"
                                    placeholder="CVV"
                                    maxLength={4}
                                    value={emiCardForm.cvv}
                                    onChange={(e) =>
                                      setEmiCardForm((f) => ({
                                        ...f,
                                        cvv: e.target.value.replace(/\D/g, '').slice(0, 4),
                                      }))
                                    }
                                  />
                                </div>
                              </div>
                            </>
                          )}

                          <button
                            type="button"
                            className={`pay-cards-pay-btn ${isEmiStep3Ready ? 'is-ready' : ''}`}
                            disabled={!isEmiStep3Ready || paying}
                            onClick={() => {
                              const emiDigits = emiCardForm.number.replace(/\D/g, '');
                              submitPayment({
                                method: 'EMI',
                                bankCode: activeEmiBankObj?.id,
                                emiMode: emiMode.toUpperCase(),
                                emiMonths: activeEmiTenureObj.months,
                                ...(emiMode === 'cardless'
                                  ? { mobile: emiCardForm.mobile }
                                  : {
                                      cardNetwork: detectNetwork(emiDigits),
                                      cardLast4: emiDigits.slice(-4),
                                      expiryMonth: emiCardForm.month,
                                      expiryYear: emiCardForm.year,
                                    }),
                              });
                            }}
                          >
                            <Lock size={14} aria-hidden="true" />
                            {paying ? 'Processing…' : `Pay ${inr(price.totalDue)} via EMI`}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : activeView === 'cards' ? (
            <section className="pay-upi-wrap" aria-labelledby="pay-cards-heading">
              <button
                type="button"
                className="pay-all-back"
                onClick={() => {
                  setActiveView('list');
                  setCardKnowMore(false);
                  setCvvInfoOpen(false);
                  clearAlerts();
                }}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                All Payment Options
              </button>

              <div className="pay-card pay-cards-stage">
                <div className="pay-upi-header">
                  <div>
                    <span className="pay-upi-eyebrow">Credit &amp; Debit Cards</span>
                    <h2 id="pay-cards-heading">Enter card details</h2>
                  </div>
                  <div className="pay-card-networks" aria-label="Supported card networks">
                    {CARD_NETWORKS.map((net) => (
                      <span key={net} className={`pay-card-net-pill ${detectedNetwork === net ? 'is-detected' : ''}`}>
                        {net}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pay-cards-body">
                  <div className="pay-cards-visual">
                    <div className="pay-vcard" aria-hidden="true">
                      <div className="pay-vcard-top">
                        <span className="pay-vcard-chip" />
                        <span className="pay-vcard-net">{detectedNetwork}</span>
                      </div>
                      <div className="pay-vcard-num">{cardForm.number || '•••• •••• •••• ••••'}</div>
                      <div className="pay-vcard-bottom">
                        <div>
                          <small>VALID THRU</small>
                          <strong>{cardForm.month || 'MM'}/{cardForm.year || 'YY'}</strong>
                        </div>
                        <div>
                          <small>CVV</small>
                          <strong>{cardForm.cvv ? '•'.repeat(cardForm.cvv.length) : '•••'}</strong>
                        </div>
                      </div>
                    </div>

                    <p className="pay-cards-support-note">
                      <Lock size={13} aria-hidden="true" />
                      We support all major domestic &amp; international cards.
                    </p>
                  </div>

                  <div className="pay-cards-form-col">
                    <div className="pay-cards-alert">
                      <div className="pay-cards-alert-row">
                        <span>Please ensure your card is enabled for online transaction.</span>
                        <button
                          type="button"
                          className="pay-cards-know-btn"
                          aria-expanded={cardKnowMore}
                          onClick={() => setCardKnowMore((v) => !v)}
                        >
                          {cardKnowMore ? 'Hide' : 'Know More'}
                        </button>
                      </div>
                      {cardKnowMore && (
                        <p className="pay-cards-know-body">
                          As per RBI guidelines, online / e-commerce transactions must be enabled in your bank mobile app or net banking card controls before paying.
                        </p>
                      )}
                    </div>

                    <div className="pay-field">
                      <label htmlFor="pay-card-number">Card Number <span className="req-mark" aria-hidden="true">*</span></label>
                      <div className="pay-card-num-wrap">
                        <CreditCard size={16} className="pay-card-num-icon" aria-hidden="true" />
                        <input
                          id="pay-card-number"
                          type="text"
                          inputMode="numeric"
                          autoComplete="cc-number"
                          className="pay-input pay-card-num-input"
                          placeholder="Enter card number"
                          value={cardForm.number}
                          onChange={(e) => setCardForm((c) => ({ ...c, number: formatCardNumber(e.target.value) }))}
                        />
                        {detectedNetwork !== 'CARD' && (
                          <span className="pay-card-detected-tag">{detectedNetwork}</span>
                        )}
                      </div>
                    </div>

                    <div className="pay-cards-meta-row">
                      <div className="pay-field">
                        <label htmlFor="pay-card-mm">Month <span className="req-mark" aria-hidden="true">*</span></label>
                        <select
                          id="pay-card-mm"
                          className="pay-input pay-select"
                          value={cardForm.month}
                          onChange={(e) => setCardForm((c) => ({ ...c, month: e.target.value }))}
                        >
                          <option value="">MM</option>
                          {CARD_MONTHS.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </div>

                      <div className="pay-field">
                        <label htmlFor="pay-card-yy">Year <span className="req-mark" aria-hidden="true">*</span></label>
                        <select
                          id="pay-card-yy"
                          className="pay-input pay-select"
                          value={cardForm.year}
                          onChange={(e) => setCardForm((c) => ({ ...c, year: e.target.value }))}
                        >
                          <option value="">YY</option>
                          {CARD_YEARS.map((y) => (
                            <option key={y} value={y}>20{y}</option>
                          ))}
                        </select>
                      </div>

                      <div className="pay-field">
                        <label htmlFor="pay-card-cvv-new">CVV <span className="req-mark" aria-hidden="true">*</span></label>
                        <div className="pay-cvv-wrap">
                          <input
                            id="pay-card-cvv-new"
                            type="password"
                            inputMode="numeric"
                            autoComplete="cc-csc"
                            className="pay-input pay-cvv-input"
                            placeholder="CVV"
                            maxLength={4}
                            value={cardForm.cvv}
                            onChange={(e) =>
                              setCardForm((c) => ({ ...c, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) }))
                            }
                          />
                          <button
                            type="button"
                            className="pay-cvv-info-btn"
                            aria-label="What is CVV?"
                            aria-expanded={cvvInfoOpen}
                            onClick={() => setCvvInfoOpen((v) => !v)}
                          >
                            <Info size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {cvvInfoOpen && (
                      <p className="pay-cvv-tip">
                        CVV is the 3-digit security code printed on the back of Visa, Mastercard &amp; RuPay cards (4 digits on the front for Amex).
                      </p>
                    )}

                    <button
                      type="button"
                      className={`pay-cards-pay-btn ${isCardFormReady ? 'is-ready' : ''}`}
                      disabled={!isCardFormReady || paying}
                      onClick={() =>
                        submitPayment({
                          method: 'CARD',
                          cardNetwork: detectedNetwork,
                          cardLast4: rawCardDigits.slice(-4),
                          expiryMonth: cardForm.month,
                          expiryYear: cardForm.year,
                        })
                      }
                    >
                      <Lock size={14} aria-hidden="true" />
                      {paying ? 'Processing…' : `Pay ${inr(price.totalDue)}`}
                    </button>
                  </div>
                </div>

                <div className="pay-upi-footer">
                  <span>Your card details are 256-bit encrypted &amp; RBI tokenisation compliant.</span>
                  <span className="pay-upi-powered-sm">PCI-DSS SECURED</span>
                </div>
              </div>
            </section>
          ) : activeView === 'upi' ? (
            <section className="pay-upi-wrap" aria-labelledby="pay-upi-heading">
              <button
                type="button"
                className="pay-all-back"
                onClick={() => {
                  setActiveView('list');
                  clearAlerts();
                }}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                All Payment Options
              </button>

              <div className="pay-card pay-upi-stage">
                <div className="pay-upi-header">
                  <div>
                    <span className="pay-upi-eyebrow">Instant Bank Transfer</span>
                    <h2 id="pay-upi-heading">UPI</h2>
                  </div>
                  <span className="pay-upi-powered">Powered by UPI</span>
                </div>

                <div className="pay-upi-grid">
                  {/* Left Panel: Scan QR & Pay */}
                  <div className="pay-upi-panel pay-upi-qr-panel">
                    <div className="pay-upi-panel-head">
                      <span className="pay-upi-panel-icon" aria-hidden="true">
                        <QrCode size={18} />
                      </span>
                      <div>
                        <h3>Scan QR &amp; Pay</h3>
                        <p>Instant Refund &amp; High Success Rate</p>
                      </div>
                    </div>

                    <div className="pay-upi-qr-stage">
                      <div className="pay-upi-qr-frame">
                        <QrCode
                          className={`pay-upi-qr-svg ${upiQrRevealed ? '' : 'is-blurred'}`}
                          strokeWidth={1.5}
                          aria-label="UPI Scan and Pay QR Code"
                        />
                        {!upiQrRevealed ? (
                          <button type="button" className="pay-qr-btn" onClick={() => setUpiQrRevealed(true)}>
                            View QR
                          </button>
                        ) : null}
                      </div>

                      <div className="pay-upi-qr-meta">
                        <span className="pay-upi-qr-status">
                          {upiQrRevealed
                            ? `Scan with any UPI app to pay ${inr(price.totalDue)}`
                            : 'Click View QR to reveal your booking payment code'}
                        </span>
                        {upiQrRevealed && (
                          <button
                            type="button"
                            className="pay-submit-btn"
                            disabled={paying}
                            onClick={() => submitPayment({ method: 'UPI_QR', providerCode: 'gpay' })}
                          >
                            {paying ? 'Confirming…' : `Confirm UPI Payment · ${inr(price.totalDue)}`}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="pay-upi-badges">
                      {upiApps.map((app) => (
                        <span key={app.id} className="pay-upi-pill">{app.label}</span>
                      ))}
                    </div>
                  </div>

                  {/* Divider */}
                  <div className="pay-upi-or" aria-hidden="true">
                    <span>OR</span>
                  </div>

                  {/* Right Panel: Share Payment Link */}
                  <div className="pay-upi-panel pay-upi-link-panel">
                    <div className="pay-upi-panel-head">
                      <span className="pay-upi-panel-icon" aria-hidden="true">
                        <Share2 size={18} />
                      </span>
                      <div>
                        <div className="pay-upi-title-row">
                          <h3>Share Payment Link</h3>
                          <span className="pay-upi-new-badge">NEW</span>
                        </div>
                        <p>Request payment directly via a secure link</p>
                      </div>
                    </div>

                    <p className="pay-upi-npci-note">
                      Payments via UPI ID are discontinued as per latest NPCI guidelines — you can still request money by sharing the payment link.
                    </p>

                    <ul className="pay-upi-checklist">
                      <li>
                        <CheckCircle2 size={15} aria-hidden="true" />
                        <span>
                          Link for payment of <strong>{inr(price.totalDue)}</strong> will be valid for 10 minutes.
                        </span>
                      </li>
                      <li>
                        <CheckCircle2 size={15} aria-hidden="true" />
                        <span>Any offer you apply will also be valid under the same terms and benefits.</span>
                      </li>
                    </ul>

                    {!shareLinkData ? (
                      <button
                        type="button"
                        className="pay-submit-btn pay-upi-share-cta"
                        disabled={shareLinkBusy}
                        onClick={handleGenerateShareLink}
                      >
                        <Share2 size={15} aria-hidden="true" />
                        {shareLinkBusy ? 'Generating Link…' : 'Share Payment Link'}
                      </button>
                    ) : (
                      <div className="pay-upi-share-box">
                        <div className="pay-upi-share-url">
                          <code>{shareLinkData.url}</code>
                          <button type="button" className="pay-upi-copy-btn" onClick={handleCopyShareLink}>
                            {linkCopied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                            {linkCopied ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <button
                          type="button"
                          className="pay-submit-btn pay-upi-share-cta"
                          disabled={paying}
                          onClick={() => submitPayment({ method: 'UPI_LINK' })}
                        >
                          {paying ? 'Confirming…' : `Confirm Link Payment · ${inr(price.totalDue)}`}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pay-upi-footer">
                  <div className="pay-upi-footer-apps">
                    <span>All UPI apps supported</span>
                    <div className="pay-upi-badges">
                      {upiApps.map((app) => (
                        <span key={app.id} className="pay-upi-pill">{app.label}</span>
                      ))}
                    </div>
                    <span className="pay-upi-more">&amp; more</span>
                  </div>
                  <span className="pay-upi-powered-sm">UPI · NPCI</span>
                </div>
              </div>
            </section>
          ) : (
            <section className="pay-card" aria-labelledby="pay-options-h">
              <div className="pay-options-head">
                <h2 id="pay-options-h">Payment Options</h2>
              </div>

              {PAYMENT_SECTIONS.map(({ id, title, subtitle, Icon, badge }) => (
                <div key={id} className="pay-option-group">
                  <button
                    type="button"
                    className="pay-option-row"
                    onClick={() => {
                      clearAlerts();
                      setActiveView(id);
                    }}
                  >
                    <span className="pay-option-left">
                      <span className="pay-option-icon" aria-hidden="true">
                        <Icon size={19} />
                      </span>
                      <span>
                        <span className="pay-option-title">{title}</span>
                        <span className="pay-option-sub">{subtitle}</span>
                      </span>
                    </span>
                    <span className="pay-option-right">
                      {badge && <span className="pay-pill-emi">{badge}</span>}
                      <ChevronRight size={18} aria-hidden="true" />
                    </span>
                  </button>
                </div>
              ))}
            </section>
          )}
        </div>

        {/* ================= RIGHT SIDEBAR ================= */}
        <aside className="pay-right" aria-label="Total due and Scan to Pay">
          <section className="pay-card" aria-labelledby="pay-total-h">
            <div className="pay-total-head">
              <h2 id="pay-total-h">Total Due</h2>
              <span className="pay-total-amount">{inr(price.totalDue)}</span>
            </div>
            <div className="pay-breakup">
              {(price.items ?? []).map((item) => (
                <div
                  key={item.id}
                  className={`pay-breakup-row ${item.type === 'discount' ? 'is-discount' : ''}`}
                >
                  <span>{item.label}</span>
                  <strong>{item.type === 'discount' ? `- ${inr(item.amount)}` : inr(item.amount)}</strong>
                </div>
              ))}
            </div>
          </section>

          {activeView !== 'upi' && (
            <section className="pay-card pay-qr-card" aria-labelledby="pay-qr-h">
              <div className="pay-qr-copy">
                <h3 id="pay-qr-h">Scan to Pay</h3>
                <p>Instant Refund &amp; High Success Rate</p>
                <div className="pay-upi-badges">
                  {upiApps.map((app) => (
                    <span key={app.id} className="pay-upi-pill">{app.label}</span>
                  ))}
                </div>
                {qrRevealed && (
                  <button
                    type="button"
                    className="pay-upi-link-btn"
                    style={{ marginTop: 10 }}
                    disabled={paying}
                    onClick={() => submitPayment({ method: 'UPI_QR' })}
                  >
                    {paying ? 'Confirming…' : 'Confirm QR Payment'}
                  </button>
                )}
              </div>

              <div className="pay-qr-box">
                <QrCode
                  className={`pay-qr-pattern ${qrRevealed ? '' : 'is-blurred'}`}
                  strokeWidth={1.5}
                  aria-label="UPI QR Code"
                />
                {!qrRevealed ? (
                  <button type="button" className="pay-qr-btn" onClick={() => setQrRevealed(true)}>
                    View QR
                  </button>
                ) : null}
              </div>
            </section>
          )}
        </aside>
      </div>

      {/* Bottom Trust & Compliance Bar */}
      <footer className="pay-trust-bar" aria-label="Payment security">
        <div className="pay-trust-brand">
          <span className="pay-trust-shield" aria-hidden="true">
            <ShieldCheck size={20} />
          </span>
          <div>
            <strong>TriponX is Secured</strong>
            <span>100% RBI Compliant</span>
          </div>
        </div>

        <div className="pay-trust-badges">
          {SECURITY_BADGES.map((badge) => (
            <span key={badge} className="pay-trust-pill">{badge}</span>
          ))}
        </div>

        <p className="pay-trust-terms">
          By continuing to pay, I understand and agree with the{' '}
          <strong>Terms of Service</strong>, <strong>Privacy Policy</strong> and{' '}
          <strong>User Agreement</strong> of TriponX.
        </p>
      </footer>
    </div>
  );
}
