// Honest placeholder for a Partner Hub feature the backend doesn't support yet (instead of sample data).
import { Hammer } from 'lucide-react';
import '../../styles/partner.css';

export function ComingSoon({ title = 'Coming soon', children, headingLevel = 2 }) {
  const Heading = `h${headingLevel}`;
  return (
    <section className="pp-soon" role="status">
      <span className="pp-soon-icon"><Hammer size={28} aria-hidden="true" /></span>
      <Heading className="pp-soon-title">{title}</Heading>
      {children ? <p className="pp-soon-text">{children}</p> : null}
    </section>
  );
}
