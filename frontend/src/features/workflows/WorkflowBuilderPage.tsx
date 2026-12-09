import React, { useState, useCallback, useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Panel,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  Connection,
  Edge,
  Node,
  BackgroundVariant,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import {
  StartNode,
  AgentNode,
  MCPToolNode,
  ConditionNode,
  ParallelNode,
  ApprovalNode,
  OutputNode,
  EndNode,
} from './nodes/CustomNodes';
import { NodeConfigDrawer } from './NodeConfigDrawer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { useWorkflowsStore } from '@/stores/workflows.store';
import { useSaveWorkflow } from './hooks';
import { WorkflowNodeType } from '@/types';
import { generateId } from '@/lib/utils';
import {
  Play,
  Square,
  Save,
  Plus,
  Copy,
  Trash2,
  Bot,
  Wrench,
  GitBranch,
  Split,
  ShieldCheck,
  Package,
  Flag,
  Sparkles,
  Layers,
  Download,
  Upload,
  Globe,
  Check,
} from 'lucide-react';
import { toast } from '@/stores/toast.store';
import { WORKFLOW_TEMPLATES, WorkflowTemplate } from './templates';

const nodeTypes = {
  startNode: StartNode,
  agentNode: AgentNode,
  mcpToolNode: MCPToolNode,
  conditionNode: ConditionNode,
  parallelNode: ParallelNode,
  approvalNode: ApprovalNode,
  outputNode: OutputNode,
  endNode: EndNode,
};

export const WorkflowBuilderPage: React.FC = () => {
  const {
    workflows,
    activeWorkflowId,
    setActiveWorkflowId,
    getActiveWorkflow,
    saveWorkflow,
    createWorkflow,
    duplicateWorkflow,
    deleteWorkflow,
    startSimulation,
    stopSimulation,
    isSimulating,
  } = useWorkflowsStore();
  const saveWorkflowMutation = useSaveWorkflow();

  const currentWorkflow = getActiveWorkflow();

  const [nodes, setNodes] = useState<Node[]>(currentWorkflow?.nodes as any || []);
  const [edges, setEdges] = useState<Edge[]>(currentWorkflow?.edges as any || []);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [showWebhookModal, setShowWebhookModal] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // Sync state if active workflow changes
  React.useEffect(() => {
    if (currentWorkflow) {
      setNodes(currentWorkflow.nodes as any);
      setEdges(currentWorkflow.edges as any);
      setSelectedNode(null);
    }
  }, [currentWorkflow?.id]);

  const onNodesChange = useCallback(
    (changes: any) => setNodes((nds) => applyNodeChanges(changes, nds)),
    []
  );

  const onEdgesChange = useCallback(
    (changes: any) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    []
  );

  const onConnect = useCallback(
    (params: Connection) =>
      setEdges((eds) =>
        addEdge({ ...params, animated: true, style: { stroke: 'var(--color-border-hover)', strokeWidth: 2 } }, eds)
      ),
    []
  );

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    // Si no es un agente de Claude o si ya está expandido, abrir drawer
    const isClaude =
      node.type === 'agentNode' &&
      ((node.data?.label as string || '').toLowerCase().includes('developer') ||
       (node.data?.label as string || '').toLowerCase().includes('coordinator') ||
       (node.data?.agentId as string || '').toLowerCase().includes('developer') ||
       (node.data?.agentId as string || '').toLowerCase().includes('coordinator'));

    if (!isClaude || node.data?.isExpanded) {
      setSelectedNode(node);
    }
  }, []);

  const onNodeDoubleClick = useCallback((_: React.MouseEvent, node: Node) => {
    // Doble clic abre/cierra la tarjeta expandida del agente
    setNodes((prev) =>
      prev.map((n) =>
        n.id === node.id
          ? { ...n, data: { ...n.data, isExpanded: !n.data?.isExpanded } }
          : n
      )
    );
    setSelectedNode(node);
  }, []);

  const handleAddNode = (type: WorkflowNodeType, label: string) => {
    const typeMapping: Record<WorkflowNodeType, string> = {
      start: 'startNode',
      agent: 'agentNode',
      mcp_tool: 'mcpToolNode',
      condition: 'conditionNode',
      parallel: 'parallelNode',
      human_approval: 'approvalNode',
      output: 'outputNode',
      end: 'endNode',
    };

    const newNode: Node = {
      id: generateId('node'),
      type: typeMapping[type] || 'agentNode',
      position: { x: 350 + Math.random() * 80, y: 220 + Math.random() * 80 },
      data: {
        label,
        nodeType: type,
        status: 'idle',
      },
    };

    setNodes((prev) => [...prev, newNode]);
    setSelectedNode(newNode);
  };

  const handleUpdateNodeData = (nodeId: string, updatedData: any) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, data: updatedData } : n))
    );
    setSelectedNode((prev) => (prev?.id === nodeId ? { ...prev, data: updatedData } : prev));
  };

  const handleDeleteNode = (nodeId: string) => {
    setNodes((prev) => prev.filter((n) => n.id !== nodeId));
    setEdges((prev) => prev.filter((e) => e.source !== nodeId && e.target !== nodeId));
    setSelectedNode(null);
  };

  const handleSave = () => {
    if (currentWorkflow) {
      saveWorkflow(currentWorkflow.id, nodes as any, edges as any);
      saveWorkflowMutation.mutate({
        ...currentWorkflow,
        nodes: nodes as any,
        edges: edges as any,
      });
      setSaveFeedback('Flujo guardado');
      setTimeout(() => setSaveFeedback(null), 2500);
    }
  };

  const handleDuplicate = () => {
    if (currentWorkflow) {
      const dup = duplicateWorkflow(currentWorkflow.id);
      if (dup) {
        toast.success('Flujo duplicado', `Copia creada: "${dup.name}"`);
      }
    }
  };

  const handleExportJson = () => {
    if (!currentWorkflow) return;
    const jsonStr = JSON.stringify({ ...currentWorkflow, nodes, edges }, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${currentWorkflow.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Flujo exportado', 'Archivo JSON generado y descargado.');
  };

  const handleNewWorkflow = () => {
    const name = prompt('Nombre del nuevo flujo:', 'Nuevo flujo multiagente');
    if (name) {
      createWorkflow(name, 'Flujo de trabajo multiagente');
    }
  };

  // Run Visual Simulation
  const handleRunSimulation = async () => {
    if (!currentWorkflow || isSimulating) return;

    // Reset nodes status
    setNodes((prev) =>
      prev.map((n) => ({
        ...n,
        data: { ...n.data, status: 'idle' },
      }))
    );

    await startSimulation(currentWorkflow.id, (nodeId, status) => {
      setNodes((prev) =>
        prev.map((n) => (n.id === nodeId ? { ...n, data: { ...n.data, status } } : n))
      );
    });
  };

  return (
    <div className="relative min-h-[28rem] h-[calc(100dvh-8rem)] w-full rounded-cards border border-border-default bg-bg-card overflow-hidden flex flex-col">
      {/* Top Toolbar */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-3 border-b border-border-default bg-bg-card px-3 py-2.5 sm:px-4">
        {/* Workflow Switcher & Info */}
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 font-[510] text-body text-fg-primary">
            <Layers className="h-4 w-4 text-fg-brand" />
            <span className="hidden sm:inline">Flujo:</span>
          </div>

          <div className="w-56 sm:w-80">
            <Select
              value={activeWorkflowId}
              onChange={(e) => setActiveWorkflowId(e.target.value)}
              className="text-caption h-8"
            >
              {workflows.map((wf) => (
                <option key={wf.id} value={wf.id}>
                  {wf.name} ({wf.version})
                </option>
              ))}
            </Select>
          </div>

          <Badge variant="outline" className="text-caption hidden md:inline-flex">
            v{currentWorkflow?.version || '1.0.0'}
          </Badge>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {saveFeedback && (
            <span className="text-caption font-mono text-fg-success font-[510] animate-in fade-in">
              {saveFeedback}
            </span>
          )}

          <Button
            variant="outline"
            size="sm"
            className="text-caption h-8"
            onClick={handleSave}
          >
            <Save className="mr-1.5 h-3.5 w-3.5" />
            Guardar
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="text-caption h-8"
            onClick={handleDuplicate}
            title="Duplicar Workflow"
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="text-caption h-8"
            onClick={handleExportJson}
            title="Exportar Workflow como JSON"
          >
            <Download className="h-3.5 w-3.5" />
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="text-caption h-8"
            onClick={() => setShowTemplatesModal(true)}
            title="Crear desde plantilla"
          >
            <Sparkles className="mr-1 h-3.5 w-3.5 text-fg-brand" /> Plantillas
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="text-caption h-8"
            onClick={() => setShowWebhookModal(true)}
            title="Webhook de Trigger externo"
          >
            <Globe className="mr-1 h-3.5 w-3.5 text-fg-success" /> Webhook
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="text-caption h-8"
            onClick={() => {
              const input = document.createElement('input');
              input.type = 'file';
              input.accept = '.json';
              input.onchange = (e) => {
                const file = (e.target as HTMLInputElement).files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (ev) => {
                  try {
                    const imported = JSON.parse(ev.target?.result as string);
                    if (!imported.name || !imported.nodes) {
                      toast.error('Formato Inválido', 'El archivo JSON no contiene un workflow válido.');
                      return;
                    }
                    createWorkflow(imported.name, imported.description || 'Workflow importado');
                    const created = workflows[workflows.length - 1];
                    if (created) {
                      saveWorkflow(created.id, imported.nodes, imported.edges || []);
                      setActiveWorkflowId(created.id);
                    }
                    toast.success('Workflow Importado', `"${imported.name}" importado correctamente.`);
                  } catch {
                    toast.error('Error de Importación', 'El archivo no contiene JSON válido.');
                  }
                };
                reader.readAsText(file);
              };
              input.click();
            }}
            title="Importar Workflow desde JSON"
          >
            <Upload className="mr-1 h-3.5 w-3.5" /> Importar
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="text-caption h-8 text-fg-brand"
            onClick={handleNewWorkflow}
          >
            <Plus className="mr-1 h-3.5 w-3.5" /> Nuevo
          </Button>

          {/* Simulation Toggle */}
          {!isSimulating ? (
            <Button
              variant="default"
              size="sm"
              onClick={handleRunSimulation}
              className="text-caption h-8"
            >
              <Play className="mr-1.5 h-3.5 w-3.5 fill-current" />
              Simular Ejecución
            </Button>
          ) : (
            <Button
              variant="destructive"
              size="sm"
              onClick={stopSimulation}
              className="text-caption h-8"
            >
              <Square className="mr-1.5 h-3.5 w-3.5 fill-current" />
              Detener
            </Button>
          )}
        </div>
      </div>

      {/* Main React Flow Canvas */}
      <div className="flex-1 w-full h-full">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={onNodeClick}
          onNodeDoubleClick={onNodeDoubleClick}
          nodeTypes={nodeTypes as any}
          colorMode="dark"
          fitView
          minZoom={0.55}
          maxZoom={1.5}
        >
          <Panel position="top-left" className="!m-3">
            <details className="group rounded-cards border border-border-default bg-bg-card shadow-sm">
              <summary className="cursor-pointer list-none px-3 py-2 text-caption font-medium text-fg-secondary marker:hidden">
                + Agregar nodos
              </summary>
              <div className="flex min-w-40 flex-col gap-1 border-t border-border-default p-2">
                {[
                  ['agent', 'Agente IA', Bot],
                  ['mcp_tool', 'Herramienta MCP', Wrench],
                  ['condition', 'Condición', GitBranch],
                  ['parallel', 'Ejecución paralela', Split],
                  ['human_approval', 'Aprobación humana', ShieldCheck],
                  ['output', 'Resultado', Package],
                  ['end', 'Fin del flujo', Flag],
                ].map(([type, label, Icon]) => {
                  const NodeIcon = Icon as typeof Bot;
                  return (
                    <button
                      key={type as string}
                      onClick={() => handleAddNode(type as WorkflowNodeType, label as string)}
                      className="flex items-center gap-2 rounded-buttons px-2.5 py-2 text-caption text-fg-secondary transition-colors hover:bg-bg-surface hover:text-fg-primary"
                    >
                      <NodeIcon className="h-3.5 w-3.5 text-fg-muted" />
                      <span>{label as string}</span>
                    </button>
                  );
                })}
              </div>
            </details>
          </Panel>
          <Background color="var(--color-border-default)" gap={20} size={1} variant={BackgroundVariant.Dots} />
          <Controls className="!border-border-default !bg-bg-card !text-fg-secondary" />
          <MiniMap
            nodeStrokeColor="var(--color-fg-muted)"
            nodeColor="var(--color-graphite)"
            maskColor="rgba(8, 9, 10, 0.72)"
            className="!border-border-default !bg-bg-card rounded-buttons overflow-hidden"
          />
        </ReactFlow>
      </div>

      {/* Node Config Drawer (when a node is clicked) */}
      {selectedNode && (
        <NodeConfigDrawer
          selectedNode={selectedNode}
          onClose={() => setSelectedNode(null)}
          onUpdate={handleUpdateNodeData}
          onDelete={handleDeleteNode}
        />
      )}

      {/* Templates Modal */}
      {showTemplatesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 " onClick={() => setShowTemplatesModal(false)}>
          <div className="w-full max-w-2xl mx-4 max-h-[80vh] overflow-y-auto rounded-cards border border-border-default bg-bg-card shadow-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-fg-brand" />
                <h2 className="text-lg font-[510] text-fg-primary">Plantillas de flujos</h2>
              </div>
              <button aria-label="Cerrar plantillas" onClick={() => setShowTemplatesModal(false)} className="p-1.5 rounded-buttons text-fg-secondary hover:text-fg-primary hover:bg-bg-surface transition-colors cursor-pointer">
                <Square className="h-4 w-4" />
              </button>
            </div>
            <p className="text-caption text-fg-secondary mb-4">
              Elige una plantilla para empezar con nodos y conexiones ya configurados.
            </p>
            <div className="space-y-3">
              {WORKFLOW_TEMPLATES.map((tpl) => (
                <div key={tpl.id} className="p-4 rounded-cards border border-border-default bg-bg-card/60 hover:border-border-brand/60 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-body font-[510] text-fg-primary">{tpl.name}</h3>
                        <Badge variant="secondary" className="text-caption">{tpl.badge}</Badge>
                        <Badge variant="outline" className="text-caption">{tpl.category}</Badge>
                      </div>
                      <p className="text-caption text-fg-secondary leading-relaxed">{tpl.description}</p>
                      <p className="text-caption text-fg-secondary mt-1 font-mono">
                        {tpl.workflow.nodes.length} nodos · {tpl.workflow.edges.length} conexiones
                      </p>
                    </div>
                    <Button
                      variant="default"
                      size="sm"
                      className="shrink-0 text-caption"
                      onClick={() => {
                        createWorkflow(tpl.workflow.name, tpl.workflow.description);
                        const created = workflows[workflows.length - 1];
                        if (created) {
                          saveWorkflow(created.id, tpl.workflow.nodes as any, tpl.workflow.edges as any);
                          setActiveWorkflowId(created.id);
                        }
                        setShowTemplatesModal(false);
                        toast.success('Plantilla aplicada', `Flujo "${tpl.name}" creado desde la plantilla.`);
                      }}
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" /> Crear
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Webhook Info Modal */}
      {showWebhookModal && currentWorkflow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 " onClick={() => setShowWebhookModal(false)}>
          <div className="w-full max-w-lg mx-4 rounded-cards border border-border-default bg-bg-card shadow-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-fg-success" />
                <h2 className="text-lg font-[510] text-fg-primary">Webhook de Trigger</h2>
              </div>
              <button aria-label="Cerrar información del webhook" onClick={() => { setShowWebhookModal(false); setCopiedWebhook(false); }} className="p-1.5 rounded-buttons text-fg-secondary hover:text-fg-primary hover:bg-bg-surface transition-colors cursor-pointer">
                <Square className="h-4 w-4" />
              </button>
            </div>
            <p className="text-caption text-fg-secondary mb-4">
              Usa este endpoint para disparar la ejecución de este workflow externamente vía HTTP POST.
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-caption font-[510] text-fg-secondary mb-1.5 tracking-wider">URL del Webhook</label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 p-2.5 rounded-buttons bg-black/60 border border-border-default text-caption font-mono text-fg-brand break-all">
                    POST http://localhost:3001/v1/workflows/{currentWorkflow.id}/trigger
                  </code>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 shrink-0"
                    onClick={() => {
                      navigator.clipboard.writeText(`http://localhost:3001/v1/workflows/${currentWorkflow.id}/trigger`);
                      setCopiedWebhook(true);
                      setTimeout(() => setCopiedWebhook(false), 2000);
                    }}
                  >
                    {copiedWebhook ? <Check className="h-4 w-4 text-fg-success" /> : <Copy className="h-4 w-4" />}
                  </Button>
                </div>
              </div>

              <div>
                <label className="block text-caption font-[510] text-fg-secondary mb-1.5 tracking-wider">Ejemplo cURL</label>
                <pre className="p-3 rounded-buttons bg-black/60 border border-border-default text-caption font-mono text-fg-secondary leading-relaxed whitespace-pre-wrap">
{`curl -X POST \\
  http://localhost:3001/v1/workflows/${currentWorkflow.id}/trigger \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <JWT_TOKEN>" \\
  -d '{"triggeredBy": "external-webhook"}'`}
                </pre>
              </div>

              <div className="p-3 rounded-buttons bg-bg-brand-subtle/20 border border-border-brand/30 text-caption text-fg-secondary">
                <span className="font-[510] text-fg-brand">Nota:</span> El webhook requiere autenticación JWT. Configura los encabezados de autorización.
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
