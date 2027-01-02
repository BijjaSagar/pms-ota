// PL22 — Masters (100% live from /api/v1/super-admin/config/masters):
// 5 master groups backed by PostgreSQL: property_categories, property_types, master_options,
// amenity_categories, room_amenities, and inclusions.
import { useCallback, useEffect, useState } from 'react';
import { Archive, Database, Plus, RotateCcw, Trash2 } from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';
import {
  createMasterEntry,
  deleteMasterEntry,
  listMasters,
  toggleMasterEntry,
} from '../../lib/api/superAdminConfig.js';
import {
  SaErrorBlock,
  SaLoadingBlock,
  errorText,
  isAbort,
  useDebounced,
} from './superAdminCommon.jsx';

const MASTER_GROUPS = [
  { id: 'property-types', label: 'Property categories & types', subLists: ['Property categories', 'Property types'] },
  { id: 'rooms', label: 'Rooms', subLists: ['Room types', 'Room views', 'Size units', 'Bed types', 'Meal options', 'Room amenities'] },
  { id: 'property', label: 'Property', subLists: ['Amenity categories', 'Cuisines', 'Dining modes', 'Vehicle types', 'Notice categories', 'Photo tags'] },
  { id: 'rules', label: 'Rules', subLists: ['Identity proofs', 'Extra bed types', 'Infant food', 'Pet types', 'Cancellation policies'] },
  { id: 'company', label: 'Company & plans', subLists: ['Company types', 'Inclusion categories', 'Inclusions'] },
];

const CODE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export default function SuperAdminMastersPage() {
  const [toast, setToast] = useSaToast();
  const [group, setGroup] = useState(MASTER_GROUPS[0].id);
  const [subListFilter, setSubListFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 250);
  const [state, setState] = useState({ items: [], loading: true, error: null });
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState('');

  const activeGroupObj = MASTER_GROUPS.find((g) => g.id === group) || MASTER_GROUPS[0];
  const [form, setForm] = useState({
    subList: activeGroupObj.subLists[0],
    code: '',
    label: '',
    description: '',
    order: '1',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    listMasters({ group, subList: subListFilter, q }, { signal: controller.signal })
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
  }, [group, subListFilter, q, reloadKey]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  const handleGroupChange = (nextGroupId) => {
    setGroup(nextGroupId);
    setSubListFilter('ALL');
    const obj = MASTER_GROUPS.find((g) => g.id === nextGroupId);
    setForm((f) => ({ ...f, subList: obj?.subLists[0] || '' }));
    setError('');
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (saving) return;
    setError('');
    const code = form.code.trim().toLowerCase();
    const label = form.label.trim();
    const order = Number(form.order);

    if (!CODE_RE.test(code)) {
      setError('Code must use only lowercase letters, digits, and hyphens (e.g. garden-villa).');
      return;
    }
    if (label.length < 2 || label.length > 60) {
      setError('Label must be 2 to 60 characters.');
      return;
    }
    if (!Number.isInteger(order) || order < 0) {
      setError('Order must be a whole number (0 or greater).');
      return;
    }

    setSaving(true);
    try {
      await createMasterEntry({
        group,
        subList: form.subList || activeGroupObj.subLists[0],
        code,
        label,
        description: form.description.trim() || undefined,
        order,
      });
      setForm((f) => ({ ...f, code: '', label: '', description: '', order: String(order + 1) }));
      setToast(`Added master entry "${label}" (${code}).`);
      reload();
    } catch (err) {
      setError(errorText(err, 'Could not add master entry.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleRetire = async (item) => {
    setBusyId(item.id);
    try {
      await toggleMasterEntry(item.source, item.id, item.retired);
      setToast(
        item.retired
          ? `Restored "${item.label}".`
          : `Retired "${item.label}" — hidden for new listings, kept where already in use.`,
      );
      reload();
    } catch (err) {
      setToast(errorText(err, 'Could not update entry status.'), 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleDelete = async (item) => {
    if (item.inUse > 0) {
      setToast('Cannot delete an entry currently in use. Retire it instead.', 'error');
      return;
    }
    setBusyId(item.id);
    try {
      await deleteMasterEntry(item.source, item.id);
      setToast(`Deleted unused entry "${item.label}".`);
      reload();
    } catch (err) {
      setToast(errorText(err, 'Could not delete entry.'), 'error');
    } finally {
      setBusyId('');
    }
  };

  const rows = state.items;

  return (
    <SuperAdminShell
      active="masters"
      crumbs={[{ label: 'Super Admin' }, { label: 'Masters' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search code, label, or sub-list…"
      onRefresh={reload}
      helpText="Manage live PostgreSQL master reference lists. Codes are immutable once created, and entries in use can only be retired, never deleted."
      toast={toast}
      onToast={setToast}
    >
      <section className="sa-queue-head">
        <div>
          <h1 className="sa-hero-title">Master Reference Lists</h1>
          <p className="sa-queue-sub">Controlled vocabularies for properties, rooms, amenities, rules, and company plans.</p>
        </div>
        <div className="sa-filter-tabs" role="tablist">
          {MASTER_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={group === g.id}
              className={`sa-filter-tab ${group === g.id ? 'is-active' : ''}`}
              onClick={() => handleGroupChange(g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>
      </section>

      <div className="sa-toolbar">
        <div className="sa-filter-tabs">
          <button type="button" className={`sa-filter-tab ${subListFilter === 'ALL' ? 'is-active' : ''}`} onClick={() => setSubListFilter('ALL')}>
            All sub-lists
          </button>
          {activeGroupObj.subLists.map((sl) => (
            <button key={sl} type="button" className={`sa-filter-tab ${subListFilter === sl ? 'is-active' : ''}`} onClick={() => setSubListFilter(sl)}>
              {sl}
            </button>
          ))}
        </div>
      </div>

      <div className="sa-split-layout">
        <section className="sa-card sa-form-card">
          <div className="sa-card-head">
            <h2><Database size={16} aria-hidden="true" /> Add Entry</h2>
            <p>Code is immutable after creation. Use lowercase letters, digits, and hyphens.</p>
          </div>
          {error && <div className="sa-form-error" role="alert">{error}</div>}
          <form onSubmit={handleAdd} className="sa-form-grid" noValidate>
            <label className="sa-field sa-field-full">
              <span>Sub-list <strong className="sa-req">*</strong></span>
              <select value={form.subList} onChange={(e) => setForm((f) => ({ ...f, subList: e.target.value }))}>
                {activeGroupObj.subLists.map((sl) => <option key={sl} value={sl}>{sl}</option>)}
              </select>
            </label>
            <label className="sa-field">
              <span>Code (immutable) <strong className="sa-req">*</strong></span>
              <input type="text" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toLowerCase() }))} placeholder="e.g. garden-villa" />
            </label>
            <label className="sa-field">
              <span>Order <strong className="sa-req">*</strong></span>
              <input type="number" min="0" value={form.order} onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))} />
            </label>
            <label className="sa-field sa-field-full">
              <span>Label (2–60 chars) <strong className="sa-req">*</strong></span>
              <input type="text" maxLength={60} value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} placeholder="Display name" />
            </label>
            <label className="sa-field sa-field-full">
              <span>Description (optional)</span>
              <textarea rows={2} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Used for types and inclusions…" />
            </label>
            <div className="sa-form-actions sa-field-full">
              <button type="submit" className="sa-primary-btn" disabled={saving}>
                <Plus size={14} aria-hidden="true" /> {saving ? 'Adding…' : 'Add Entry'}
              </button>
            </div>
          </form>
        </section>

        <section className="sa-card sa-table-card">
          <div className="sa-card-head">
            <h2>{activeGroupObj.label} ({rows.length})</h2>
            <p>Entries in use cannot be deleted — retire them to hide from new listings while preserving existing data.</p>
          </div>
          {state.error && rows.length === 0 ? (
            <SaErrorBlock message={errorText(state.error, 'Could not load master lists.')} onRetry={reload} />
          ) : state.loading && rows.length === 0 ? (
            <SaLoadingBlock label="Loading master entries…" />
          ) : (
            <div className="sa-table-wrap">
              <table className="sa-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Label &amp; Sub-list</th>
                    <th>Order</th>
                    <th>In use</th>
                    <th>State</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr><td colSpan={6} className="sa-empty-cell">No entries match your filter.</td></tr>
                  ) : (
                    rows.map((r) => (
                      <tr key={`${r.source}-${r.id}`}>
                        <td className="sa-mono">{r.code}</td>
                        <td>
                          <strong>{r.label}</strong>
                          <div className="sa-muted-text">{r.subList}{r.description ? ` · ${r.description}` : ''}</div>
                        </td>
                        <td className="sa-mono">{r.order}</td>
                        <td className="sa-mono">{r.inUse}</td>
                        <td>
                          <span className={`sa-pill ${r.retired ? 'sa-pill-muted' : 'sa-pill-green'}`}>
                            {r.retired ? 'RETIRED' : 'ACTIVE'}
                          </span>
                        </td>
                        <td>
                          <div className="sa-inline-actions">
                            <button
                              type="button"
                              className="sa-secondary-btn"
                              disabled={busyId === r.id}
                              onClick={() => handleToggleRetire(r)}
                            >
                              {r.retired ? <><RotateCcw size={12} /> Restore</> : <><Archive size={12} /> Retire</>}
                            </button>
                            {r.inUse === 0 && (
                              <button
                                type="button"
                                className="sa-danger-btn"
                                disabled={busyId === r.id}
                                onClick={() => handleDelete(r)}
                                aria-label={`Delete ${r.label}`}
                              >
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </SuperAdminShell>
  );
}
