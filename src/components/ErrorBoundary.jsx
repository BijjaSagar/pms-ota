// Catches a render error below it and shows a friendly card instead of a blank page.
// Used around the whole app (main.jsx) and around every route (App.jsx, reset when the page changes).
import { Component } from 'react';
import '../styles/account.css';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    if (import.meta.env.DEV) console.error('Render error', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="container nf-wrap" role="alert">
        <div className="card nf-box">
          <h1 className="h1-lg">Something went wrong</h1>
          <p className="muted-sm mt-12">This page ran into a problem. Reloading usually fixes it.</p>
          <div className="nf-actions">
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
            <a href="/" className="btn btn-outline">Back home</a>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
