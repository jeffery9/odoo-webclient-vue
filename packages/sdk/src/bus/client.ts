export interface OdooNotification {
  id: number;
  message: string;
  type: string;
  channel: string;
}

export class OdooBusClient {
  private wsUrl: string;
  private socket: WebSocket | null = null;
  private channels = new Set<string>();
  private listeners = new Map<(notifications: OdooNotification[]) => void, Set<string>>();
  private lastNotificationId = 0;
  private isClosedIntentional = false;
  private reconnectTimeout: any = null;
  private reconnectDelay = 1000;
  private maxReconnectDelay = 16000;

  constructor(endpoint: string) {
    const cleanEndpoint = endpoint.replace(/\/$/, '');
    this.wsUrl = cleanEndpoint
      .replace(/^http:/, 'ws:')
      .replace(/^https:/, 'wss:') + '/websocket';
  }

  get isConnected(): boolean {
    return this.socket !== null && this.socket.readyState === 1; // WebSocket.OPEN
  }

  connect() {
    this.isClosedIntentional = false;
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.socket) {
      const previous = this.socket;
      this.socket = null;
      previous.onopen = null;
      previous.onmessage = null;
      previous.onclose = null;
      previous.onerror = null;
      try {
        previous.close();
      } catch (_error) {
        // Ignore failures while tearing down a stale socket.
      }
    }

    const socket = new WebSocket(this.wsUrl);
    this.socket = socket;

    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.reconnectDelay = 1000;
      this.sendSubscription();
    };

    socket.onmessage = (event) => {
      if (this.socket !== socket) return;
      try {
        const payload = JSON.parse(event.data);
        if (payload.type === 'notification' && Array.isArray(payload.notifications)) {
          for (const notification of payload.notifications) {
            if (typeof notification?.id === 'number' && Number.isFinite(notification.id) && notification.id > this.lastNotificationId) {
              this.lastNotificationId = notification.id;
            }
          }
          this.dispatch(payload.notifications);
        }
      } catch (err) {
        // Skip unparseable frames
      }
    };

    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      if (!this.isClosedIntentional) {
        this.scheduleReconnect();
      }
    };

    socket.onerror = () => {
      if (this.socket !== socket) return;
      // Socket closing will trigger scheduleReconnect
    };
  }

  subscribe(channels: string[], callback: (notifications: OdooNotification[]) => void) {
    if (typeof callback !== 'function') return;
    let callbackChannels = this.listeners.get(callback);
    if (!callbackChannels) {
      callbackChannels = new Set<string>();
      this.listeners.set(callback, callbackChannels);
    }
    let channelsChanged = false;
    for (const channel of Array.isArray(channels) ? channels : []) {
      if (typeof channel !== 'string' || !channel) continue;
      callbackChannels.add(channel);
      if (!this.channels.has(channel)) {
        this.channels.add(channel);
        channelsChanged = true;
      }
    }

    if (channelsChanged && this.isConnected) {
      this.sendSubscription();
    }
  }

  unsubscribe(callback: (notifications: OdooNotification[]) => void, channels?: string[]) {
    const callbackChannels = this.listeners.get(callback);
    if (!callbackChannels) return;
    const removeSpecific = Array.isArray(channels) && channels.length > 0;
    if (removeSpecific) {
      for (const channel of channels!) {
        callbackChannels.delete(channel);
      }
      if (callbackChannels.size === 0) {
        this.listeners.delete(callback);
      }
    } else {
      this.listeners.delete(callback);
    }

    const nextChannels = new Set<string>();
    for (const set of this.listeners.values()) {
      for (const channel of set) nextChannels.add(channel);
    }
    const channelsChanged =
      nextChannels.size !== this.channels.size ||
      Array.from(nextChannels).some((channel) => !this.channels.has(channel));
    this.channels = nextChannels;

    if (channelsChanged && this.isConnected && this.channels.size > 0) {
      this.sendSubscription();
    }
  }

  close() {
    this.isClosedIntentional = true;
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    if (this.socket) {
      const socket = this.socket;
      this.socket = null;
      socket.onopen = null;
      socket.onmessage = null;
      socket.onclose = null;
      socket.onerror = null;
      try {
        socket.close();
      } catch (_error) {
        // Ignore close failures during intentional shutdown.
      }
    }
  }

  private sendSubscription() {
    if (!this.isConnected || this.channels.size === 0) return;
    this.socket!.send(JSON.stringify({
      event: 'subscribe',
      data: {
        channels: Array.from(this.channels),
        last: this.lastNotificationId
      }
    }));
  }

  private dispatch(notifications: OdooNotification[]) {
    for (const fn of Array.from(this.listeners.keys())) {
      try {
        fn(notifications);
      } catch (error) {
        console.error('Error in bus notification listener', error);
      }
    }
  }

  private scheduleReconnect() {
    if (this.isClosedIntentional || this.socket || this.reconnectTimeout) return;
    this.reconnectTimeout = setTimeout(() => {
      this.reconnectTimeout = null;
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.maxReconnectDelay);
      this.connect();
    }, this.reconnectDelay);
  }
}
