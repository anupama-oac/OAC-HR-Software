import { Component, OnInit, Input, Output, ViewEncapsulation, EventEmitter, inject } from '@angular/core';
import { Router, NavigationEnd, RouterModule } from '@angular/router';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { MenuService } from '../../../../services/menu.service';
import { Settings, SettingsService } from '../../../../services/settings.service';
import { Menu } from '../../../../common/models/menu.model';
import { environment } from '../../../../../environments/environment';

import { FlexLayoutModule } from '@ngbracket/ngx-layout';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

@Component({
  selector: 'app-vertical-menu',
  standalone: true,
  imports: [
    RouterModule,
    FlexLayoutModule,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule
  ],
  templateUrl: './vertical-menu.component.html',
  styleUrls: ['./vertical-menu.component.scss'],
  encapsulation: ViewEncapsulation.None
})
export class VerticalMenuComponent implements OnInit {
  @Input('menuItems') menuItems: Menu[];
  @Input('menuParentId') menuParentId: any;
  @Output() onClickMenuItem:EventEmitter<any> = new EventEmitter<any>();
  parentMenu:Array<any>;
  public settings: Settings;
  private readonly http = inject(HttpClient);
  constructor(public settingsService: SettingsService, public menuService:MenuService, public router:Router) { 
    this.settings = this.settingsService.settings;
  }

  ngOnInit() {     
    this.parentMenu = this.menuItems.filter(item => item.parentId == this.menuParentId);  
  }

  ngAfterViewInit(){
    this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        if(this.settings.fixedHeader){
          let mainContent = document.getElementById('main-content');
          if(mainContent){
            mainContent.scrollTop = 0;
          }
        }
        else{
          document.getElementsByClassName('mat-drawer-content')[0].scrollTop = 0;
        }
      }                
    });
  }

  onClick(menuId: any, event?: MouseEvent){
    if (menuId === 52) {
      event?.preventDefault();
      this.startLeedsWebappSso();
      return;
    }
    this.menuService.toggleMenuItem(menuId);
    this.menuService.closeOtherSubMenus(this.menuItems, menuId);
    this.onClickMenuItem.emit(menuId);     
  }

  private startLeedsWebappSso(): void {
    const accessToken = localStorage.getItem('JWT_TOKEN');
    if (!accessToken) {
      window.location.assign(environment.leedsWebappUrl);
      return;
    }
    this.http.post<{ code: string }>(`${environment.apiUrl}/auth/sso/ticket`, {}, {
      headers: new HttpHeaders({ Authorization: `Bearer ${accessToken}` })
    }).subscribe({
      next: ({ code }) => {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = `${environment.leedsWebappApiUrl}/auth/sso/redeem`;
        form.style.display = 'none';
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = 'code';
        input.value = code;
        form.appendChild(input);
        document.body.appendChild(form);
        form.submit();
      },
      error: (error) => {
        console.error('Could not start LeedsWebapp sign-in:', error);
        window.location.assign(environment.leedsWebappUrl);
      }
    });
  }

}
