import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useAgents } from '@/features/agents/hooks';
import { useProviders } from '@/features/providers/hooks';
import { useMCPStore } from '@/stores/mcp.store';
import { X, Trash2, Settings, ShieldAlert } from 'lucide-react';
import { ProviderLogo } from '@/components/shared/ProviderLogo';

interface NodeConfigDrawerProps {
  selectedNode: any;
  onClose: () => void;
  onUpdate: (nodeId: string, updatedData: any) => void;
  onDelete: (nodeId: string) => void;
}

export const NodeConfigDrawer: React.FC<NodeConfigDrawerProps> = ({
  selectedNode,
  onClose,
  onUpdate,
  onDelete,
}) => {
  const { data: agents = [] } = useAgents();
  const { data: providers = [] } = useProviders();
  const { getAllTools } = useMCPStore();
  const allTools = getAllTools();

  if (!selectedNode) return null;

  const data = selectedNode.data;
  const nodeType = data.nodeType || 'agent';
  const selectedAgent = agents.find((agent) => agent.id === data.agentId);
  const selectedProviderId = data.providerId || selectedAgent?.providerId;
  const selectedProvider = providers.find((provider) => provider.id === selectedProviderId);
  const selectedModelId = data.modelId || (
    selectedProviderId === selectedAgent?.providerId
      ? selectedAgent?.modelId
      : selectedProvider?.defaultModelId
  );

  const handleChange = (key: string, value: any) => {
    onUpdate(selectedNode.id, {
      ...data,
      [key]: value,
    });
  };

  return (
    <div className="absolute right-2 top-20 bottom-2 z-20 w-[calc(100%-1rem)] max-w-96 rounded-cards border border-border-default bg-bg-card p-4 shadow-md flex flex-col justify-between animate-in slide-in-from-right duration-200 sm:right-4 sm:bottom-4 sm:w-96 sm:p-5">
      <div className="space-y-4 overflow-y-auto pr-1">
        <div className="flex items-center justify-between pb-3 border-b border-border-default">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-fg-brand" />
            <h3 className="text-body font-[510] text-fg-primary">Configurar Nodo</h3>
            <Badge variant="outline" className="text-caption font-mono capitalize">
              {nodeType}
            </Badge>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar configuración del nodo"
            className="p-1 rounded-md text-fg-secondary hover:bg-bg-surface hover:text-fg-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div>
          <label className="block text-caption font-medium text-fg-secondary mb-1">
            Nombre / Etiqueta del Nodo
          </label>
          <Input
            value={data.label || ''}
            onChange={(e) => handleChange('label', e.target.value)}
          />
        </div>

        <div>
          <label className="block text-caption font-medium text-fg-secondary mb-1">
            Descripción
          </label>
          <Textarea
            rows={2}
            value={data.description || ''}
            onChange={(e) => handleChange('description', e.target.value)}
          />
        </div>

        {/* Dynamic configuration according to node type */}
        {nodeType === 'agent' && (
          <div className="space-y-4">
            <div>
              <label className="block text-caption font-medium text-fg-secondary mb-2">
                1. Elige un proveedor de IA
              </label>
              <div className="grid grid-cols-2 gap-2">
                {providers.map((provider) => {
                  const isSelected = selectedProviderId === provider.id;
                  const isConnected = provider.status === 'connected';
                  return (
                    <button
                      key={provider.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => onUpdate(selectedNode.id, {
                        ...data,
                        providerId: provider.id,
                        modelId: provider.defaultModelId || provider.models[0]?.id || '',
                      })}
                      className={`flex items-center gap-2 rounded-buttons border p-2 text-left transition-colors ${
                        isSelected
                          ? 'border-border-brand bg-bg-brand-subtle/30'
                          : 'border-border-default hover:border-border-hover hover:bg-bg-surface'
                      }`}
                    >
                      <ProviderLogo providerId={provider.id} size="sm" showBackground={false} />
                      <span className="min-w-0">
                        <span className="block truncate text-caption font-medium text-fg-primary">{provider.name}</span>
                        <span className={`block text-[11px] ${isConnected ? 'text-fg-success' : 'text-fg-muted'}`}>
                          {isConnected ? 'Conectado' : 'Sin conexión'}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedProvider && (
              <div>
                <label className="block text-caption font-medium text-fg-secondary mb-1">
                  2. Elige el modelo
                </label>
                <Select
                  value={selectedModelId || ''}
                  onChange={(e) => handleChange('modelId', e.target.value)}
                >
                  {selectedProvider.models.map((model) => (
                    <option key={model.id} value={model.id}>{model.name}</option>
                  ))}
                </Select>
                <p className="mt-1 text-caption text-fg-muted">
                  El nodo usará este proveedor y modelo al ejecutar el workflow.
                </p>
              </div>
            )}

            {!selectedProvider && (
              <p className="rounded-buttons border border-border-default bg-bg-surface p-3 text-caption text-fg-muted">
                Selecciona un proveedor para ver sus modelos y asignar un rol.
              </p>
            )}

            <div>
              <label className="block text-caption font-medium text-fg-secondary mb-1">
                3. Asigna un rol / perfil
              </label>
              <Select
                value={data.agentId || ''}
                disabled={!selectedProvider}
                onChange={(e) => {
                  const agent = agents.find((item) => item.id === e.target.value);
                  const providerId = data.providerId || agent?.providerId;
                  const modelId = data.modelId || (
                    providerId === agent?.providerId ? agent?.modelId : undefined
                  );
                  onUpdate(selectedNode.id, {
                    ...data,
                    label: !data.label || data.label === 'Agente IA' ? agent?.role || 'Agente IA' : data.label,
                    agentId: e.target.value,
                    providerId,
                    modelId,
                  });
                }}
              >
                <option value="">Selecciona un rol disponible...</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.role} · {a.name}
                  </option>
                ))}
              </Select>
              <p className="mt-1 text-caption text-fg-muted">
                Los perfiles creados en Agentes se pueden asignar al modelo elegido, por ejemplo Developer con Ollama o Claude.
              </p>
            </div>
          </div>
        )}

        {nodeType === 'mcp_tool' && (
          <div>
            <label className="block text-caption font-medium text-fg-secondary mb-1">
              Herramienta MCP
            </label>
            <Select
              value={data.toolId || ''}
              onChange={(e) => handleChange('toolId', e.target.value)}
            >
              <option value="">Selecciona herramienta MCP...</option>
              {allTools.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.serverName})
                </option>
              ))}
            </Select>
          </div>
        )}

        {nodeType === 'condition' && (
          <div>
            <label className="block text-caption font-medium text-fg-secondary mb-1">
              Expresión de Evaluación Lógica
            </label>
            <Input
              value={data.conditionExpr || ''}
              placeholder="ej. review.verdict === 'APPROVED'"
              onChange={(e) => handleChange('conditionExpr', e.target.value)}
            />
            <p className="mt-1 text-caption text-fg-secondary">
              Puerto True (arriba) si la expresión es verdadera, Puerto False (abajo) si es falsa.
            </p>
          </div>
        )}

        {nodeType === 'human_approval' && (
          <div className="p-3 rounded-buttons bg-bg-warning/40 border border-fg-warning text-caption text-fg-warning space-y-1">
            <div className="flex items-center gap-1.5 font-[510] text-fg-warning">
              <ShieldAlert className="h-4 w-4" />
              Aprobación humana
            </div>
            <p className="text-caption text-fg-warning/80">
              La ejecución de este pipeline se pausará automáticamente al llegar a este nodo hasta que un operador humano otorgue autorización explícita.
            </p>
          </div>
        )}
      </div>

      <div className="pt-4 border-t border-border-default flex items-center justify-between">
        <Button
          variant="destructive"
          size="sm"
          className="text-caption"
          onClick={() => {
            onDelete(selectedNode.id);
            onClose();
          }}
        >
          <Trash2 className="mr-1.5 h-3.5 w-3.5" />
          Eliminar Nodo
        </Button>

        <Button variant="default" size="sm" className="text-caption" onClick={onClose}>
          Cerrar
        </Button>
      </div>
    </div>
  );
};

