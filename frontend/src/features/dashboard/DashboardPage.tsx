import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, ArrowRight, Bot, Check, ChevronRight, Cpu } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAgents } from '@/features/agents/hooks';
import { useProviders } from '@/features/providers/hooks';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { data: agents = [] } = useAgents();
  const { data: providers = [] } = useProviders();
  const [dismissOnboarding, setDismissOnboarding] = useState(false);

  const connectedProvidersCount = providers.filter((provider) => provider.status === 'connected').length;
  const activeAgentsCount = agents.filter((agent) => agent.status === 'active').length;

  const onboardingSteps = [
    {
      id: 1,
      title: 'Conecta un proveedor',
      description: 'Configura el acceso a tu modelo de IA.',
      complete: connectedProvidersCount > 0,
      action: 'Gestionar proveedores',
      path: '/providers',
    },
    {
      id: 2,
      title: 'Configura tu primer agente',
      description: 'Define su rol, instrucciones y herramientas.',
      complete: agents.length > 0,
      action: 'Ver agentes',
      path: '/agents',
    },
    {
      id: 3,
      title: 'Crea un workflow',
      description: 'Conecta agentes y herramientas en un flujo.',
      complete: false,
      action: 'Abrir workflows',
      path: '/workflows',
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {connectedProvidersCount === 0 && !dismissOnboarding && (
        <Card className="border-border-default bg-bg-card">
          <CardContent className="p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-default pb-4">
              <div>
                <p className="text-caption font-medium tracking-wider text-fg-muted">Primeros pasos</p>
                <h2 className="mt-1 text-subtitle font-[510] text-fg-primary">Prepara tu espacio de trabajo</h2>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setDismissOnboarding(true)}>
                Ocultar
              </Button>
            </div>
            <div className="grid gap-3 pt-4 md:grid-cols-3">
              {onboardingSteps.map((step) => (
                <button
                  key={step.id}
                  onClick={() => navigate(step.path)}
                  className="group flex min-h-36 flex-col justify-between rounded-cards border border-border-default bg-bg-base p-4 text-left transition-colors hover:border-border-hover hover:bg-bg-surface"
                >
                  <div>
                    <span className="flex h-7 w-7 items-center justify-center rounded-full border border-border-default bg-bg-surface text-caption text-fg-secondary">
                      {step.complete ? <Check className="h-4 w-4 text-fg-success" /> : step.id}
                    </span>
                    <h3 className="mt-3 text-body font-medium text-fg-primary">{step.title}</h3>
                    <p className="mt-1 text-caption leading-relaxed text-fg-muted">{step.description}</p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 text-caption text-fg-secondary group-hover:text-fg-primary">
                    {step.action}<ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <section aria-label="Configuración actual" className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-cards border border-border-default bg-bg-card px-4 py-3">
        <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-fg-muted" />
            <span className="text-caption text-fg-secondary">Proveedores</span>
            <span className="font-mono text-body font-medium text-fg-primary">{connectedProvidersCount}</span>
        </div>

        <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-fg-muted" />
            <span className="text-caption text-fg-secondary">Agentes activos</span>
            <span className="font-mono text-body font-medium text-fg-primary">{activeAgentsCount}/{agents.length}</span>
        </div>

      </section>

      <Card>
        <CardContent className="flex min-h-56 flex-col items-center justify-center p-6 text-center">
          <Activity className="mb-3 h-6 w-6 text-fg-muted" />
          <h2 className="text-body font-medium text-fg-primary">El historial aparecerá aquí</h2>
          <p className="mt-1 max-w-md text-caption leading-relaxed text-fg-muted">
            La actividad de ejecuciones y consumo aparecerá cuando haya datos disponibles.
          </p>
          <Button variant="outline" className="mt-4" onClick={() => navigate('/providers')}>
            Configurar proveedor <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};
