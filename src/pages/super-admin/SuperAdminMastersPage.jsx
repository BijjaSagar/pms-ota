// PL22 — Masters:
// 5 master groups: Property categories & types, Rooms, Property, Rules, Company & plans.
// Entry editor: Code (lowercase letters, digits, hyphen; immutable after creation), Label (2-60 chars),
// Description (optional), Order (number), In use (count, read-only), Add entry & Retire (no delete for entries in use).
import { useState } from 'react';
import { Archive, Database, Plus, RotateCcw, Trash2 } from 'lucide-react';
import SuperAdminShell, { useSaToast } from './SuperAdminShell.jsx';

const MASTER_GROUPS = [
  { id: 'property-types', label: 'Property categories & types', subLists: ['Property categories (2)', 'Property types (14)'] },
  { id: 'rooms', label: 'Rooms', subLists: ['Room types', 'Room views', 'Size units', 'Bed types', 'Meal options', 'Room amenities'] },
  { id: 'property', label: 'Property', subLists: ['Amenity categories (24)', 'Cuisines', 'Dining modes', 'Vehicle types', 'Notice categories', 'Photo tags'] },
  { id: 'rules', label: 'Rules', subLists: ['Identity proofs', 'Extra bed types', 'Infant food', 'Pet types', 'Cancellation policies'] },
  { id: 'company', label: 'Company & plans', subLists: ['Company types', 'Inclusion categories', 'Inclusions', 'Documents'] },
];

const INITIAL_ENTRIES = {
  'property-types': [
    { id: 'm-1', subList: 'Property categories (2)', code: 'hotels-resorts', label: 'Hotels & Resorts', description: 'Serviced hotels, resorts, and heritage stays', order: 1, inUse: 84, retired: false },
    { id: 'm-2', subList: 'Property categories (2)', code: 'homes-villas', label: 'Homes & Villas', description: 'Homestays, cottages, apartments, and private villas', order: 2, inUse: 41, retired: false },
    { id: 'm-3', subList: 'Property types (14)', code: 'boutique-hotel', label: 'Boutique Hotel', description: 'Design-led independent hotels', order: 1, inUse: 28, retired: false },
    { id: 'm-4', subList: 'Property types (14)', code: 'heritage-haveli', label: 'Heritage Haveli', description: 'Restored historic residences', order: 2, inUse: 9, retired: false },
    { id: 'm-5', subList: 'Property types (14)', code: 'capsule-pod', label: 'Capsule Pod', description: 'Compact transit pods', order: 14, inUse: 0, retired: false },
  ],
  rooms: [
    { id: 'm-6', subList: 'Room types', code: 'deluxe-room', label: 'Deluxe Room', description: 'Standard upgraded guest room', order: 1, inUse: 112, retired: false },
    { id: 'm-7', subList: 'Room views', code: 'sea-view', label: 'Sea View', description: 'Unobstructed view of the ocean or beach', order: 1, inUse: 34, retired: false },
    { id: 'm-8', subList: 'Bed types', code: 'king-bed', label: 'King Bed', description: '72 × 78 inch double bed', order: 1, inUse: 98, retired: false },
    { id: 'm-9', subList: 'Meal options', code: 'cp-breakfast', label: 'Room with Breakfast (CP)', description: 'Continental or buffet breakfast included', order: 2, inUse: 91, retired: false },
  ],
  property: [
    { id: 'm-10', subList: 'Amenity categories (24)', code: 'basic-facilities', label: 'Basic Facilities', description: 'Wi-Fi, power backup, elevator, housekeeping', order: 1, inUse: 125, retired: false },
    { id: 'm-11', subList: 'Cuisines', code: 'coastal-indian', label: 'Coastal Indian', description: 'Konkan, Goan, Malabar, and Mangalorean', order: 3, inUse: 22, retired: false },
    { id: 'm-12', subList: 'Photo tags', code: 'facade-exterior', label: 'Facade & Exterior', description: 'Building exterior and arrival driveway', order: 1, inUse: 119, retired: false },
  ],
  rules: [
    { id: 'm-13', subList: 'Identity proofs', code: 'aadhaar-card', label: 'Aadhaar Card', description: 'Government-issued Indian ID', order: 1, inUse: 125, retired: false },
    { id: 'm-14', subList: 'Cancellation policies', code: 'free-48h', label: 'Free cancellation up to 48 hours', description: 'Full refund if cancelled ≥ 48h prior to check-in', order: 1, inUse: 76, retired: false },
  ],
  company: [
    { id: 'm-15', subList: 'Company types', code: 'pvt-ltd', label: 'Private Limited Company', description: 'Registered under Companies Act', order: 1, inUse: 62, retired: false },
    { id: 'm-16', subList: 'Documents', code: 'gst-certificate', label: 'GST Registration Certificate', description: 'Mandatory for GST-registered properties', order: 2, inUse: 94, retired: false },
  ],
};

const CODE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export default function SuperAdminMastersPage() {
  const [toast, setToast] = useSaToast();
  const [group, setGroup] = useState(MASTER_GROUPS[0].id);
  const [subListFilter, setSubListFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [entriesByGroup, setEntriesByGroup] = useState(INITIAL_ENTRIES);

  const activeGroupObj = MASTER_GROUPS.find((g) => g.id === group) || MASTER_GROUPS[0];
  const [form, setForm] = useState({
    subList: activeGroupObj.subLists[0],
    code: '',
    label: '',
    description: '',
    order: '1',
  });
  const [error, setError] = useState('');

  const handleGroupChange = (nextGroupId) => {
    setGroup(nextGroupId);
    setSubListFilter('ALL');
    const obj = MASTER_GROUPS.find((g) => g.id === nextGroupId);
    setForm((f) => ({ ...f, subList: obj?.subLists[0] || '' }));
    setError('');
  };

  const handleAdd = (e) => {
    e.preventDefault();
    setError('');
    const code = form.code.trim();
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

    const currentList = entriesByGroup[group] || [];
    if (currentList.some((item) => item.code === code)) {
      setError(`Code "${code}" already exists in this group.`);
      return;
    }

    const created = {
      id: `m-${Date.now()}`,
      subList: form.subList || activeGroupObj.subLists[0],
      code,
      label,
      description: form.description.trim(),
      order,
      inUse: 0,
      retired: false,
    };

    setEntriesByGroup((prev) => ({
      ...prev,
      [group]: [...(prev[group] || []), created].sort((a, b) => a.order - b.order),
    }));
    setForm((f) => ({ ...f, code: '', label: '', description: '', order: String(order + 1) }));
    setToast(`Added master entry "${label}" (${code}).`);
  };

  const handleToggleRetire = (item) => {
    setEntriesByGroup((prev) => ({
      ...prev,
      [group]: prev[group].map((row) => (row.id === item.id ? { ...row, retired: !row.retired } : row)),
    }));
    setToast(item.retired ? `Restored "${item.label}".` : `Retired "${item.label}" — hidden for new listings, kept where already in use.`);
  };

  const handleDelete = (item) => {
    if (item.inUse > 0) {
      setToast('Cannot delete an entry currently in use by properties. Retire it instead.', 'error');
      return;
    }
    setEntriesByGroup((prev) => ({
      ...prev,
      [group]: prev[group].filter((row) => row.id !== item.id),
    }));
    setToast(`Deleted unused entry "${item.label}".`);
  };

  const rows = (entriesByGroup[group] || []).filter((r) => {
    if (subListFilter !== 'ALL' && r.subList !== subListFilter) return false;
    if (!search.trim()) return true;
    return `${r.code} ${r.label} ${r.description} ${r.subList}`.toLowerCase().includes(search.trim().toLowerCase());
  });

  return (
    <SuperAdminShell
      active="masters"
      crumbs={[{ label: 'Super Admin' }, { label: 'Masters' }]}
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search code, label, or sub-list…"
      helpText="Manage platform master reference lists. Codes are immutable once created, and entries in use can only be retired, never deleted."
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
              <button type="submit" className="sa-primary-btn"><Plus size={14} aria-hidden="true" /> Add Entry</button>
            </div>
          </form>
        </section>

        <section className="sa-card sa-table-card">
          <div className="sa-card-head">
            <h2>{activeGroupObj.label}</h2>
            <p>Entries in use cannot be deleted — retire them to hide from new listings while preserving existing data.</p>
          </div>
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
                    <tr key={r.id}>
                      <td className="sa-mono">{r.code}</td>
                      <td>
                        <strong>{r.label}</strong>
                        <div className="sa-muted-text">{r.subList}{r.description ? ` · ${r.description}` : ''}</div>
                      </td>
                      <td className="sa-mono">{r.order}</td>
                      <td className="sa-mono">{r.inUse} properties</td>
                      <td>
                        <span className={`sa-pill ${r.retired ? 'sa-pill-muted' : 'sa-pill-green'}`}>
                          {r.retired ? 'RETIRED' : 'ACTIVE'}
                        </span>
                      </td>
                      <td>
                        <div className="sa-inline-actions">
                          <button type="button" className="sa-secondary-btn" onClick={() => handleToggleRetire(r)}>
                            {r.retired ? <><RotateCcw size={12} /> Restore</> : <><Archive size={12} /> Retire</>}
                          </button>
                          {r.inUse === 0 && (
                            <button type="button" className="sa-danger-btn" onClick={() => handleDelete(r)} aria-label={`Delete ${r.label}`}>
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
        </section>
      </div>
    </SuperAdminShell>
  );
}
