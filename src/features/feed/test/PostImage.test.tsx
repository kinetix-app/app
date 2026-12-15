import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { feedApi } from '../api';
import { PostImage } from '../components/PostImage';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));

jest.mock('../api', () => ({ feedApi: { media: jest.fn() } }));

const path = '/api/v1/posts/1/media/2';

let client: QueryClient;

function show() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <PostImage accountId={1} path={path} label="Photo 1 of 1 by Bob" />
    </QueryClientProvider>,
  );
}

const originalReader = globalThis.FileReader;
class TestReader {
  result = 'data:image/png;base64,cG5n';
  readyState = 2;
  onload?: () => void;
  readAsDataURL() {
    this.onload?.();
  }
}
beforeAll(() => {
  globalThis.FileReader = TestReader as unknown as typeof FileReader;
});
afterAll(() => {
  globalThis.FileReader = originalReader;
});
beforeEach(() => jest.clearAllMocks());
afterEach(() => {
  cleanup();
  client.clear();
});

test('a post photo loads with authentication and shows as a data URI', async () => {
  jest.mocked(feedApi.media).mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
  show();
  expect(screen.getByLabelText('Loading Photo 1 of 1 by Bob')).toBeTruthy();
  const image = await screen.findByLabelText('Photo 1 of 1 by Bob');
  expect(image.props.source.uri).toMatch(/^data:image\/png;base64,/);
  expect(feedApi.media).toHaveBeenCalledWith(path, expect.any(AbortSignal));
});

test('a failed photo can be retried', async () => {
  jest
    .mocked(feedApi.media)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(new Blob(['png'], { type: 'image/png' }));
  show();
  fireEvent.press(await screen.findByRole('button', { name: 'Retry loading Photo 1 of 1 by Bob' }));
  expect(await screen.findByLabelText('Photo 1 of 1 by Bob')).toBeTruthy();
  expect(feedApi.media).toHaveBeenCalledTimes(2);
});

test('tapping a thumbnail opens the same photo uncropped without fetching it again', async () => {
  jest.mocked(feedApi.media).mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
  show();
  const thumbnail = await screen.findByRole('button', { name: 'View Photo 1 of 1 by Bob' });
  fireEvent.press(thumbnail);
  const photo = screen.getByLabelText('Enlarged Photo 1 of 1 by Bob');
  expect(photo.props.resizeMode).toBe('contain');
  expect(photo.props.source.uri).toMatch(/^data:image\/png;base64,/);
  expect(feedApi.media).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByRole('button', { name: 'Close photo' }));
  expect(screen.queryByLabelText('Enlarged Photo 1 of 1 by Bob')).toBeNull();
});

test('the full-screen view is a carousel of all the post photos, opened at the tapped one', async () => {
  jest.mocked(feedApi.media).mockResolvedValue(new Blob(['png'], { type: 'image/png' }));
  const gallery = [1, 2, 3].map((number) => ({
    path: `/api/v1/posts/1/media/${number}`,
    label: `Photo ${number} of 3 by Bob`,
  }));
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <PostImage
        accountId={1}
        path={gallery[1].path}
        label={gallery[1].label}
        gallery={gallery}
        index={1}
      />
    </QueryClientProvider>,
  );
  fireEvent.press(await screen.findByRole('button', { name: 'View Photo 2 of 3 by Bob' }));
  expect(screen.getByText('Photo 2 of 3')).toBeTruthy();
  expect(await screen.findByLabelText('Enlarged Photo 1 of 3 by Bob')).toBeTruthy();
  expect(await screen.findByLabelText('Enlarged Photo 3 of 3 by Bob')).toBeTruthy();

  fireEvent.press(screen.getByRole('button', { name: 'Next photo' }));
  expect(screen.getByText('Photo 3 of 3')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Next photo' })).toBeDisabled();

  // Swiping works too, including on the web.
  fireEvent(screen.getByTestId('photo-viewer-frame'), 'layout', {
    nativeEvent: { layout: { width: 300, height: 600, x: 0, y: 0 } },
  });
  fireEvent.scroll(screen.getByTestId('photo-viewer-pages'), {
    nativeEvent: { contentOffset: { x: 0, y: 0 } },
  });
  expect(screen.getByText('Photo 1 of 3')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Previous photo' })).toBeDisabled();
});
