import { type RefObject } from 'react';
import { type ChatRef, type ChatTypes } from 'devextreme-react/chat';
import { type ButtonTypes } from 'devextreme-react/button';
import { DataSource, CustomStore } from 'devextreme-react/common/data';
import { AzureOpenAI, APIUserAbortError } from 'openai';
import { BehaviorSubject, Observable } from 'rxjs';
import { ALERT_TIMEOUT, assistant, AzureOpenAIConfig } from './data';

export class AppService {
  chatService: AzureOpenAI;

  chatMessages: ChatTypes.Message[] = [];

  aiMessages: { role: 'user' | 'assistant' | 'system'; content: string }[] = [];

  alerts: ChatTypes.Alert[] = [];

  private alertTimeout: ReturnType<typeof setTimeout> | undefined;

  customStore?: CustomStore;

  dataSource?: DataSource;

  private readonly typingUsersSubject: BehaviorSubject<ChatTypes.User[]> = new BehaviorSubject<ChatTypes.User[]>([]);

  private readonly alertsSubject: BehaviorSubject<ChatTypes.Alert[]> = new BehaviorSubject<ChatTypes.Alert[]>([]);

  clearChat(chatRef: RefObject<ChatRef | null> | undefined): void {
    const widget = chatRef?.current?.instance();
    if (!widget) return;

    const removals: any = widget.getDataSource().items().map((item: any) => ({ type: 'remove', key: item.id }));

    this.chatMessages.length = 0;
    this.aiMessages.length = 0;

    this.typingUsersSubject.next([]);
    this.setAlerts([]);

    widget.getDataSource().store().push(removals);
  }

  handleClearChatClick = (e: ButtonTypes.ClickEvent): void => {
    e.component.option('disabled', true);
    this.clearChat(this.chatInstance);
    this.abortCurrentRequest();
  };

  clearButtonOptions: ButtonTypes.Properties = {
    icon: 'clearhistory',
    hint: 'Clear Chat',
    disabled: true,
    onClick: this.handleClearChatClick,
  };

  controller = new AbortController();

  abortCurrentRequest(): void {
    this.controller.abort();
  }

  resetAbortController(): void {
    this.controller = new AbortController();
  }

  chatInstance: RefObject<ChatRef | null> | undefined;

  constructor(chatInstance: RefObject<ChatRef | null> | undefined) {
    this.chatService = new AzureOpenAI(AzureOpenAIConfig);
    this.initDataSource();
    this.typingUsersSubject.next([]);
    this.alertsSubject.next([]);
    this.chatInstance = chatInstance;
  }

  get typingUsers$(): Observable<ChatTypes.User[]> {
    return this.typingUsersSubject.asObservable();
  }

  get alerts$(): Observable<ChatTypes.Alert[]> {
    return this.alertsSubject.asObservable();
  }

  getDictionary(): object {
    return {
      en: {
        'dxChat-emptyListMessage': 'Chat is Empty',
        'dxChat-emptyListPrompt': 'AI Assistant is ready to answer your questions.',
        'dxChat-textareaPlaceholder': 'Ask AI Assistant...',
      },
    };
  }

  initDataSource(): void {
    this.customStore = new CustomStore({
      key: 'id',
      load: () => new Promise((resolve): void => {
        setTimeout(() => {
          resolve([...this.chatMessages]);
        }, 0);
      }),
      insert: (message: ChatTypes.Message) => new Promise((resolve): void => {
        setTimeout(() => {
          this.chatMessages.push(message);
          resolve(message);
        });
      }),
    });

    this.dataSource = new DataSource({
      store: this.customStore,
      paginate: false,
    });
  }

  async getAIResponse(messages: { role: 'user' | 'assistant' | 'system'; content: string }[]): Promise<any> {
    const params = {
      messages: messages.map((msg) => ({
        role: msg.role,
        content: msg.content,
      })),
      model: AzureOpenAIConfig.deployment,
      max_completion_tokens: 1000,
      reasoning_effort: 'none' as const,
    };

    const requestOptions = {
      signal: this.controller.signal,
      maxRetries: 0,
    };

    const response = await this.chatService.chat.completions.create(params, requestOptions);
    const data = { choices: response.choices };
    return data.choices[0].message?.content;
  }

  async processMessageSending(setDisabled: Function, event: Event | undefined): Promise<void> {
    setDisabled(true);
    (event?.target as HTMLElement).blur();
    this.typingUsersSubject.next([assistant]);

    try {
      const aiResponse = await this.getAIResponse(this.aiMessages);
      setTimeout(() => {
        this.typingUsersSubject.next([]);

        if (this.controller.signal.aborted) return;

        this.aiMessages.push({ role: 'assistant', content: aiResponse ?? '' });
        this.renderAssistantMessage(aiResponse ?? '');
      }, 200);
    } catch (error: unknown) {
      (event?.target as HTMLElement).focus();
      this.typingUsersSubject.next([]);

      if (!(error instanceof APIUserAbortError)) {
        this.alertError(this.getErrorMessage(error));
      }
    } finally {
      (event?.target as HTMLElement).focus();
      setDisabled(false);
    }
  }

  updateLastMessage(text?: string | null | undefined): void {
    const items = this.dataSource?.items();
    const lastMessage = items?.at(-1);
    if (!lastMessage) return;

    const data = {
      text: text ?? 'Regenerating...',
    };

    this.dataSource?.store().push([{ type: 'remove', key: lastMessage.id }]);
    this.dataSource?.store().push([
      {
        type: 'insert',
        data: { ...lastMessage, ...data },
      },
    ]);
  }

  renderAssistantMessage(text: string | null): void {
    const message = {
      id: Date.now(),
      timestamp: new Date(),
      author: assistant,
      text,
    };

    this.dataSource?.store().push([{ type: 'insert', data: message }]);
  }

  getErrorMessage(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (typeof error === 'string') return error;
    return 'Unknown error';
  }

  alertError(message: string): void {
    this.clearAlertTimeout();
    this.setAlerts([
      {
        message,
      },
    ]);

    this.alertTimeout = setTimeout((): void => {
      this.alertTimeout = undefined;
      this.setAlerts([]);
    }, ALERT_TIMEOUT);
  }

  private clearAlertTimeout(): void {
    if (this.alertTimeout === undefined) return;

    clearTimeout(this.alertTimeout);
    this.alertTimeout = undefined;
  }

  setAlerts(alerts: ChatTypes.Alert[]): void {
    if (!alerts.length) this.clearAlertTimeout();
    this.alerts = alerts;
    this.alertsSubject.next(alerts);
  }

  async regenerate(): Promise<void> {
    this.setAlerts([]);

    try {
      const aiResponse = await this.getAIResponse(this.aiMessages.slice(0, -1));
      this.updateLastMessage(aiResponse);
      const lastMsg = this.aiMessages.at(-1);
      if (lastMsg) {
        lastMsg.content = aiResponse ?? '';
        this.aiMessages = [...this.aiMessages];
      }
    } catch (error: unknown) {
      const lastMsg = this.aiMessages.at(-1);
      if (lastMsg) {
        this.updateLastMessage(lastMsg.content);
      }
      if (!(error instanceof APIUserAbortError)) {
        this.alertError(this.getErrorMessage(error));
      }
    }
  }

  onMessageEntered(event: ChatTypes.MessageEnteredEvent, setDisabled: (value: boolean) => void): void {
    this.setAlerts([]);
    this.clearButtonOptions = { ...this.clearButtonOptions, disabled: false };
    this.resetAbortController();

    let { message } = event;
    this.dataSource
      ?.store()
      .push([{ type: 'insert', data: { id: Date.now(), ...message } }]);

    this.aiMessages.push({ role: 'user', content: message?.text ?? '' });

    this.processMessageSending(setDisabled, event.event);
  }
}
