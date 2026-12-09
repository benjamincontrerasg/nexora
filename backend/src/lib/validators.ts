import { z } from 'zod';

export const connectProviderSchema = z.object({
  apiKey: z.string().optional(),
  defaultModelId: z.string().optional(),
  apiEndpoint: z.string().url('Endpoint del proveedor no válido').optional(),
});

export const testProviderSchema = z.object({
  apiEndpoint: z.string().url('Endpoint del proveedor no válido').optional(),
}).optional();

export const updateProviderSchema = z.object({
  defaultModelId: z.string().min(1, 'defaultModelId es requerido'),
});

export const createAgentSchema = z.object({
  name: z.string().min(1, 'Nombre es requerido').max(100),
  description: z.string().max(500).default(''),
  role: z.string().min(1, 'Rol es requerido').max(100),
  providerId: z.string().min(1, 'Proveedor es requerido'),
  modelId: z.string().min(1, 'Modelo es requerido'),
  systemPrompt: z.string().default(''),
  temperature: z.number().min(0).max(2).default(0.7),
  maxIterations: z.number().int().min(1).max(100).default(10),
  allowedToolIds: z.array(z.string()).default([]),
  allowedAgentCommunicationIds: z.array(z.string()).default([]),
  status: z.enum(['idle', 'running', 'paused', 'active', 'error']).default('idle'),
  avatarUrl: z.string().optional(),
});

export const updateAgentSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
  role: z.string().min(1).max(100).optional(),
  providerId: z.string().optional(),
  modelId: z.string().optional(),
  systemPrompt: z.string().optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxIterations: z.number().int().min(1).max(100).optional(),
  allowedToolIds: z.array(z.string()).optional(),
  allowedAgentCommunicationIds: z.array(z.string()).optional(),
  status: z.enum(['idle', 'running', 'paused', 'active', 'error']).optional(),
  avatarUrl: z.string().optional(),
});

export const registerMCPServerSchema = z.object({
  name: z.string().min(1, 'Nombre es requerido').max(100),
  description: z.string().max(500).default(''),
  transport: z.enum(['stdio', 'streamable-http']),
  commandOrEndpoint: z.string().min(1, 'Comando o endpoint es requerido'),
  args: z.array(z.string()).optional(),
  env: z.record(z.string(), z.string()).optional(),
  allowedDirectories: z.array(z.string()).optional(),
});

export const toggleMCPActivationSchema = z.object({
  active: z.boolean(),
});

export const saveWorkflowSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, 'Nombre es requerido').max(100),
  description: z.string().default(''),
  version: z.string().default('1.0.0'),
  nodes: z.array(z.any()),
  edges: z.array(z.any()),
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
  stats: z.object({
    runsCount: z.number().optional(),
    avgRuntimeSec: z.number().optional(),
    successRate: z.number().optional(),
  }).optional(),
});

export const executeWorkflowSchema = z.object({
  inputs: z.record(z.string(), z.any()).optional(),
});

export const createConversationSchema = z.object({
  title: z.string().trim().min(1, 'El título no puede estar vacío').max(120),
  participantAgentIds: z.array(z.string()).min(1, 'Selecciona al menos un agente.'),
});

export const updateConversationParticipantsSchema = z.object({
  participantAgentIds: z.array(z.string()).min(1, 'El chat debe tener al menos un agente.'),
});

export const sendMessageSchema = z.object({
  content: z.string().min(1, 'El mensaje no puede estar vacío'),
});

export const respondApprovalSchema = z.object({
  approved: z.boolean(),
});
