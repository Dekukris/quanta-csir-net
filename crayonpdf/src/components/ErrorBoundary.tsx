import { Component, type ReactNode } from 'react';
import { Button, ProblemBox } from './ui';

/** Keeps a crash inside one tool from taking the whole app down. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error(error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="mx-auto max-w-xl py-10">
        <ProblemBox
          message="This tool stopped working."
          hint="Your original files are safe. Try again; if you’re offline, reconnect and reload first."
        >
          <Button variant="primary" onClick={() => this.setState({ failed: false })}>Try again</Button>
          <Button onClick={() => window.location.reload()}>Reload the app</Button>
        </ProblemBox>
      </div>
    );
  }
}
