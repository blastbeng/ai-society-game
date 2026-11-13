import { Component, type ErrorInfo, type ReactNode } from 'react';

/**
 * A panel that throws must not take the world with it.
 *
 * Until this existed, one exception inside a drawer — a payload whose shape the
 * deployed build no longer matches, a `null` where a list was expected — unmounted
 * the whole React tree and left a black screen where the map was. The simulation
 * kept running behind it, which made the failure look like the game had died.
 *
 * The boundary keeps the failure where it happened: the drawer shows what broke
 * and offers to try again, and the map, the header and the tick stream are never
 * touched. `onRetry` clears the error so the panel mounts again from scratch.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; title: string; hint: string; retry: string; onRetry?: () => void },
  { error: Error | null }
> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // The console keeps the stack: the panel shows the sentence a player can act
    // on, the log keeps the one a developer can act on.
    console.error('[ui] a panel failed', error, info.componentStack);
  }

  private retry = (): void => {
    this.props.onRetry?.();
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="panel-block" role="alert">
        <div className="section-title danger-title">{this.props.title}</div>
        <p className="sheet-cause mono">{error.message || String(error)}</p>
        <p className="sheet-hint">{this.props.hint}</p>
        <button className="chip" onClick={this.retry}>{this.props.retry}</button>
      </div>
    );
  }
}
