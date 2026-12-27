/** One way for encrypted frames to reach the other side. A link can have several and uses the best one. */
export interface Path {
  readonly id: string;
  /** 'direct' goes from browser to browser, 'tab' stays in this browser, 'relay' takes a detour. */
  readonly kind: 'direct' | 'tab' | 'relay';
  readonly label: string;
  /** Only used while there is nothing better. */
  readonly spare?: boolean;
  readonly up: boolean;
  /**
   * Hands over one frame. False means "not now": the path is down or full.
   * A `fast` frame may be dropped or arrive late, and never waits behind others.
   */
  send(frame: Uint8Array, fast: boolean): boolean;
}
