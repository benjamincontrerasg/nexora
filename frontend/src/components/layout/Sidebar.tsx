import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Cpu,
  Bot,
  Server,
  GitFork,
  MessageSquare,
  Activity,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useChatStore } from '@/stores/chat.store';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  showBadge?: boolean;
}

interface NavGroup {
  groupTitle: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const location = useLocation();
  const { conversations } = useChatStore();

  // Contar aprobaciones pendientes reales en conversaciones
  const pendingApprovalsCount = conversations.reduce((acc, conv) => {
    const pendingInConv = conv.messages.filter(
      (m) => m.approvalRequest?.status === 'pending'
    ).length;
    return acc + pendingInConv;
  }, 0);

  const navGroups: NavGroup[] = [
    {
      groupTitle: 'General',
      items: [
        { path: '/', label: 'Dashboard', icon: LayoutDashboard },
      ],
    },
    {
      groupTitle: 'Construir',
      items: [
        { path: '/providers', label: 'Proveedores', icon: Cpu },
        { path: '/agents', label: 'Agentes', icon: Bot },
        { path: '/mcp', label: 'MCP Hub', icon: Server },
        { path: '/workflows', label: 'Flujos de Trabajo', icon: GitFork },
      ],
    },
    {
      groupTitle: 'Operar',
      items: [
        {
          path: '/chat',
          label: 'Chat',
          icon: MessageSquare,
          showBadge: pendingApprovalsCount > 0,
        },
        { path: '/executions', label: 'Ejecuciones', icon: Activity },
        { path: '/analytics', label: 'Métricas', icon: BarChart3 },
      ],
    },
    {
      groupTitle: 'Ajustes',
      items: [
        { path: '/audit', label: 'Auditoría', icon: ShieldCheck },
        { path: '/settings', label: 'Configuración', icon: Settings },
      ],
    },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={onCloseMobile}
        />
      )}

      {/* Main Sidebar Element */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-border-default bg-bg-card transition-all duration-300 ease-in-out lg:static',
          collapsed ? 'w-18' : 'w-64',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Logo & Brand */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-border-default/80 shrink-0">
          <NavLink
            to="/"
            onClick={onCloseMobile}
            className="flex items-center space-x-3 overflow-hidden group"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-cards bg-bg-surface border border-border-default p-1 shadow-sm transition-all">
              <img
                src="/nexora-logo.png"
                alt="NEXORA Logo"
                className="h-full w-full object-contain filter drop-shadow select-none"
              />
            </div>
            {!collapsed && (
              <div className="flex flex-col">
                <span className="text-subtitle font-[510] tracking-tight text-fg-primary">NEXORA</span>
                <span className="text-caption text-fg-muted">Agentes y flujos</span>
              </div>
            )}
          </NavLink>

          {/* Desktop Collapse Button */}
          <button
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'}
            className="hidden lg:flex h-7 w-7 items-center justify-center rounded-md border border-border-default text-fg-secondary hover:bg-bg-surface hover:text-fg-primary transition-colors cursor-pointer"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Grouped Navigation Links */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {navGroups.map((group) => (
            <div key={group.groupTitle} className="space-y-1">
              {!collapsed && (
                <div className="px-3 pb-1 text-caption font-[510] tracking-wider text-fg-muted">
                  {group.groupTitle}
                </div>
              )}

              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.path === '/'
                    ? location.pathname === '/'
                    : location.pathname.startsWith(item.path);

                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    onClick={onCloseMobile}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      'flex items-center rounded-buttons px-3 py-2 text-body font-medium transition-all group relative',
                      isActive
                        ? 'bg-bg-surface/70 text-fg-primary font-[510]'
                        : 'text-fg-secondary hover:bg-bg-surface hover:text-fg-primary'
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0 transition-colors',
                        isActive ? 'text-fg-brand' : 'text-fg-muted group-hover:text-fg-primary',
                        collapsed ? 'mx-auto' : 'mr-3'
                      )}
                    />

                    {!collapsed && (
                      <span className="flex-1 truncate text-caption sm:text-body">{item.label}</span>
                    )}

                    {/* Pending Approvals Counter Badge */}
                    {!collapsed && item.showBadge && (
                      <span className="ml-auto rounded-full bg-fg-warning/20 px-2 py-0.5 text-caption font-mono font-[510] text-fg-warning border border-fg-warning/40 animate-pulse">
                        {pendingApprovalsCount} pend.
                      </span>
                    )}

                    {collapsed && item.showBadge && (
                      <span className="absolute top-1 right-1 h-2 w-2 rounded-full bg-fg-warning" />
                    )}

                    {isActive && (
                      <div className="absolute left-0 top-2 bottom-2 w-0.5 rounded-r bg-bg-brand" />
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </div>

        {/* Bottom System Status Widget */}
        <div className="p-3 border-t border-border-default/80 shrink-0">
          {!collapsed ? (
            <div className="rounded-buttons border border-border-default/90 bg-bg-card/60 p-2.5">
              <div className="flex items-center justify-between mb-1">
                <span className="flex items-center gap-1.5 text-caption font-medium text-fg-secondary">
                  <ShieldCheck className="h-3.5 w-3.5 text-fg-muted" />
                  Aprobación de escritura
                </span>
              </div>
              <p className="text-caption text-fg-muted">
                Las acciones de escritura requieren revisión humana.
              </p>
            </div>
          ) : (
            <div
              className="flex justify-center py-2"
              title="Revisión humana para acciones de escritura"
            >
              <ShieldCheck className="h-5 w-5 text-fg-success" />
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
