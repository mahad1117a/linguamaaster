import { useCallback, useEffect, useRef, useState } from 'react';

export interface VirtualListOptions {
  itemCount: number;
  estimatedRowHeight: number;
  containerHeight?: number;
  overscan?: number;
  columns?: number;
}

export interface VirtualListResult {
  containerRef: React.RefObject<HTMLDivElement | null>;
  onScroll: () => void;
  startIndex: number;
  endIndex: number;
  topSpacerPx: number;
  bottomSpacerPx: number;
  isVirtualized: boolean;
}

/**
 * Lightweight zero-dependency windowing hook for rendering large vocabulary lists
 * (> 60 items) at 60fps on low-end mobile devices.
 */
export function useVirtualList({
  itemCount,
  estimatedRowHeight,
  containerHeight = 760,
  overscan = 3,
  columns = 1,
}: VirtualListOptions): VirtualListResult {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [measuredHeight, setMeasuredHeight] = useState(containerHeight);

  const safeCols = Math.max(1, columns);
  const totalRows = Math.ceil(itemCount / safeCols);
  const isVirtualized = itemCount > 60;

  useEffect(() => {
    setScrollTop(0);
    if (containerRef.current) {
      containerRef.current.scrollTop = 0;
    }
  }, [itemCount, safeCols]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.height > 0) {
          setMeasuredHeight(entry.contentRect.height);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isVirtualized]);

  const onScroll = useCallback(() => {
    if (containerRef.current) {
      setScrollTop(containerRef.current.scrollTop);
    }
  }, []);

  if (!isVirtualized) {
    return {
      containerRef,
      onScroll,
      startIndex: 0,
      endIndex: itemCount,
      topSpacerPx: 0,
      bottomSpacerPx: 0,
      isVirtualized: false,
    };
  }

  const startRow = Math.max(0, Math.floor(scrollTop / estimatedRowHeight) - overscan);
  const visibleRows = Math.max(1, Math.ceil(measuredHeight / estimatedRowHeight) + overscan * 2);
  const endRow = Math.min(totalRows, startRow + visibleRows);

  return {
    containerRef,
    onScroll,
    startIndex: startRow * safeCols,
    endIndex: Math.min(itemCount, endRow * safeCols),
    topSpacerPx: startRow * estimatedRowHeight,
    bottomSpacerPx: Math.max(0, (totalRows - endRow) * estimatedRowHeight),
    isVirtualized: true,
  };
}
