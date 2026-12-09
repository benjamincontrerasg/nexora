import React from 'react';
import { Activity, ArrowRight, BarChart3, DollarSign, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const AnalyticsPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-title font-[510] tracking-tight text-fg-primary sm:text-2xl">
          <BarChart3 className="h-5 w-5 text-fg-muted" />
          Uso y métricas
        </h2>
        <p className="mt-1 text-body text-fg-secondary">
          El consumo y los costos aparecerán aquí cuando la telemetría esté conectada.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Tokens', icon: Zap },
          { label: 'Costo', icon: DollarSign },
          { label: 'Ejecuciones', icon: Activity },
        ].map(({ label, icon: Icon }) => (
          <Card key={label}>
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-caption text-fg-secondary">{label}</p>
                <p className="mt-1 text-title font-[510] text-fg-muted">—</p>
              </div>
              <Icon className="h-4 w-4 text-fg-muted" />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-subtitle">Aún no hay métricas disponibles</CardTitle>
          <CardDescription>
            Esta vista no usa cifras de ejemplo. Los gráficos se habilitarán cuando el backend registre actividad y consumo reales.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-4 border-t border-border-default pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl text-caption leading-relaxed text-fg-muted">
            Puedes configurar un proveedor de IA mientras se conecta la telemetría.
          </p>
          <Button onClick={() => navigate('/providers')} className="shrink-0">
            Configurar proveedor <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};
