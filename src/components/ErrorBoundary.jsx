// Catches a render error below it and shows a friendly card instead of a blank page.
// Used around the whole app (main.jsx) and around every route (App.jsx, reset when the page changes).
// - The card links to the right home for the area (site, Partner Hub, Super Admin) and offers "Try again".
// - A lazy page that fails to load after a deploy reloads the page once (see lib/utils/chunkReload.js).
// - In production the error is reported to monitoring (name + short scrubbed message, no PII, no stack).
import { Component } from 'react';
import { inferRouteMeta, trackEvent } from '../lib/analytics/monitoringTracker.js';
import { isChunkLoadError, reloadForNewBuild } from '../lib/utils/chunkReload.js';
import '../styles/account.css';

const currentPath = () => (typeof window !== 'undefined' ? window.location.pathname : '/');

function homeFor(pathname) {
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return { to: '/admin/monitoring/overview', label: 'Back to Monitoring' };
  if (pathname === '/list-property' || pathname.startsWith('/list-property/')) return { to: '/list-property/properties', label: 'Back to Your properties' };
  return { to: '/', label: 'Back home' };
}

function report(error, chunk) {
  if (import.meta.env.DEV) return;
  try {
    const path = currentPath();
    const name = String(error?.name || 'Error').slice(0, 40);
    // Only the first line of the message, truncated; the tracker scrubs emails / long digit runs.
    const message = String(error?.message || '').split('\n')[0].slice(0, 160);
    trackEvent({
      actionName: 'FRONTEND_ERROR',
      moduleName: inferRouteMeta(path).moduleName,
      description: `${name}: ${message}`,
      outcome: 'FAILURE',
      metadata: { kind: chunk ? 'CHUNK_LOAD' : 'RENDER', errorName: name },
    });
  } catch {
    // Reporting must never break the fallback.
  }
}

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, reloading: false };
    this.retry = this.retry.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    const chunk = isChunkLoadError(error);
    if (chunk && reloadForNewBuild()) {
      this.setState({ reloading: true });
      return;
    }
    if (import.meta.env.DEV) console.error('Render error', error, info?.componentStack);
    report(error, chunk);
  }

  retry() {
    // A missing chunk can not come back without a reload; anything else gets a fresh render.
    if (isChunkLoadError(this.state.error)) {
      window.location.reload();
      return;
    }
    this.setState({ error: null, reloading: false });
  }

  render() {
    if (!this.state.error) return this.props.children;
    if (this.state.reloading) return null; // the page is reloading to fetch the new version
    const chunk = isChunkLoadError(this.state.error);
    const home = homeFor(currentPath());
    return (
      <div className="container nf-wrap" role="alert">
        <div className="card nf-box">
          <h1 className="h1-lg">{chunk ? 'A new version is available' : 'Something went wrong'}</h1>
          <p className="muted-sm mt-12">
            {chunk
              ? 'We updated the site while this page was open. Reload to continue.'
              : 'This page ran into a problem. Trying again usually fixes it.'}
          </p>
          <div className="nf-actions">
            <button type="button" className="btn btn-primary" onClick={this.retry}>{chunk ? 'Reload' : 'Try again'}</button>
            <a href={home.to} className="btn btn-outline">{home.label}</a>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
