// RM01 Portfolio (/rm): the Relationship Manager's home page. For now the welcome and account part;
// the portfolio cards and partner list (RM01) come with the "my portfolio" data step.
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { useRmAuth } from '../../lib/context/RmAuthContext.jsx';
import RmShell, { RM_MENU } from './RmShell.jsx';

export default function RmHomePage() {
  const { admin } = useRmAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [justChanged, setJustChanged] = useState(Boolean(location.state?.passwordChanged));

  // Show the "password set" note once, not again after a reload.
  useEffect(() => {
    if (location.state?.passwordChanged) navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  const first = admin?.fullName?.split(' ')[0] || 'there';

  return (
    <RmShell title="Portfolio">
      {justChanged && (
        <div className="rm-banner is-ok" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>Your password is set. The temporary password no longer works, and other devices were signed out.</span>
          <button type="button" className="rm-banner-close" onClick={() => setJustChanged(false)} aria-label="Dismiss">×</button>
        </div>
      )}

      <section className="rm-card rm-welcome">
        <h2>Welcome, {first}</h2>
        <p>
          This is your Relationship Manager console. You will see only the partners your Super Admin assigned to you,
          their properties and what needs a call.
        </p>
      </section>

      <div className="rm-grid">
        <section className="rm-card">
          <h3>Your account</h3>
          <dl className="rm-kv">
            <div><dt>Name</dt><dd>{admin?.fullName}</dd></div>
            <div><dt>E-mail</dt><dd>{admin?.email}</dd></div>
            <div><dt>Role</dt><dd>Relationship Manager</dd></div>
          </dl>
          <p className="rm-muted"><ShieldCheck size={13} aria-hidden="true" /> Every sign-in needs your password and a code sent to your e-mail.</p>
        </section>

        <section className="rm-card">
          <h3>Your console</h3>
          <ul className="rm-list">
            {RM_MENU.map(({ id, label, Icon, ready }) => (
              <li key={id}>
                <Icon size={15} aria-hidden="true" /> <span>{label}</span>
                <small className={ready ? 'rm-tag is-ok' : 'rm-tag'}>{ready ? 'Open' : 'Coming next'}</small>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </RmShell>
  );
}
