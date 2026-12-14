import React from 'react';
import { FlatList } from 'react-native';

export default function DraggableFlatList({
  renderItem,
  ...props
}: {
  data: readonly unknown[];
  renderItem: (info: {
    item: unknown;
    getIndex: () => number | undefined;
    drag: () => void;
    isActive: boolean;
  }) => React.ReactElement | null;
  [key: string]: unknown;
}) {
  return (
    <FlatList
      {...props}
      renderItem={({ item, index }) =>
        renderItem({
          item,
          getIndex: () => index,
          drag: jest.fn(),
          isActive: false,
        })
      }
    />
  );
}
