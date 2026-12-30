// PL25 — Site content:
// Pages table (Title, Kind, Language, State [draft, waiting, published], Starts, Ends, Changed by)
// + Page editor (Kind: Banner / City page / Offer / Help article / Legal page, Title & unique Address,
// Text & pictures with required alt text, SEO Title max 60 / Description max 155, Publish from/until,
// buttons: Save draft, Preview, Send for approval, Publish [Legal pages enforce second-person approval]).
import { useState } from 'react';
import { CheckCircle2, Eye, FileText, Image as ImageIcon, Send, ShieldCheck, X } from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import { useSuperAdminAuth } from '../../lib/context/SuperAdminAuthContext.jsx';

const KINDS = ['Banner', 'City page', 'Offer', 'Help article', 'Legal page'];
const LANGUAGES = ['English (en)', 'Hindi (hi)', 'Marathi (mr)', 'Tamil (ta)'];

const INITIAL_PAGES = [
  {
    id: 'pg-1',
    title: 'Goa Winter Escapes — Handpicked Stays',
    kind: 'City page',
    address: '/destinations/goa-winter-escapes',
    language: 'English (en)',
    state: 'PUBLISHED',
    starts: '2026-11-15',
    ends: '2027-02-28',
    changedBy: 'Priya Menon',
    body: 'Discover curated beachside villas, boutique heritage homes, and serene resorts across North and South Goa.',
    imageUrl: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800',
    imageAlt: 'Palm-lined Goa beach at golden hour',
    seoTitle: 'Goa Winter Stays & Boutique Resorts | TriponX',
    seoDesc: 'Book handpicked Goa resorts, beach villas, and heritage homestays with instant confirmation on TriponX.',
  },
  {
    id: 'pg-2',
    title: 'Traveller Cancellation & Refund Terms',
    kind: 'Legal page',
    address: '/legal/cancellation-refund-terms',
    language: 'English (en)',
    state: 'WAITING',
    starts: '2027-01-01',
    ends: '',
    changedBy: 'Neha Shah',
    body: 'Refunds are processed back to the original payment method within 5–7 working days after cancellation.',
    imageUrl: '',
    imageAlt: '',
    seoTitle: 'Cancellation & Refund Terms | TriponX',
    seoDesc: 'Official TriponX policy on hotel cancellations, regional waivers, and refund timelines.',
  },
  {
    id: 'pg-3',
    title: 'New Year Flat 15% Off Banner',
    kind: 'Banner',
    address: '/offers/new-year-2027',
    language: 'English (en)',
    state: 'DRAFT',
    starts: '',
    ends: '',
    changedBy: 'Super Admin',
    body: 'Celebrate 2027 with flat 15% off on luxury retreats across India.',
    imageUrl: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800',
    imageAlt: 'Resort swimming pool illuminated at dusk',
    seoTitle: 'New Year 2027 Hotel Deals | TriponX',
    seoDesc: 'Save flat 15% on curated boutique stays and resorts for New Year 2027.',
  },
];

const EMPTY_FORM = {
  id: null,
  kind: 'City page',
  title: '',
  address: '',
  language: 'English (en)',
  body: '',
  imageUrl: '',
  imageAlt: '',
  seoTitle: '',
  seoDesc: '',
  starts: '',
  ends: '',
};

export default function SuperAdminSiteContentPage() {
  const { admin } = useSuperAdminAuth();
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const [pages, setPages] = useState(INITIAL_PAGES);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);

  const adminName = admin?.fullName || admin?.name || 'Super Admin';
  const isLegal = form.kind === 'Legal page';

  const loadForEdit = (pg) => {
    setForm({
      id: pg.id,
      kind: pg.kind,
      title: pg.title,
      address: pg.address,
      language: pg.language,
      body: pg.body,
      imageUrl: pg.imageUrl || '',
      imageAlt: pg.imageAlt || '',
      seoTitle: pg.seoTitle || '',
      seoDesc: pg.seoDesc || '',
      starts: pg.starts || '',
      ends: pg.ends || '',
    });
    setError('');
  };

  const validate = () => {
    if (form.title.trim().length < 3) return 'Enter a title (at least 3 characters).';
    if (!form.address.trim().startsWith('/')) return 'Address must be a unique URL path starting with "/" (e.g. /destinations/coorg).';
    const duplicate = pages.some((p) => p.address.toLowerCase() === form.address.trim().toLowerCase() && p.id !== form.id);
    if (duplicate) return 'Address is already used by another page. Choose a unique URL path.';
    if (form.imageUrl.trim() && form.imageAlt.trim().length < 4) return 'Picture alt description is required whenever a picture is included.';
    if (form.seoTitle.length > 60) return 'SEO Title must be 60 characters or fewer.';
    if (form.seoDesc.length > 155) return 'SEO Description must be 155 characters or fewer.';
    if (form.starts && form.ends && form.ends < form.starts) return 'Publish until date must be on or after Publish from date.';
    return '';
  };

  const persist = (targetState) => {
    const err = validate();
    if (err) { setError(err); return; }
    setError('');

    if (targetState === 'PUBLISHED' && isLegal) {
      setError('Legal pages require second-person approval. Click "Send for approval" instead.');
      return;
    }

    const entry = {
      id: form.id || `pg-${Date.now()}`,
      kind: form.kind,
      title: form.title.trim(),
      address: form.address.trim(),
      language: form.language,
      state: targetState,
      starts: form.starts,
      ends: form.ends,
      changedBy: adminName,
      body: form.body.trim(),
      imageUrl: form.imageUrl.trim(),
      imageAlt: form.imageAlt.trim(),
      seoTitle: form.seoTitle.trim(),
      seoDesc: form.seoDesc.trim(),
    };

    setPages((prev) => (form.id ? prev.map((p) => (p.id === form.id ? entry : p)) : [entry, ...prev]));
    setForm(EMPTY_FORM);
    if (targetState === 'DRAFT') setToast(`Saved "${entry.title}" as draft.`);
    if (targetState === 'WAITING') setToast(`Sent "${entry.title}" for second-person approval (PL08).`);
    if (targetState === 'PUBLISHED') setToast(`Published "${entry.title}" live.`);
  };

  const filtered = pages.filter((p) =>
    `${p.title} ${p.kind} ${p.address} ${p.language} ${p.state}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <SuperAdminShell
      active="content"
      crumbs={[{ label: 'Super Admin' }, { label: 'Site Content' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search title, kind, or URL path…"
      helpText="Manage banners, city pages, offers, help articles, and legal pages. Legal pages always require second-person approval."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Site Content</h1>
          <p className="sa-queue-sub">Publish banners, city guides, offers, help articles, and four-eyes legal pages.</p>
        </div>
        <button type="button" className="sa-secondary-btn" onClick={() => { setForm(EMPTY_FORM); setError(''); }}>
          + New Content Page
        </button>
      </section>

      <div className="sa-split-layout">
        <section className="sa-card sa-table-card">
          <div className="sa-card-head">
            <h2>Pages ({filtered.length})</h2>
            <p>Click any row to edit, preview, or update its publish window.</p>
          </div>
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Kind</th>
                  <th>Language</th>
                  <th>State</th>
                  <th>Starts / Ends</th>
                  <th>Changed by</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr
                    key={p.id}
                    className={form.id === p.id ? 'is-selected' : ''}
                    style={{ cursor: 'pointer' }}
                    onClick={() => loadForEdit(p)}
                  >
                    <td>
                      <strong>{p.title}</strong>
                      <div className="sa-mono sa-muted-text">{p.address}</div>
                    </td>
                    <td>{p.kind}</td>
                    <td>{p.language}</td>
                    <td>
                      <span className={`sa-pill ${p.state === 'PUBLISHED' ? 'sa-pill-green' : p.state === 'WAITING' ? 'sa-pill-warm' : 'sa-pill-muted'}`}>
                        {p.state}
                      </span>
                    </td>
                    <td className="sa-mono">
                      {p.starts || 'Immediate'} → {p.ends || 'No end'}
                    </td>
                    <td>{p.changedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2><FileText size={16} aria-hidden="true" /> {form.id ? 'Edit Page' : 'Create Page'}</h2>
            <p>Leave publish dates empty to publish immediately with no end date.</p>
          </div>
          {error && <div className="sa-form-error" role="alert">{error}</div>}
          <div className="sa-form-grid">
            <label className="sa-field">
              <span>Kind <strong className="sa-req">*</strong></span>
              <select value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}>
                {KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
              </select>
            </label>
            <label className="sa-field">
              <span>Language <strong className="sa-req">*</strong></span>
              <select value={form.language} onChange={(e) => setForm((f) => ({ ...f, language: e.target.value }))}>
                {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>
            <label className="sa-field sa-field-full">
              <span>Title <strong className="sa-req">*</strong></span>
              <input type="text" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} placeholder="Page headline" />
            </label>
            <label className="sa-field sa-field-full">
              <span>Unique Address (URL path) <strong className="sa-req">*</strong></span>
              <input type="text" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} placeholder="/destinations/coorg-retreats" />
            </label>
            <label className="sa-field sa-field-full">
              <span>Text content</span>
              <textarea rows={3} value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} placeholder="Write the page copy…" />
            </label>
            <label className="sa-field">
              <span><ImageIcon size={12} aria-hidden="true" /> Picture URL (optional)</span>
              <input type="url" value={form.imageUrl} onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))} placeholder="https://…" />
            </label>
            <label className="sa-field">
              <span>Picture Alt Description {form.imageUrl.trim() && <strong className="sa-req">*</strong>}</span>
              <input type="text" value={form.imageAlt} onChange={(e) => setForm((f) => ({ ...f, imageAlt: e.target.value }))} placeholder="Required when picture is set" />
            </label>
            <label className="sa-field sa-field-full">
              <span>SEO Title ({form.seoTitle.length}/60)</span>
              <input type="text" maxLength={60} value={form.seoTitle} onChange={(e) => setForm((f) => ({ ...f, seoTitle: e.target.value }))} placeholder="Max 60 characters" />
            </label>
            <label className="sa-field sa-field-full">
              <span>SEO Description ({form.seoDesc.length}/155)</span>
              <textarea rows={2} maxLength={155} value={form.seoDesc} onChange={(e) => setForm((f) => ({ ...f, seoDesc: e.target.value }))} placeholder="Max 155 characters" />
            </label>
            <label className="sa-field">
              <span>Publish from (optional)</span>
              <input type="date" value={form.starts} onChange={(e) => setForm((f) => ({ ...f, starts: e.target.value }))} />
            </label>
            <label className="sa-field">
              <span>Publish until (optional)</span>
              <input type="date" min={form.starts || undefined} value={form.ends} onChange={(e) => setForm((f) => ({ ...f, ends: e.target.value }))} />
            </label>

            {isLegal && (
              <div className="sa-field-full sa-impact-box">
                <ShieldCheck size={15} aria-hidden="true" />
                <div>
                  <strong>Legal page protection</strong>
                  <p>Legal pages cannot be published directly. Send for second-person approval in PL08.</p>
                </div>
              </div>
            )}

            <div className="sa-form-actions sa-field-full" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="sa-secondary-btn" onClick={() => persist('DRAFT')}>Save draft</button>
              <button type="button" className="sa-secondary-btn" onClick={() => setPreviewOpen(true)}><Eye size={13} aria-hidden="true" /> Preview</button>
              <button type="button" className="sa-secondary-btn" onClick={() => persist('WAITING')}><Send size={13} aria-hidden="true" /> Send for approval</button>
              <button type="button" className="sa-primary-btn" disabled={isLegal} onClick={() => persist('PUBLISHED')}>
                <CheckCircle2 size={14} aria-hidden="true" /> Publish
              </button>
            </div>
          </div>
        </section>
      </div>

      {previewOpen && (
        <div className="sa-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sa-content-preview-title">
          <div className="sa-modal">
            <div className="sa-modal-head">
              <h2 id="sa-content-preview-title">Preview · {form.kind}</h2>
              <button type="button" className="sa-icon-btn" aria-label="Close" onClick={() => setPreviewOpen(false)}><X size={16} /></button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <span className="sa-mono sa-muted-text">{form.address || '/untitled'} · {form.language}</span>
              <h3 style={{ margin: 0 }}>{form.title || 'Untitled page'}</h3>
              {form.imageUrl && (
                <img src={form.imageUrl} alt={form.imageAlt || 'Preview'} style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 10 }} />
              )}
              <p style={{ margin: 0, lineHeight: 1.5 }}>{form.body || 'No body copy yet.'}</p>
              <div className="sa-review-detail-box">
                <strong>SEO Snippet Preview</strong>
                <div style={{ color: 'var(--accent)', fontWeight: 600 }}>{form.seoTitle || form.title || 'Page Title'}</div>
                <div className="sa-muted-text">{form.seoDesc || 'No meta description set.'}</div>
              </div>
            </div>
          </div>
        </div>
      )}
    </SuperAdminShell>
  );
}
