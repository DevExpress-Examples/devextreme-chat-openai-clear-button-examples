import { Component, ViewChild, signal } from '@angular/core';
import { DxChatComponent, type DxChatTypes } from 'devextreme-angular/ui/chat';
import { type DxButtonTypes } from 'devextreme-angular/ui/button';
import { Observable } from "rxjs";
import { AppService } from "../../app.service";
import { loadMessages } from "devextreme/localization";
import { DataSource } from 'devextreme-angular/common/data';
import { DxButtonModule, DxChatModule, DxToolbarModule, DxDrawerModule } from 'devextreme-angular';
import { AsyncPipe } from '@angular/common';

@Component({
  selector: 'app-drawer',
  imports: [DxButtonModule, DxChatModule, DxToolbarModule, DxDrawerModule, AsyncPipe],
  templateUrl: './drawer.component.html',
  styleUrl: './drawer.component.scss',
})
export class DrawerComponent {
  @ViewChild("aiChat", { static: false }) chatInstance!: DxChatComponent;

  dataSource: DataSource;

  user: DxChatTypes.User;

  typingUsers$: Observable<DxChatTypes.User[]> ;

  alerts$: Observable<DxChatTypes.Alert[]>;

  readonly copyButtonIcon = signal("copy");

  readonly isDisabled = signal(false);

  regenerationText: string;

  readonly clearButtonOptions = signal<DxButtonTypes.Properties>({});
  closeDrawerButtonOptions: DxButtonTypes.Properties = {
    icon: 'close',
    hint: 'Close AI Assistant',
    onClick: () => {
      this.drawerOpened.set(false);
      this.toggleDrawerButtonText.set('Reveal AI Chat');
      this.toggleDrawerButtonIcon.set('showpanel');
    }
  };

  readonly drawerOpened = signal(false);
  readonly toggleDrawerButtonText = signal('Reveal AI Chat');
  readonly toggleDrawerButtonIcon = signal('showpanel');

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
    this.drawerOpened.update((opened) => !opened);

    if (this.drawerOpened()) {
      this.toggleDrawerButtonText.set('Hide AI Chat');
      this.toggleDrawerButtonIcon.set('hidepanel');
    } else {
      this.toggleDrawerButtonText.set('Reveal AI Chat');
      this.toggleDrawerButtonIcon.set('showpanel');
    }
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
