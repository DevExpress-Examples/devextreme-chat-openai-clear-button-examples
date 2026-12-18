import {
  user, assistant, CHAT_DISABLED_CLASS, deployment, endpoint, apiVersion, apiKey, REGENERATION_TEXT, clearButtonId,
} from './data.js';

let chatService;

$(() => {
  DevExpress.localization.loadMessages({
    'en': {
      'dxChat-emptyListMessage': 'Chat is Empty',
      'dxChat-emptyListPrompt': 'AI Assistant is ready to answer your questions.',
      'dxChat-textareaPlaceholder': 'Ask AI Assistant...',
    },
  });

  chatService = new AzureOpenAI({
    dangerouslyAllowBrowser: true,
    deployment,
    endpoint,
    apiVersion,
    apiKey,
  });
})

let controller = new AbortController();
let alertTimeout;

function clearAlertTimeout() {
  clearTimeout(alertTimeout);
  alertTimeout = undefined;
}

function getErrorMessage(error) {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return 'Unknown error';
}

function alertError(chatInstance, message) {
  clearAlertTimeout();
  chatInstance.option({
    alerts: [{
      message,
    }],
  });

  alertTimeout = setTimeout(() => {
    alertTimeout = undefined;
    chatInstance.option({ alerts: [] });
  }, 10000);
}

function toggleDisabledState(disabled, chatInstance) {
  chatInstance.element().toggleClass(CHAT_DISABLED_CLASS, disabled);
}

export async function processMessageSending(chatInstance, messages, customStore, chatService) {
  toggleDisabledState(true, chatInstance);

  chatInstance.option({ typingUsers: [assistant] });

  try {
    const aiResponse = await getAIResponse(messages, chatService);

    setTimeout(() => {
      chatInstance.option({ typingUsers: [] });

      if (controller.signal.aborted) return;

      messages.push({ role: 'assistant', content: aiResponse });
      renderMessage(aiResponse, customStore);
    }, 200);
  } catch (error) {
    chatInstance.option({ typingUsers: [] });

    if (!(error instanceof APIUserAbortError)) {
      alertError(chatInstance, getErrorMessage(error));
    }
  } finally {
    toggleDisabledState(false, chatInstance);
  }
}
function renderMessage(text, customStore) {
  const message = {
    id: Date.now(),
    timestamp: new Date(),
    author: assistant,
    text,
  };

  customStore.push([{ type: 'insert', data: message }]);
}
export async function regenerate(chatInstance, messages, customStore, chatService) {
  toggleDisabledState(true, chatInstance);
  clearAlertTimeout();
  chatInstance.option({ alerts: [] });

  try {
    const aiResponse = await getAIResponse(messages.slice(0, -1), chatService);

    updateLastMessage(aiResponse, chatInstance, customStore);
    messages.at(-1).content = aiResponse;
  } catch (error) {
    const lastMessage = messages.at(-1);
    if (lastMessage) {
      updateLastMessage(lastMessage.content, chatInstance, customStore);
    }
    if (!(error instanceof APIUserAbortError)) {
      alertError(chatInstance, getErrorMessage(error));
    }
  } finally {
    toggleDisabledState(false, chatInstance);
  }
}
export function updateLastMessage(text, chatInstance, customStore) {
  const { items } = chatInstance.option();
  const lastMessage = items.at(-1);
  const data = {
    text: text || REGENERATION_TEXT,
  };

  customStore.push([{
    type: 'update',
    key: lastMessage.id,
    data,
  }]);
}

async function getAIResponse(messagesAI, chatService) {
  const params = {
    messages: messagesAI || '',
    model: deployment,
    max_completion_tokens: 1000,
    reasoning_effort: 'none',
  };

  const requestOptions = {
    signal: controller.signal,
    maxRetries: 0,
  };

  const response = await chatService.chat.completions.create(params, requestOptions);

  return response.choices[0]?.message?.content;
}

export function convertToHtml(value) {
  return unified()
    .use(remarkParse)
    // eslint-disable-next-line spellcheck/spell-checker
    .use(remarkRehype)
    // eslint-disable-next-line spellcheck/spell-checker
    .use(rehypeStringify)
    .processSync(value)
    .toString();
}

export function abortCurrentRequest() {
  controller.abort();
}

export function resetAbortController() {
  controller = new AbortController();
}

export const chatMessages = [];
export const aiMessages = [];

export const customStore = new DevExpress.data.CustomStore({
  key: 'id',
  load: () => {
    const d = $.Deferred();

    setTimeout(() => {
      d.resolve([...chatMessages]);
    });

    return d.promise();
  },
  insert: (message) => {
    const d = $.Deferred();

    setTimeout(() => {
      chatMessages.push(message);
      d.resolve();
    });

    return d.promise();
  },
});

export function onMessageEntered (e) {
  $(`#${clearButtonId}`).dxButton('instance').option('disabled', false);
  resetAbortController();
  clearAlertTimeout();
  e.component.option({ alerts: [] });

  const { message } = e;

  customStore.push([{ type: 'insert', data: { id: Date.now(), ...message } }]);
  aiMessages.push({ role: 'user', content: message.text });

  processMessageSending(e.component, aiMessages, customStore, chatService);
}

export function messageTemplate (data, element) {
  const { message } = data;

  if (message.text === REGENERATION_TEXT) {
    element.text(REGENERATION_TEXT);
    return;
  }

  const $textElement = $('<div>')
    .addClass('dx-chat-messagebubble-text')
    .html(convertToHtml(message.text))
    .appendTo(element);

  const $buttonContainer = $('<div>')
    .addClass('dx-bubble-button-container');

  $('<div>')
    .dxButton({
      icon: 'copy',
      stylingMode: 'text',
      hint: 'Copy',
      onClick: ({ component }) => {
        navigator.clipboard.writeText($textElement.text());
        component.option({ icon: 'check' });
        setTimeout(() => {
          component.option({ icon: 'copy' });
        }, 5000);
      },
    })
    .appendTo($buttonContainer);

  $('<div>')
    .dxButton({
      icon: 'refresh',
      stylingMode: 'text',
      hint: 'Regenerate',
      onClick: () => {
        updateLastMessage('', data.component, customStore);
        regenerate(data.component, aiMessages, customStore, chatService);
      },
    })
    .appendTo($buttonContainer);

  $buttonContainer.appendTo(element);
}

export function clearChat(chatInstance) {
  const removals = chatInstance.getDataSource().items().map((item) => ({ type: 'remove', key: item.id }));

  chatMessages.length = 0;
  aiMessages.length = 0;

  clearAlertTimeout();
  chatInstance.option({ alerts: [], typingUsers: [] });

  chatInstance.getDataSource().store().push(removals);
}
