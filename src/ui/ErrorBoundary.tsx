import { Component, type ReactNode } from 'react';
import { Button } from './Button';
import { Notice } from './surfaces';

interface Props {
  children: ReactNode;
  /** Shown instead of the part that broke. Without it: a short message with a button to try again. */
  fallback?: ReactNode | ((error: Error, retry: () => void) => ReactNode);
  /** When one of these changes, the part is tried again. */
  resetOn?: readonly unknown[];
}

/** Keeps a problem in one part of the screen from taking the rest down. */
export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: unknown) {
    console.error(error);
  }

  override componentDidUpdate(before: Props) {
    if (this.state.error && this.props.resetOn?.some((value, index) => value !== before.resetOn?.[index])) {
      this.setState({ error: null });
    }
  }

  retry = () => this.setState({ error: null });

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { fallback } = this.props;
    if (typeof fallback === 'function') return fallback(error, this.retry);
    if (fallback !== undefined) return fallback;
    return (
      <Notice tone="bad" className="items-center justify-between">
        <p>
          <strong>This part did not work.</strong> {error.message}
        </p>
        <Button size="sm" className="mt-2" onClick={this.retry}>
          Try again
        </Button>
      </Notice>
    );
  }
}
