import { useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

const COLUMNS = 3;
export const TILE_GAP = 12;
export type TileSize = { width: number; height: number };

/**
 * 사진 칸(한 줄에 3개)의 크기를 화면 너비로 직접 계산합니다.
 * 비율(aspect-square)로만 정하면 아이폰에서 칸이 납작하게 그려져 로딩 표시가 칸 밖으로 밀릴 수 있습니다.
 */
export function useTileSize() {
  const [width, setWidth] = useState(0);
  const size = Math.floor((width - TILE_GAP * (COLUMNS - 1)) / COLUMNS);
  return {
    /** 너비를 재기 전에는 null. 재고 나서 칸을 그립니다 */
    tile: width > 0 ? { width: size, height: size } : null,
    onLayout: (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width),
  };
}
