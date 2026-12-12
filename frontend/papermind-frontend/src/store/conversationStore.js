import { create } from 'zustand';

import { conversationApi } from '../services/conversationApi';
import { useAuthStore } from './authStore';

const getUserId = () => useAuthStore.getState().user?.id || 'anonymous';

// The only thing still kept per-browser: the streaming toggle. Everything else is server state.
const getPrefKey = (userId) => `papermind:${userId}:streamingMode`;

const readPref = (userId) => {
  try {
    const raw = localStorage.getItem(getPrefKey(userId));
    return raw === null ? null : (JSON.parse(raw) );
  } catch {
    return null;
  }
};

const initialConversationId = crypto.randomUUID();

export const useConversationStore = create((set, get) => ({
  conversations: [],
  activeConversationId: initialConversationId,
  messages: {},
  streamingMode: true,
  isLoadingChats: false,
  pendingQuestion: null,

  setPendingQuestion: (question) => set({ pendingQuestion: question }),

  setStreamingMode: (mode) => {
    try {
      localStorage.setItem(getPrefKey(getUserId()), JSON.stringify(mode));
    } catch {
      // private mode / blocked storage - the toggle just won't be remembered
    }
    set({ streamingMode: mode });
  },

  loadChats: async () => {
    const userId = getUserId();
    if (userId === 'anonymous') return;

    set({ isLoadingChats: true });
    try {
      const savedMode = readPref(userId);
      if (savedMode !== null) set({ streamingMode: savedMode });

      const chats = await conversationApi.list();
      set({ conversations: chats });

      // open the most recent conversation on a fresh session
      const currentActiveId = get().activeConversationId;
      if (chats.length > 0 && (!currentActiveId || currentActiveId === initialConversationId)) {
        await get().selectChat(chats[0].id);
      }
    } catch (err) {
      console.error('Failed to load conversations', err);
    } finally {
      set({ isLoadingChats: false });
    }
  },

  // called after an answer completes: the backend owns titles and ordering
  refreshConversations: async () => {
    if (getUserId() === 'anonymous') return;
    try {
      set({ conversations: await conversationApi.list() });
    } catch (err) {
      console.error('Failed to refresh conversations', err);
    }
  },

  selectChat: async (id) => {
    set({ activeConversationId: id });

    // already in memory (just chatted in it) - keep the richer local copy
    if (get().messages[id]) return;

    try {
      const msgs = await conversationApi.getMessages(id);
      set((state) => ({ messages: { ...state.messages, [id]: msgs } }));
    } catch (err) {
      // a brand-new chat exists client-side only until the first question is sent
      console.debug('No stored messages for conversation', id, err);
      set((state) => ({ messages: { ...state.messages, [id]: [] } }));
    }
  },

  newChat: () => {
    const newId = crypto.randomUUID();
    set((state) => ({
      activeConversationId: newId,
      messages: { ...state.messages, [newId]: [] },
    }));
  },

  deleteChat: async (id) => {
    try {
      await conversationApi.remove(id);
    } catch (err) {
      // 404 is expected for a chat that was never sent to the server
      console.debug('Delete skipped for client-only conversation', id, err);
    }

    set((state) => {
      const nextConversations = state.conversations.filter((c) => c.id !== id);
      const nextMessages = { ...state.messages };
      delete nextMessages[id];

      let nextActiveId = state.activeConversationId;
      if (state.activeConversationId === id) {
        if (nextConversations.length > 0) {
          nextActiveId = nextConversations[0].id;
        } else {
          nextActiveId = crypto.randomUUID();
          nextMessages[nextActiveId] = [];
        }
      }

      return {
        conversations: nextConversations,
        messages: nextMessages,
        activeConversationId: nextActiveId,
      };
    });
  },

  renameChat: async (id, newTitle) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;

    const chat = get().conversations.find((c) => c.id === id);
    if (!chat) return;

    // optimistic, then persist
    set((state) => ({
      conversations: state.conversations.map((c) =>
        c.id === id ? { ...c, title: trimmed, updatedAt: new Date().toISOString() } : c
      ),
    }));

    try {
      await conversationApi.rename(id, trimmed);
    } catch (err) {
      console.debug('Rename skipped for client-only conversation', id, err);
    }
  },

  // Local/optimistic only: the backend persists every USER and ASSISTANT turn itself
  // through JpaChatMemory, so writing them again from here would duplicate rows.
  appendMessage: async (conversationId, message, customTitle) => {
    const currentMsgs = get().messages[conversationId] || [];
    const updatedMsgs = [...currentMsgs, message];

    const now = new Date().toISOString();
    const existingChat = get().conversations.find((c) => c.id === conversationId);
    let updatedChat;

    if (!existingChat) {
      const rawTitle = customTitle || message.content || 'New Chat';
      const title = rawTitle.slice(0, 45) + (rawTitle.length > 45 ? '…' : '');
      updatedChat = {
        id: conversationId,
        title: title.trim() || 'New Chat',
        createdAt: now,
        updatedAt: now,
      };
    } else {
      updatedChat = { ...existingChat, updatedAt: now };
    }

    set((state) => {
      const otherChats = state.conversations.filter((c) => c.id !== conversationId);
      return {
        conversations: [updatedChat, ...otherChats],
        messages: { ...state.messages, [conversationId]: updatedMsgs },
      };
    });
  },

  updateLastMessageContent: (conversationId, messageId, content, isStreaming = true) => {
    set((state) => {
      const chatMsgs = state.messages[conversationId] || [];
      const updated = chatMsgs.map((m) => (m.id === messageId ? { ...m, content, isStreaming } : m));
      return { messages: { ...state.messages, [conversationId]: updated } };
    });
  },

  updateMessageMetadata: async (conversationId, messageId, updates) => {
    set((state) => {
      const chatMsgs = state.messages[conversationId] || [];
      const updated = chatMsgs.map((m) => (m.id === messageId ? { ...m, ...updates } : m));
      return { messages: { ...state.messages, [conversationId]: updated } };
    });
  },

  getActiveMessages: () => {
    const activeId = get().activeConversationId;
    return get().messages[activeId] || [];
  },

  reset: () => {
    const newId = crypto.randomUUID();
    set({
      conversations: [],
      activeConversationId: newId,
      messages: { [newId]: [] },
      isLoadingChats: false,
      pendingQuestion: null,
    });
  },
}));
