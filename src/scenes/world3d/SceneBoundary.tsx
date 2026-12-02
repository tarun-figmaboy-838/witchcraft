/**
 * Catches a failure inside a 3D scene (no WebGL, a texture that will not load) so the cutscene
 * can carry on without it instead of breaking the game.
 */
import { Component } from 'react';
import type { ReactNode } from 'react';

export class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onError();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
