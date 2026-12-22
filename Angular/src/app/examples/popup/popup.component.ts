import { Component, ViewChild, signal } from '@angular/core';
import { DxChatComponent, type DxChatTypes } from 'devextreme-angular/ui/chat';
import { type DxButtonTypes } from 'devextreme-angular/ui/button';
import { Observable } from "rxjs";
import { AppService } from "../../app.service";
import { loadMessages } from "devextreme/localization";
import { DataSource } from 'devextreme-angular/common/data';
import { DxButtonModule, DxChatModule, DxToolbarModule, DxPopupModule } from 'devextreme-angular';
import { AsyncPipe } from '@angular/common';

@Component({
  selector: 'app-popup',
  imports: [DxButtonModule, DxChatModule, DxToolbarModule, DxPopupModule, AsyncPipe],
  templateUrl: './popup.component.html',
  styleUrl: './popup.component.scss',
})
export class PopupComponent {
  @ViewChild("aiChat", { static: false }) chatInstance!: DxChatComponent;

  dataSource: DataSource;

  user: DxChatTypes.User;

  typingUsers$: Observable<DxChatTypes.User[]> ;

  alerts$: Observable<DxChatTypes.Alert[]>;

  readonly copyButtonIcon = signal("copy");

  readonly isDisabled = signal(false);

  regenerationText: string;

  readonly clearButtonOptions = signal<DxButtonTypes.Properties>({});

  readonly popupVisible = signal(false);
  popupWrapperAttr = { id: 'ai-chat-popup-wrapper' };

  constructor(private readonly appService: AppService) {
    loadMessages(this.appService.getDictionary());

    this.dataSource = this.appService.dataSource!;
    this.user = this.appService.user;
    this.alerts$ = this.appService.alerts$;
    this.typingUsers$ = this.appService.typingUsers$;
    this.regenerationText = this.appService.REGENERATION_TEXT;
    this.clearButtonOptions.set({
      icon: 'clearhistory',
      hint: 'Clear Chat',
      disabled: true,
      onClick: (e: DxButtonTypes.ClickEvent) => this.appService.handleClearChatClick(this.chatInstance)(e),
    });
  }

  handleRevealAIChatClick() {
    this.popupVisible.update((visible) => !visible);
  }

  convertToHtml(message: DxChatTypes.Message): string {
    return this.appService.convertToHtml(message.text || "");
  }

  async onMessageEntered(e: DxChatTypes.MessageEnteredEvent) {
    this.clearButtonOptions.update((options) => ({ ...options, disabled: false }));
    this.isDisabled.set(true);
    try {
      await this.appService.onMessageEntered(e);
    } finally {
      this.isDisabled.set(false);
    }
  }

  onCopyButtonClick(message: DxChatTypes.Message) {
    navigator.clipboard?.writeText(message.text ?? "");

    this.copyButtonIcon.set("check");

    setTimeout(() => {
      this.copyButtonIcon.set("copy");
    }, 2500);
  }

  async onRegenerateButtonClick() {
    this.appService.updateLastMessage();
    this.appService.toggleDisabledState(true, undefined);
    this.isDisabled.set(true);

    try {
      await this.appService.regenerate();
    } finally {
      this.appService.toggleDisabledState(false, undefined);
      this.isDisabled.set(false);
    }
  }
}
