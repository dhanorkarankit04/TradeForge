import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  MousePointer2,
  Trash2,
  Type,
  Unlock,
} from 'lucide-react';
import { DrawingToolId } from '../engine/chartDrawings';

type IconComponent = React.ComponentType<{ className?: string }>;

/** Custom crisp TradingView-style SVG icons matching the Forecasting, Volume & Measurer suite */
const IconTrendline: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
    <circle cx="5.5" cy="18.5" r="2" />
    <circle cx="18.5" cy="5.5" r="2" />
    <line x1="7" y1="17" x2="17" y2="7" />
  </svg>
);

const IconHorizontalSupport: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
    <line x1="3" y1="15" x2="21" y2="15" />
    <circle cx="12" cy="15" r="2" fill="currentColor" />
    <path d="M12 5v6m0 0-2.5-2.5M12 11l2.5-2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconHorizontalResistance: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
    <line x1="3" y1="9" x2="21" y2="9" />
    <circle cx="12" cy="9" r="2" fill="currentColor" />
    <path d="M12 19v-6m0 0-2.5 2.5M12 13l2.5 2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconChannel: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
    <line x1="4" y1="13" x2="16" y2="5" />
    <line x1="8" y1="19" x2="20" y2="11" />
    <circle cx="4" cy="13" r="1.5" />
    <circle cx="16" cy="5" r="1.5" />
    <circle cx="14" cy="15" r="1.5" />
  </svg>
);

const IconFib: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
    <line x1="3" y1="6" x2="21" y2="6" />
    <line x1="3" y1="10.5" x2="21" y2="10.5" strokeDasharray="2.5 2" />
    <line x1="3" y1="14.5" x2="21" y2="14.5" strokeDasharray="2.5 2" />
    <line x1="3" y1="18.5" x2="21" y2="18.5" />
    <circle cx="6.5" cy="18.5" r="1.5" fill="currentColor" />
    <circle cx="17.5" cy="6" r="1.5" fill="currentColor" />
  </svg>
);

const IconZone: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className}>
    <rect x="4.5" y="6.5" width="15" height="11" rx="1.5" fill="currentColor" fillOpacity="0.12" />
    <circle cx="4.5" cy="6.5" r="1.5" fill="currentColor" />
    <circle cx="19.5" cy="17.5" r="1.5" fill="currentColor" />
  </svg>
);

const IconLongPosition: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" className={className}>
    <line x1="4" y1="5.5" x2="20" y2="5.5" />
    <line x1="4" y1="13" x2="20" y2="13" />
    <line x1="4" y1="19" x2="20" y2="19" />
    <circle cx="6" cy="5.5" r="1.6" fill="currentColor" />
    <circle cx="6" cy="13" r="1.6" fill="currentColor" />
    <circle cx="6" cy="19" r="1.6" fill="currentColor" />
    <path d="M12.5 7.5v3.5h2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconShortPosition: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" className={className}>
    <line x1="4" y1="5" x2="20" y2="5" />
    <line x1="4" y1="11" x2="20" y2="11" />
    <line x1="4" y1="18.5" x2="20" y2="18.5" />
    <circle cx="6" cy="5" r="1.6" fill="currentColor" />
    <circle cx="6" cy="11" r="1.6" fill="currentColor" />
    <circle cx="6" cy="18.5" r="1.6" fill="currentColor" />
    <path d="M15 13.2h-2c-.5 0-.8.3-.8.7s.3.7.8.7h1.2c.5 0 .8.3.8.7s-.3.7-.8.7h-2" strokeLinecap="round" />
  </svg>
);

const IconPositionForecast: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={className}>
    <line x1="6" y1="7" x2="6" y2="17" />
    <rect x="4.5" y="10" width="3" height="4.5" rx="0.5" fill="currentColor" fillOpacity="0.2" />
    <line x1="12" y1="5" x2="12" y2="15" />
    <rect x="10.5" y="7.5" width="3" height="5" rx="0.5" fill="currentColor" fillOpacity="0.2" />
    <path d="M18 6v9m0 0-2-2m2 2 2-2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="18" cy="18.5" r="1.2" fill="currentColor" />
  </svg>
);

const IconBarsPattern: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className}>
    <line x1="5" y1="9" x2="5" y2="17" />
    <rect x="3.8" y="11" width="2.4" height="4" />
    <line x1="10" y1="6" x2="10" y2="15" />
    <rect x="8.8" y="8" width="2.4" height="4.5" />
    <line x1="15" y1="8" x2="15" y2="18" />
    <rect x="13.8" y="10.5" width="2.4" height="5" />
    <line x1="19.5" y1="5" x2="19.5" y2="14" />
    <rect x="18.3" y="7.5" width="2.4" height="4" />
  </svg>
);

const IconGhostFeed: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className}>
    <path d="M3.5 16.5L8 12l4 2.5L17.5 8l3-1.5" strokeDasharray="2 2" />
    <rect x="7" y="10.5" width="2.2" height="3.5" />
    <rect x="11.5" y="12" width="2.2" height="3.5" />
    <rect x="16" y="7" width="2.2" height="4" />
  </svg>
);

const IconAnchoredVwap: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={className}>
    <circle cx="5.5" cy="16" r="1.8" fill="currentColor" />
    <path d="M7 15.5c3-1 5.5-4.5 8.5-5.5 2-.7 3.5-1.5 5-3" strokeLinecap="round" />
    <line x1="10.5" y1="7" x2="10.5" y2="17" strokeOpacity="0.65" />
    <line x1="15.5" y1="5" x2="15.5" y2="15" strokeOpacity="0.65" />
  </svg>
);

const IconFixedVolumeProfile: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={className}>
    <line x1="5" y1="5" x2="5" y2="19" />
    <line x1="19" y1="5" x2="19" y2="19" />
    <rect x="5" y="7" width="5" height="2" fill="currentColor" fillOpacity="0.4" />
    <rect x="5" y="10.5" width="9.5" height="2.4" fill="currentColor" />
    <rect x="5" y="14.5" width="6.5" height="2" fill="currentColor" fillOpacity="0.4" />
  </svg>
);

const IconAnchoredVolumeProfile: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={className}>
    <circle cx="5.5" cy="12" r="1.7" fill="currentColor" />
    <line x1="12" y1="5" x2="12" y2="19" />
    <rect x="12" y="7" width="4.5" height="2" fill="currentColor" fillOpacity="0.4" />
    <rect x="12" y="10.5" width="8" height="2.4" fill="currentColor" />
    <rect x="12" y="14.5" width="5.5" height="2" fill="currentColor" fillOpacity="0.4" />
    <line x1="7.2" y1="12" x2="12" y2="12" />
  </svg>
);

const IconPriceRange: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" className={className}>
    <line x1="6" y1="5.5" x2="18" y2="5.5" />
    <line x1="6" y1="18.5" x2="18" y2="18.5" />
    <path d="M12 6.5v11m0-11-2.5 2.5M12 6.5l2.5 2.5M12 17.5l-2.5-2.5m2.5 2.5 2.5-2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconDateRange: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" className={className}>
    <line x1="5.5" y1="6" x2="5.5" y2="18" />
    <line x1="18.5" y1="6" x2="18.5" y2="18" />
    <path d="M6.5 12h11m-11 0 2.5-2.5M6.5 12l2.5 2.5m8.5-2.5-2.5-2.5m2.5 2.5-2.5 2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const IconDatePriceRange: IconComponent = ({ className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className={className}>
    <rect x="5" y="5" width="14" height="14" rx="1.5" fill="currentColor" fillOpacity="0.1" />
    <path d="M12 7.5v9M7.5 12h9" strokeLinecap="round" />
    <path d="M10.5 9 12 7.5 13.5 9M15 10.5 16.5 12 15 13.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

interface ToolMenuItem {
  id: DrawingToolId;
  label: string;
  hint: string;
  icon: IconComponent;
}

interface ToolMenuSection {
  title: string;
  items: ToolMenuItem[];
}

interface ToolGroupSlot {
  id: 'lines' | 'fibZones' | 'prediction';
  title: string;
  defaultTool: DrawingToolId;
  sections: ToolMenuSection[];
}

const TOOL_GROUPS: ToolGroupSlot[] = [
  {
    id: 'lines',
    title: 'Trend Line Tools',
    defaultTool: 'trendline',
    sections: [
      {
        title: 'Lines & Channels',
        items: [
          { id: 'trendline', label: 'Trend line', hint: '2 clicks', icon: IconTrendline },
          { id: 'support', label: 'Support line', hint: '1 click', icon: IconHorizontalSupport },
          { id: 'resistance', label: 'Resistance line', hint: '1 click', icon: IconHorizontalResistance },
          { id: 'channel', label: 'Parallel channel', hint: '3 clicks', icon: IconChannel },
        ],
      },
    ],
  },
  {
    id: 'fibZones',
    title: 'Fibonacci & Zone Tools',
    defaultTool: 'fib',
    sections: [
      {
        title: 'Retracement & Zones',
        items: [
          { id: 'fib', label: 'Fib retracement', hint: '2 clicks', icon: IconFib },
          { id: 'zone', label: 'Supply / demand zone', hint: '2 clicks', icon: IconZone },
        ],
      },
    ],
  },
  {
    id: 'prediction',
    title: 'Forecasting, Volume & Measurement Tools',
    defaultTool: 'longPosition',
    sections: [
      {
        title: 'Forecasting',
        items: [
          { id: 'longPosition', label: 'Long position', hint: 'Red/Green R:R', icon: IconLongPosition },
          { id: 'shortPosition', label: 'Short position', hint: 'Red/Green R:R', icon: IconShortPosition },
          { id: 'forecast', label: 'Position forecast', hint: '2 clicks', icon: IconPositionForecast },
          { id: 'barsPattern', label: 'Bars pattern', hint: '3 clicks', icon: IconBarsPattern },
          { id: 'ghostFeed', label: 'Ghost feed', hint: '2 clicks', icon: IconGhostFeed },
        ],
      },
      {
        title: 'Volume-Based',
        items: [
          { id: 'anchoredVwap', label: 'Anchored VWAP', hint: '1 click', icon: IconAnchoredVwap },
          { id: 'fixedVolumeProfile', label: 'Fixed range volume profile', hint: '2 clicks', icon: IconFixedVolumeProfile },
          { id: 'anchoredVolumeProfile', label: 'Anchored volume profile', hint: '1 click', icon: IconAnchoredVolumeProfile },
        ],
      },
      {
        title: 'Measurers',
        items: [
          { id: 'priceRange', label: 'Price range', hint: '2 clicks', icon: IconPriceRange },
          { id: 'dateRange', label: 'Date range', hint: '2 clicks', icon: IconDateRange },
          { id: 'measure', label: 'Date and price range', hint: '2 clicks', icon: IconDatePriceRange },
        ],
      },
    ],
  },
];

const ALL_GROUP_ITEMS = new Map<DrawingToolId, ToolMenuItem>();
for (const group of TOOL_GROUPS) {
  for (const sec of group.sections) {
    for (const item of sec.items) {
      ALL_GROUP_ITEMS.set(item.id, item);
    }
  }
}

interface TradingViewDrawingRailProps {
  activeTool: DrawingToolId;
  onSelectTool: (tool: DrawingToolId) => void;
  magnetEnabled: boolean;
  onToggleMagnet: () => void;
  drawingsLocked: boolean;
  onToggleLock: () => void;
  drawingsHidden: boolean;
  onToggleHidden: () => void;
  drawingTextHidden: boolean;
  onToggleDrawingText: () => void;
  manualDrawingsCount: number;
  onClearManual: () => void;
}

export const TradingViewDrawingRail: React.FC<TradingViewDrawingRailProps> = ({
  activeTool,
  onSelectTool,
  magnetEnabled,
  onToggleMagnet,
  drawingsLocked,
  onToggleLock,
  drawingsHidden,
  onToggleHidden,
  drawingTextHidden,
  onToggleDrawingText,
  manualDrawingsCount,
  onClearManual,
}) => {
  const [openGroupId, setOpenGroupId] = useState<ToolGroupSlot['id'] | null>(null);
  const [flyoutTop, setFlyoutTop] = useState<number>(8);
  const [lastToolByGroup, setLastToolByGroup] = useState<Record<ToolGroupSlot['id'], DrawingToolId>>({
    lines: 'trendline',
    fibZones: 'fib',
    prediction: 'longPosition',
  });

  const railRef = useRef<HTMLDivElement | null>(null);

  // Sync group slot icon whenever activeTool changes externally (e.g. from top Forecast menu)
  useEffect(() => {
    for (const group of TOOL_GROUPS) {
      const has = group.sections.some((sec) => sec.items.some((i) => i.id === activeTool));
      if (has) {
        setLastToolByGroup((prev) =>
          prev[group.id] === activeTool ? prev : { ...prev, [group.id]: activeTool }
        );
      }
    }
  }, [activeTool]);

  // Dismiss flyout on outside click or Escape
  useEffect(() => {
    if (!openGroupId) return;
    const onPointerDown = (e: MouseEvent) => {
      if (railRef.current && !railRef.current.contains(e.target as Node)) {
        setOpenGroupId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenGroupId(null);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openGroupId]);

  const openGroup = TOOL_GROUPS.find((g) => g.id === openGroupId) ?? null;

  const handleOpenFlyout = (
    groupId: ToolGroupSlot['id'],
    anchorEl: HTMLElement | null
  ) => {
    if (openGroupId === groupId) {
      setOpenGroupId(null);
      return;
    }
    if (anchorEl && railRef.current) {
      const railRect = railRef.current.getBoundingClientRect();
      const btnRect = anchorEl.getBoundingClientRect();
      const relTop = Math.max(4, btnRect.top - railRect.top - 12);
      setFlyoutTop(relTop);
    }
    setOpenGroupId(groupId);
  };

  return (
    <div
      ref={railRef}
      aria-label="Chart drawing tools"
      className="relative w-12 shrink-0 border-r border-line bg-surface py-2 flex flex-col items-center gap-1 select-none z-30"
    >
      {/* 1. Crosshair / Cursor */}
      <button
        type="button"
        title="Crosshair / Pan (Esc)"
        aria-label="Crosshair / Pan"
        onClick={() => {
          onSelectTool('cursor');
          setOpenGroupId(null);
        }}
        className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
          activeTool === 'cursor'
            ? 'bg-primary text-white shadow-xs'
            : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
        }`}
      >
        <MousePointer2 className="h-4 w-4" />
      </button>

      {/* 2. Grouped TradingView Tool Slots with Flyout Menus */}
      {TOOL_GROUPS.map((group) => {
        const slotToolId = lastToolByGroup[group.id] ?? group.defaultTool;
        const slotItem = ALL_GROUP_ITEMS.get(slotToolId);
        const SlotIcon = slotItem?.icon ?? IconLongPosition;
        const groupIsActive = group.sections.some((sec) =>
          sec.items.some((item) => item.id === activeTool)
        );
        const isFlyoutOpen = openGroupId === group.id;

        return (
          <div key={group.id} className="relative group/slot w-full flex items-center justify-center">
            <button
              type="button"
              title={`${slotItem?.label ?? group.title} (click arrow for more tools)`}
              aria-label={slotItem?.label ?? group.title}
              onClick={(e) => {
                // Clicking main slot icon selects active tool if not open, or opens flyout for Prediction group on repeat click
                if (activeTool === slotToolId) {
                  handleOpenFlyout(group.id, e.currentTarget);
                } else {
                  onSelectTool(slotToolId);
                  setOpenGroupId(null);
                }
              }}
              className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                groupIsActive
                  ? 'bg-primary text-white shadow-xs'
                  : isFlyoutOpen
                    ? 'bg-surface-secondary text-ink'
                    : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
              }`}
            >
              <SlotIcon className="h-[18px] w-[18px]" />
            </button>

            {/* Right mini chevron trigger (TradingView style) */}
            <button
              type="button"
              title={`Open ${group.title}`}
              aria-label={`Open ${group.title}`}
              aria-expanded={isFlyoutOpen}
              onClick={(e) => {
                e.stopPropagation();
                handleOpenFlyout(group.id, e.currentTarget.parentElement);
              }}
              className={`absolute right-0.5 h-6 w-2.5 rounded-r flex items-center justify-center transition-opacity cursor-pointer ${
                isFlyoutOpen
                  ? 'opacity-100 text-primary bg-primary-soft/60'
                  : 'opacity-45 group-hover/slot:opacity-100 text-ink-muted hover:text-ink'
              }`}
            >
              <ChevronRight className="h-2.5 w-2.5" />
            </button>
          </div>
        );
      })}

      {/* Quick-access Direct Long & Short Position Buttons for 1-click speed */}
      <div className="w-6 border-t border-line my-0.5" />

      <button
        type="button"
        title="Long Position — Red/Green Stop Loss & Target Ratio (1-Click)"
        aria-label="Long Position Risk/Reward Tool"
        onClick={() => {
          onSelectTool('longPosition');
          setOpenGroupId(null);
        }}
        className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
          activeTool === 'longPosition'
            ? 'bg-[#089981] text-white shadow-xs'
            : 'text-[#089981] hover:bg-[#089981]/12'
        }`}
      >
        <IconLongPosition className="h-[18px] w-[18px]" />
      </button>

      <button
        type="button"
        title="Short Position — Red/Green Stop Loss & Target Ratio (1-Click)"
        aria-label="Short Position Risk/Reward Tool"
        onClick={() => {
          onSelectTool('shortPosition');
          setOpenGroupId(null);
        }}
        className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
          activeTool === 'shortPosition'
            ? 'bg-[#F23645] text-white shadow-xs'
            : 'text-[#F23645] hover:bg-[#F23645]/12'
        }`}
      >
        <IconShortPosition className="h-[18px] w-[18px]" />
      </button>

      {/* Quick Measure Ruler Shortcut (TradingView style) */}
      <button
        type="button"
        title="Date & Price Range Measure (2-Click)"
        aria-label="Measure Date and Price Range"
        onClick={() => {
          onSelectTool('measure');
          setOpenGroupId(null);
        }}
        className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
          activeTool === 'measure'
            ? 'bg-primary text-white shadow-xs'
            : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
        }`}
      >
        <IconDatePriceRange className="h-[17px] w-[17px]" />
      </button>

      <div className="w-6 border-t border-line my-1" />

      {/* Utility Controls: Magnet, Lock, Hide, Clear */}
      <button
        type="button"
        onClick={onToggleMagnet}
        title={magnetEnabled ? 'Magnet Snap: ON (snaps to OHLC wicks)' : 'Magnet Snap: OFF (free price)'}
        aria-label="Toggle OHLC magnet snap"
        className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
          magnetEnabled
            ? 'bg-primary-soft text-primary'
            : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
        }`}
      >
        <Magnet className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={onToggleLock}
        title={drawingsLocked ? 'Unlock all drawings' : 'Lock all drawing handles'}
        aria-label="Lock or unlock drawings"
        className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
          drawingsLocked
            ? 'bg-primary-soft text-primary'
            : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
        }`}
      >
        {drawingsLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
      </button>

      <button
        type="button"
        onClick={onToggleHidden}
        title={drawingsHidden ? 'Show all drawings' : 'Hide all drawings'}
        aria-label="Hide or show all drawings"
        className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
          drawingsHidden
            ? 'bg-primary-soft text-primary'
            : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
        }`}
      >
        {drawingsHidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>

      <button
        type="button"
        onClick={onToggleDrawingText}
        title={drawingTextHidden ? 'Show text labels on all drawings' : 'Hide text labels on all drawings (Long/Short, Measurers, Levels)'}
        aria-label="Hide or show text labels on all drawings"
        className={`relative h-8 w-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
          drawingTextHidden
            ? 'bg-primary-soft text-primary'
            : 'text-ink-muted hover:text-ink hover:bg-surface-secondary'
        }`}
      >
        <Type className="h-4 w-4" />
        {drawingTextHidden && (
          <span
            aria-hidden="true"
            className="absolute w-5 h-[1.6px] bg-current rotate-45 rounded-full"
          />
        )}
      </button>

      <button
        type="button"
        onClick={onClearManual}
        disabled={manualDrawingsCount === 0}
        title="Remove all manual drawings on this symbol & timeframe"
        aria-label="Remove all manual drawings"
        className="h-8 w-8 rounded-lg flex items-center justify-center text-ink-muted hover:text-danger-ink hover:bg-surface-secondary disabled:opacity-35 cursor-pointer"
      >
        <Trash2 className="h-4 w-4" />
      </button>

      {/* TradingView-Style Floating Grouped Flyout Popover */}
      {openGroup && (
        <div
          role="menu"
          aria-label={openGroup.title}
          style={{ top: Math.min(flyoutTop, 110) }}
          className="absolute left-full ml-1.5 w-64 max-h-[470px] overflow-y-auto rounded-xl border border-line bg-surface shadow-xl py-1.5 z-50"
        >
          {openGroup.sections.map((section, sIdx) => (
            <div
              key={section.title}
              className={sIdx > 0 ? 'mt-1 pt-1 border-t border-line' : ''}
            >
              <div className="px-3 py-1 text-[10.5px] font-semibold tracking-wider text-ink-muted">
                {section.title}
              </div>
              {section.items.map((item) => {
                const ItemIcon = item.icon;
                const isSelected = activeTool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setLastToolByGroup((prev) => ({ ...prev, [openGroup.id]: item.id }));
                      onSelectTool(item.id);
                      setOpenGroupId(null);
                    }}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-[12.5px] transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-primary-soft/80 text-primary font-semibold'
                        : 'text-ink hover:bg-surface-secondary'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <ItemIcon className="h-[18px] w-[18px] shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="text-[10px] text-ink-muted font-mono shrink-0">
                      {item.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
