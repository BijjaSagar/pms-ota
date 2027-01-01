// RM07 Tasks for partners (/rm/tasks): tasks the partner sees in the Partner Hub Action Center.
// Partner and property from the own portfolio, title 3-80, what to do 10-1,000, due tomorrow or later,
// optional Partner Hub page. List: task, partner, due, state (open, seen, done, late). Save / Withdraw.
import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import {
  createTask, day, getChoices, listTasks, TASK_LINK_LABEL, TASK_STATE, todayIst, withdrawTask,
} from '../../lib/api/rmConsole.js';
import TestDeleteButton from '../../components/TestDeleteButton.jsx';
import { rmTestDeleteApi } from '../../lib/api/rmConsole.js';
import RmShell from './RmShell.jsx';
import { Empty, ErrorState, Field, Loading, Modal, Notice, PageHead, Pill, errorText, useRmData } from './rmUi.jsx';

function TaskForm({ choices, preset, onClose, onSaved }) {
  const [form, setForm] = useState(() => {
    const partnerId = preset?.partnerId ?? choices.partners[0]?.id ?? '';
    const partner = choices.partners.find((p) => p.id === partnerId);
    return {
      partnerId,
      propertyId: preset?.propertyId ?? partner?.properties[0]?.id ?? '',
      title: preset?.title ?? '',
      body: preset?.body ?? '',
      dueOn: todayIst(3),
      link: preset?.link ?? '',
    };
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const partner = choices.partners.find((p) => p.id === form.partnerId);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const choosePartner = (e) => {
    const next = choices.partners.find((p) => p.id === e.target.value);
    setForm((f) => ({ ...f, partnerId: e.target.value, propertyId: next?.properties[0]?.id ?? '' }));
  };
  const valid = form.partnerId && form.propertyId && form.title.trim().length >= 3 && form.body.trim().length >= 10 && form.dueOn > todayIst();
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await createTask({
        partnerId: form.partnerId,
        propertyId: form.propertyId,
        title: form.title.trim(),
        body: form.body.trim(),
        dueOn: form.dueOn,
        ...(form.link ? { link: form.link } : {}),
        ...(preset?.alertId ? { alertId: preset.alertId } : {}),
      });
      onSaved();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };
  return (
    <Modal
      title={preset?.alertId ? 'Make a task from the alert' : 'New task for a partner'}
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="rm-btn is-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="rm-task" className="rm-btn is-primary" disabled={busy || !valid}>{busy ? 'Saving…' : 'Save'}</button>
        </>
      )}
    >
      <form id="rm-task" className="rm-form" onSubmit={submit}>
        <p className="rm-form-note">The partner sees this task in the Action Center of the Partner Hub.</p>
        {error && <Notice tone="bad">{errorText(error)}</Notice>}
        <div className="rm-form-row">
          <Field label="Partner" error={error?.fieldErrors?.partnerId}>
            <select value={form.partnerId} onChange={choosePartner} required disabled={Boolean(preset?.alertId)}>
              {choices.partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Property" error={error?.fieldErrors?.propertyId}>
            <select value={form.propertyId} onChange={set('propertyId')} required disabled={Boolean(preset?.alertId)}>
              {(partner?.properties ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Title" count={`${form.title.trim().length} / 80`} error={error?.fieldErrors?.title} hint="3 to 80 characters.">
          <input value={form.title} maxLength={80} onChange={set('title')} placeholder="e.g. Load rooms for February" required />
        </Field>
        <Field label="What to do" count={`${form.body.trim().length} / 1000`} error={error?.fieldErrors?.body} hint="10 to 1,000 characters.">
          <textarea rows={4} maxLength={1000} value={form.body} onChange={set('body')} placeholder="Tell the partner exactly what to do and why." required />
        </Field>
        <div className="rm-form-row">
          <Field label="Due" error={error?.fieldErrors?.dueOn} hint="Tomorrow or later.">
            <input type="date" value={form.dueOn} min={todayIst(1)} max={todayIst(366)} onChange={set('dueOn')} required />
          </Field>
          <Field label="Opens in the Partner Hub" hint="Optional.">
            <select value={form.link} onChange={set('link')}>
              <option value="">No page</option>
              {choices.links.map((l) => <option key={l} value={l}>{TASK_LINK_LABEL[l] ?? l}</option>)}
            </select>
          </Field>
        </div>
      </form>
    </Modal>
  );
}

export default function RmTasksPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [stateFilter, setStateFilter] = useState('');
  const [partnerFilter, setPartnerFilter] = useState(location.state?.partnerId ?? '');
  const [preset, setPreset] = useState(location.state ?? null);
  const [creating, setCreating] = useState(Boolean(location.state));
  const [notice, setNotice] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const choices = useRmData((signal) => getChoices({ signal }));
  const { data, error, loading, reload } = useRmData(
    (signal) => listTasks({ state: stateFilter, partnerId: partnerFilter }, { signal }),
    [stateFilter, partnerFilter],
  );

  // A preset (from an alert or a partner page) opens the form once; a reload does not open it again.
  useEffect(() => {
    if (location.state) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  const noPartners = choices.data && choices.data.partners.length === 0;
  const counts = data?.counts ?? {};
  const tabs = useMemo(() => [['', 'All'], ['OPEN', 'Open'], ['SEEN', 'Seen'], ['LATE', 'Late'], ['DONE', 'Done'], ['WITHDRAWN', 'Withdrawn']], []);

  const withdraw = async (task) => {
    try {
      await withdrawTask(task.id);
      setConfirm(null);
      setNotice({ tone: 'ok', text: `“${task.title}” was withdrawn. The partner no longer sees it.` });
      reload();
    } catch (err) {
      setConfirm((c) => (c ? { ...c, error: err } : c));
    }
  };

  return (
    <RmShell title="Tasks for partners">
      <PageHead
        eyebrow="RM07 · Tasks for partners"
        title="Tasks for partners"
        actions={<button type="button" className="rm-btn is-primary" disabled={!choices.data || noPartners} onClick={() => { setPreset(null); setCreating(true); }}><Plus size={14} aria-hidden="true" /> New task</button>}
      >
        Partners see these tasks in the Action Center and mark them done there.
      </PageHead>
      {notice && <Notice tone={notice.tone} onClose={() => setNotice(null)}>{notice.text}</Notice>}

      <section className="rm-toolbar">
        <div className="rm-tabs is-inline" role="tablist" aria-label="State">
          {tabs.map(([id, label]) => (
            <button key={id || 'all'} type="button" role="tab" aria-selected={stateFilter === id} className={stateFilter === id ? 'is-on' : ''} onClick={() => setStateFilter(id)}>
              {label} {id && counts[id] > 0 && <small>{counts[id]}</small>}
            </button>
          ))}
        </div>
        <select value={partnerFilter} onChange={(e) => setPartnerFilter(e.target.value)} aria-label="Partner">
          <option value="">All partners</option>
          {(choices.data?.partners ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </section>

      {!data && loading && <Loading />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {data && (
        <section className="rm-card is-flush">
          {data.items.length === 0 ? (
            <Empty title="No tasks here">{noPartners ? 'Tasks need a partner assigned to you.' : 'Set a task with New task, or from an alert.'}</Empty>
          ) : (
            <div className="rm-table-wrap">
              <table className="rm-table">
                <thead><tr><th>Task</th><th>Partner</th><th>Due</th><th>State</th><th aria-label="Actions" /></tr></thead>
                <tbody>
                  {data.items.map((t) => (
                    <tr key={t.id}>
                      <td data-label="Task"><strong>{t.title}</strong><small>{t.property?.name}{t.link ? ` · opens ${TASK_LINK_LABEL[t.link] ?? t.link}` : ''}</small></td>
                      <td data-label="Partner">{t.partner.name}</td>
                      <td data-label="Due">{day(t.due)}</td>
                      <td data-label="State">
                        <Pill status={t.state}>{TASK_STATE[t.state]}</Pill>
                        {t.state === 'DONE' && <small>by {t.doneBy ?? 'partner'} · {day(t.doneAt)}</small>}
                        {t.state === 'SEEN' && <small>seen {day(t.seenAt)}</small>}
                      </td>
                      <td className="rm-row-action">
                        {['OPEN', 'SEEN', 'LATE'].includes(t.state) && (
                          <button type="button" className="rm-btn is-ghost is-small" onClick={() => setConfirm({ task: t })}>Withdraw</button>
                        )}
                        <TestDeleteButton api={rmTestDeleteApi} path={`tasks/${t.id}`} what="this task" onDeleted={() => { setNotice({ tone: 'ok', text: 'Task deleted.' }); reload(); }} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {creating && choices.data && !noPartners && (
        <TaskForm
          choices={choices.data}
          preset={preset}
          onClose={() => { setCreating(false); setPreset(null); }}
          onSaved={() => { setCreating(false); setPreset(null); setNotice({ tone: 'ok', text: 'Saved. The partner sees the task in the Action Center.' }); reload(); }}
        />
      )}
      {confirm && (
        <Modal
          title="Withdraw the task?"
          onClose={() => setConfirm(null)}
          footer={(
            <>
              <button type="button" className="rm-btn is-ghost" onClick={() => setConfirm(null)}>Keep it</button>
              <button type="button" className="rm-btn is-danger" onClick={() => withdraw(confirm.task)}>Withdraw</button>
            </>
          )}
        >
          {confirm.error && <Notice tone="bad">{errorText(confirm.error)}</Notice>}
          <p className="rm-form-note">“{confirm.task.title}” disappears from the partner's Action Center.</p>
        </Modal>
      )}
    </RmShell>
  );
}
