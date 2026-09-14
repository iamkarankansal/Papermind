import api from './api';
import type {
  ApiResponse,
  ChatMessageDto,
  Conversation,
  ConversationMessage,
} from '../types';

/**
 * Chat history now comes from the backend (Postgres), not localStorage:
 * conversations survive logout, follow the user to another browser, and keep
 * the citations that were attached to each answer.
 */
export const conversationApi = {
  list: async (): Promise<Conversation[]> => {
    const { data } = await api.get<ApiResponse<Conversation[]>>('/conversations');
    return data.data ?? [];
  },

  getMessages: async (conversationId: string): Promise<ConversationMessage[]> => {
    const { data } = await api.get<ApiResponse<ChatMessageDto[]>>(
      `/conversations/${conversationId}/messages`
    );

    return (data.data ?? []).map((m) => ({
      id: String(m.id),
      messageType: m.messageType,
      content: m.content,
      createdAt: m.createdAt,
      citations: m.citations && m.citations.length > 0 ? m.citations : undefined,
      responseTimeMs: m.responseTimeMs ?? undefined,
      // citations are only stored when the answer cleared the grounding threshold
      grounded:
        m.messageType === 'ASSISTANT' ? !!(m.citations && m.citations.length > 0) : undefined,
    }));
  },

  rename: async (conversationId: string, title: string): Promise<Conversation> => {
    const { data } = await api.patch<ApiResponse<Conversation>>(
      `/conversations/${conversationId}`,
      { title }
    );
    return data.data;
  },

  remove: async (conversationId: string): Promise<void> => {
    await api.delete<ApiResponse<void>>(`/conversations/${conversationId}`);
  },
};
