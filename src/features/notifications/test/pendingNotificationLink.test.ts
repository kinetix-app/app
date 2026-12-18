import {
  clearNotificationUrl,
  pendingNotificationUrl,
  rememberNotificationUrl,
  subscribeNotificationUrl,
} from '../pendingNotificationLink';

const url = 'kinetix://?friendActor=1&friendRecipient=2&notificationKind=jam_ended';

afterEach(() => clearNotificationUrl());

test('remembers a notification link until it is consumed and notifies once', () => {
  const listener = jest.fn();
  const unsubscribe = subscribeNotificationUrl(listener);

  rememberNotificationUrl('kinetix://jam/token');
  rememberNotificationUrl(null);
  expect(pendingNotificationUrl()).toBeNull();

  rememberNotificationUrl(url);
  rememberNotificationUrl(url);
  expect(pendingNotificationUrl()).toBe(url);
  expect(listener).toHaveBeenCalledTimes(1);

  clearNotificationUrl('another-url');
  expect(pendingNotificationUrl()).toBe(url);
  clearNotificationUrl(url);
  clearNotificationUrl();
  expect(pendingNotificationUrl()).toBeNull();
  expect(listener).toHaveBeenCalledTimes(2);

  unsubscribe();
  rememberNotificationUrl(url);
  expect(listener).toHaveBeenCalledTimes(2);
});
