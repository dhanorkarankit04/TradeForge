import React from 'react';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookOpen,
  Bookmark,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Code2,
  Compass,
  Database,
  FileSpreadsheet,
  Filter,
  GitCompare,
  History,
  Layers,
  LayoutDashboard,
  LineChart,
  Play,
  PlusCircle,
  Radar,
  Scale,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { NavViewId } from '../types/tradeforge';

interface NavItem {
  id: NavViewId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  planned?: boolean;
  plannedPhase?: string;
  plannedDesc?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export const SIDEBAR_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'market-overview', label: 'Market Overview', icon: GlobeIcon },
    ],
  },
  {
    title: 'Research',
    items: [
      { id: 'screener', label: 'Stock Screener', icon: Filter },
      { id: 'chartink-screener', label: 'Chartink Screener', icon: Code2 },
      { id: 'index-rebalance', label: 'Nifty Index Changes', icon: ArrowLeftRight },
      { id: 'stock-research', label: 'Stock Research', icon: LineChart },
      { id: 'chart-studio', label: 'Chart Studio', icon: BarChart3 },
      { id: 'seasonality', label: 'Seasonality Monthly', icon: CalendarRange },
    ],
  },
  {
    title: 'Strategies',
    items: [
      { id: 'strategy-playbook', label: 'Strategy Playbook', icon: Compass },
      { id: 'strategy-library', label: 'Strategy Library', icon: Layers },
      { id: 'strategy-builder', label: 'Strategy Builder', icon: PlusCircle },
      { id: 'strategy-scanner', label: 'Strategy Scanner', icon: Radar },
      { id: 'backtesting', label: 'Backtesting', icon: GitCompare },
    ],
  },
  {
    title: 'Opportunities',
    items: [
      { id: 'watchlists', label: 'Smart Watchlists', icon: Bookmark },
      { id: 'trade-planner', label: 'Trade Planner', icon: Scale },
      { id: 'paper-trades', label: 'Paper Trade Tracker', icon: TrendingUp },
    ],
  },
  {
    title: 'Monitoring',
    items: [
      { id: 'alerts', label: 'Alerts & Channels', icon: Bell },
      { id: 'journal', label: 'Research Journal', icon: BookOpen },
      { id: 'reports-fno', label: 'Reports & F&O', icon: FileSpreadsheet },
    ],
  },
  {
    title: 'Administration',
    items: [
      { id: 'documents', label: 'Documents & PDF', icon: FileSpreadsheet },
      { id: 'data-sources', label: 'Market Data Sources', icon: Database },
      { id: 'settings', label: 'Application Settings', icon: Settings },
    ],
  },
];

function GlobeIcon({ className }: { className?: string }) {
  return <Compass className={className} />;
}

interface SidebarProps {
  activeView: NavViewId;
  activePlannedLabel: string | null;
  collapsed: boolean;
  mobileOpen: boolean;
  onSelectView: (view: NavViewId, plannedLabel?: string) => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeView,
  activePlannedLabel,
  collapsed,
  mobileOpen,
  onSelectView,
  onToggleCollapse,
  onCloseMobile,
}: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col bg-surface border-r border-line select-none">
      {/* Brand header */}
      <div className="flex h-15 items-center justify-between px-4 border-b border-line shrink-0">
        <button
          onClick={() => {
            onSelectView('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white font-semibold text-sm">
            TF
          </span>
          {!collapsed && (
            <span className="text-[16px] font-bold tracking-tight text-ink whitespace-nowrap">
              TradeForge
            </span>
          )}
        </button>

        <button
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-surface-secondary transition-colors"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>

        <button
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="flex lg:hidden h-8 w-8 items-center justify-center rounded-md text-ink-muted hover:text-ink hover:bg-surface-secondary"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary navigation">
        {SIDEBAR_GROUPS.map((group) => (
          <div key={group.title}>
            {!collapsed && (
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-wider text-ink-muted">
                {group.title}
              </div>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.planned
                  ? activeView === 'planned-roadmap' && activePlannedLabel === item.label
                  : activeView === item.id;

                return (
                  <li key={`${group.title}-${item.label}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectView(item.id, item.planned ? item.label : undefined);
                        onCloseMobile();
                      }}
                      title={collapsed ? `${item.label}${item.planned ? ` (${item.plannedPhase} Planned)` : ''}` : undefined}
                      className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-primary-soft text-primary'
                          : item.planned
                            ? 'text-ink-muted/80 hover:bg-surface-secondary hover:text-ink'
                            : 'text-ink-muted hover:bg-surface-secondary hover:text-ink'
                      } ${collapsed ? 'justify-center px-0' : ''}`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-primary' : ''}`} />
                      {!collapsed && (
                        <>
                          <span className="truncate flex-1 text-left">{item.label}</span>
                          {item.planned && (
                            <span className="text-[10.5px] font-medium text-ink-muted">
                              {item.plannedPhase}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Quiet research-only boundary footer */}
      {!collapsed && (
        <div className="border-t border-line px-4 py-3 text-[11.5px] text-ink-muted leading-relaxed">
          <div className="flex items-center gap-1.5 font-medium text-ink">
            <ShieldCheck className="h-3.5 w-3.5 text-success shrink-0" />
            <span>Research Only · Manual Groww</span>
          </div>
          <p className="mt-1">No live order execution. INR · Asia/Kolkata (IST).</p>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop collapsible rail */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-150 ${
          collapsed ? 'w-[68px]' : 'w-[252px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[264px] max-w-[85vw] h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}

// Keep unused icon imports cleanly referenced if needed elsewhere
export const SIDEBAR_META_ICONS = { Activity, BarChart3, History, Play, Sliders, Sparkles };
