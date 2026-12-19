export type TransportState = 'disconnected' | 'connecting' | 'connected';

export interface WsTransportListeners {
  onStateChange?: (state: TransportState) => void;
  onBinaryFrame?: (frame: Uint8Array) => void;
  onClose?: (code: number, reason: string) => void;
  onError?: (message: string) => void;
}

/**
 * 浏览器端 WebSocket 二进制帧传输层（与 ws-gateway 一一对应）
 */
export class WsTransport {
  private ws: WebSocket | null = null;
  private state: TransportState = 'disconnected';
  private listeners: WsTransportListeners;

  constructor(listeners: WsTransportListeners = {}) {
    this.listeners = listeners;
  }

  get currentState(): TransportState {
    return this.state;
  }

  connect(url: string): Promise<void> {
    this.disconnect();
    this.setState('connecting');

    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(url);
      ws.binaryType = 'arraybuffer';
      this.ws = ws;

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.setState('connected');
        if (!settled) {
          settled = true;
          resolve();
        }
      };

      ws.onmessage = (ev: MessageEvent) => {
        if (this.ws !== ws) return;
        if (ev.data instanceof ArrayBuffer) {
          this.listeners.onBinaryFrame?.(new Uint8Array(ev.data));
        }
      };

      ws.onerror = () => {
        if (this.ws !== ws) return;
        this.listeners.onError?.(`WebSocket error on ${url}`);
        if (!settled) {
          settled = true;
          reject(new Error(`WebSocket connection failed: ${url}`));
        }
      };

      ws.onclose = (ev: CloseEvent) => {
        if (this.ws !== ws) return;
        this.ws = null;
        this.setState('disconnected');
        this.listeners.onClose?.(ev.code, ev.reason);
        if (!settled) {
          settled = true;
          reject(new Error(`WebSocket closed (${ev.code}) ${ev.reason}`));
        }
      };
    });
  }

  send(frame: Uint8Array): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('Cannot send frame: WebSocket is not connected');
    }
    this.ws.send(frame);
  }

  disconnect(code = 1000, reason = 'Client disconnect'): void {
    if (!this.ws) return;
    const old = this.ws;
    this.ws = null;
    old.onopen = null;
    old.onmessage = null;
    old.onerror = null;
    old.onclose = null;
    if (old.readyState === WebSocket.OPEN || old.readyState === WebSocket.CONNECTING) {
      old.close(code, reason);
    }
    this.setState('disconnected');
  }

  private setState(next: TransportState): void {
    if (this.state === next) return;
    this.state = next;
    this.listeners.onStateChange?.(next);
  }
}
