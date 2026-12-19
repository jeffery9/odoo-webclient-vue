import { describe, test, expect, vi, beforeAll, afterAll } from 'vitest';
import { OdooBusClient } from '../../src/bus/client.js';

// Setup Mock WebSocket for node execution environments
class MockWebSocket {
  static instances: MockWebSocket[] = [];
  url: string;
  readyState = 0; // CONNECTING
  sentMessages: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
    setTimeout(() => {
      this.readyState = 1; // OPEN
      if (this.onopen) this.onopen();
    }, 5);
  }

  send(msg: string) {
    this.sentMessages.push(msg);
  }

  close() {
    this.readyState = 3; // CLOSED
    if (this.onclose) this.onclose();
  }

  triggerMessage(data: string) {
    if (this.onmessage) this.onmessage({ data });
  }
}

describe('OdooBusClient WebSocket Service', () => {
  beforeAll(() => {
    vi.stubGlobal('WebSocket', MockWebSocket);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  test('should establish websocket URL and transmit subscription frames', async () => {
    MockWebSocket.instances = [];
    const client = new OdooBusClient('http://localhost:8069');
    client.connect();

    // Wait for connection simulation
    await new Promise(resolve => setTimeout(resolve, 15));

    expect(client.isConnected).toBe(true);
    expect(MockWebSocket.instances.length).toBe(1);
    expect(MockWebSocket.instances[0].url).toBe('ws://localhost:8069/websocket');

    const callbackSpy = vi.fn();
    client.subscribe(['res.partner', 'mail.channel'], callbackSpy);

    expect(MockWebSocket.instances[0].sentMessages.length).toBe(1);
    const frame = JSON.parse(MockWebSocket.instances[0].sentMessages[0]);
    expect(frame.event).toBe('subscribe');
    expect(frame.data.channels).toContain('res.partner');

    // Simulate incoming server notification
    MockWebSocket.instances[0].triggerMessage(JSON.stringify({
      type: 'notification',
      notifications: [
        { id: 1001, message: 'Partner record 42 updated', type: 'orm_change', channel: 'res.partner' }
      ]
    }));

    expect(callbackSpy).toHaveBeenCalledWith([
      { id: 1001, message: 'Partner record 42 updated', type: 'orm_change', channel: 'res.partner' }
    ]);

    client.close();
    expect(client.isConnected).toBe(false);
  });

  test('should deduplicate channel subscriptions, track last id, and isolate stale sockets on reconnect', async () => {
    MockWebSocket.instances = [];
    const client = new OdooBusClient('http://localhost:8069');
    client.connect();
    await new Promise(resolve => setTimeout(resolve, 15));
    expect(MockWebSocket.instances.length).toBe(1);
    const firstSocket = MockWebSocket.instances[0];

    const cb1 = vi.fn();
    const cb2 = vi.fn();
    client.subscribe(['a'], cb1);
    expect(firstSocket.sentMessages.length).toBe(1);
    expect(JSON.parse(firstSocket.sentMessages[0]).data).toEqual({ channels: ['a'], last: 0 });

    // Subscribing to an already-subscribed channel does not resend the frame.
    client.subscribe(['a'], cb2);
    expect(firstSocket.sentMessages.length).toBe(1);

    firstSocket.triggerMessage(JSON.stringify({
      type: 'notification',
      notifications: [{ id: 1001, message: 'update', type: 'orm_change', channel: 'a' }]
    }));
    expect(cb1).toHaveBeenCalledTimes(1);
    expect(cb2).toHaveBeenCalledTimes(1);

    client.subscribe(['b'], cb1);
    expect(firstSocket.sentMessages.length).toBe(2);
    expect(JSON.parse(firstSocket.sentMessages[1]).data).toEqual({
      channels: ['a', 'b'],
      last: 1001
    });

    // Reconnect replaces the socket and detaches stale handlers.
    client.connect();
    expect(MockWebSocket.instances.length).toBe(2);
    firstSocket.close();
    await new Promise(resolve => setTimeout(resolve, 15));
    expect(client.isConnected).toBe(true);

    const secondSocket = MockWebSocket.instances[1];
    expect(secondSocket.sentMessages.length).toBe(1);
    expect(JSON.parse(secondSocket.sentMessages[0]).data).toEqual({
      channels: ['a', 'b'],
      last: 1001
    });

    // Removing a listener removes only channels no longer used by anyone.
    client.unsubscribe(cb1);
    expect(secondSocket.sentMessages.length).toBe(2);
    expect(JSON.parse(secondSocket.sentMessages[1]).data).toEqual({
      channels: ['a'],
      last: 1001
    });

    secondSocket.triggerMessage(JSON.stringify({
      type: 'notification',
      notifications: [{ id: 1002, message: 'update 2', type: 'orm_change', channel: 'a' }]
    }));
    expect(cb1).toHaveBeenCalledTimes(1);
    expect(cb2).toHaveBeenCalledTimes(2);

    // Removing all listeners clears channel state; new subscriptions only include new channels.
    client.unsubscribe(cb2);
    const cb3 = vi.fn();
    client.subscribe(['c'], cb3);
    expect(secondSocket.sentMessages.length).toBe(3);
    expect(JSON.parse(secondSocket.sentMessages[2]).data).toEqual({
      channels: ['c'],
      last: 1002
    });

    client.close();
    expect(client.isConnected).toBe(false);
  });
});
