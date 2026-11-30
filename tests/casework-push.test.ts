import { ThreatWindsClient } from '../src/core/client';
import { CaseworkClient } from '../src/casework/casework-client';

function mockClient(handler: (method: string, path: string, opts?: unknown) => unknown) {
  const request = jest.fn(async (method: string, path: string, opts?: unknown) =>
    handler(method, path, opts),
  );
  const client = { request } as unknown as ThreatWindsClient;
  return { casework: new CaseworkClient(client), request };
}

describe('CaseworkClient Web Push methods', () => {
  test('getPushConfig maps enabled Firebase config and vapid_key', async () => {
    const { casework, request } = mockClient(() => ({
      enabled: true,
      vapid_key: 'BVapidKey123',
      firebase: {
        apiKey: 'AIzaTest',
        authDomain: 'tw-380011.firebaseapp.com',
        projectId: 'tw-380011',
        messagingSenderId: '547153769026',
        appId: '1:547153769026:web:abc',
      },
    }));

    const cfg = await casework.getPushConfig();
    expect(request).toHaveBeenCalledWith('GET', '/api/casework/v1/push/config', {});
    expect(cfg).toEqual({
      enabled: true,
      vapidKey: 'BVapidKey123',
      firebase: {
        apiKey: 'AIzaTest',
        authDomain: 'tw-380011.firebaseapp.com',
        projectId: 'tw-380011',
        messagingSenderId: '547153769026',
        appId: '1:547153769026:web:abc',
      },
    });
  });

  test('getPushConfig disables when server returns enabled=false', async () => {
    const { casework } = mockClient(() => ({ enabled: false }));
    const cfg = await casework.getPushConfig();
    expect(cfg).toEqual({ enabled: false });
  });

  test('getPushStatus, subscribePush, unsubscribePush, and sendTestPush hit expected routes', async () => {
    const { casework, request } = mockClient((method, path) => {
      if (method === 'GET' && path.endsWith('/push/status')) {
        return {
          enabled: true,
          subscribed_devices: 1,
          devices: [
            {
              id: 'sub-1',
              device_label: 'Chrome on Windows',
              last_seen_at: '2026-11-27T12:00:00Z',
              created_at: '2026-11-27T12:00:00Z',
              updated_at: '2026-11-27T12:00:00Z',
            },
          ],
        };
      }
      if (method === 'POST' && path.endsWith('/push/subscribe')) {
        return {
          status: 'ok',
          subscribed_devices: 3,
          subscription: {
            id: 'sub-1',
            device_label: 'Chrome on Windows',
            last_seen_at: '2026-11-27T12:00:00Z',
            created_at: '2026-11-27T12:00:00Z',
            updated_at: '2026-11-27T12:00:00Z',
          },
        };
      }
      if (method === 'DELETE' && path.endsWith('/push/subscribe')) {
        return { status: 'ok', deleted: 1, subscribed_devices: 2 };
      }
      if (method === 'DELETE' && path.endsWith('/push/subscriptions/sub-1')) {
        return { status: 'ok', deleted: 1, subscribed_devices: 0 };
      }
      if (method === 'POST' && path.endsWith('/push/test')) {
        return { status: 'ok', devices: 2, sent: 2, pruned: 0, failed: 0 };
      }
      throw new Error(`unexpected ${method} ${path}`);
    });

    const status = await casework.getPushStatus();
    expect(status).toEqual({
      enabled: true,
      subscribedDevices: 1,
      devices: [
        {
          id: 'sub-1',
          deviceLabel: 'Chrome on Windows',
          lastSeenAt: '2026-11-27T12:00:00Z',
          createdAt: '2026-11-27T12:00:00Z',
          updatedAt: '2026-11-27T12:00:00Z',
        },
      ],
    });

    const sub = await casework.subscribePush('fcm-tok-1', 'Chrome on Windows');
    expect(request).toHaveBeenCalledWith('POST', '/api/casework/v1/push/subscribe', {
      body: { token: 'fcm-tok-1', device_label: 'Chrome on Windows' },
    });
    expect(sub.subscribedDevices).toBe(3);
    expect(sub.subscription.deviceLabel).toBe('Chrome on Windows');

    const unsub = await casework.unsubscribePush('fcm-tok-1');
    expect(request).toHaveBeenCalledWith('DELETE', '/api/casework/v1/push/subscribe', {
      queryParams: { token: 'fcm-tok-1' },
    });
    expect(unsub).toEqual({ status: 'ok', deleted: 1, subscribedDevices: 2 });

    const delById = await casework.deletePushSubscription('sub-1');
    expect(request).toHaveBeenCalledWith('DELETE', '/api/casework/v1/push/subscriptions/sub-1', {});
    expect(delById).toEqual({ status: 'ok', deleted: 1, subscribedDevices: 0 });

    const testRes = await casework.sendTestPush();
    expect(testRes).toEqual({ status: 'ok', devices: 2, sent: 2, pruned: 0, failed: 0 });
  });
});
