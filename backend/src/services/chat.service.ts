import { db } from '../db/connection.js';
import { randomUUID } from 'node:crypto';
import * as schema from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { Conversation, Message, Approval, ToolExecution } from '../types.js';
import { NotFoundError } from '../lib/errors.js';
import { wsManager } from './websocket.service.js';
import { aiEngine } from './ai-engine.js';
import { agentService } from './agent.service.js';
import { memoryService } from './memory.service.js';
import { auditService } from './audit.service.js';
import { mcpService } from './mcp.service.js';

export const chatService = {
  async createConversation(title: string, participantAgentIds: string[], _organizationId = 'org-default'): Promise<Conversation> {
    const id = `conv-${randomUUID()}`;
    const now = new Date().toISOString();
    const welcomeMessage: Message = {
      id: `msg-${randomUUID()}`,
      conversationId: id,
      senderType: 'system',
      senderName: 'NEXORA Orchestrator',
      content: `Sesión de chat iniciada con ${participantAgentIds.length} agentes participantes. Escribe un mensaje para comenzar.`,
      timestamp: now,
      status: 'done',
    };

    db.insert(schema.conversations).values({
      id,
      title,
      participantAgentIds: JSON.stringify(participantAgentIds),
      activeAgentId: participantAgentIds[0] ?? null,
      status: 'idle',
      currentDelegationPath: JSON.stringify(['Usuario', 'Coordinator Agent']),
      createdAt: now,
      updatedAt: now,
    }).run();
    db.insert(schema.messages).values({
      id: welcomeMessage.id,
      conversationId: id,
      senderType: welcomeMessage.senderType,
      senderName: welcomeMessage.senderName,
      content: welcomeMessage.content,
      timestamp: now,
      status: 'done',
    }).run();

    return this.getById(id);
  },

  async updateParticipants(conversationId: string, participantAgentIds: string[]): Promise<Conversation> {
    const conversation = db.select().from(schema.conversations).where(eq(schema.conversations.id, conversationId)).get();
    if (!conversation) throw new NotFoundError('Conversación', conversationId);

    const allAgents = db.select().from(schema.agents).all();
    const validAgentIds = new Set(allAgents.map((agent) => agent.id));
    const selectedAgentIds = [...new Set(participantAgentIds)].filter((id) => validAgentIds.has(id));
    if (selectedAgentIds.length === 0) {
      throw new NotFoundError('Agentes participantes válidos', participantAgentIds.join(', '));
    }

    const coordinator = allAgents.find((agent) => agent.role === 'Coordinator' && selectedAgentIds.includes(agent.id));
    const now = new Date().toISOString();
    db.update(schema.conversations)
      .set({
        participantAgentIds: JSON.stringify(selectedAgentIds),
        activeAgentId: coordinator?.id ?? selectedAgentIds[0],
        currentDelegationPath: JSON.stringify(['Usuario', coordinator?.name ?? allAgents.find((agent) => agent.id === selectedAgentIds[0])?.name ?? 'Agente']),
        updatedAt: now,
      })
      .where(eq(schema.conversations.id, conversationId))
      .run();

    return this.getById(conversationId);
  },

  async getConversations(): Promise<Conversation[]> {
    const convs = db.select().from(schema.conversations).all();
    const result: Conversation[] = [];

    for (const c of convs) {
      const messages = await this.getMessagesForConversation(c.id);
      let participantAgentIds: string[] = [];
      let currentDelegationPath: string[] | undefined;

      try {
        participantAgentIds = JSON.parse(c.participantAgentIds);
        if (c.currentDelegationPath) {
          currentDelegationPath = JSON.parse(c.currentDelegationPath);
        }
      } catch {}

      result.push({
        id: c.id,
        title: c.title,
        participantAgentIds,
        activeAgentId: c.activeAgentId ?? undefined,
        status: c.status as any,
        currentDelegationPath,
        messages,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      });
    }

    return result;
  },

  async getById(id: string): Promise<Conversation> {
    const c = db.select().from(schema.conversations).where(eq(schema.conversations.id, id)).get();
    if (!c) {
      throw new NotFoundError('Conversación', id);
    }

    const messages = await this.getMessagesForConversation(id);
    let participantAgentIds: string[] = [];
    let currentDelegationPath: string[] | undefined;

    try {
      participantAgentIds = JSON.parse(c.participantAgentIds);
      if (c.currentDelegationPath) {
        currentDelegationPath = JSON.parse(c.currentDelegationPath);
      }
    } catch {}

    return {
      id: c.id,
      title: c.title,
      participantAgentIds,
      activeAgentId: c.activeAgentId ?? undefined,
      status: c.status as any,
      currentDelegationPath,
      messages,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  },

  async getMessagesForConversation(conversationId: string): Promise<Message[]> {
    const rawMessages = db
      .select()
      .from(schema.messages)
      .where(eq(schema.messages.conversationId, conversationId))
      .all();

    const result: Message[] = [];

    for (const m of rawMessages) {
      let delegation: any = undefined;
      try {
        if (m.delegation) delegation = JSON.parse(m.delegation);
      } catch {}

      // Fetch approvals if any
      let approvalRequest: Approval | undefined = undefined;
      if (m.approvalRequestId) {
        const app = db.select().from(schema.approvals).where(eq(schema.approvals.id, m.approvalRequestId)).get();
        if (app) {
          let payload = {};
          try {
            payload = JSON.parse(app.payload);
          } catch {}
          approvalRequest = {
            id: app.id,
            conversationId: app.conversationId ?? undefined,
            executionId: app.executionId ?? undefined,
            toolId: app.toolId,
            toolName: app.toolName,
            agentId: app.agentId,
            agentName: app.agentName,
            actionDescription: app.actionDescription,
            payload,
            status: app.status as any,
            requestedAt: app.requestedAt,
            respondedAt: app.respondedAt ?? undefined,
          };
        }
      }

      // Fetch tool executions
      const tools = db.select().from(schema.toolExecutions).where(eq(schema.toolExecutions.messageId, m.id)).all();
      const toolExecutions: ToolExecution[] = tools.map((t) => {
        let input = {};
        let output = undefined;
        try {
          input = JSON.parse(t.input);
          if (t.output) output = JSON.parse(t.output);
        } catch {}

        return {
          id: t.id,
          toolId: t.toolId,
          toolName: t.toolName,
          serverName: t.serverName,
          isWriteOperation: t.isWriteOperation,
          input,
          output,
          status: t.status as any,
          executionTimeMs: t.executionTimeMs ?? undefined,
          requiresApproval: t.requiresApproval,
          approvalId: t.approvalId ?? undefined,
          error: t.error ?? undefined,
        };
      });

      result.push({
        id: m.id,
        conversationId: m.conversationId,
        senderType: m.senderType as any,
        senderId: m.senderId ?? undefined,
        senderName: m.senderName,
        senderRole: m.senderRole ?? undefined,
        content: m.content,
        timestamp: m.timestamp,
        status: m.status as any,
        thoughtTrace: m.thoughtTrace ?? undefined,
        toolExecutions: toolExecutions.length > 0 ? toolExecutions : undefined,
        delegation,
        approvalRequest,
      });
    }

    return result.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  },

  async sendMessage(conversationId: string, content: string, organizationId = 'org-default'): Promise<Message> {
    const conv = await this.getById(conversationId);
    const now = new Date().toISOString();
    const userMsgId = `msg-user-${Date.now()}`;

    // 1. Insert User Message
    db.insert(schema.messages).values({
      id: userMsgId,
      conversationId,
      senderType: 'user',
      senderName: 'Operador',
      content,
      timestamp: now,
    }).run();

    const userMessage: Message = {
      id: userMsgId,
      conversationId,
      senderType: 'user',
      senderName: 'Operador',
      content,
      timestamp: now,
    };

    // Broadcast user message
    wsManager.broadcast('agent.message', userMessage, organizationId);

    // 2. Trigger asynchronous multi-agent coordination
    this.orchestrateAgentsResponse(conversationId, content, organizationId).catch((err) => {
      console.error('[Chat Orchestration Error]', err);
      db.update(schema.conversations).set({ status: 'completed', updatedAt: new Date().toISOString() })
        .where(eq(schema.conversations.id, conversationId)).run();
      wsManager.broadcast('agent.failed', { conversationId, message: err.message || 'Falló el proveedor configurado.' }, organizationId);
    });

    return userMessage;
  },

  async respondApproval(approvalId: string, approved: boolean, organizationId = 'org-default'): Promise<{ success: boolean }> {
    const app = db.select().from(schema.approvals).where(eq(schema.approvals.id, approvalId)).get();
    if (!app) {
      throw new NotFoundError('Aprobación requerida', approvalId);
    }

    const now = new Date().toISOString();
    const newStatus = approved ? 'approved' : 'rejected';

    db.update(schema.approvals)
      .set({
        status: newStatus,
        respondedAt: now,
      })
      .where(eq(schema.approvals.id, approvalId))
      .run();

    const toolExecution = db.select().from(schema.toolExecutions).where(eq(schema.toolExecutions.approvalId, approvalId)).get();
    if (toolExecution && approved) {
      const mcpTool = db.select().from(schema.mcpTools).where(eq(schema.mcpTools.id, toolExecution.toolId)).get();
      if (!mcpTool) throw new NotFoundError('Herramienta MCP', toolExecution.toolId);
      try {
        const args = JSON.parse(toolExecution.input) as Record<string, unknown>;
        const result = await mcpService.callTool(mcpTool.serverId, mcpTool.name, args, true);
        db.update(schema.toolExecutions).set({ status: 'completed', output: JSON.stringify(result), error: null })
          .where(eq(schema.toolExecutions.id, toolExecution.id)).run();
      } catch (err: any) {
        db.update(schema.toolExecutions).set({ status: 'failed', error: err.message || 'Falló la ejecución MCP.' })
          .where(eq(schema.toolExecutions.id, toolExecution.id)).run();
        throw err;
      }
    } else if (toolExecution) {
      db.update(schema.toolExecutions).set({ status: 'rejected', output: JSON.stringify({ error: 'Operación rechazada por el operador humano.' }) })
        .where(eq(schema.toolExecutions.id, toolExecution.id)).run();
    }

    // Broadcast update
    wsManager.broadcast('agent.message', {
      id: `sys-${Date.now()}`,
      conversationId: app.conversationId,
      senderType: 'system',
      senderName: 'Security Gate',
      content: approved
        ? `Operación aprobada por el operador humano para la herramienta '${app.toolName}'. Continuando flujo...`
        : `Operación rechazada por el operador humano para la herramienta '${app.toolName}'.`,
      timestamp: now,
    }, organizationId);

    // Log Zero-Trust audit entry
    await auditService.log({
      action: approved ? 'security_gate.approved' : 'security_gate.rejected',
      resource: `mcp:tool:${app.toolName}`,
      status: approved ? 'success' : 'failure',
      details: {
        approvalId,
        toolName: app.toolName,
        agentId: app.agentId,
        agentName: app.agentName,
      },
    });

    return { success: true };
  },

  async orchestrateAgentsResponse(conversationId: string, userPrompt: string, organizationId = 'org-default') {
    const conv = await this.getById(conversationId);
    const allAgents = db.select().from(schema.agents).all();
    const selectedIds = conv.participantAgentIds;
    const agents = allAgents.filter((agent) => selectedIds.includes(agent.id));
    const coordinator = agents.find((a) => a.role === 'Coordinator') || agents[0];

    if (!coordinator) throw new NotFoundError('Agentes participantes', conversationId);
    const fullCoordinator = await agentService.getById(coordinator.id);
    const coordinatorResult = await aiEngine.generateAgentResponse(fullCoordinator, conv.messages, userPrompt);
    if (coordinatorResult.tokensUsed > 0) {
      const now = new Date().toISOString();
      db.insert(schema.tokenUsage).values({
        id: `usage-${Date.now()}`, providerId: coordinator.providerId, agentId: coordinator.id,
        tokens: coordinatorResult.tokensUsed, costUsd: coordinatorResult.costUsd, timestamp: now,
      }).run();
      db.update(schema.agents).set({
        totalRuns: coordinator.totalRuns + 1,
        totalTokens: coordinator.totalTokens + coordinatorResult.tokensUsed,
      }).where(eq(schema.agents.id, coordinator.id)).run();
    }

    // Agent starts thinking
    wsManager.broadcast('agent.started', {
      conversationId,
      agentId: coordinator.id,
      agentName: coordinator.name,
      role: coordinator.role,
    }, organizationId);

    // Determine delegation target based on prompt
    const p = userPrompt.toLowerCase();
    const isCode = p.includes('código') || p.includes('script') || p.includes('implement') || p.includes('typescript') || p.includes('función') || p.includes('funcion') || p.includes('escribe') || p.includes('crea') || p.includes('desarroll');
    const isReview = p.includes('revisa') || p.includes('revisión') || p.includes('revision') || p.includes('auditor') || p.includes('vulnerabilidad');
    const isResearch = p.includes('investiga') || p.includes('busca') || p.includes('documenta') || p.includes('documentación') || p.includes('research');
    const isDesign = p.includes('interfaz') || p.includes('ux') || p.includes('ui') || p.includes('diseño visual') || p.includes('diseña');
    const isArch = p.includes('arquitectura') || p.includes('sistema') || p.includes('esquema') || p.includes('base de datos') || p.includes('db');

    const targetRole = isCode ? 'Developer'
      : isReview ? 'Reviewer'
      : isResearch ? 'Research'
      : isArch ? 'Architect'
      : isDesign ? 'Designer'
      : undefined;
    const targetAgent = targetRole
      ? agents.find((agent) => agent.role.toLowerCase() === targetRole.toLowerCase()) || coordinator
      : coordinator;

    const coordMsgId = `msg-coord-${Date.now()}`;
    const coordNow = new Date().toISOString();

    const delegation = targetAgent.id !== coordinator.id ? {
      targetAgentId: targetAgent.id,
      targetAgentName: targetAgent.name,
      reason: `Delegación de tarea técnica especializada a ${targetAgent.name} (${targetAgent.role})`,
    } : undefined;

    db.insert(schema.messages).values({
      id: coordMsgId,
      conversationId,
      senderType: 'agent',
      senderId: coordinator.id,
      senderName: coordinator.name,
      senderRole: coordinator.role,
      content: coordinatorResult.content,
      timestamp: coordNow,
      status: 'done',
      thoughtTrace: coordinatorResult.thoughtTrace,
      delegation: delegation ? JSON.stringify(delegation) : null,
    }).run();

    wsManager.broadcast('agent.message', {
      id: coordMsgId,
      conversationId,
      senderType: 'agent',
      senderId: coordinator.id,
      senderName: coordinator.name,
      senderRole: coordinator.role,
      content: coordinatorResult.content,
      timestamp: coordNow,
      status: 'done',
      thoughtTrace: coordinatorResult.thoughtTrace,
      delegation,
    }, organizationId);

    if (targetAgent.id !== coordinator.id) {
      // 3. Delegate to specialized agent & call real AI engine with streaming chunks
      const fullAgent = await agentService.getById(targetAgent.id);
      const targetMsgId = `msg-agent-${Date.now()}`;
      const targetNow = new Date().toISOString();

      // Inyección de memoria semántica relevante (RAG)
      let enrichedPrompt = `Solicitud: ${userPrompt}\n\nContexto del coordinador: ${coordinatorResult.content}`;
      try {
        const memories = await memoryService.searchMemories(targetAgent.id, userPrompt, 3);
        if (memories.length > 0) {
          const contextBlocks = memories
            .map((m, idx) => `[Memoria ${idx + 1}]: ${m.content}`)
            .join('\n');
          enrichedPrompt = `Contexto Relevante de Memoria RAG:\n${contextBlocks}\n\nInstrucción:\n${userPrompt}`;
        }
      } catch (err) {
        console.warn('[RAG Memory Warning] No se pudo recuperar memoria:', err);
      }

      wsManager.broadcast('chat.stream_start', {
        conversationId,
        messageId: targetMsgId,
        agentId: targetAgent.id,
        agentName: targetAgent.name,
        senderRole: targetAgent.role,
      }, organizationId);

      const aiResult = await aiEngine.generateAgentResponse(
        fullAgent,
        conv.messages,
        enrichedPrompt,
        (chunk: string) => {
          wsManager.broadcast('chat.token', {
            conversationId,
            messageId: targetMsgId,
            agentId: targetAgent.id,
            chunk,
          }, organizationId);
        }
      );

      db.insert(schema.messages).values({
        id: targetMsgId,
        conversationId,
        senderType: 'agent',
        senderId: targetAgent.id,
        senderName: targetAgent.name,
        senderRole: targetAgent.role,
        content: aiResult.content,
        timestamp: targetNow,
        status: 'done',
        thoughtTrace: aiResult.thoughtTrace,
      }).run();

      // Record real token usage
      if (aiResult.tokensUsed > 0) {
        db.insert(schema.tokenUsage).values({
          id: `usage-${Date.now()}`,
          providerId: targetAgent.providerId,
          agentId: targetAgent.id,
          tokens: aiResult.tokensUsed,
          costUsd: aiResult.costUsd,
          timestamp: targetNow,
        }).run();

        // Increment agent stats
        db.update(schema.agents)
          .set({
            totalRuns: (fullAgent.stats.totalRuns || 0) + 1,
            totalTokens: (fullAgent.stats.totalTokens || 0) + aiResult.tokensUsed,
          })
          .where(eq(schema.agents.id, targetAgent.id))
          .run();
      }

      wsManager.broadcast('agent.message', {
        id: targetMsgId,
        conversationId,
        senderType: 'agent',
        senderId: targetAgent.id,
        senderName: targetAgent.name,
        senderRole: targetAgent.role,
        content: aiResult.content,
        timestamp: targetNow,
        status: 'done',
        thoughtTrace: aiResult.thoughtTrace,
      }, organizationId);
    }

    db.update(schema.conversations).set({ status: 'completed', updatedAt: new Date().toISOString() })
      .where(eq(schema.conversations.id, conversationId)).run();
    wsManager.broadcast('agent.completed', {
      conversationId,
      agentId: targetAgent.id,
      status: 'success',
    }, organizationId);
  },
};
