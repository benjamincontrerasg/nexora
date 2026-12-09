import { Conversation, Message } from '@/types';
import { initialConversations } from '@/services/mock-data';
import { apiClient } from '@/services/api';

const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
let mockConversations: Conversation[] = structuredClone(initialConversations);

export const chatService = {
  async getConversations(): Promise<Conversation[]> {
    if (USE_MOCK) {
      return structuredClone(mockConversations);
    }
    return apiClient<Conversation[]>('/chat/conversations');
  },

  async getConversationById(id: string): Promise<Conversation> {
    if (USE_MOCK) {
      const found = mockConversations.find((c) => c.id === id);
      if (!found) throw new Error('Conversación no encontrada');
      return found;
    }
    return apiClient<Conversation>(`/chat/conversations/${id}`);
  },

  async createConversation(title: string, participantAgentIds: string[]): Promise<Conversation> {
    if (USE_MOCK) {
      const now = new Date().toISOString();
      const id = `conv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const conversation: Conversation = {
        id,
        title,
        participantAgentIds,
        activeAgentId: participantAgentIds[0],
        status: 'idle',
        currentDelegationPath: ['Usuario', 'Coordinator Agent'],
        createdAt: now,
        updatedAt: now,
        messages: [{
          id: `msg-${Date.now()}`,
          conversationId: id,
          senderType: 'system',
          senderName: 'NEXORA Orchestrator',
          content: `Sesión de chat iniciada con ${participantAgentIds.length} agentes participantes. Escribe un mensaje para comenzar.`,
          timestamp: now,
          status: 'done',
        }],
      };
      mockConversations = [conversation, ...mockConversations];
      return structuredClone(conversation);
    }

    return apiClient<Conversation>('/chat/conversations', {
      method: 'POST',
      body: JSON.stringify({ title, participantAgentIds }),
    });
  },

  async updateParticipants(conversationId: string, participantAgentIds: string[]): Promise<Conversation> {
    if (USE_MOCK) {
      const conversation = mockConversations.find((item) => item.id === conversationId);
      if (!conversation) throw new Error('Conversación no encontrada');
      const updated = {
        ...conversation,
        participantAgentIds,
        activeAgentId: participantAgentIds[0],
        updatedAt: new Date().toISOString(),
      };
      mockConversations = mockConversations.map((item) => item.id === conversationId ? updated : item);
      return structuredClone(updated);
    }

    return apiClient<Conversation>(`/chat/conversations/${conversationId}/participants`, {
      method: 'PATCH',
      body: JSON.stringify({ participantAgentIds }),
    });
  },

  async sendMessage(conversationId: string, content: string): Promise<Message> {
    if (USE_MOCK) {
      return {
        id: `msg-${Date.now()}`,
        conversationId,
        senderType: 'user',
        senderName: 'Usuario',
        content,
        timestamp: new Date().toISOString(),
      };
    }
    return apiClient<Message>(`/chat/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  },

  async respondApproval(approvalId: string, approved: boolean): Promise<{ success: boolean }> {
    if (USE_MOCK) {
      return { success: true };
    }
    return apiClient<{ success: boolean }>(`/chat/approvals/${approvalId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ approved }),
    });
  },
};

