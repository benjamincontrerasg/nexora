import React from 'react';
import { ProviderLogo } from './ProviderLogo';
import { Bot } from 'lucide-react';

interface AgentAvatarProps {
  agentName?: string;
  role?: string;
  providerId?: string;
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  status?: 'active' | 'idle' | 'running' | 'paused' | 'error';
}

const avatarSizes = {
  xs: 'h-6 w-6 text-caption',
  sm: 'h-8 w-8 text-caption',
  md: 'h-10 w-10 text-body',
  lg: 'h-12 w-12 text-subtitle',
  xl: 'h-14 w-14 text-lg',
};

const providerBadgeSizes = {
  xs: 'h-2.5 w-2.5 -bottom-0.5 -right-0.5',
  sm: 'h-3.5 w-3.5 -bottom-1 -right-1',
  md: 'h-4 w-4 -bottom-1 -right-1',
  lg: 'h-5 w-5 -bottom-1.5 -right-1.5',
  xl: 'h-6 w-6 -bottom-1.5 -right-1.5',
};

export const AgentAvatar: React.FC<AgentAvatarProps> = ({
  agentName = '',
  role = 'Developer',
  providerId,
  avatarUrl,
  size = 'md',
  className = '',
  status,
}) => {
  const resolvedProviderId =
    providerId ||
    (agentName.toLowerCase().includes('architect')
      ? 'openai'
      : agentName.toLowerCase().includes('developer')
      ? 'anthropic'
      : agentName.toLowerCase().includes('reviewer')
      ? 'openai'
      : agentName.toLowerCase().includes('research')
      ? 'gemini'
      : agentName.toLowerCase().includes('coordinator')
      ? 'anthropic'
      : 'ollama');

  const initials = agentName
    ? agentName
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'AI';

  return (
    <div className={`relative shrink-0 inline-flex items-center justify-center ${className}`}>
      {/* Main Agent Avatar Circle/Square */}
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={agentName}
          title={role ? `${agentName} · ${role}` : agentName}
          className={`${avatarSizes[size]} rounded-cards object-cover border border-border-default`}
        />
      ) : (
        <div
          aria-label={role ? `${agentName} · ${role}` : agentName}
          title={role ? `${agentName} · ${role}` : agentName}
          className={`${avatarSizes[size]} rounded-cards bg-bg-surface border border-border-default text-fg-primary font-[510] flex items-center justify-center relative overflow-hidden`}
        >
          {initials || <Bot className="h-4 w-4" />}
        </div>
      )}

      {/* Floating Provider Logo Badge (Claude, OpenAI, Gemini, Ollama) */}
      {resolvedProviderId && (
        <div
          className={`absolute ${providerBadgeSizes[size]} rounded-full bg-bg-card p-0.5 shadow-sm ring-1 ring-border-default flex items-center justify-center z-10`}
          title={`Proveedor: ${resolvedProviderId}`}
        >
          <ProviderLogo providerId={resolvedProviderId} size="xs" rounded="full" showBackground={false} />
        </div>
      )}

      {/* Status Dot */}
      {status === 'running' && (
        <span role="status" aria-label="En ejecución" className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-fg-warning ring-2 ring-bg-base" />
      )}
      {status === 'active' && (
        <span role="status" aria-label="Activo" className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-fg-success ring-2 ring-bg-base" />
      )}
    </div>
  );
};
