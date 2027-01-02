// PL25 — Site content (100% live from /api/v1/super-admin/config/site-content):
// Pages table + Page editor (Banner / City page / Offer / Help article / Legal page)
// Legal pages enforce second-person approval (cannot publish directly).
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, FileText, Image as ImageIcon, Send, ShieldCheck, Trash2, X } from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import {
  deleteSiteContent,
  listSiteContent,
  upsertSiteContent,
} from '../../lib/api/superAdminConfig.js';
import {
  SaErrorBlock,
  SaLoadingBlock,
  errorText,
  isAbort,
  useDebounced,
} from './superAdminCommon.jsx';

const KINDS = ['Banner', 'City page', 'Offer', 'Help article', 'Legal page'];
const LANGUAGES = ['English (en)', 'Hindi (hi)', 'Marathi (mr)', 'Tamil (ta)'];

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
  const [toast, setToast] = useSaToast();
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 250);
  const [state, setState] = useState({ items: [], loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  const isLegal = form.kind === 'Legal page';

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    listSiteContent({ q }, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setState({ items: data?.items ?? [], loading: false, error: null });
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || isAbort(err)) return;
        setState((s) => ({ ...s, loading: false, error: err }));
      });
    return () => controller.abort();
  }, [q, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const loadForEdit = (pg) => {
    setForm({
      id: pg.id,
      kind: pg.kind,
      title: pg.title,
      address: pg.address,
      language: pg.language,
      body: pg.body || '',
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
    if (form.imageUrl.trim() && form.imageAlt.trim().length < 4) return 'Picture alt description is required whenever a picture is included.';
    if (form.seoTitle.length > 60) return 'SEO Title must be 60 characters or fewer.';
    if (form.seoDesc.length > 155) return 'SEO Description must be 155 characters or fewer.';
    if (form.starts && form.ends && form.ends < form.starts) return 'Publish until date must be on or after Publish from date.';
    return '';
  };

  const persist = async (targetState) => {
    if (saving) return;
    const err = validate();
    if (err) { setError(err); return; }
    if (targetState === 'PUBLISHED' && isLegal) {
      setError('Legal pages require second-person approval. Click "Send for approval" instead.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await upsertSiteContent({
        ...(form.id ? { id: form.id } : {}),
        kind: form.kind,
        title: form.title.trim(),
        address: form.address.trim(),
        language: form.language,
        state: targetState,
        body: form.body.trim(),
        imageUrl: form.imageUrl.trim() || undefined,
        imageAlt: form.imageAlt.trim() || undefined,
        seoTitle: form.seoTitle.trim() || undefined,
        seoDesc: form.seoDesc.trim() || undefined,
        starts: form.starts || undefined,
        ends: form.ends || undefined,
      });
      const title = form.title.trim();
      setForm(EMPTY_FORM);
      if (targetState === 'DRAFT') setToast(`Saved "${title}" as draft.`);
      if (targetState === 'WAITING') setToast(`Sent "${title}" for second-person approval (PL08).`);
      if (targetState === 'PUBLISHED') setToast(`Published "${title}" live.`);
      reload();
    } catch (apiErr) {
      setError(errorText(apiErr, 'Could not save site content page.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (pg, e) => {
    e.stopPropagation();
    try {
      await deleteSiteContent(pg.id);
      if (form.id === pg.id) setForm(EMPTY_FORM);
      setToast(`Deleted "${pg.title}".`);
      reload();
    } catch (apiErr) {
      setToast(errorText(apiErr, 'Could not delete page.'), 'error');
    }
  };

  const pages = state.items;

  return (
    <SuperAdminShell
      active="content"
      crumbs={[{ label: 'Super Admin' }, { label: 'Site Content' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search title, kind, or URL path…"
      onRefresh={reload}
      helpText="Manage banners, city pages, offers, help articles, and legal pages in PostgreSQL. Legal pages always require second-person approval."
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
            <h2>Pages ({pages.length})</h2>
            <p>Click any row to edit, preview, or update its publish window.</p>
          </div>
          {state.error && pages.length === 0 ? (
            <SaErrorBlock message={errorText(state.error, 'Could not load site content.')} onRetry={reload} />
          ) : state.loading && pages.length === 0 ? (
            <SaLoadingBlock label="Loading site content pages…" />
          ) : (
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
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {pages.length === 0 ? (
                    <tr><td colSpan={7} className="sa-empty-cell">No site content pages yet. Create one on the right.</td></tr>
                  ) : pages.map((p) => (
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
                      <td>
                        <button
                          type="button"
                          className="sa-danger-btn"
                          aria-label={`Delete ${p.title}`}
                          onClick={(e) => handleDelete(p, e)}
                        >
                          <Trash2 size={12} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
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
              <button type="button" className="sa-secondary-btn" disabled={saving} onClick={() => persist('DRAFT')}>Save draft</button>
              <button type="button" className="sa-secondary-btn" onClick={() => setPreviewOpen(true)}><Eye size={13} aria-hidden="true" /> Preview</button>
              <button type="button" className="sa-secondary-btn" disabled={saving} onClick={() => persist('WAITING')}><Send size={13} aria-hidden="true" /> Send for approval</button>
              <button type="button" className="sa-primary-btn" disabled={isLegal || saving} onClick={() => persist('PUBLISHED')}>
                <CheckCircle2 size={14} aria-hidden="true" /> {saving ? 'Saving…' : 'Publish'}
              </button>
            </div>
          </div>
        </section>
      </div>

      {previewOpen && (
        <div className="sa-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sa-content-preview-title" onMouseDown={() => setPreviewOpen(false)}>
          <div className="sa-modal" onMouseDown={(e) => e.stopPropagation()}>
            <div className="sa-modal-head">
              <h2 id="sa-content-preview-title">Preview · {form.kind}</h2>
              <button type="button" className="sa-modal-close" aria-label="Close" onClick={() => setPreviewOpen(false)}><X size={16} /></button>
            </div>
            <div className="sa-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <span className="sa-mono sa-muted-text">{form.address || '/untitled'} · {form.language}</span>
              <h3 style={{ margin: 0 }}>{form.title || 'Untitled page'}</h3>
              {form.imageUrl && (
                <img src={form.imageUrl} alt={form.imageAlt || 'Preview'} style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 10 }} />
              )}
              <p style={{ margin: 0, lineHeight: 1.5 }}>{form.body || 'No body copy yet.'}</p>
            </div>
          </div>
        </div>
      )}
    </SuperAdminShell>
  );
}
