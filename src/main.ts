import './ui/input-modality';
import {rememberDialogTrigger} from './ui-kit/overlays/dialog-focus';
import {dropdownMenu,hasOpenDropdown} from './ui/dropdown';
import {propertyEditorInput} from './ui/property-editor';
import {backgroundWork,monitorInBackground,ResourceRevisions,setVisualWorkPaused,type ResourceState} from './background-work';
import {homeChoiceLabel,preferredHome,rememberHome} from './home-selection';
import {showToast} from './ui/toast';
import {listenResourceState} from './resource-events';
import {IdentityIndex} from './identity-index';
import {notice,type Notice} from './ui/notice';
import {deviceCardView,updateDeviceCaption} from './ui/device-card-view';
import {CameraCard,type CameraCardHandoff} from './ui/camera-card';
import {CameraGallery,type GalleryCamera} from './ui/camera-gallery';
import {liveCameraDriver} from './camera-card-source';
import {expectCardTemplate,settleCardTemplate,updateCardControls} from './ui/card-controls';
import {CardControlSession} from './card-control-session';
import {SwitchGroupSession} from './switch-group-session';
import {confirmGroupCaption,projectCardStatus,retainConfirmedStatus} from './home-card-display';
import type {DisplayIntent} from './local-display-intent';
import type {UiSubmission,UiReadbackFailure} from './ui-control-events';
import {SHARED_DEVICES_HOME_ID,SHARED_DEVICES_ROOM_ID,SHARED_DEVICES_ROOM_NAME,type CardControlResult} from './types';
import {desktopWidgets,WidgetRevisions,externalIntentSupersedes,type WidgetSupport,type WidgetView} from './desktop-widgets';
import {deviceArtwork as renderDeviceArtwork} from './ui/device-artwork';
import {deviceUnavailableContent,deviceUnavailablePage} from './ui/device-unavailable';
import type { DevicePresenterHost } from './ui/device-presenters';
import {monitorEligible} from './monitor';
import {MonitorCatalogController,MonitorOrdering,adoptCatalogOrder,cameraGroupMembers,catalogOrderContext,readMonitorCatalog,selectedMonitorMembers,snapshotOrderContext,type MonitorCatalog,type MonitorOrderContext,type MonitorOrderUpdate} from './monitor-catalog';
import {monitorCameraSelected} from './monitor-panes';
import type {MonitorReorder} from './ui/monitor-reorder';
import {clearFeedbackCamera,observeFeedback} from './feedback-camera';
import {ApplicationSettingsController} from './ui/application-settings';
import type {StartupMonitorTarget} from './application-settings';
import {showAppUpdateResult} from './ui/app-update-result';
import {FeedbackGuideController} from './ui/feedback-guide';
import type {GuideContext} from './feedback-guide-state';
import {isTauri,invoke} from '@tauri-apps/api/core';
import {listen} from '@tauri-apps/api/event';
import {getCurrentWebviewWindow} from '@tauri-apps/api/webviewWindow';
import {nativeFullscreen,adoptFullscreen,setNativeFullscreen} from './desktop-fullscreen';
import {dismissOnBackdrop} from './ui/dialog-dismiss';
import {deviceSurfaces} from './ui/device-surfaces';
import {destroyComponents,retainComponents} from './ui-kit/component-tree';
import {pluginDigest} from './plugin-extensions';
import type {CameraPlayer} from './camera-page';
import {cameraPageEligible} from './camera-eligibility';
import {loginPage} from './ui/login-page';
import {IrRemoteState,isIrRemote} from './ir-remote';
import {televisionPageEligible,type TelevisionCommand} from './television';
import {SpecVacuumState,VacuumState,vacuumModel} from './vacuum';
import {specVacuumMapEligible,vacuumPageEligible} from './vacuum-spec';
import {CurtainMotion} from './curtain-motion';
import {dailyPanel} from './daily-scope';
import {actionFooter,footerButton} from './ui-kit/layout/action-footer';
import {cardStack,controlRegion} from './ui-kit/layout/detail';
import { capabilityCategory,resolveDeviceCapabilities,hasCapabilityCategory,validChoices } from './device-capabilities';
import {audioBindings,audioDetailEligible,playbackBinding,speakerMetadataSupported,SpeakerState} from './speaker';
import {BathHeaterState,bathHeaterModel} from './bath-heater';
import {bathroomBattery,bathroomCategory,bathroomTemperature,type BathroomCommand} from './bathroom';
import {CeilingFanState,ceilingFanModel,hasDedicatedCeilingFan} from './ceiling-fan';
import {FryerState,fryerModel,type FryerView} from './fryer';
import {DoorbellState,isCloudDoorbell,doorbellBattery} from './doorbell';
import type {DoorbellPlayer} from './doorbell-player';
import {DevicePresentationRoute,dedicatedPage,presentationReady,washerPageEligible,PRESENTATION_VERSION} from './device-presentation-route';
import {devicePropertyLabel} from './device-labels';
import './style.css';
import './login.css';
import './theme.css';
import './ui/quiet-feedback.css';
import { api } from './api';
import { PropertyOperations,type PropertyReply } from './property-operations';
import {cardActive,cardCaption,cardDisplay,cardReportedIntent} from './home-cards';
import {RouterState,routerPageEligible,routerRefreshInterval} from './router';
import {updateHomeShortcut} from './ui/home-shortcut';
import type {HomeCardEntry,HomeCardIntent,HomeCardReport,HomeCardStatus} from './types';
import { icon, officialIcon } from './icons';
import { orderedRooms, projectDeviceOrder, visibleHomeDevices } from './home-order';
import { cardSizeForRoom, localDevices, mergeRoomCardOrder, mergeVisibleOrder, moveDeviceIds, PreferenceOperations, type PreferenceChange } from './local-preferences';
import {createSettingsViewState,captureSettingsView,restoreSettingsView} from './ui/settings-view-state';
import {isPeripheralCardId,PluginsController} from './plugins';
import {peripheralRoomCards,peripheralModel,peripheralStage} from './ui/peripheral-room';
import {canHideRoomTab,deviceTabId,deviceTabName,roomTabOrderKey,RoomTabOrder,sceneTabId} from './room-tab-order';
import type {MonitorWall} from './ui/monitor-wall';
import type { WasherView } from './ui/washer-page';
import {WasherCommands} from './washer-commands';
import {WasherRuntimeCommands,washerHomeStatus,washerProgramsLocked,washerRuntimeHasDetail,type WasherRuntimeControl} from './washer-runtime';
import { changeWasherDraft, isDryerPanel, newWasherDraft, washerDrums, washerProgramCatalog, type WasherConfigReport, type WasherDraft, type WasherProgram } from './washer';
import { DeviceDrag } from './ui/device-drag';
import {bindHorizontalSwipe} from './ui/touch-swipe';
import { CardPress } from './ui/card-press';
import { deviceGridCardId, deviceGridCardSelector, homeMonitorCardId, sizeDeviceGrid } from './ui/device-grid';
import {cardSizeMenu,cardMenuKeys,showLargeCardChoice} from './ui/card-size-menu';
import type {CardSize} from './card-size';
import { bindScrollStrip } from './ui/scroll-strip';
import {AirerCommands,airerModel,airerProfile,airerStatus,airerNight,type AirerView} from './airer';
import {airerPageEligible} from './airer-spec';
import {SpecAirerCommands} from './airer-spec-commands';
import {batteryOnlyCleaner,cleanerBattery,currentCleanerBattery} from './cleaner-battery';
import {securityCategory,securityReadings} from './security-readings';
import {sensorDetailCategory,sensorDetailReadings} from './sensor-presentation';
import {ScaleHistoryState} from './scale-history';
import {FridgeCommands,fridgeModel,fridgeProfile,fridgeCurrent} from './fridge';
import {applianceDetailCategory,cardSwitchPower,matchingPanel,simpleLivingDetail,unavailableApplianceDetail} from './appliance-details';
import {curtainBindings,curtainExplicitlyPaused,curtainFeedback,curtainJourney,curtainMotorMeaning,curtainOpeningChoices,curtainOpeningLabels,curtainReportedTarget,curtainStatus} from './curtain-detail';
import {windowOpenerRails} from './window-opener';
import {clothesDryerPower} from './living-details';
import {cookingCategory,cookingCommandAllowed,cookingPanel,steamFryerModel,type CookingCommand,type CookingView} from './cooking';
import type { CookingEditor } from './ui/cooking-page';
import type { KitchenCycleView } from './ui/kitchen-page';
import {kitchenCycleBindings,kitchenFanBindings} from './kitchen-controls';
import {ReportOperations,panelDisplay,panelReadback} from './report-operations';
import {DispenserCommands,dispenserModel,dispenserProfile,type DispenserView} from './dispenser';
import {DispenserReminders,type ReminderView} from './dispenser-reminders';
import {DispenserSelfCheck} from './dispenser-selfcheck';
import {DispenserSterilization,sterilizationState} from './dispenser-sterilization';
import { coercePropertyInput, displayValue, isSessionError, missingReadingText, normalizeError, reportedValueText, sameContext, writeUnsupportedReason } from './logic';
import { climateBindings, controlReason, findProperty, isReadableValue, numericValue, hasObservedDeviceLayout, panelLayout, propertyReading, splitChildren } from './panel-layout';
import {airPurifierBindings,environmentCategory,fanDetailBindings,simpleClimateBindings,simpleClimateCategory} from './environment-controls';
import {HomeScenesState,sceneRooms} from './home-scenes';
import { cloudPaused, readHomeInventory } from './home-inventory-read';
import {HomeScenesView,sceneShortcuts,sizeSceneShortcuts} from './ui/home-scenes-page';
import {featuredDevices,overviewScenes} from './home-overview';
import {mountOverview,updateOverview,overviewArtwork,updateOverviewCard,groupOverviewCards,keepOverviewPosition} from './ui/home-overview';
import {selectAppearance} from './appearance';
import {decorateScenes,overviewButton} from './ui/overview-icons';
import './ui/home-overview.css';
import {visibleSceneShortcuts,addSceneShortcuts,removeSceneShortcuts,type SceneShortcutLayout} from './scene-shortcut-preferences';
import {sceneShortcutPicker,updateSceneShortcutPicker} from './ui/scene-shortcut-picker';
import type { DirectCommand, AppError, Device, DeviceContext, DevicePanel, Home, HomeSnapshot, Json, Property, QrView, Service, SessionView, SensorHistory } from './types';

import {chargingStationPage,isChargingStation} from './ui/charging-station';
import { button, element, emptyState } from './ui/dom';
import {enter,leave} from './ui/motion';
import { deviceLoading,deviceOpeningStage,deviceUnavailableStage } from './ui/device-loading';
import { preserveDeviceArtwork } from './ui/preserve-device-artwork';
import {type LightColorTab} from './light-color';
import {lightChannelBindings,lightPowerWithoutReading,lightingCategory} from './light-bindings';
import type {AccountProfile} from './types';
import { renderControl, type ControlNode } from './ui/controls';
import { compilePanelDocument as compileFullPanelDocument, type DeviceUiResources, type PanelDocument } from './ui-schema';
import type { PanelLayout } from './panel-layout';
import { disposeHistoryCharts } from './ui/history-chart';
import {setCurveMotionScope} from './ui/curve-motion';
import { detailEnergySelection, hasMeter, meterOnlyCandidate } from './energy';
import type { EnergyReport,EnergySelection } from './types';
type LoginState = 'idle' | 'loading' | 'ready' | 'expired' | 'error';
interface CardArrangement { sizes:Record<string,CardSize>; homeId: string; generation: number; roomId: string; original: string[]; order: string[]; all: string[]; selected: Set<string>; sceneOriginal:string[];sceneOrder:string[];sceneHidden:string[];sceneSelected:Set<string>;localOrderKey?:string }

function loading(label: string): HTMLElement {
  return deviceLoading(label,true);
}


const regions: [string, string][] = [
  ['cn', '中国大陆'], ['de', '欧洲'], ['us', '美国'], ['ru', '俄罗斯'],
  ['tw', '中国台湾'], ['sg', '新加坡'], ['in', '印度'], ['i2', '印度（i2）'],
];

const compilePanelDocument=(options:Parameters<typeof compileFullPanelDocument>[0])=>compileFullPanelDocument({...options,panel:dailyPanel(options.panel)});

interface CardPresentationState {scope:string;sessions:Map<string,CardControlSession>;observed:Set<HTMLElement>;visible:Set<HTMLElement>;observer?:IntersectionObserver;timer?:ReturnType<typeof setTimeout>;requestKey:string;pending:boolean;again:boolean}
function remainingRefreshDelay(lastReadAt:number,interval:number):number{
  return Math.max(0,Math.min(interval,lastReadAt+interval-Date.now()));
}
let settingsRenderer: typeof import('./ui/settings-page') | undefined;
let settingsModule: Promise<typeof import('./ui/settings-page')> | undefined;
function loadSettingsModule() {
  return settingsModule ??= import('./ui/settings-page').then(
    module => settingsRenderer=module,
    error => { settingsModule=undefined; throw error; },
  );
}

type DetailViews = typeof import('./ui/detail-views');
let cachedDetailViews: DetailViews | undefined;
let detailViewsPromise: Promise<DetailViews> | undefined;
export function ensureDetailViews(): Promise<DetailViews> {
  return detailViewsPromise ??= import('./ui/detail-views').then(
    views => (cachedDetailViews = views),
    error => {
      detailViewsPromise = undefined;
      throw error;
    },
  );
}
function detailViews(): DetailViews {
  if (!cachedDetailViews) throw new Error('Detail views not loaded');
  return cachedDetailViews;
}
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  return JSON.stringify(a) === JSON.stringify(b);
}
function propertyDisplayEqual(a: Property, b: Property): boolean {
  if (a === b) return true;
  return a.siid === b.siid && a.piid === b.piid && a.code === b.code && a.pending === b.pending &&
    a.name === b.name && a.description === b.description && a.format === b.format && a.unit === b.unit &&
    a.unsupportedReason === b.unsupportedReason && sameJson(a.value, b.value) &&
    reportedValueText(a) === reportedValueText(b) &&
    sameJson(a.recentObservation?.value, b.recentObservation?.value) &&
    sameJson(a.access, b.access) && sameJson(a.valueRange, b.valueRange) && sameJson(a.valueList, b.valueList);
}
function panelDisplayEqual(a: DevicePanel | undefined, b: DevicePanel | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (a.did !== b.did || a.model !== b.model || a.specType !== b.specType ||
      a.unsupportedReason !== b.unsupportedReason || a.services.length !== b.services.length ||
      !sameJson(a.washerRuntime, b.washerRuntime) || !sameJson(a.washerDrums, b.washerDrums) ||
      !sameJson(a.purifier, b.purifier) || !sameJson(a.dispenser, b.dispenser) ||
      !sameJson(a.capabilities, b.capabilities)) return false;
  for (let i = 0; i < a.services.length; i++) {
    const sa = a.services[i], sb = b.services[i];
    if (sa === sb) continue;
    if (sa.siid !== sb.siid || sa.name !== sb.name || sa.description !== sb.description ||
        sa.properties.length !== sb.properties.length || !sameJson(sa.actions, sb.actions) ||
        !sameJson(sa.events, sb.events)) return false;
    for (let j = 0; j < sa.properties.length; j++) {
      if (!propertyDisplayEqual(sa.properties[j], sb.properties[j])) return false;
    }
  }
  return true;
}
function updateClimateMode(panel: DevicePanel, mode: Property): DevicePanel {
  return {
    ...panel,
    services: panel.services.map(service => service.siid !== mode.siid ? service : ({
      ...service,
      properties: service.properties.map(property => property.piid !== mode.piid ? property : mode),
    })),
  };
}
function parseOperationKey(key: string): [string, number, number] {
  const second = key.lastIndexOf('\n');
  const first = key.lastIndexOf('\n', second - 1);
  return [key.slice(0, first), Number(key.slice(first + 1, second)), Number(key.slice(second + 1))];
}
export class App {
  private readonly transport: typeof api;
  private readonly root: HTMLElement;

  private readonly washerReadVersions = new WeakMap<DevicePanel, number>();
  private readonly airerReadVersions = new WeakMap<DevicePanel, number>();
  private submitPanelControl<T>(context: DeviceContext, send: () => Promise<T>): Promise<T> {
    const epoch = this.panelEpoch, queuedAt = Date.now();
    return this.serializeDevice(context.did, () => {
      if (epoch !== this.panelEpoch || !sameContext(context, this.context)) throw { kind: 'staleContext', message: '' };
      if (Date.now() - queuedAt >= 30000) throw { kind: 'timeout', message: '' };
      return send();
    });
  }

  private readonly reportedPages=new WeakSet<HTMLElement>();
  constructor() {
    this.transport = api;
    this.root = document.querySelector<HTMLDivElement>('#app')!;
    this.root.addEventListener('rendered-large-card',event=>{
      const card=event.target as HTMLElement;
      const did=card.dataset.deviceId;
      const snapshot=this.snapshot;
      if(snapshot&&did&&card.closest('.home-screen')){
        const {homeId,generation}=snapshot;
        void observeFeedback({target:{homeId,generation,did},layout:(event as CustomEvent).detail});
      }
    });

    this.scenes = new HomeScenesState({list:this.transport.homeScenes,run:this.transport.runHomeScene,panel:this.transport.devicePanel,history:this.transport.sensorHistory,write:(device,intent)=>this.writeSceneDevice(device,intent),refresh:()=>this.refreshVisibleState()},()=>this.updateHomeScenes(),error=>this.handleSessionError(error));
  }

  private templateCards?:CardPresentationState;
  private cardPresentationState():CardPresentationState|undefined {
    const snapshot=this.snapshot;if(!snapshot)return;
    const scope=JSON.stringify([this.session?.userId,this.homeEpoch,snapshot.homeId,snapshot.generation]);
    if(this.templateCards?.scope!==scope){
      this.disposeCardPresentations();
      const state:CardPresentationState={scope,sessions:new Map(),observed:new Set(),visible:new Set(),requestKey:'',pending:false,again:false};
      if(typeof IntersectionObserver!=='undefined')state.observer=new IntersectionObserver(entries=>{for(const e of entries){const n=e.target as HTMLElement;if(e.isIntersecting)state.visible.add(n);else state.visible.delete(n);}this.scheduleCardPresentations();},{threshold:.01});
      this.templateCards=state;
    }
    return this.templateCards;
  }
  private disposeCardPresentations():void {
    for(const session of this.switchGroups?.values()??[])session.dispose();this.switchGroups?.clear();
    const state=this.templateCards;if(!state)return;clearTimeout(state.timer);state.observer?.disconnect();for(const session of state.sessions.values())session.dispose();this.templateCards=undefined;
  }
  private templateSession(device:Device):CardControlSession|undefined {
    const state=this.cardPresentationState(),snapshot=this.snapshot;if(!state||!snapshot)return;
    let session=state.sessions.get(device.did);
    if(!session){const context={homeId:snapshot.homeId,generation:snapshot.generation,did:device.did};
      const affected=new Set([device.did]);
      session=new CardControlSession(async change=>{try{const result=await this.transport.homeCardControl(context,change);if(this.templateCards!==state)throw {kind:'staleContext',message:'家庭已经切换。'};this.acceptCardPresentationResult(result);return result;}catch(error){if(this.templateCards===state){const failure=normalizeError(error);this.handleSessionError(failure);if(['staleContext','stateSuperseded'].includes(failure.kind))this.scheduleCardPresentations(true);}throw error;}},()=>this.updateCardPresentationViews(affected));
      session.setActive(false);state.sessions.set(device.did,session);
    }
    session.setAccess(device.online&&!device.sharedReadOnly,device.online);
    session.setExternalIntents(this.cardPropertyIntents(device.did));return session;
  }
  private cameraCards=new Map<string,CameraCard>();
  private cameraGallery?:CameraGallery;
  private cameraHandoff?:CameraCardHandoff;
  private cameraOpenGesture=false;
  private prepareOpeningCameraHandoff?:()=>CameraCardHandoff|undefined;
  private cameraCardsScheduled=false;
  private scheduleCameraCards():void {
    if(this.cameraCardsScheduled)return;
    this.cameraCardsScheduled=true;
    queueMicrotask(()=>{this.cameraCardsScheduled=false;this.syncCameraCards();});
  }
  private syncCameraCards():void {
    const snapshot=this.snapshot,scope=this.application.data?.scope;
    const active=!!snapshot&&!!scope&&!!this.session?.loggedIn&&!this.disposed&&!this.settingsOpen&&!this.monitorRunning;
    const keep=new Set<string>();
    if(active){
      for(const card of this.root.querySelectorAll<HTMLElement>('.device-grid>.device-card[data-card-size="large"]')){
        const device=this.deviceIndex.find(snapshot.devices,card.dataset.deviceId);
        if(!device||!monitorEligible(device))continue;
        const key=JSON.stringify([scope,snapshot.homeId,snapshot.generation,this.roomId,device.did,device.model]);
        keep.add(key);
        let preview=this.cameraCards.get(key);
        if(!preview){
          preview=new CameraCard({driver:liveCameraDriver({target:{homeId:snapshot.homeId,generation:snapshot.generation,did:device.did}}),open:(_fullscreen,prepare)=>{
            if(this.snapshot?.generation!==snapshot.generation||this.snapshot.homeId!==snapshot.homeId||this.context||this.cameraGallery||this.settingsOpen||this.accountOpen||this.arrangement||this.drag.active)return;
            const current=this.deviceIndex.find(this.snapshot.devices,device.did);
            if(current)void this.openPanel(current,prepare);
          }});
          this.cameraCards.set(key,preview);
        }
        preview.setDevice(device,this.currentHome()?.rooms.find(r=>r.id===device.roomId)?.name);
        preview.setEnabled(!this.arrangement&&!this.drag.active);
        const preparing=this.prepareOpeningCameraHandoff&&this.context?.did===device.did;
        const obscured=!!this.context&&!preparing||!!this.cameraGallery||this.accountOpen;
        preview.setSuspended(this.workPaused||obscured,!obscured);
        if(preview.root.parentElement!==card)card.append(preview.root);
      }
    }
    for(const [key,preview] of this.cameraCards){if(!keep.has(key)){preview.dispose();this.cameraCards.delete(key);}}
  }
  private trackCardPresentation(card:HTMLElement):void {
    const state=this.cardPresentationState();if(!state)return;state.observed.add(card);if(state.observer)state.observer.observe(card);else state.visible.add(card);this.scheduleCardPresentations();
  }
  private scheduleCardPresentations(force=false):void {
    this.scheduleCameraCards();
    const state=this.templateCards;if(!state)return;if(force)state.requestKey='';clearTimeout(state.timer);state.timer=setTimeout(()=>void this.refreshCardPresentations(state),50);
  }
  private async refreshCardPresentations(state:CardPresentationState):Promise<void>{
    if(this.templateCards!==state||this.disposed)return;
    for(const card of state.observed)if(!card.isConnected){state.observer?.unobserve(card);state.observed.delete(card);state.visible.delete(card);}
    const ids=this.context||this.settingsOpen||this.accountOpen||this.workPaused||!this.root.querySelector('.home-screen .device-grid')?[]:[...new Set([...state.visible].filter(c=>c.isConnected&&c.dataset.cardSize==='large'&&!c.querySelector('.camera-card-preview')).map(c=>c.dataset.deviceId!))].sort();
    const observed=new Set([...state.observed].map(c=>c.dataset.deviceId));
    const visible=new Set([...state.visible].map(c=>c.dataset.deviceId));
    const requested=new Set(ids);
    const changed=new Set<string>();
    for(const [did,session]of state.sessions){
      if(session.setActive(requested.has(did)&&!this.arrangement&&!this.drag.active))changed.add(did);
      if(!observed.has(did)&&!session.pendingCount){session.dispose();state.sessions.delete(did);}
    }
    for(const[did,session]of this.switchGroups??[])session.setActive(!this.workPaused&&!this.context&&!this.settingsOpen&&visible.has(did));
    if(this.workPaused)return;
    if(changed.size)this.updateCardPresentationViews(changed);
    const snapshot=this.snapshot,overview=this.usingOverview,key=JSON.stringify([overview,ids]);if(!snapshot||!ids.length){state.requestKey=key;return;}if(state.requestKey===key)return;
    if(state.pending){state.again=true;return;}state.pending=true;state.requestKey=key;
    try{const values=await this.transport.homeCardPresentations(snapshot.homeId,snapshot.generation,ids,overview);if(this.templateCards!==state||overview!==this.usingOverview)return;
      const updates=new Map(values.map(p=>[p.did,p]));
      for(const did of ids){const device=this.deviceIndex.find(this.snapshot?.devices,did);if(!device)continue;
        const session=this.templateSession(device),update=updates.get(did);if(update)session?.acceptUpdate(update);else session?.unavailable();
      }
      this.updateCardPresentationViews(requested);
    }catch(error){if(this.templateCards===state){for(const id of ids)state.sessions.get(id)?.unavailable();this.handleSessionError(normalizeError(error));this.updateCardPresentationViews(requested);}}
    finally{state.pending=false;if(state.again&&this.templateCards===state){state.again=false;this.scheduleCardPresentations();}}
  }
  private updateCardPresentationViews(requested?:ReadonlySet<string>):void{
    const state=this.templateCards;if(!state||this.workPaused)return;
    if(this.drag.active||this.sceneDrag.active){this.deferredRender=true;return;}
    let regroup=false;
    for(const card of this.root.querySelectorAll<HTMLElement>('.device-grid > .device-card:not(.peripheral-card)')){
      if(requested&&!requested.has(card.dataset.deviceId!))continue;
      const device=this.deviceIndex.find(this.snapshot?.devices,card.dataset.deviceId);if(!device)continue;const session=state.sessions.get(device.did);
      session?.setAccess(device.online&&!device.sharedReadOnly,device.online);
      session?.setExternalIntents(this.cardPropertyIntents(device.did));
      updateCardControls(card,session?.presentation,(id,value)=>session?.write(id,value),!this.arrangement&&!this.drag.active,
        this.statusIndex.find(this.homeCards?.statuses,device.did));
      if(requested)settleCardTemplate(card);
      updateDeviceCaption(card,this.deviceCardCaption(device));
      if(this.usingOverview&&updateOverviewCard(card,device,this.displayedHomeCard(device)))regroup=true;
    }
    if(regroup)this.syncOverview(this.root.querySelector('.home-overview'),true);
  }
  private acceptCardPresentationResult(result:CardControlResult):void {
    if(this.snapshot?.homeId!==result.homeId||!this.deviceIndex.find(this.snapshot.devices,result.did))return;
    if(result.submitted){this.templateCards?.sessions.get(result.did)?.receive(result);return;}
    const affected=new Set([result.did]);
    if(result.confirmation){this.templateCards?.sessions.get(result.did)?.receive(result);this.updateCardPresentationViews(affected);return;}
    const session=this.templateCards?.sessions.get(result.did);if(session&&!session.accept(result.presentation??undefined))return;
    this.acceptDesktopCard(result.did,result.card,result.status);this.homeCardChanged(affected);this.updateCardPresentationViews(affected);
  }
  private switchGroups=new Map<string,SwitchGroupSession>();
  private switchGroupSession(card:HomeCardEntry):SwitchGroupSession|undefined{
    if(!card.group||!this.snapshot)return;this.switchGroups??=new Map();let session=this.switchGroups.get(card.did);
    if(!session){const context={homeId:this.snapshot.homeId,generation:this.snapshot.generation,did:card.did},epoch=this.homeEpoch;session=new SwitchGroupSession(async(groupId,on,requestId,confirmOnly)=>{if(epoch!==this.homeEpoch)throw{kind:'staleContext'};return this.transport.changeSwitchGroup(context,groupId,on,requestId,confirmOnly);},()=>this.homeCardChanged(),card=>this.applyGroupCaption(card));this.switchGroups.set(card.did,session);}
    session.accept(card);return session;
  }
  private acceptSwitchGroupResult(result:import('./types').SwitchGroupResult):void{
    if(this.snapshot?.homeId!==result.homeId||!this.snapshot.devices.some(d=>d.did===result.card.did))return;
    if(result.readback)this.applyGroupCaption(result.card);
    this.switchGroupSession(result.card)?.receive(result);
  }
  private applyGroupCaption(card:HomeCardEntry):void{
    const previous=this.statusIndex.find(this.homeCards?.statuses,card.did),status=confirmGroupCaption(previous,card);
    if(status===previous||!status||!this.homeCards)return;
    this.homeCards={...this.homeCards,cards:[...this.homeCards.cards.filter(entry=>entry.did!==card.did),card],statuses:[...(this.homeCards.statuses??[]).filter(entry=>entry.did!==card.did),status]};
  }
  private acceptUiSubmission(event:UiSubmission):void{
    if(!this.snapshot||this.snapshot.homeId!==event.homeId||this.session?.userId!==event.userId||this.session.region!==event.region)return;
    for(const did of event.dids){const device=this.snapshot.devices.find(d=>d.did===did);if(!device)continue;this.templateCards?.sessions.get(did)?.reflect(event.controlIds,event.value,event.sequence);
      const raw=this.homeCards?.cards.find(c=>c.did===did);if(raw?.group)this.switchGroupSession(raw)?.reflect(`${event.siid}:${event.piid}`,event.value===true||event.value===1,event.sequence);
      const property=this.confirmedPanels.get(did)?.services.flatMap(s=>s.properties).find(p=>p.siid===event.siid&&p.piid===event.piid);
      if(property||raw&&!raw.group&&raw.binding.siid===event.siid&&raw.binding.piid===event.piid){const key=this.operationKey(did,event.siid,event.piid);this.propertyContexts.set(key,{context:{homeId:event.homeId,generation:this.snapshot.generation,did},homeEpoch:this.homeEpoch});this.propertyOps.reflect(key,property?event.value:event.value===true||event.value===1,property?.value??raw?.selected??null,event.sequence,property?this.propertyDependencies(did,property):[]);}
    }
  }
  private acceptUiReadbackFailure(event:UiReadbackFailure):void{if(this.snapshot?.homeId!==event.homeId||this.session?.userId!==event.userId||this.session.region!==event.region)return;for(const did of event.dids)for(const field of event.fields){const[siid,piid]=field.id.split(':').map(Number);this.propertyOps.rejectNative(this.operationKey(did,siid,piid),field.sequence);this.templateCards?.sessions.get(did)?.rejectNative(field.id,field.sequence);this.switchGroups?.get(did)?.rejectNative(field.id,field.sequence);}}
  private widgetSupport:WidgetSupport={supported:false,reason:null,pins:[]};
  private widgetRevisions=new WidgetRevisions();
  private widgetIntents=new Map<string,HomeCardIntent>();
  private async refreshWidgetSupport():Promise<void>{try{this.widgetSupport=await desktopWidgets.support();}catch{this.widgetSupport={supported:false,reason:null,pins:[]};}}
  private acceptWidget(view:WidgetView):void{
    if(view.homeId!==this.snapshot?.homeId||!view.device||!this.widgetRevisions.accept(view.homeId,view.device.did,view.revision))return;
    if(view.pending)this.acceptForeignCardIntent(view.device.did,view.pending,view.origin);
    if(view.pending)this.widgetIntents.set(view.device.did,view.pending);else this.widgetIntents.delete(view.device.did);
    this.acceptDesktopCard(view.device.did,view.card,view.status);this.homeCardChanged();
  }
  private acceptForeignCardIntent(did:string,intent:HomeCardIntent,origin?:string|null):void{
    if(externalIntentSupersedes('main',origin,intent,this.homeCardOps.get(did)?.target))this.homeCardOps.cancel(did,false);
    const card=this.homeCards?.cards.find(c=>c.did===did);if(!card)return;
    const key=this.operationKey(did,card.binding.siid,card.binding.piid);
    if(externalIntentSupersedes('main',origin,intent,this.propertyOps.get(key)?.target))this.propertyOps.cancel(key,false);
  }
  private acceptDesktopCard(did:string,card:HomeCardEntry|null|undefined,status:import('./types').HomeCardStatus|null|undefined):void{
    if(!this.homeCards)return;
    const previous=this.statusIndex.find(this.homeCards.statuses,did);
    if(status?.revision!=null&&previous?.revision!=null&&status.revision<previous.revision)return;
    if(card)this.homeCards={...this.homeCards,cards:[...this.homeCards.cards.filter(c=>c.did!==did),card]};
    if(status)this.homeCards={...this.homeCards,statuses:[...(this.homeCards.statuses??[]).filter(s=>s.did!==did),retainConfirmedStatus(previous,status)]};
  }
  private widgetCameraFullscreen=false;
  private widgetOpening?:{homeId:string;did:string;fullscreen:boolean;session:SessionView};
  private enterWidgetCameraFullscreen():void{
    if(this.widgetCameraFullscreen)return;
    this.widgetCameraFullscreen=true;
    this.cameraPlayer?.setWidgetFullscreen(()=>this.exitWidgetCameraFullscreen());
    void setNativeFullscreen(true).then(()=>{if(!this.widgetCameraFullscreen)void setNativeFullscreen(false).catch(()=>{});},()=>this.exitWidgetCameraFullscreen());
  }
  private exitWidgetCameraFullscreen():void{
    if(!this.widgetCameraFullscreen)return;
    this.widgetCameraFullscreen=false;
    this.cameraPlayer?.setWidgetFullscreen();
    void setNativeFullscreen(false).catch(()=>{});
  }
  private async openDesktopWidget(homeId:string,did:string,fullscreen=false,pluginId?:string):Promise<void>{
    const session=this.session;
    if(!session?.loggedIn||this.disposed||this.logoutBusy)return;
    const peripheral=isPeripheralCardId(did);
    if(peripheral!==!!pluginId||did.startsWith('@peripheral:')&&!peripheral)return;
    if(peripheral)homeId=this.selectedHomeId??'';
    const device=this.currentDevice(),context=this.context;
    if(device&&monitorEligible(device)&&this.snapshot?.homeId===homeId&&sameContext(context,{homeId,generation:this.snapshot.generation,did})){
      if(fullscreen)this.enterWidgetCameraFullscreen();
      return;
    }
    const pending=this.widgetOpening;
    if(pending?.session===session&&pending.homeId===homeId&&pending.did===did){
      pending.fullscreen||=fullscreen;
      return;
    }
    const request={homeId,did,fullscreen,session};
    this.widgetOpening=request;
    this.feedbackGuide?.interrupt();
    const current=()=>this.widgetOpening===request&&this.session===session&&!this.disposed&&!this.logoutBusy;
    try{
      this.cancelStartupMonitor();this.closeDeviceMenu();this.clearPanel();this.settingsOpen=false;this.accountOpen=false;
      if(peripheral&&pluginId){
        if(this.monitorWall?.active)this.exitMonitor(false);
        this.cameraGallery?.dispose();this.cameraGallery=undefined;
        const enabled=()=>this.plugins.enabledPlugins.some(plugin=>plugin.manifest.id===pluginId);
        if(!enabled()){this.render();return;}
        this.openDevices(pluginId);
        const room=this.roomId,tab=this.deviceRoomOpen;
        const endpoint=()=>this.plugins.endpoints.find(item=>item.cardId===did&&item.pluginId===pluginId);
        if(!endpoint())await this.plugins.scan();
        if(!current()||!enabled()||this.settingsOpen||this.accountOpen||this.context||this.pluginDeviceId||
           (this.selectedHomeId??'')!==homeId||this.roomId!==room||tab!==this.deviceRoomOpen||
           this.monitorWall?.active||this.cameraGallery||this.arrangement)return;
        const matched=endpoint();
        if(matched&&this.peripheralPluginsInRoom().has(pluginId)){this.pluginDeviceId=matched.id;this.render();}
        return;
      }
      if(this.snapshot?.homeId!==homeId){
        if(!this.homes.some(h=>h.id===homeId))await this.loadHomes();
        if(!current()||!this.homes.some(h=>h.id===homeId))return;
        if(this.snapshot?.homeId!==homeId)await this.selectHome(homeId);
      }
      if(!current()||this.snapshot?.homeId!==homeId)return;
      const selected=this.snapshot.devices.find(device=>device.did===did);
      if(!selected)return;
      // From this point openPanel owns the route and rejects obsolete reads.
      this.widgetOpening=undefined;
      const opening=this.openPanel(selected);
      if(request.fullscreen&&monitorEligible(selected))this.enterWidgetCameraFullscreen();
      await opening;
    }finally{
      if(this.widgetOpening===request)this.widgetOpening=undefined;
      this.feedbackGuide?.refresh();
    }
  }
  private disposed=false;
  private lifetime=new AbortController();
  private openingDevice=false;
  private devicePreviewCache=new Map<string,{panel:DevicePanel;cachedAt:number;hasCachedState:boolean;washerConfig?:WasherConfigReport;at:number}>();
  private washerConfig:WasherConfigReport|undefined;
  private washerLoading=false;
  private washerReadAt:number|undefined;
  private washerView:WasherView='home';
  private washerProgramBack:'home'|'more'='home';
  private washerDraft:WasherDraft|undefined;
  private washerReservationOpen=false;
  private washerSelectedProgram:WasherProgram|undefined;
  private washerDrum:number|undefined;
  private washerRuntimeConfirmation:WasherRuntimeControl|undefined;
  private washerRuntimeExitTimer:ReturnType<typeof setTimeout>|undefined;
  private _washerRuntimeCommands?: WasherRuntimeCommands;
  private get washerRuntimeCommands(): WasherRuntimeCommands {
    return this._washerRuntimeCommands ??= new WasherRuntimeCommands({
      action: (context, siid, aiid, inputs, intent) => this.submitPanelControl(context, () => this.transport.runAction(context, siid, aiid, inputs, intent)),
      write: (context, siid, piid, value) => this.submitPanelControl(context, () => this.transport.setProperty(context, siid, piid, value)),
      read: async (context, expected, intent) => {
        const version = this.propertyOps.version, panel = await this.transport.confirmWasherRuntime(context, expected, intent);
        this.washerReadVersions.set(panel, version); return panel;
      },
    }, () => { if (this.context) this.render(true); }, (context, panel) => {
      if (sameContext(context, this.context)) { this.acceptPanel(panel, this.washerReadVersions.get(panel) ?? this.propertyOps.version, false, Date.now()); this.panelIsCached = false; }
    }, error => this.handleSessionError(error));
  }
  private _washerCommands?: WasherCommands;
  private get washerCommands(): WasherCommands {
    return this._washerCommands ??= new WasherCommands({
      preview: this.transport.washerProgramPreview, start: this.transport.startWasherProgram, confirm: this.transport.confirmWasherProgram,
    }, () => {
      const program = this.washerView === 'program';
      if (this._washerCommands?.result?.status === 'confirmed') {
        this.washerReservationOpen = false;
        const runtime = this.washerDrum === undefined ? this.panel?.washerRuntime : this.panel?.washerDrums?.find(drum => drum.serviceId === this.washerDrum);
        if (program && runtime?.active) { this.washerView = 'home'; this.washerDraft = undefined; this.washerSelectedProgram = undefined; }
      }
      if (this.context && (program || this.washerView === 'runtime')) this.render(true);
    }, panel => {
      if (this.context?.did === panel.did) { this.acceptPanel(panel, this.propertyOps.version, false, Date.now()); this.panelIsCached = false; }
    }, error => this.handleSessionError(error));
  }

  private session: SessionView | undefined;
  private accountProfile:AccountProfile|undefined;
  private profileError=false;
  private starting = true;
  private region = 'cn';
  private loginState: LoginState = 'idle';
  private loginRetryAt = 0;
  private qr: QrView | undefined;
  private loginEpoch = 0;
  private loginTimer: ReturnType<typeof setTimeout> | undefined;
  private homes: Home[] = [];
  private homesLoading = false;
  private homeContentLoading = false;
  private homeError: AppError | undefined;
  private homeRetryAt = 0;
  private retryDirectory = false;
  private homeInventoryRead?: AbortController;
  private selectedHomeId = '';
  private snapshot: HomeSnapshot | undefined;
  private homeEpoch = 0;
  private homeCards:HomeCardReport|undefined;
  private scenesView=new HomeScenesView();
  private scenes:HomeScenesState;
  private _router?: RouterState;
  private get router(): RouterState {
    return this._router ??= new RouterState(this.transport.routerOverview, () => { if (this.context) this.render(true); }, error => this.handleSessionError(error));
  }

  private async loadRouter(device: Device, context: DeviceContext): Promise<void> {
    this.router.bind(context, device.model, JSON.stringify([this.session?.region, this.session?.userId]));
    if (device.online) await this.router.load(context);
  }


  private homeCardsReadVersion=0;
  private homeCardNoticeRevision=0;
  private homeCardsRequest:{homeId:string;generation:number;ids?:Set<string>;promise:Promise<void>}|undefined;
  private homeCardOps=new PropertyOperations((key,value)=>this.homeCardRequest(key,value,false),(key,value)=>this.homeCardRequest(key,value,true),did=>this.homeCardChanged(new Set([did])));
  private homeBusy = false;
  private roomId = '*';
  private overviewEnabled=true;
  private overviewFeatured=new Set<string>();
  private switchHomeLayout(focusDid?:string):void{
    if(this.arrangement||this.drag.active||this.sceneDrag.active)return;
    this.closeWorkspaceMenus();
    this.overviewEnabled=!this.overviewEnabled;
    this.render();
    const home=this.root.querySelector<HTMLElement>('.home-screen');
    const target=focusDid&&home?.querySelector<HTMLElement>(`.device-card[data-device-id="${CSS.escape(focusDid)}"] .device-card-open`);
    if(target){
      target.scrollIntoView({block:'nearest'});
      target.focus({preventScroll:true});
    }else home?.scrollTo(0,0);
  }
  private get usingOverview():boolean{
    return !!(this.overviewEnabled&&this.session?.loggedIn&&this.snapshot&&this.preferences.view&&
      !this.deviceRoomOpen&&!this.homeContentLoading&&!this.preferencesLoading);
  }
  private syncOverview(home:HTMLElement|null,regroup=false):void{
    const view=this.preferences.view,snapshot=this.snapshot;
    if(!home||!this.usingOverview||!view||!snapshot)return;
    const grid=home.querySelector<HTMLElement>('.overview-grid');
    if(regroup&&grid)groupOverviewCards(grid);
    const rooms=this.homeRooms();
    const devices=localDevices(snapshot.devices,snapshot.order,rooms,'*',view,false,this.homeCards?.cards);
    const roomDevices=view.homeHiddenDeviceIds?.length
      ?localDevices(snapshot.devices,snapshot.order,rooms,'*',{...view,homeHiddenDeviceIds:[]},false,this.homeCards?.cards)
      :devices;
    const visible=this.roomId==='*'||this.roomId===sceneTabId?devices:this.filteredDevices();
    updateOverview(home,{room:this.roomId,rooms,devices,roomDevices,visible,scenes:this.scenes.scenes.length,
      state:d=>this.displayedHomeCard(d),status:d=>this.statusIndex.find(this.homeCards?.statuses,d.did)});
  }
  private chooseOverviewCards(devices:Device[]):void{
    if(this.usingOverview)this.overviewFeatured=featuredDevices(devices,d=>this.displayedHomeCard(d));
  }
  private context: DeviceContext | undefined;
  private panel: DevicePanel | undefined;
  private _speaker?: SpeakerState;
  private get speaker(): SpeakerState {
    return this._speaker ??= new SpeakerState({
      read: this.transport.speakerPlayer,
      change: (context, change) => this.submitPanelControl(context, () => this.transport.changeSpeaker(context, change)),
      action: (context, action) => this.submitPanelControl(context, () => this.transport.runAction(context, action.siid, action.aiid, [])),
    }, () => { if (speakerMetadataSupported(this.currentDevice()?.model ?? '')) this.render(true); }, e => this.handleSessionError(e));
  }
  private _bathHeater?: BathHeaterState;
  private get bathHeater(): BathHeaterState {
    return this._bathHeater ??= new BathHeaterState({ read: this.transport.bathHeater, change: this.transport.changeBathHeater }, () => { if (this.currentDevice()?.model === bathHeaterModel) this.render(true); }, e => this.handleSessionError(e));
  }
  private fryerView:FryerView={};
  private _fryer?: FryerState;
  private get fryer(): FryerState {
    if (!this._fryer) {
      this._fryer = new FryerState({ read: this.transport.fryer, change: this.transport.changeFryer }, () => { if (this.currentDevice()?.model === fryerModel && !this.fryerView.picker && !this.fryerView.confirmation) this.render(true); }, e => this.handleSessionError(e));
      this._fryer.setResourcePaused(this.workPaused);
    }
    return this._fryer;
  }
  private _cooking?: ReportOperations<DevicePanel, CookingCommand>;
  private get cooking(): ReportOperations<DevicePanel, CookingCommand> {
    return this._cooking ??= new ReportOperations<DevicePanel, CookingCommand>({
      read: context => this.transport.devicePanel(context),
      send: async (context, _panel, command) => {
        const { action, inputs, prepareMode, expectedMode } = command;
        const result = await this.submitPanelControl(context, async () => {
          if(prepareMode&&expectedMode!==undefined){
            await this.transport.setProperty(context,prepareMode.siid,prepareMode.piid,expectedMode);
          }
          return this.transport.runAction(context, action.siid, action.aiid, inputs, undefined, expectedMode);
        });
        return { report: result.panel, confirmed: result.verified };
      },
      validate: (panel, context) => { if (panel.did !== context.did || panel.model !== this.currentDevice()?.model || !cookingCategory(panel.specType)) throw { kind: 'protocol', message: '' }; },
      accepted: (context, panel) => {
        const category = cookingCategory(panel.specType);
        if (category !== 'induction-cooker' && category !== 'juicer' && sameContext(context, this.context) && this.cookingView && 'mode' in this.cookingView &&
          cookingPanel(panel)?.active && this._cooking?.intents.some(command => command.kind === 'start' || command.kind === 'reserve')) this.cookingView = { task: true };
      },
      key: () => 'cooking',
      project: panel => panel,
      allowed: cookingCommandAllowed,
      verifyRead: panel => cookingPanel(panel)?.phase !== undefined,
      matches: (panel, command) => {
        const phase = cookingPanel(panel)?.phase;
        return command.kind === 'reserve' ? phase === 'scheduled' : command.kind === 'stop' ? phase === 'ready' : command.kind === 'resume' ? phase === 'cooking' : command.kind === 'pause' ? phase === 'paused' :
          phase === 'cooking' || phase === 'warming' || phase === 'scheduled';
      },
      interval: 5000,
    }, () => { if (this.context && !this.cookingEditor.picker && !this.cookingEditor.confirmStop && !this.cookingEditor.reservation && !this.cookingEditor.recipeConfirmation) this.render(true); }, error => this.handleSessionError(error));
  }
  private cookingView:CookingView;
  private cookingEditor:CookingEditor={};
  private kitchenCycleView:KitchenCycleView;
  private kitchenCycleReadAt?:number;
  private _ceilingFan?: CeilingFanState;
  private get ceilingFan(): CeilingFanState {
    return this._ceilingFan ??= new CeilingFanState({ read: this.transport.ceilingFan, change: this.transport.changeCeilingFan }, () => { if (hasDedicatedCeilingFan(this.currentDevice())) this.render(true); }, e => this.handleSessionError(e));
  }
  private curtainMotion=new CurtainMotion();
  private curtainMotions=new Map<string,CurtainMotion>();
  private windowOpenerMotions=new Map<number,CurtainMotion>();
  private _vacuum?: VacuumState;
  private get vacuum(): VacuumState {
    return this._vacuum ??= new VacuumState({ read: this.transport.vacuum, readMap: this.transport.vacuumMap, change: this.transport.changeVacuum }, () => { if (this.currentDevice()?.model === vacuumModel) this.render(true); }, e => this.handleSessionError(e));
  }
  private _specVacuum?: SpecVacuumState;
  private get specVacuum(): SpecVacuumState {
    return this._specVacuum ??= new SpecVacuumState({
      read: this.transport.readProperties, readMap: this.transport.vacuumMap,
      send: (context, change) => this.submitPanelControl(context, () => 'setting' in change
        ? this.transport.setProperty(context, change.siid, change.piid, change.value)
        : this.transport.runAction(context, change.action.siid, change.action.aiid, [])),
    }, () => { if (vacuumPageEligible(this.currentDevice(), this.panel)) this.render(true); }, e => this.handleSessionError(e));
  }
  private _doorbell?: DoorbellState;
  private get doorbell(): DoorbellState {
    return this._doorbell ??= new DoorbellState(this.transport.doorbellCloud, () => { if (isCloudDoorbell(this.currentDevice()?.model ?? '')) this.render(true); }, e => this.handleSessionError(e), this.transport.cameraCareThumbnail);
  }
  private doorbellPlayer?:DoorbellPlayer;
  private uiResources: DeviceUiResources | undefined;
  private uiResourcesRequest: { epoch: number; promise: Promise<void> } | undefined;
  private uiResourcesRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  private uiResourcesRefreshAttempts = 0;
  private uiResourcesError: string | undefined;
  private panelLoading = false;
  private deviceDataPresented = false;
  private panelError: AppError | undefined;
  private detailViewsFailed = false;
  private airerView:AirerView={page:'home'};
  private dispenserView:DispenserView={page:'home'};
  private dispenserReminderView:ReminderView={page:'settings'};
  private _dispenserReminders?: DispenserReminders;
  private get dispenserReminders(): DispenserReminders {
    return this._dispenserReminders ??= new DispenserReminders({ read: this.transport.dispenserReminders, save: this.transport.changeDispenserReminder }, () => { if (this.currentDevice()?.model === dispenserModel) this.render(true); }, error => this.handleSessionError(error));
  }
  private _dispenserSelfCheck?: DispenserSelfCheck;
  private get dispenserSelfCheck(): DispenserSelfCheck {
    return this._dispenserSelfCheck ??= new DispenserSelfCheck({ run: this.transport.dispenserSelfCheck, confirm: this.transport.confirmDispenserSelfCheck, history: this.transport.dispenserSelfCheckRecords }, () => { if (this.dispenserView.page === 'selfcheck' && this._dispenserSelfCheck?.selected?.time === 0) this.dispenserView = { page: 'selfcheck-report' }; this.render(true); }, (context, panel) => { if (sameContext(context, this.context)) { this.acceptPanel(panel, this.propertyOps.version); this.panelIsCached = false; this.panelHasCachedState = false; } }, error => this.handleSessionError(error));
  }
  private _dispenserSterilization?: DispenserSterilization;
  private get dispenserSterilization(): DispenserSterilization {
    return this._dispenserSterilization ??= new DispenserSterilization({ run: this.transport.dispenserSterilization, read: this.transport.readProperties }, () => this.render(true), (context, panel) => { if (sameContext(context, this.context)) { this.acceptPanel(panel, this.propertyOps.version); this.panelIsCached = false; this.panelHasCachedState = false; } }, error => this.handleSessionError(error));
  }
  private _dispenserCommands?: DispenserCommands;
  private get dispenserCommands(): DispenserCommands {
    return this._dispenserCommands ??= new DispenserCommands({ change: this.transport.changeDispenser, read: this.transport.readProperties }, () => this.render(true), (context, panel) => { if (sameContext(context, this.context)) { this.acceptPanel(panel, this.propertyOps.version); this.panelIsCached = false; this.panelHasCachedState = false; } }, error => this.handleSessionError(error));
  }
  private _fridgeCommands?: FridgeCommands;
  private get fridgeCommands(): FridgeCommands {
    return this._fridgeCommands ??= new FridgeCommands({ change: this.transport.changeFridge, read: this.transport.readProperties }, () => this.render(true), (context, panel) => { if (sameContext(context, this.context)) { this.acceptPanel(panel, this.propertyOps.version); this.panelIsCached = false; this.panelHasCachedState = false; } }, error => { this.handleSessionError(error); });
  }
  private _airerCommands?: AirerCommands;
  private get airerCommands(): AirerCommands {
    return this._airerCommands ??= new AirerCommands({ lift: this.transport.airerLift, night: this.transport.saveAirerNight, read: this.transport.readProperties }, () => this.render(true), (context, panel) => { if (sameContext(context, this.context)) { this.acceptPanel(panel, this.propertyOps.version); this.panelIsCached = false; this.panelHasCachedState = false; } }, error => { this.handleSessionError(error); });
  }
  private _specAirerCommands?: SpecAirerCommands;
  private get specAirerCommands(): SpecAirerCommands {
    return this._specAirerCommands ??= new SpecAirerCommands({
      read: async context => {
        const version = this.propertyOps.version, panel = await this.transport.readProperties(context); this.airerReadVersions.set(panel, version); return panel;
      },
      write: (context, change) => this.submitPanelControl(context, () => this.transport.setProperty(context, change.siid, change.piid, change.value)),
    }, () => { if (airerPageEligible(this.currentDevice(), this.panel)) this.render(true); }, (context, panel) => {
      if (sameContext(context, this.context)) { this.acceptPanel(panel, this.airerReadVersions.get(panel) ?? this.propertyOps.version, false, Date.now()); this.panelIsCached = false; }
    }, error => this.handleSessionError(error));
  }
  private sensorHistory: SensorHistory | undefined;
  private historyLoading = false;
  private historyError: AppError | undefined;
  private historyReadAt = 0;
  private renderedHistoryKey = '';
  private scaleReportReturn?: {scrollTop:number;focusKey?:string};
  private energyData:EnergyReport|undefined;
  private energyLoading=false;
  private energyError:AppError|undefined;
  private energyEpoch=0;
  private energyReadAt=0;
  private renderedContext: DeviceContext | undefined;
  private renderedComponentScope?:string;
  private renderedHomeId='';
  private panelNotice: Notice | undefined;
  private panelEpoch = 0;
  private presentationRoute=new DevicePresentationRoute();
  private cameraPlayer?:CameraPlayer;
  private mediaPageLoad?:{kind:'camera'|'doorbell';epoch:number;failed:boolean};
  private async prepareCameraDetail(device:Device,context:DeviceContext,current:()=>boolean):Promise<void>{
    if(!this.cameraPlayer){
      const {CameraPlayer}=await import('./camera-page');
      if(!current())return;
      this.cameraPlayer=new CameraPlayer(()=>{
        if(isCloudDoorbell(this.currentDevice()?.model??'')&&this.doorbell.view==='live'){
          this.cameraPlayer?.dispose();this.doorbell.view='events';this.render(true);
        }else this.closePanel();
      },this.transport);
    }
    if(current())await this.cameraPlayer.prepareDetail(context,device);
  }
  private loadMediaDrawer(kind:'camera'|'doorbell',device:Device):HTMLElement{
    const epoch=this.panelEpoch;
    let load=this.mediaPageLoad;
    const start=()=>{
      const pending={kind,epoch,failed:false};this.mediaPageLoad=pending;
      const current=()=>!this.disposed&&this.panelEpoch===epoch&&this.mediaPageLoad===pending;
      void (kind==='camera'?this.prepareCameraDetail(device,{...this.context!},current):import('./doorbell-player').then(({DoorbellPlayer})=>{
        if(current())this.doorbellPlayer=new DoorbellPlayer(()=>{this.doorbell.view='events';this.render(true);}, this.transport);
      })).then(()=>{if(current()){this.mediaPageLoad=undefined;this.render(true);}},()=>{if(current()){pending.failed=true;this.render(true);}});
      return pending;
    };
    if(load?.kind!==kind||load.epoch!==epoch)load=start();
    const stage=element('div','device-stage'),page=element('section','device-page device-page-loading');
    page.append(button('返回','button',()=>this.closePanel()),element('h2','',device.name),
      load.failed?button('重新加载','button',()=>{start();this.render(true);}):loading('正在加载视频…'));
    stage.append(page);return stage;
  }
  private controlBusy = false;
  private panelIsCached=false;
  private panelCachedAt:number|null=null;
  private panelHasCachedState=false;
  private readonly lightTabs = new Map<number,LightColorTab>();
  private operationNoticeRevision=0;
  private propertyOps=new PropertyOperations((key,value)=>this.propertyRequest(key,value,false),(key,value)=>this.propertyRequest(key,value,true),key=>this.propertyOperationChanged(key));
  private confirmedPanels=new Map<string,DevicePanel>();
  private confirmedPanelVersions=new Map<string,number>();
  private homeCardsPropertyReadVersion=0;
  private propertyContexts=new Map<string,{context:DeviceContext;homeEpoch:number;homePower?:boolean;homeCamera?:boolean;homeCurtain?:boolean;windowOpener?:boolean;playbackEpoch?:number}>();
  private deviceSends=new Map<string,Promise<void>>();

  private logoutBusy = false;
  private homeRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  private panelRefreshTimer: ReturnType<typeof setTimeout> | undefined;
  private bedMotion?: import('./bed').BedPositionWatch;
  private panelDrafts = new Map<string, string>();
  private linkedPanels = new Map<string, DevicePanel>();
  private linkedErrors = new Map<string, string>();
  private accountOpen = false;
  private accountMenuOpen = false;
  private feedback?:ReturnType<typeof import('./ui/device-feedback').openDeviceFeedback>;
  private feedbackGuide?:FeedbackGuideController;
  private updateResultCleared=false;
  private application=new ApplicationSettingsController(()=>this.applicationChanged(),()=>{void this.showFeedback();});
  private async showFeedback():Promise<void>{
    const id=this.selectedHomeId,generation=this.snapshot?.generation,epoch=this.loginEpoch;
    const {openDeviceFeedback}=await import('./ui/device-feedback');
    if(!this.settingsOpen||this.disposed||this.feedback||this.loginEpoch!==epoch||this.selectedHomeId!==id||this.snapshot?.generation!==generation)return;
    this.feedback=openDeviceFeedback(this.currentHome(),this.snapshot,
      ()=>this.settingsOpen&&!this.disposed&&this.loginEpoch===epoch&&this.selectedHomeId===id&&this.snapshot?.generation===generation,
      ()=>{this.feedback=undefined;});
    this.feedbackGuide?.complete(false);
  }
  private feedbackGuideContext():GuideContext{
    const common={
      version:this.application.data?.update.currentVersion,
      login:this.session?.loggedIn===true?this.loginEpoch:undefined,
      updateCleared:this.updateResultCleared,
      foreground:!this.backgroundPaused()&&document.hasFocus(),
    };
    if(this.disposed||this.starting||this.logoutBusy||this.startupMonitorTicket!==null||
      this.monitorRunning||this.monitorWall?.active||this.detachedMonitorBusy||this.detachedMonitor||
      this.cameraGallery||this.context||this.pluginDeviceId||this.widgetOpening||this.openingDevice||
      this.accountOpen||this.deviceRoomOpen||this.deviceMenu||this.homeMenuOpen||hasOpenDropdown()||
      this.arrangement||this.drag.tracking||this.sceneDrag.tracking||this.scenePicker?.open||
      this.feedback||this.root.querySelector('.room-tabs[data-tab-gesture]')||
      document.querySelector('[aria-modal="true"],dialog[open]')){
      return {...common,screen:'busy'};
    }
    if(this.settingsOpen){
      const category=this.settingsView.category;
      return {...common,screen:category==='about'?'about':category==='application'?'settings':'busy'};
    }
    if(this.homesLoading||this.homeContentLoading||this.homeBusy||this.controlBusy||
      document.activeElement?.matches('input,textarea,select,[contenteditable="true"]')){
      return {...common,screen:'busy'};
    }
    return {...common,screen:this.accountMenuOpen?'accountMenu':'home'};
  }
  private settingsRefreshPending=false;
  private startupMonitorTicket?:string|null;
  private startupRetry?:ReturnType<typeof setTimeout>;
  private inBackground=false;
  private settingsOpen = false;
  private settingsView=createSettingsViewState();
  private renderingSettings?:Promise<void>;
  private failedSettingsView?:typeof this.settingsView;
  private readonly plugins=new PluginsController(()=>this.pluginStateChanged());
  private readonly pluginRooms=new Map<string,string>();
  private readonly peripheralOrders=new Map<string,string[]>();
  private deviceRoomOpen=false;
  private readonly roomTabOrder=new RoomTabOrder();
  private pendingRoomTabRender?:HTMLElement;
  private pluginDeviceId?:string;
  private monitorSettingsReturn?:typeof this.settingsView;
  private monitorRunning=false;private monitorAllActive=false;private monitorStartEpoch=0;
  private monitorHome?:{id:string|null;catalog:MonitorCatalog};
  private monitorHomeSwitching=false;
  private detachedMonitor:string|null=null;
  private detachedMonitorRequest=0;
  private detachedMonitorBusy=false;
  private monitorOrdering=new MonitorOrdering(()=>this.monitorCatalogChanged(),update=>this.adoptMonitorOrder(update));
  private monitorCatalog=new MonitorCatalogController(()=>this.monitorCatalogChanged(),undefined,view=>this.monitorOrdering.reconcile(view));
  private monitorSettingsReorder?:MonitorReorder;
  private monitorExitLatch=false;
  private monitorMinimized=false;
  private monitorWall?:MonitorWall;
  private monitorModule?:typeof import('./ui/monitor-wall');
  private preferencesLoading = false;
  private preferencesError: AppError | undefined;
  private preferences = new PreferenceOperations(change => {
    const snapshot = this.snapshot;
    if (!snapshot) return Promise.reject({kind:'staleContext',message:'家庭已切换。'});
    return this.transport.changeHomePreferences(snapshot.homeId, snapshot.generation, change);
  }, change => this.preferenceChanged(change));
  private homeScrollTop = 0;
  private navigationKey='';
  private popupKey='';
  private motionFromInteraction=false;
  private homeCardBindings=new WeakMap<HTMLElement,string>();
  private roomsScrollLeft = 0;
  private deviceMenu: { did: string; x: number; y: number;kind?:'scene'|'home-monitor'|'room'|'peripheral'; large?:boolean } | undefined;
  private scenePicker:HTMLDialogElement|undefined;
  private deferredRender = false;
  private arrangement: CardArrangement | undefined;
  private cardPress = new CardPress();
  private drag = new DeviceDrag({
    begin:(id,pointerDrag)=>this.beginArrangement(id,undefined,pointerDrag),
    preview:ids=>{if(this.arrangement)this.arrangement.order=ids;},
    ended:()=>this.finishCardDrag(),arranging:()=>!!this.arrangement,
    order:grid=>this.arrangement?.order??this.gridCardIds(grid),
  });
  private sceneDrag=new DeviceDrag({begin:id=>this.beginSceneArrangement(id),preview:ids=>{if(this.arrangement)this.arrangement.sceneOrder=ids;},ended:()=>this.finishCardDrag(),arranging:()=>!!this.arrangement},{grid:'.scene-shortcuts',card:'.scene-task',id:'sceneId'});
  private finishCardDrag():void{
    if(this.drag.active||this.sceneDrag.active)return;
    if(this.arrangement&&this.deferArrangeShortcuts)this.updateArrangementChrome();
    if(!this.deferredRender)return;
    if(this.arrangement)this.homeCardChanged();else this.render();
  }
  private homeMenuOpen = false;
  private uiNotice: Notice | undefined;
  // Model/category routing and visual implementation are separate. These local
  // adapters preserve previously compared device layouts; the schema compiler
  // supplies generic pages and labels for existing standard controls.
  private readonly deviceVisualAdapters: Partial<Record<PanelLayout, (device: Device) => HTMLElement>> = {
    switch: device => this.renderSwitchPage(device),
    light: device => this.renderLightPage(device, false),
    'light-group': device => this.renderLightPage(device, true),
    fan: device => this.renderFanPage(device),
    'fan-p69': device => this.renderFanPage(device),
    'fan-standard': device => this.renderFanPage(device),
    'air-conditioner': device => this.renderAirConditionerPage(device),
    'air-purifier': device => detailViews().sharedDeviceViews.renderAirPurifierPage.call(this.presenterHost(),device),
    outlet: device => this.renderOutletPage(device),
  };

  async start(startupMonitorTicket:Promise<string|null>=Promise.resolve(null)): Promise<void> {
    this.render();
    if(isTauri()&&getCurrentWebviewWindow().label==='main'){
      this.feedbackGuide=new FeedbackGuideController({
        root:this.root,context:()=>this.feedbackGuideContext(),
        closeAccountMenu:()=>{
          if(this.accountMenuOpen){this.accountMenuOpen=false;if(!this.disposed)this.render();}
        },
        read:api.feedbackGuideStatus,write:api.completeFeedbackGuide,
      });
      for(const event of ['focus','blur','resize'])window.addEventListener(event,()=>this.feedbackGuide?.refresh(),{signal:this.lifetime.signal});
      for(const event of ['pointerup','pointercancel','focusout','keyup'])document.addEventListener(event,()=>this.feedbackGuide?.refresh(),{signal:this.lifetime.signal});
    }
    // Start the two independent local reads while native event listeners bind.
    const sessionRead=this.transport.session().then(session=>({session}),error=>({error}));
    const applicationRead=isTauri()?this.application.load():undefined;
    if(isTauri())void this.plugins.loadInstalled();
    window.addEventListener('pagehide',()=>{
      this.disposed=true;this.feedbackGuide?.dispose();this.feedback?.close();this.plugins.setView();this.application.dispose();this.disposeCardPresentations();this.lifetime.abort();++this.loginEpoch;++this.homeEpoch;
      this.cancelHomeInventoryRead();
      for(const timer of [this.loginTimer,this.homeRefreshTimer,this.panelRefreshTimer,this.stateTimer,this.idleHeartbeat,this.uiResourcesRefreshTimer])clearTimeout(timer);
      this.monitorWall?.close();this.clearPanel();this.resetLocalView();this.devicePreviewCache.clear();disposeHistoryCharts();
    },{once:true});
    if(isTauri()){
      const registered=await Promise.allSettled([
        listen<{fullscreen:boolean;visible:boolean;minimized:boolean}>('desktop-native-state',event=>{adoptFullscreen(event.payload.fullscreen);window.dispatchEvent(new CustomEvent('desktop-window-state',{detail:{minimized:event.payload.minimized||!event.payload.visible}}));}),
        listen<string>('desktop-action',event=>{void this.desktopAction(event.payload);}),
        listen('desktop-widgets-changed',()=>{void this.refreshWidgetSupport();}),
        listen<WidgetView>('desktop-widget-state',event=>this.acceptWidget(event.payload)),
        listen<{homeId:string;did:string;fullscreen?:boolean;pluginId?:string|null}>('desktop-widget-open',event=>{void this.openDesktopWidget(event.payload.homeId,event.payload.did,event.payload.fullscreen,event.payload.pluginId??undefined);}),
        listen<CardControlResult>('home-card-presentation',event=>this.acceptCardPresentationResult(event.payload)),
        listen<import('./types').SwitchGroupResult>('switch-group-result',event=>this.acceptSwitchGroupResult(event.payload)),
        listen<UiSubmission>('ui-control-submitted',event=>this.acceptUiSubmission(event.payload)),
        listen<UiReadbackFailure>('ui-control-readback-failed',event=>this.acceptUiReadbackFailure(event.payload)),
        listen<{homeId:string;did:string;intent:HomeCardIntent;revision:number;origin?:string}>('desktop-card-intent',event=>{const v=event.payload;if(v.homeId===this.snapshot?.homeId&&this.widgetRevisions.accept(v.homeId,v.did,v.revision)){this.acceptForeignCardIntent(v.did,v.intent,v.origin);this.widgetIntents.set(v.did,v.intent);this.homeCardChanged();}}),
        listen<{homeId:string;did:string;revision:number;result:import('./types').HomeCardResult|null}>('desktop-card-result',event=>{const v=event.payload;if(v.homeId===this.snapshot?.homeId&&this.widgetRevisions.accept(v.homeId,v.did,v.revision)){this.widgetIntents.delete(v.did);this.acceptDesktopCard(v.did,v.result?.card,v.result?.status);this.homeCardChanged();}}),
        listen('application-settings-changed',()=>{void this.application.load();}),
        listen('desktop-session-expired',()=>{void this.verifySessionExpiry();}),
        listen('desktop-monitor-window-changed',()=>{void this.refreshDetachedMonitor();}),
        listen<MonitorOrderUpdate>('desktop-monitor-order-changed',({payload})=>this.monitorOrdering.receive(payload)),
        listenResourceState('main',state=>this.acceptResourceState(state)),
        listen<import('./application-settings').AppUpdateStatus>('desktop-update-state',event=>{this.application.acceptUpdate(event.payload,this.settingsOpen);}),
      ]);
      const cleanup=()=>{for(const result of registered)if(result.status==='fulfilled')result.value();};
      if(this.disposed){cleanup();return;}
      this.lifetime.signal.addEventListener('abort',cleanup,{once:true});
      void this.refreshWidgetSupport();
      void invoke<ResourceState>('desktop_resource_snapshot').then(state=>this.acceptResourceState(state)).catch(()=>{});
      void this.refreshDetachedMonitor();
      void showAppUpdateResult().then(()=>{
        this.updateResultCleared=true;
        this.feedbackGuide?.refresh();
      });
    }
    document.addEventListener('click',event=>{if(this.startupMonitorTicket&&this.session?.loggedIn&&(event.target as Element)?.closest('.home-topbar,.room-tabs,.settings-page,.device-card,.home-monitor-card'))this.cancelStartupMonitor();},{capture:true,signal:this.lifetime.signal});
    document.addEventListener('click',()=>{this.motionFromInteraction=true;queueMicrotask(()=>{this.motionFromInteraction=false;});},{capture:true,signal:this.lifetime.signal});
    window.addEventListener('monitor-exit',()=>{if(this.monitorWall?.active)this.exitMonitor();},{signal:this.lifetime.signal});
    window.addEventListener('desktop-window-state',event=>{this.monitorMinimized=!!(event as CustomEvent<{minimized:boolean}>).detail?.minimized;this.syncWindowPolling();},{signal:this.lifetime.signal});
    document.addEventListener('visibilitychange',()=>this.syncWindowPolling(),{signal:this.lifetime.signal});
    const applyDeferredUpdates=()=>{if(this.resourceInventoryPending||this.settingsRefreshPending||this.resourceRenderPending||this.peripheralChangesPending)queueMicrotask(()=>this.applyDeferredUpdates());};
    for(const event of ['focusout','pointerup','pointercancel','click','keyup'])
      this.root.addEventListener(event,applyDeferredUpdates,{signal:this.lifetime.signal});
    document.addEventListener('keydown',event=>{if(event.key!=='Escape')return;if(this.monitorSettingsReorder?.cancel()){event.preventDefault();event.stopImmediatePropagation();return;}if(this.monitorWall?.active){event.preventDefault();event.stopImmediatePropagation();if(this.monitorWall.cancelOrderGesture()||this.monitorWall.dismissPopup()||this.monitorWall.leaveTileFullscreen())return;if(!document.fullscreenElement&&nativeFullscreen())void setNativeFullscreen(false);else this.monitorWall.handleEscape();}else if(this.cameraPlayer?.stage.isConnected&&this.cameraPlayer.dismissPopup()){event.preventDefault();event.stopImmediatePropagation();}else if(this.widgetCameraFullscreen){event.preventDefault();event.stopImmediatePropagation();this.exitWidgetCameraFullscreen();}},{capture:true,signal:this.lifetime.signal});
    window.addEventListener('resize',()=>{this.closeDeviceMenu();this.cardPress.clear();this.drag.cancel();this.sceneDrag.cancel();for(const grid of this.root.querySelectorAll<HTMLElement>('.device-grid'))sizeDeviceGrid(grid);for(const host of this.root.querySelectorAll<HTMLElement>('.home-screen .scene-shortcuts'))sizeSceneShortcuts(host);},{signal:this.lifetime.signal});
    document.addEventListener('click',event=>{
      const target=event.target;if(!(target instanceof Element))return;
      if(this.feedbackGuide?.contains(target))return;
      if(this.deviceMenu&&!target.closest('.device-context-menu')){this.closeDeviceMenu();return;}
      if(this.accountMenuOpen&&!target.closest('.account-menu,.home-account')){this.accountMenuOpen=false;this.render();return;}
      if(this.homeMenuOpen&&!target.closest('.home-menu,.home-title')){this.homeMenuOpen=false;this.render();return;}
    },{signal:this.lifetime.signal});
    document.addEventListener('keydown', event => {
      if(this.scenePicker?.open)return;
      if(event.key==='Tab'&&(this.fryerView.picker||this.fryerView.confirmation))return;
      if(event.key==='Tab'&&(this.dispenserView.picker||this.dispenserView.discard||this._dispenserSterilization?.confirming||this._dispenserSelfCheck?.confirming||this.dispenserReminderView.picker||this.dispenserReminderView.confirmation))return;
      if(event.key==='Tab'&&(this.washerReservationOpen||this.washerRuntimeConfirmation||this.airerView.picker))return;
      if(event.key==='Tab'&&(this.context||this.pluginDeviceId)&&!this.accountOpen&&!this.settingsOpen){
        const page=this.root.querySelector('.device-page'),scope=page?.classList.contains('page-washer')?(page.querySelector('.washer-choice-dialog,.washer-order-dialog')??page):page,items=scope?[...scope.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(node=>node.getClientRects().length):[];
        if(items.length&&(!items.includes(document.activeElement as HTMLElement)||(event.shiftKey?document.activeElement===items[0]:document.activeElement===items.at(-1)))){event.preventDefault();(event.shiftKey?items.at(-1)!:items[0]).focus();}
      }
      if (event.key === 'Escape') {
        if(this.feedback)return;
        if(this.currentDevice()?.model===dispenserModel){
          if(this.dispenserReminderView.picker||this.dispenserReminderView.confirmation){this.dispenserReminderView.picker=undefined;this.dispenserReminderView.confirmation=undefined;this.render(true);return;}if(this._dispenserSelfCheck?.confirming){this._dispenserSelfCheck.confirming=false;this.render(true);return;}if(this._dispenserSterilization?.confirming){this._dispenserSterilization.confirming=false;this.render(true);return;}
          if(this.dispenserView.picker||this.dispenserView.discard){this.dispenserView.picker=undefined;this.dispenserView.discard=false;this.render(true);return;}
          if(this.dispenserView.page!=='home'){this.root.querySelector<HTMLButtonElement>('.device-page .device-page-header button')?.click();return;}
        }
        if(this.arrangement){this.finishArrangement(false);}
        else if(this.drag.active||this.sceneDrag.active){this.drag.cancel();this.sceneDrag.cancel();this.render();}
        else if(this.deviceMenu){this.closeDeviceMenu();}
        else if(this.accountMenuOpen){this.accountMenuOpen=false;this.render();this.root.querySelector<HTMLButtonElement>('.home-account')?.focus();}
        else if(this.homeMenuOpen){this.homeMenuOpen=false;this.render();}
        else if(this.accountOpen&&!this.logoutBusy){this.accountOpen=false;this.render();}
        else if(this.settingsOpen){this.settingsOpen=false;this.render();}
        else if(this.pluginDeviceId)this.closePeripheral();
        else if(this.fryerView.picker){this.fryerView.picker=undefined;this.render(true);}
        else if(this.fryerView.confirmation){this.fryerView.confirmation=undefined;this.render(true);}
        else if(this.fryerView.draft){this.fryerView.draft=undefined;this.render(true);}
        else if(this.cookingEditor.recipeConfirmation){this.cookingEditor.recipeConfirmation=undefined;this.render(true);}
        else if(this.cookingEditor.picker||this.cookingEditor.confirmStop||this.cookingEditor.reservation){this.cookingEditor={};this.render(true);}
        else if(this.cookingView){this.cookingView=undefined;this.render();}
        else if(this.kitchenCycleView)this.root.querySelector<HTMLButtonElement>('.device-page-header .page-icon-button')?.click();
        else if(this.airerView.picker){this.airerView.picker=undefined;this.render(true);}
        else if(this.airerView.page!=='home'){this.airerView={page:'home'};this.render(true);}
        else if(this.washerRuntimeConfirmation){this.washerRuntimeConfirmation=undefined;this.render(true);}
        else if(this.washerReservationOpen)this.closeWasherOrder();
        else if(this.washerDraft?.selector){this.washerDraft={...this.washerDraft,selector:undefined};this.render(true);}
        else if(this.washerView==='runtime')this.backFromWasherRuntime();
        else if(this.washerView!=='home')this.backFromWasherFunctions();
        else if (this.context&&!this._scaleHistory?.back()) this.closePanel();
      }
    },{signal:this.lifetime.signal});
    document.addEventListener('scroll',()=>this.closeDeviceMenu(),{capture:true,signal:this.lifetime.signal});
    const [sessionResult,ticket]=await Promise.all([sessionRead,startupMonitorTicket]);
    if(this.disposed)return;
    try {
      if('error' in sessionResult)throw sessionResult.error;
      this.session = sessionResult.session;
      this.region = this.session.region;
    } catch (error) { showToast(document.body,normalizeError(error).message,false); }
    if(this.startupMonitorTicket===undefined)this.startupMonitorTicket=this.session?.loggedIn?ticket:null;
    this.starting = false;
    this.render();
    if (this.session?.loggedIn) {
      void this.loadAccountProfile();
      if(this.startupMonitorTicket)await applicationRead;
      if(this.disposed||!this.session?.loggedIn)return;
      const ticket=this.startupMonitorTicket,data=this.application.data;
      if(ticket&&data?.settings.startupMonitor&&data.scope&&data.settings.startupHome?.scope===data.scope){
        if(data.desktopOptions.monitorSeparateWindow){
          void this.openConfiguredMonitor(ticket).finally(()=>this.finishStartupMonitor(ticket));
          await this.loadHomes();
        }else await this.loadStartupHomes(ticket,data.settings.startupHome);
      }else{
        this.cancelStartupMonitor();
        await this.loadHomes();
      }
    }
  }

  private async loadAccountProfile():Promise<void>{
    const session=this.session;if(!session?.loggedIn)return;
    try{const profile=await this.transport.accountProfile();if(this.session!==session)return;this.accountProfile=profile;this.profileError=false;this.updateAccountProfile();}
    catch(error){if(this.session!==session)return;this.handleSessionError(normalizeError(error));if(this.session===session){this.profileError=true;this.updateAccountProfile();}}
  }

  private profileRefreshPending=false;
  private readonly avatarProfiles=new WeakMap<HTMLElement,AccountProfile|undefined>();
  private updateAccountProfile():void{
    if(this.workPaused){this.profileRefreshPending=true;return;}
    this.profileRefreshPending=false;
    const button=this.root.querySelector('.home-screen .home-account');
    const avatar=button?.querySelector<HTMLElement>('.home-account-avatar');
    if(avatar&&this.avatarProfiles.get(avatar)!==this.accountProfile)avatar.replaceWith(this.accountAvatar('home-account-avatar'));
    if(this.profileError)button?.setAttribute('aria-description','账号资料暂时不可用');
    else button?.removeAttribute('aria-description');
    const profile=this.root.querySelector('.account-dialog');
    const accountAvatar=profile?.querySelector<HTMLElement>('.account-avatar');
    if(accountAvatar&&this.avatarProfiles.get(accountAvatar)!==this.accountProfile)accountAvatar.replaceWith(this.accountAvatar('account-avatar'));
    const name=profile?.querySelector('.account-display-name');
    const text=this.accountProfile?.displayName??'小米用户';
    if(name&&name.textContent!==text)name.textContent=text;
  }

  private accountAvatar(className:string):HTMLElement{
    const avatar=element('span',className,this.accountProfile?.displayName?.slice(0,1)||'Mi');
    this.avatarProfiles.set(avatar,this.accountProfile);
    if(this.accountProfile?.avatarUrl){
      const image=element('img');image.src=this.accountProfile.avatarUrl;image.alt='';image.referrerPolicy='no-referrer';
      image.addEventListener('load',()=>{avatar.dataset.avatarLoaded='true';});
      image.addEventListener('error',()=>{image.remove();avatar.textContent=this.accountProfile?.displayName?.slice(0,1)||'Mi';avatar.dataset.avatarLoaded='false';});
      avatar.replaceChildren(image);
    }
    return avatar;
  }

  private currentHome(): Home | undefined { return this.homes.find(home => home.id === this.selectedHomeId); }
  private readonly deviceIndex=new IdentityIndex<Device>();
  private readonly cardIndex=new IdentityIndex<HomeCardEntry>();
  private readonly statusIndex=new IdentityIndex<HomeCardStatus>();
  private currentDevice(): Device | undefined { return this.deviceIndex.find(this.snapshot?.devices,this.context?.did); }

  private sessionCheck?:SessionView;
  private async verifySessionExpiry():Promise<void>{
    const session=this.session;
    if(!session?.loggedIn||this.disposed||this.sessionCheck===session)return;
    this.sessionCheck=session;
    try{
      const current=await this.transport.session();
      if(!this.disposed&&this.session===session&&!current.loggedIn)
        this.handleSessionError({kind:'authExpired',message:'登录已失效，请重新扫码登录。',retryable:false});
    }catch{/* The local session check is retried on the next foreground or expiry event. */}
    finally{if(this.sessionCheck===session)this.sessionCheck=undefined;}
  }

  private handleSessionError(error: AppError): void {
    if (!this.session?.loggedIn || !isSessionError(error)) return;
    this.feedbackGuide?.interrupt();
    this.cancelStartupMonitor();
    const wasMonitoring=this.monitorRunning||this.monitorWall?.active;
    this.region = this.session?.region ?? this.region;
    ++this.loginEpoch; ++this.homeEpoch;
    this.cancelHomeInventoryRead();
    if (this.loginTimer) clearTimeout(this.loginTimer);
    if (this.homeRefreshTimer) clearTimeout(this.homeRefreshTimer);
    this.loginTimer = undefined; this.homeRefreshTimer = undefined;
    this.clearPanel(); this.panelRefreshTimer = undefined;
    void this.application.load();this.session = undefined; this.accountProfile=undefined;this.profileError=false;this.homes = []; this.feedback?.close();clearFeedbackCamera();this.snapshot = undefined; this.selectedHomeId = '';
    this.homesLoading = false; this.homeBusy = false; this.homeError = undefined;
    this.roomId = '*'; this.homeMenuOpen = false; this.resetLocalView();
    this.accountOpen = false; this.logoutBusy = false; this.uiNotice = undefined;
    this.qr = undefined; this.loginState = 'error'; this.starting = false;
    this.homeRetryAt = this.loginRetryAt = 0;
    // The backend has already invalidated this session. Rendering immediately
    // is necessary because old async operations must now fail their epoch
    // guards and therefore cannot be relied on to render from their finally.
    // Do not call logout here: an obsolete failure must not delete a new login.
    if(wasMonitoring){
      void setNativeFullscreen(false);
      if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
    }
    this.render();
    showToast(document.body,error.message,false);
  }

  private syncPluginView(){
    const enabled=this.plugins.enabledPlugins.filter(plugin=>plugin.manifest.devices.length);
    if(this.deviceRoomOpen&&!this.peripheralPluginsInRoom(deviceTabId).size){this.deviceRoomOpen=false;this.pluginDeviceId=undefined;}
    const inRoom=this.peripheralPluginsInRoom();
    if(this.settingsOpen&&this.settingsView.category==='plugins')this.plugins.setView('settings');
    else if(!this.starting&&!this.settingsOpen&&!this.accountOpen&&!this.monitorRunning&&!this.cameraGallery&&inRoom.size)
      this.plugins.setView('room');
    else if(!this.starting&&enabled.length)this.plugins.setView('workspace');
    else this.plugins.setView();
    if(this.pluginDeviceId&&this.plugins.scanned&&!this.plugins.endpoints.some(endpoint=>endpoint.id===this.pluginDeviceId&&inRoom.has(endpoint.pluginId))){
      this.pluginDeviceId=undefined;
      queueMicrotask(()=>this.root.querySelector<HTMLElement>('.room-tab.active')?.focus({preventScroll:true}));
    }
    this.plugins.setDetail(this.settingsOpen||this.accountOpen?undefined:this.pluginDeviceId);
  }

  private peripheralRoomFor(id:string):string{
    const scope=roomTabOrderKey(this.session,this.selectedHomeId);
    if(!scope)return deviceTabId;
    const key=scope+':plugin-room:'+id;
    let room=this.pluginRooms.get(key);
    if(room===undefined){
      try{room=localStorage.getItem(key)??deviceTabId;}catch{room=deviceTabId;}
      this.pluginRooms.set(key,room);
    }
    return this.currentHome()?.rooms.some(item=>item.id===room)?room:deviceTabId;
  }

  private peripheralPluginsInRoom(roomId=this.deviceRoomOpen?deviceTabId:this.roomId):Set<string>{
    return new Set(this.plugins.enabledPlugins.filter(plugin=>plugin.manifest.devices.length).map(plugin=>plugin.manifest.id).filter(id=>this.peripheralRoomFor(id)===roomId));
  }

  private pluginDeviceRoomSettings(){
    const scope=roomTabOrderKey(this.session,this.selectedHomeId);
    const home=scope?this.currentHome():undefined;
    const choices=[{id:deviceTabId,name:deviceTabName},...orderedRooms(home?.rooms??[],this.snapshot?.order)];
    return {
      choices,
      homeName:home?.name,
      selected:(id:string)=>this.peripheralRoomFor(id),
      move:(id:string,room:string)=>{
        if(!scope||scope!==roomTabOrderKey(this.session,this.selectedHomeId)||
          (room!==deviceTabId&&!this.currentHome()?.rooms.some(item=>item.id===room)))return;
        const key=scope+':plugin-room:'+id;
        this.pluginRooms.set(key,room);
        try{localStorage.setItem(key,room);}catch{/* Keep the selection for this session. */}
        this.render();
      },
      open:(id:string)=>this.openDevices(id),
    };
  }

  private openDevices(pluginId?:string){
    const room=pluginId?this.peripheralRoomFor(pluginId):deviceTabId;
    const visible=this.peripheralPluginsInRoom(room);
    if(pluginId?!visible.has(pluginId):!visible.size)return;
    if(this.arrangement)this.finishArrangement(false);
    this.clearPanel();this.homeMenuOpen=false;this.accountMenuOpen=false;this.deviceMenu=undefined;
    this.settingsOpen=false;this.deviceRoomOpen=room===deviceTabId;this.pluginDeviceId=undefined;
    if(!this.deviceRoomOpen)this.roomId=room;
    this.render();
    this.root.querySelector<HTMLElement>('.room-tab.active')?.focus();
  }

  private renderPeripheralCards(ids:ReadonlySet<string>,existing?:ReadonlyMap<string,HTMLElement>){
    const order=this.readPeripheralOrder(this.peripheralOrderKey());
    const ranks=new Map(order.map((id,index)=>[id,index]));
    const cards=peripheralRoomCards(this.plugins,ids,endpoint=>{
      const id=endpoint.cardId??endpoint.id;
      if(this.arrangement){
        this.toggleArrangementCard(id);
        return;
      }
      const card=this.root.querySelector<HTMLElement>(`.peripheral-card[data-layout-id="${CSS.escape(id)}"]`);
      if(card)this.cardPress.activate(card,id,()=>{
        if(!card.isConnected||this.arrangement||this.context||this.settingsOpen||this.accountOpen)return;
        this.pluginDeviceId=endpoint.id;this.render();
      });
    },(card,endpoint)=>{
      const id=endpoint.cardId??endpoint.id;
      card.dataset.layoutId=id;
      const indicator=element('span','device-select-indicator',officialIcon('home:selected'));
      indicator.setAttribute('aria-hidden','true');card.append(indicator);
      this.bindWorkspaceCard(card,id,()=>card.click(),true);
    },existing);
    cards.sort((a,b)=>(ranks.get(deviceGridCardId(a))??ranks.size)-(ranks.get(deviceGridCardId(b))??ranks.size));
    return cards;
  }

  private gridCardIds(grid:HTMLElement):string[]{
    return [...grid.querySelectorAll<HTMLElement>(`:scope > ${deviceGridCardSelector}`)]
      .sort((a,b)=>Number(a.dataset.layoutOrder)-Number(b.dataset.layoutOrder)).map(deviceGridCardId);
  }

  private arrangementIsCurrent(state:CardArrangement):boolean{
    if(state.localOrderKey)return this.deviceRoomOpen&&state.localOrderKey===this.peripheralOrderKey();
    return !this.deviceRoomOpen&&this.roomId===state.roomId&&this.snapshot?.homeId===state.homeId&&this.snapshot.generation===state.generation;
  }

  private peripheralOrderKey(){
    const scope=roomTabOrderKey(this.session,this.selectedHomeId);
    return (scope??'mijia.peripheral-order.local.v1')+':peripheral-order:'+(this.deviceRoomOpen?deviceTabId:this.roomId);
  }

  private readPeripheralOrder(key:string){
    let order=this.peripheralOrders.get(key);
    if(!order){
      try{
        const stored:unknown=JSON.parse(localStorage.getItem(key)??'[]');
        order=Array.isArray(stored)?[...new Set(stored.filter((item):item is string=>typeof item==='string'&&isPeripheralCardId(item)))]:[];
      }catch{order=[];}
      this.peripheralOrders.set(key,order);
    }
    return order;
  }

  private pluginStateChanged():void{
    if(this.disposed)return;
    this.peripheralChangesPending=true;
    this.applyPeripheralChanges();
  }

  private applyPeripheralChanges():void{
    if(!this.peripheralChangesPending||this.disposed||this.workPaused||this.starting)return;
    if(this.settingsOpen){
      if(this.settingsView.category==='plugins'){this.peripheralChangesPending=false;this.render();}
      return;
    }
    if(this.context||this.accountOpen||this.monitorWall?.active||this.monitorRunning||this.cameraGallery||
      this.arrangement||this.drag.tracking||this.sceneDrag.tracking||this.deviceMenu)return;
    const home=this.root.querySelector<HTMLElement>('.home-screen');
    if(this.homeContentLoading||home?.querySelector('.room-tabs[data-tab-gesture]'))return;
    this.peripheralChangesPending=false;
    const hadDetail=!!this.pluginDeviceId;
    this.syncPluginView();
    if(hadDetail||home&&home.dataset.mountScope!==this.homeMountScope()){this.render();return;}
    const content=home?.querySelector<HTMLElement>('.home-content');
    if(!home||!content)return;
    this.updateRoomTabs(home);
    if(!this.deviceRoomOpen&&this.roomId==='@scenes')return;
    let grid=content.querySelector<HTMLElement>(':scope > .device-grid');
    const ids=this.peripheralPluginsInRoom();
    const existing=new Map([...(grid?.querySelectorAll<HTMLElement>(':scope > .peripheral-card')??[])].map(card=>[deviceGridCardId(card),card]));
    if(!ids.size&&!existing.size)return;
    const cards=this.renderPeripheralCards(ids,existing),cardIds=cards.map(deviceGridCardId);
    const order=this.deviceRoomOpen?cardIds:this.homeGridOrder(undefined,cardIds);
    const currentOrder=grid?this.gridCardIds(grid):[];
    if(cards.length===existing.size&&cards.every(card=>existing.get(deviceGridCardId(card))===card)
      &&order.length===currentOrder.length&&order.every((id,index)=>id===currentOrder[index])){
      // The first scan can finish without finding a device.
      if(this.deviceRoomOpen&&this.plugins.scanned)content.querySelector(':scope > .device-loading')?.remove();
      return;
    }
    const focused=document.activeElement instanceof HTMLElement&&document.activeElement.closest('.peripheral-card')
      ?document.activeElement:undefined;
    const key=focused?.dataset.focusKey;
    if(!grid){
      grid=element('div',this.deviceRoomOpen?'device-grid peripheral-grid':'device-grid');
      const placeholder=content.querySelector(':scope > :is(.home-devices-empty,.device-loading)');
      if(placeholder)placeholder.replaceWith(grid);else content.append(grid);
    }
    const retained=new Set(cards);
    for(const old of existing.values())if(!retained.has(old))old.remove();
    for(const card of cards)if(card.parentElement!==grid)grid.append(card);
    if(grid.childElementCount)sizeDeviceGrid(grid,order);
    else if(this.deviceRoomOpen)grid.remove();
    else grid.replaceWith(this.homeDevicesEmpty());
    if(key&&!focused?.isConnected)(content.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(key)}"]`)??content).focus({preventScroll:true});
  }

  private leaveDevices(){
    this.deviceRoomOpen=false;this.pluginDeviceId=undefined;
    this.render();
  }

  private closePeripheral(){
    const id=this.pluginDeviceId;
    this.pluginDeviceId=undefined;
    this.render();
    this.root.querySelector<HTMLElement>('[data-focus-key="peripheral-card-'+CSS.escape(id??'')+'"]')?.focus({preventScroll:true});
  }

  private render(deviceOnly=false): void {
    this.feedbackGuide?.refresh();
    if(this.feedback&&!this.feedback.current())this.feedback.close();
    if(this.disposed)return;
    if(this.monitorSettingsReorder?.engaged&&this.settingsOpen&&this.settingsView.category==='monitor'){
      this.settingsRefreshPending=true;return;
    }
    this.clearMonitorSettingsReorder();
    if(this.settingsOpen&&this.settingsView.category==='plugins'&&this.root.querySelector('.plugin-room-select[aria-expanded="true"]')){
      this.settingsRefreshPending=true;return;
    }
    this.scheduleCardPresentations();
    if(this.disposed)return;
    if(this.workPaused){
      if(!deviceOnly||!this.resourceRenderPending)this.resourceRenderPending=deviceOnly?'device':'workspace';
      return;
    }
    captureSettingsView(this.root,this.settingsView);
    this.syncPluginView();
    if(this.settingsOpen)this.settingsRefreshPending=false;
    this.syncMonitorOrderAccount();
    this.refreshGalleryDirectory();
    if(this.cameraGallery){
      if(this.session?.loggedIn&&this.snapshot&&!this.context&&!this.settingsOpen&&!this.accountOpen&&!this.monitorRunning){
        const gallery=this.cameraGallery;
        const catalog=gallery.allHomes?this.monitorCatalog:undefined;
        const message=catalog?.error||(catalog?.data?.incomplete?'部分家庭的摄像机暂时无法读取':catalog?.loading&&!catalog.data?'正在读取摄像机…':'');
        gallery.update(this.galleryMembers(gallery.allHomes),message,!!(catalog?.error||catalog?.data?.incomplete));
        return;
      }
      this.cameraGallery.dispose();this.cameraGallery=undefined;
    }
    const monitor=this.preferences.view?.monitor;
    if(this.settingsOpen&&this.settingsView.category==='monitor'&&this.preferences.view?.monitorAllHomes&&!this.monitorCatalog.pending)
      this.monitorCatalog.loadIfDue();
    if(!this.settingsOpen&&this.session?.loggedIn&&this.snapshot&&this.monitorWall&&this.monitorRunning&&!this.monitorExitLatch&&!this.context){
      if(!this.root.contains(this.monitorWall.root))this.root.replaceChildren(this.monitorWall.root);
      const catalog=this.monitorHome?.catalog??(this.monitorAllActive?this.monitorCatalog.data:undefined);
      const homeId=this.monitorHome?this.monitorHome.id:catalog?null:this.snapshot.homeId;
      const localAccount=this.session.userId?JSON.stringify([this.session.region,this.session.userId]):undefined;
      this.monitorWall.setSplitLenses(this.application.data?.desktopOptions.monitorSplitLenses===true);
      const ordering=this.wallOrdering(catalog?catalogOrderContext(catalog,homeId):this.currentMonitorOrder());
      if(catalog)this.monitorWall.updateAll(catalog,homeId??undefined,homeId===null?catalog.scope:localAccount,ordering);
      else this.monitorWall.update(this.snapshot,monitor?.excludedDeviceIds??[],undefined,localAccount,ordering);
      this.monitorWall.setHomeChoices(this.homes,homeId,this.monitorAllActive,
        id=>{void this.switchMonitorHome(id);},this.monitorHomeSwitching);
      return;
    }
    if(this.monitorWall?.active)this.monitorWall?.close();
    const gesturingTabs=this.root.querySelector<HTMLElement>('.room-tabs[data-tab-gesture]');
    if(gesturingTabs&&this.renderedHomeId===this.selectedHomeId&&!this.settingsOpen&&!this.accountOpen&&!this.context&&!this.pluginDeviceId){
      this.pendingRoomTabRender=gesturingTabs;return;
    }
    this.pendingRoomTabRender=undefined;
    if(this.openingDevice&&!this.settingsOpen&&!this.accountOpen&&sameContext(this.renderedContext,this.context)&&
      this.root.querySelector('.app-shell > .device-stage .device-page-opening'))return;
    // Keep the native pointer owner mounted while reads or metadata resolve.
    // A close, account/home change or action dialog must still replace it.
    const previousStage=this.root.querySelector<HTMLElement>('.app-shell > .device-stage');
    const peripheral=this.pluginDeviceId&&!this.settingsOpen&&!this.accountOpen?
      this.plugins.endpoints.find(endpoint=>endpoint.id===this.pluginDeviceId):undefined;
    const owner=peripheral&&this.plugins.enabledPlugins.find(plugin=>plugin.manifest.id===peripheral.pluginId);
    const peripheralView=owner&&peripheral?peripheralModel(owner,peripheral):undefined;
    const identity=[this.session?.region,this.session?.userId,this.selectedHomeId];
    const deviceScope=this.settingsOpen||this.accountOpen||this.starting?undefined:
      owner&&peripheral&&peripheralView?JSON.stringify([...identity,owner.manifest.id,pluginDigest(owner),peripheral.id]):
      this.session?.loggedIn&&this.context?JSON.stringify([...identity,this.context.homeId,this.context.generation,this.context.did]):undefined;
    const keepDevice=!!deviceScope&&this.renderedComponentScope===deviceScope;
    const keepPeripheral=keepDevice&&!!peripheralView;
    if(keepDevice&&previousStage?.querySelector('.device-page [data-interacting="true"]'))return;
    if(this.scenePicker?.open){this.deferredRender=true;return;}
    const arranging=this.arrangement;
    if(arranging&&this.arrangementIsCurrent(arranging)&&!this.context&&!this.settingsOpen&&!this.accountOpen){
      this.deferredRender=true;this.updateArrangementChrome();return;
    }
    if((this.drag.active||this.sceneDrag.active)&&this.renderedHomeId===this.selectedHomeId&&!this.settingsOpen&&!this.accountOpen){this.deferredRender=true;return;}
    this.drag.cancel(); this.deferredRender=false;
    const active=(document.activeElement instanceof HTMLElement||document.activeElement instanceof SVGElement)&&this.root.contains(document.activeElement)?document.activeElement:undefined;
    rememberDialogTrigger(active);
    const localFocusKey = active?.dataset.focusKey;
    const focusedControl=active?.closest<HTMLElement>('[data-control]');
    const focusKey=focusedControl?{kind:focusedControl.dataset.control,siid:focusedControl.dataset.siid,piid:focusedControl.dataset.piid,index:[...this.root.querySelectorAll<HTMLElement>('[data-control]')].filter(node=>node.dataset.control===focusedControl.dataset.control&&node.dataset.siid===focusedControl.dataset.siid&&node.dataset.piid===focusedControl.dataset.piid).indexOf(focusedControl),child:active===focusedControl?-1:[...focusedControl.querySelectorAll('button,input,select,[tabindex]')].indexOf(active!)}:undefined;
    const keepFocus=sameContext(this.renderedContext,this.context);
    const previousScroll=this.root.querySelector<HTMLElement>('.device-page-scroll');
    const previousScaleView=previousScroll?.closest<HTMLElement>('.page-scale')?.dataset.scaleView;
    const scaleView=this._scaleHistory?.view ?? 'overview';
    if(keepFocus&&previousScaleView&&previousScaleView!=='report'&&scaleView==='report'){
      this.scaleReportReturn={scrollTop:previousScroll?.scrollTop??0,focusKey:localFocusKey};
    }
    const fromScaleReport=keepFocus&&previousScaleView==='report'&&scaleView!=='report';
    const restoredScaleReturn=fromScaleReport?this.scaleReportReturn:undefined;
    if(!keepFocus||fromScaleReport)this.scaleReportReturn=undefined;
    const historyKey = scaleView!=='overview'?`scale/${scaleView}`:
      this.currentDevice()?.model===dispenserModel?`dispenser/${this.dispenserView.page}/${this.dispenserView.modeId??""}/${this.dispenserView.page==='reminders'?this.dispenserReminderView.page:""}`:this.currentDevice()?.model===airerModel?`airer/${this.airerView.page}`:washerPageEligible(this.currentDevice(),this.panel)?`washer/${this.washerView}/${this.washerDraft?.program??''}`:'';
    const scrollTop=restoredScaleReturn?.scrollTop??
      (keepPeripheral||keepFocus&&this.renderedHistoryKey===historyKey?previousScroll?.scrollTop??0:0);
    const homeScroll=this.renderedHomeId===this.selectedHomeId?this.root.querySelector('.home-screen')?.scrollTop??this.homeScrollTop:0;
    const roomsScroll=this.renderedHomeId===this.selectedHomeId?this.root.querySelector('.room-tabs')?.scrollLeft??this.roomsScrollLeft:0;
    const sidebarScroll=this.renderedHomeId===this.selectedHomeId?this.root.querySelector('.home-overview .room-tabs')?.scrollTop??0:0;
    this.homeScrollTop=homeScroll;
    this.roomsScrollLeft=roomsScroll;
    if(this.renderedHomeId!==this.selectedHomeId)this.cardPress.clear();
    this.renderedHomeId=this.selectedHomeId;
    const previousHistoryKey=this.renderedHistoryKey;
    this.renderedHistoryKey = historyKey;
    setCurveMotionScope(`${this.context?.homeId??''}/${this.context?.did??''}/${historyKey}`);
    this.renderedContext = this.context ? { ...this.context } : undefined;
    disposeHistoryCharts();
    const devicesOpen=this.deviceRoomOpen&&!this.settingsOpen&&!this.accountOpen;
    const reuseControls=keepDevice&&previousHistoryKey===historyKey;
    this.renderedComponentScope=deviceScope;
    const updateComponents=(next?:HTMLElement)=>{
      if(!previousStage)return;
      if(reuseControls&&next)retainComponents(previousStage,next);
      else destroyComponents(previousStage);
    };
    const createDeviceStage=()=>{this.renderedPanelDevice=this.panelDeviceSignature();const next=this.renderDrawer(keepFocus&&deviceOnly?previousStage as HTMLElement|null:undefined);if(keepFocus&&previousStage&&next!==previousStage)preserveDeviceArtwork(previousStage,next);return next;};
    if((deviceOnly||!!this.currentDevice()&&cameraPageEligible(this.currentDevice()!))&&previousStage&&this.context&&this.session?.loggedIn&&!this.accountOpen){
      const nextStage=createDeviceStage();updateComponents(nextStage);if(nextStage!==previousStage)previousStage.replaceWith(nextStage);
     }else{
     this.resourceInventoryPending=undefined;
     this.resourceRenderPending=undefined;
     this.peripheralChangesPending=false;
     this.root.replaceChildren();
    if (this.starting) { updateComponents(); this.root.append(deviceLoading('米家',true)); return; }
    if (!this.session?.loggedIn&&!devicesOpen) {updateComponents();this.root.append(this.settingsOpen?this.renderWorkspace():this.renderLogin());if(this.settingsOpen)restoreSettingsView(this.root,this.settingsView); return; }
    const showDevice=!!this.context||!!peripheralView;
    const shell = element('div', `app-shell${showDevice ? ' has-device-page' : ''}`, this.renderWorkspace());
    const nextStage=owner&&peripheral&&peripheralView
      ?peripheralStage(owner,peripheral,peripheralView,this.plugins,()=>this.closePeripheral(),()=>this.render())
      :this.context?createDeviceStage():undefined;
    updateComponents(nextStage);
    if(nextStage)shell.append(nextStage);
    this.root.append(shell);
    // Resolve connected grid tracks before restoring scroll. A later change
    // from the initial single column makes browser scroll anchoring move home.
    for(const grid of shell.querySelectorAll<HTMLElement>('.home-screen .device-grid'))sizeDeviceGrid(grid);
    for(const host of shell.querySelectorAll<HTMLElement>('.home-screen .scene-shortcuts'))sizeSceneShortcuts(host);
    }
    const stage=this.root.querySelector<HTMLElement>('.app-shell > .device-stage');
    if(stage&&stage!==previousStage){
      const endpoint=stage.dataset.peripheralEndpoint;
      dismissOnBackdrop(stage,()=>{
        if(endpoint!==undefined){
          if(this.pluginDeviceId===endpoint)this.closePeripheral();
        }else if(this.context&&!this.controlBusy)this.closePanel();
      });
    }
    const scroll = this.root.querySelector('.device-page-scroll'); if (scroll) scroll.scrollTop = scrollTop;
    const homeScrollView=this.root.querySelector('.home-screen');if(homeScrollView)homeScrollView.scrollTop=homeScroll;
    const roomStrip=this.root.querySelector('.room-tabs');
    if(roomStrip){
      roomStrip.scrollLeft=roomsScroll;
      if(this.usingOverview)roomStrip.scrollTop=sidebarScroll;
    }
    const devicePage=this.root.querySelector<HTMLElement>('.device-page');
    if(this.context&&devicePage&&!this.reportedPages.has(devicePage)&&!devicePage.classList.contains('device-page-loading')){
      const name=devicePage.dataset.presentationTemplate??(devicePage.matches('.page-washer')?'washer':undefined);
      const template=name==='unavailable'||devicePage.querySelector('.device-unavailable-content')?'unsupported':name==='doorbell-cloud-playback'?'doorbell-cloud':
        devicePage.querySelector('[data-reference-kind="standard-capability"]')?'category-page':
        devicePage.querySelector('.generic-functions .schema-panel')?'schema-panel':name;
      if(template){this.reportedPages.add(devicePage);void observeFeedback({target:{...this.context},template});}
    }
    if(devicePage){devicePage.setAttribute('role','dialog');devicePage.setAttribute('aria-modal','true');devicePage.tabIndex=-1;}
    if (this.accountOpen) this.root.append(this.renderAccount());
    if (this.deviceMenu&&!this.context&&!this.settingsOpen) this.root.append(this.renderDeviceMenu());
    if(localFocusKey&&!this.context&&!this.settingsOpen){const target=[...this.root.querySelectorAll<HTMLElement>('[data-focus-key]')].find(node=>node.dataset.focusKey===localFocusKey)??this.root.querySelector<HTMLElement>('.hidden-devices button,.settings-header button');target?.focus({preventScroll:true});}
    const restoredFocusKey=restoredScaleReturn?.focusKey??localFocusKey;
    if(keepFocus&&restoredFocusKey&&this.context)this.root.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(restoredFocusKey)}"]`)?.focus({preventScroll:true});
    if(keepFocus&&focusKey){const control=[...this.root.querySelectorAll<HTMLElement>('[data-control]')].filter(node=>node.dataset.control===focusKey.kind&&node.dataset.siid===focusKey.siid&&node.dataset.piid===focusKey.piid)[focusKey.index];const target=focusKey.child<0?control:control?.querySelectorAll<HTMLElement>('button,input,select,[tabindex]')[focusKey.child];if(target&&!target.matches(':disabled'))target.focus({preventScroll:true});}
    if(devicePage&&!devicePage.contains(document.activeElement))devicePage.focus({preventScroll:true});
    if(this.settingsOpen&&!this.context&&!this.accountOpen)restoreSettingsView(this.root,this.settingsView);
    const navigationKey=JSON.stringify([this.session?.loggedIn,this.selectedHomeId,this.roomId,this.deviceRoomOpen,this.pluginDeviceId,this.settingsOpen,this.context?.did,historyKey,devicePage?.className.replace(/\bmotion-\S+/g,'').trim()]);
    if(navigationKey!==this.navigationKey){
      void this.refreshVisibleState();
      if(this.motionFromInteraction&&!devicePage?.querySelector('video,[data-plugin-custom-detail]')){
        const target=devicePage??this.root.querySelector<HTMLElement>('.settings-page,.home-content,.login-screen');
        if(target)enter(target,'page');
      }
      this.navigationKey=navigationKey;
    }
    const popups=[...this.root.querySelectorAll<HTMLElement>('.account-dialog,.account-menu,.home-menu,.device-context-menu,[role="dialog"]')].filter(node=>node!==devicePage&&!node.querySelector('video'));
    const popupKey=popups.map(node=>node.className).join('|');
    if(this.motionFromInteraction&&popupKey!==this.popupKey)for(const popup of popups)enter(popup,'popup');
    this.popupKey=popupKey;
  }

  private renderLogin(): HTMLElement {
    return loginPage({qrState:this.loginState,qr:this.qr,
      startQr:()=>{void this.startLogin();},cancelQr:()=>{void this.cancelLogin();}});
  }

  private loginFailed(error?: unknown): void {
    const failure=error===undefined ? undefined : normalizeError(error);
    this.qr=undefined;
    this.loginState=failure?'error':'expired';
    this.loginRetryAt=Date.now()+(failure?.retryAfterSeconds??0)*1000;
    this.render();
    if(failure?.kind!=='staleContext')showToast(document.body,failure?.message??'二维码已失效，请重新获取。',false);
  }

  private coolingDown(until:number):boolean {
    const seconds=Math.ceil((until-Date.now())/1000);
    if(seconds<=0)return false;
    showToast(document.body,'请在 '+seconds+' 秒后重试。',false);
    return true;
  }

  private async startLogin(): Promise<void> {
    if(this.disposed||this.loginState==='loading'||this.coolingDown(this.loginRetryAt))return;
    const epoch = ++this.loginEpoch;
    if (this.loginTimer) clearTimeout(this.loginTimer);
    this.qr = undefined; this.loginState = 'loading'; this.render();
    try {
      const qr = await this.transport.startLogin(this.region);
      if (epoch !== this.loginEpoch) { void this.transport.cancelLogin(qr.attemptId).catch(() => undefined); return; }
      this.qr = qr; this.loginState = 'ready'; this.render();
      this.scheduleLoginPoll(epoch, qr.attemptId);
    } catch (error) {
      if (epoch !== this.loginEpoch) return;
      this.loginFailed(error);
    }
  }

  private scheduleLoginPoll(epoch: number, attemptId: string): void {
    if(this.disposed)return;
    this.loginTimer = setTimeout(() => { void this.pollLogin(epoch, attemptId); }, 1300);
  }

  private async pollLogin(epoch: number, attemptId: string): Promise<void> {
    if (epoch !== this.loginEpoch || this.loginState !== 'ready') return;
    const expiresAt = this.qr?.expiresAt;
    if (expiresAt && (expiresAt < 1e12 ? expiresAt * 1000 : expiresAt) <= Date.now()) {
      this.loginFailed(); void this.transport.cancelLogin(attemptId).catch(() => undefined); return;
    }
    try {
      const result = await this.transport.pollLogin(attemptId);
      if (epoch !== this.loginEpoch) return;
      if (result.status === 'success') {
        const session = result.session ?? await this.transport.session();
        if (epoch !== this.loginEpoch) return;
        if (!session.loggedIn) throw new Error('登录确认尚未完成，请重新获取二维码。');
        this.session = session; this.qr = undefined; this.loginState = 'idle';
        this.accountProfile=undefined;this.profileError=false;void this.loadAccountProfile();
        ++this.loginEpoch; this.render(); await this.application.load(); await this.loadHomes();
      } else if (result.status === 'expired') { this.loginFailed(); }
      else this.scheduleLoginPoll(epoch, attemptId);
    } catch (error) {
      if (epoch !== this.loginEpoch) return;
      this.loginFailed(error);
      void this.transport.cancelLogin(attemptId).catch(() => undefined);
    }
  }

  private async cancelLogin(): Promise<void> {
    const epoch=++this.loginEpoch; if (this.loginTimer) clearTimeout(this.loginTimer);
    const attemptId = this.qr?.attemptId;
    this.qr = undefined; this.loginState = 'idle'; this.render();
    if (attemptId) {
      try { await this.transport.cancelLogin(attemptId); }
      catch (error) {
        if(epoch===this.loginEpoch&&!this.disposed)showToast(document.body,normalizeError(error).message,false);
      }
    }
  }

  private cancelStartupMonitor():void{
    if(this.startupMonitorTicket===null)return;
    this.startupMonitorTicket=null;
    this.feedbackGuide?.refresh();
    clearTimeout(this.startupRetry);this.startupRetry=undefined;
    if(isTauri())void invoke('desktop_cancel_startup_monitor').catch(()=>{});
  }
  private finishStartupMonitor(ticket:string):void{
    if(this.startupMonitorTicket===ticket){
      this.startupMonitorTicket=null;
      this.feedbackGuide?.refresh();
    }
  }
  private async loadStartupHomes(ticket:string,target:StartupMonitorTarget,automatic=false):Promise<void>{
    await this.loadHomes('homeId' in target?target.homeId:undefined,false,automatic);
    if(this.startupMonitorTicket!==ticket||this.disposed||!this.session?.loggedIn)return;
    if('homeId' in target&&target.homeId===SHARED_DEVICES_HOME_ID&&!this.homes.some(home=>home.id===target.homeId)&&!this.homeError){
      this.finishStartupMonitor(ticket);
      return;
    }
    if(!this.snapshot&&cloudPaused(this.homeError)){this.finishStartupMonitor(ticket);return;}
    if(!this.snapshot&&this.homeError?.retryable){
      const epoch=this.homeEpoch;
      this.startupRetry=setTimeout(()=>{
        if(epoch!==this.homeEpoch||this.startupMonitorTicket!==ticket||this.disposed||this.logoutBusy)return;
        if(this.backgroundPaused())this.cancelStartupMonitor();
        else void this.loadStartupHomes(ticket,target,true);
      },20_000);
      return;
    }
    try{await this.openConfiguredMonitor(ticket);}finally{this.finishStartupMonitor(ticket);}
  }
  private async openConfiguredMonitor(ticket?:string):Promise<void>{
    const data=this.application.data,session=this.session;
    if(!data||!session?.loggedIn||this.disposed||ticket&&this.startupMonitorTicket!==ticket)return;
    const useSeparate=data.desktopOptions.monitorSeparateWindow||!!this.detachedMonitor;
    const scope=data.scope,current=this.selectedHomeId;
    const fallback=!ticket&&scope&&current
      ?useSeparate&&this.preferences.view?.monitorAllHomes?{scope,allHomes:true}as const:{scope,homeId:current}
      :null;
    const saved=data.settings.startupHome;
    const target=scope&&saved?.scope===scope?saved:fallback;
    if(!target||ticket&&!data.settings.startupMonitor)return;
    if(useSeparate&&!this.monitorWall?.active){
      await this.launchDetachedMonitor(target,false,ticket);
      return;
    }
    if('homeId' in target&&typeof target.homeId==='string'&&this.snapshot?.homeId!==target.homeId){
      const homeId=target.homeId;
      if(ticket||!this.homes.some(home=>home.id===homeId))return;
      const epoch=this.homeEpoch+1;
      await this.selectHome(homeId);
      if(epoch!==this.homeEpoch||session!==this.session||this.snapshot?.homeId!==homeId)return;
    }
    await this.beginMonitor('allHomes' in target,{ticket,fullscreen:true});
  }
  private async desktopAction(action:string):Promise<void>{
    if(action==='background'){this.cancelStartupMonitor();this.inBackground=true;this.syncWindowPolling();return;}
    if(action==='open'||action==='show')this.cancelStartupMonitor();
    const wasBackground=this.inBackground;this.inBackground=false;
    if(wasBackground)this.syncWindowPolling();
    if(action==='settings'){this.cancelStartupMonitor();this.settingsView=createSettingsViewState();this.monitorSettingsReturn=undefined;this.settingsOpen=true;this.clearPanel();this.render();await this.application.load();return;}
    if(action==='monitor'){
      this.feedbackGuide?.interrupt();
      this.cancelStartupMonitor();
      const session=this.session,epoch=++this.monitorStartEpoch;
      await this.application.load();
      if(session===this.session&&epoch===this.monitorStartEpoch)await this.openConfiguredMonitor();
    }
  }
  private cancelHomeInventoryRead(): void {
    this.homeInventoryRead?.abort();
    this.homeInventoryRead = undefined;
    clearTimeout(this.startupRetry);
    this.startupRetry = undefined;
  }

  private beginHomeInventoryRead(): AbortSignal {
    this.cancelHomeInventoryRead();
    clearTimeout(this.homeRefreshTimer);
    this.homeInventoryRead = new AbortController();
    return this.homeInventoryRead.signal;
  }

  private inventoryFailed(failure:AppError, directory=false, automatic=false):void {
    if(isSessionError(failure)){this.handleSessionError(failure);return;}
    this.homeError=failure;
    this.retryDirectory=directory;
    this.homeRetryAt=Date.now()+(failure.retryAfterSeconds??0)*1000;
    if(cloudPaused(failure)){
      clearTimeout(this.stateTimer);this.stateTimer=undefined;
      clearTimeout(this.homeRefreshTimer);this.homeRefreshTimer=undefined;
    }
    if(!automatic&&failure.kind!=='staleContext')showToast(document.body,failure.message,false);
    if(!this.snapshot||this.settingsOpen)this.render();
    else this.syncInventoryRetry();
  }

  private retryInventory():void {
    if(this.homeBusy||this.homesLoading||this.coolingDown(this.homeRetryAt))return;
    if(this.retryDirectory||!this.selectedHomeId)void this.loadHomes(undefined,true);
    else if(this.snapshot)void this.refreshDevices();
    else void this.selectHome(this.selectedHomeId,false,true);
  }

  private syncInventoryRetry():void {
    const top=this.root.querySelector<HTMLElement>('.home-topbar');
    if(!top)return;
    const retry=top.querySelector('.home-retry');
    if(!this.snapshot||!this.homeError||this.deviceRoomOpen){retry?.remove();return;}
    if(!retry)top.querySelector('.home-account')?.before(this.inventoryRetryButton());
  }

  private inventoryRetryButton():HTMLButtonElement {
    const retry=button('','home-retry button button-small button-secondary',()=>this.retryInventory(),'refresh');
    retry.setAttribute('aria-label','重试');
    return retry;
  }

  private async loadHomes(startupHome?:string,manual=false,automatic=false): Promise<void> {
    const session = this.session;
    if (!session?.loggedIn || this.disposed || this.logoutBusy) return;
    const epoch = ++this.homeEpoch;
    const signal = this.beginHomeInventoryRead();
    this.homesLoading = true; this.homeContentLoading = false; this.homeBusy = false;
    if(!this.snapshot){this.homeError=undefined;this.render();}
    try {
      const homes = await readHomeInventory(() => this.transport.listHomes(manual), signal);
      if (epoch !== this.homeEpoch || this.session !== session) return;
      this.homes = homes; this.homesLoading = false;
      const homeId=preferredHome(homes,this.session,this.selectedHomeId,this.startupMonitorTicket?startupHome:undefined);
      if (homeId) await this.selectHome(homeId,false,manual,automatic);
      else {
        this.selectedHomeId='';this.feedback?.close();clearFeedbackCamera();
        this.snapshot=undefined;this.homeError=undefined;this.homeRetryAt=0;
        this.clearPanel();this.resetLocalView(this.settingsOpen);this.render();
      }
    } catch (error) {
      if (epoch !== this.homeEpoch || signal.aborted) return;
      const failure = normalizeError(error);
      this.homesLoading=false;
      this.inventoryFailed(failure,true,automatic);
      if (this.snapshot) this.scheduleHomeRefresh();
    }
  }

  private pendingHomeChoice?:{session:SessionView;homeId:string};
  private async selectHome(homeId: string, userChoice=false, manual=userChoice, automatic=false): Promise<void> {
    const session=this.session;
    if (!session?.loggedIn || this.disposed || this.logoutBusy) return;
    if(userChoice)this.cancelStartupMonitor();
    if(manual&&this.coolingDown(this.homeRetryAt)){
      if(userChoice)this.render();
      return;
    }
    if(this.snapshot?.homeId===homeId&&this.selectedHomeId===homeId){
      if(userChoice)this.render();
      await this.refreshDevices(automatic,manual);
      return;
    }
    const epoch = ++this.homeEpoch;
    const signal = this.beginHomeInventoryRead();
    this.homesLoading = false;
    if(userChoice)this.pendingHomeChoice={session,homeId};
    else if(this.pendingHomeChoice?.session!==session||this.pendingHomeChoice?.homeId!==homeId)this.pendingHomeChoice=undefined;
    const preserveSettings=!userChoice&&this.settingsOpen&&(!this.selectedHomeId||this.selectedHomeId===homeId);
    // Local devices can already be open while the first household is still being discovered.
    const preserveDeviceRoom=!userChoice&&!this.selectedHomeId&&this.deviceRoomOpen;
    this.widgetIntents.clear();this.selectedHomeId = homeId; this.feedback?.close();clearFeedbackCamera();this.snapshot = undefined; this.homeBusy = true;
    this.resetLocalView(preserveSettings); this.homeContentLoading = true; this.homeScrollTop=0;
    this.deviceRoomOpen=preserveDeviceRoom;
    this.homeError = undefined; this.homeRetryAt=0; this.roomId = '*'; this.clearPanel(); this.render();
    try {
      const snapshot = await readHomeInventory(() => this.transport.selectHome(homeId,manual), signal);
      if (epoch !== this.homeEpoch || this.selectedHomeId !== homeId || this.session !== session) return;
      if (snapshot.homeId !== homeId) throw new Error('家庭返回数据不匹配，请重新选择家庭。');
      if(this.pendingHomeChoice?.session===session&&this.pendingHomeChoice.homeId===homeId){rememberHome(session,homeId);this.pendingHomeChoice=undefined;}
      this.snapshot = snapshot;
      this.homeInventoryReadAt=Date.now();
      this.scenes.connect(snapshot);
      // Only inventory, task membership and local layout gate the first paint.
      // Batched shortcut states update the mounted cards independently.
      await Promise.all([this.scenes.load(),this.loadPreferences()]);
      if(epoch!==this.homeEpoch||this.selectedHomeId!==homeId)return;
      // Split channels need working-mode eligibility to determine membership.
      if(this.preferences.view?.splitSwitches&&snapshot.devices.some(device=>device.controlServiceId!=null))await this.loadHomeCards();
      if(epoch!==this.homeEpoch||this.selectedHomeId!==homeId)return;
      this.homeContentLoading = false; this.homeBusy = false; this.render();
      if(snapshot.cloudPause)this.inventoryFailed(snapshot.cloudPause,false,automatic);
      else{
        if(!automatic&&snapshot.orderNotice&&!this.preferencesError)showToast(document.body,snapshot.orderNotice,false);
        void this.refreshVisibleState();
      }
      this.scheduleHomeRefresh();
    } catch (error) {
      if (epoch !== this.homeEpoch || signal.aborted) return;
      const failure = normalizeError(error);
      this.homeContentLoading=false;this.homeBusy=false;
      this.inventoryFailed(failure,false,automatic);
    }
  }

  private editing(ignoreButtonFocus=false): boolean {
    if(hasOpenDropdown()||this.accountOpen||this.accountMenuOpen||this.homeMenuOpen||this.deviceMenu||this.scenes.pending||this.scenePicker?.open)return true;
    if(this.dispenserView.page!=='home'||this.dispenserView.picker||this.dispenserView.discard||this._dispenserSterilization?.pending||this._dispenserSelfCheck?.pending)return true;
    if(this._fridgeCommands?.pending)return true;
    if(this.airerView.page!=='home'||this._airerCommands?.pending)return true;
    if(this.fryerView.draft||this.fryerView.picker||this._fryer?.pending||this.cookingEditor.picker||this.cookingEditor.confirmStop||this.cookingEditor.reservation||this.cookingEditor.recipeConfirmation)return true;
    if(this._washerRuntimeCommands?.pending||this.washerRuntimeConfirmation)return true;
    return !!this.arrangement || this.drag.active || this.settingsOpen || !!this.washerDraft || !!this._washerCommands?.pending || this.preferences.pendingCount>0 || this.controlBusy || this.panelDrafts.size > 0 || !!this.root.querySelector('.device-page [data-interacting="true"],.room-tabs[data-tab-gesture]') || document.activeElement instanceof HTMLInputElement&&document.activeElement.type!=='range' || !ignoreButtonFocus&&document.activeElement instanceof HTMLButtonElement;
  }

  private homeInventoryReadAt=0;
  private scheduleHomeRefresh(resumed=false): void {
    if(this.disposed)return;
    this.scheduleVisibleState();
    if (this.homeRefreshTimer) clearTimeout(this.homeRefreshTimer);
    if (this.backgroundPaused() || !this.session?.loggedIn || !this.snapshot || this.homeError?.kind==='clientWithdrawn') return;
    const interval=resumed?remainingRefreshDelay(this.homeInventoryReadAt,30_000):30_000;
    this.homeRefreshTimer = setTimeout(() => {
      if (this.editing(true) || this.homeBusy || this.context || this.settingsOpen || this.monitorWall?.active) this.scheduleHomeRefresh();
      else void this.refreshDevices(true);
    },Math.min(2_147_483_647,Math.max(interval,this.homeRetryAt-Date.now())));
  }
  private stateTimer?:ReturnType<typeof setTimeout>;
  private stateDelay=10_000;
  private homeCardsReadAt=0;
  private stateCursor=0;
  private stateViewport='';
  private visibleStateIds():string[]{
    if(this.roomId==='@scenes'){
      // Group controls also cover rooms outside the visible scroll area.
      const devices=this.sceneDevices([]).filter(device=>device.online&&!device.sharedReadOnly);
      const rooms=this.homeRooms();
      return [...new Set((['light','curtain'] as const).flatMap(kind=>
        sceneRooms(devices,rooms,[],kind).flatMap(room=>room.devices.map(device=>device.did))))];
    }
    if(this.usingOverview){
      // The heading summarizes the entire current room, including sensors below the fold.
      // The scheduler still rotates through at most 64 IDs per batch.
      return this.filteredDevices().filter(device=>device.online).map(device=>device.did);
    }
    const viewport=this.root.querySelector('.home-screen')?.getBoundingClientRect();
    if(!viewport)return [];
    const ids=new Set<string>();
    for(const node of this.root.querySelectorAll<HTMLElement>('.home-content > .device-grid > .device-card:not(.peripheral-card)')){
      const id=node.dataset.deviceId,bounds=node.getBoundingClientRect();
      if(id&&bounds.bottom>viewport.top&&bounds.top<viewport.bottom&&bounds.right>viewport.left&&bounds.left<viewport.right)ids.add(id);
    }
    return [...ids];
  }
  private async refreshVisibleState(onlyNew=false):Promise<void>{
    const epoch=this.homeEpoch;
    await this.homeCardsRequest?.promise.catch(()=>{});
    if(epoch!==this.homeEpoch||this.disposed)return;
    if(onlyNew&&this.stateViewport===JSON.stringify(this.visibleStateIds()))return;
    clearTimeout(this.stateTimer);this.stateTimer=undefined;
    this.scheduleVisibleState(0);
  }
  private scheduleVisibleState(delay=this.stateDelay):void{
    if(this.homeError?.kind==='clientWithdrawn')return;
    if(this.stateTimer||this.disposed||this.backgroundPaused()||!this.snapshot||!this.session?.loggedIn||this.context||this.deviceRoomOpen||this.settingsOpen||this.accountOpen||this.monitorWall?.active)return;
    this.stateTimer=setTimeout(async()=>{
      this.stateTimer=undefined;
      if(this.backgroundPaused()||this.disposed||!this.session?.loggedIn)return;
      try{
        if(!this.context&&!this.deviceRoomOpen&&!this.settingsOpen&&!this.accountOpen&&!this.monitorWall?.active&&!this.drag.active&&!this.sceneDrag.active&&!this.homeContentLoading&&!this.homeCardsRequest){
          const all=this.visibleStateIds(),count=Math.min(all.length,64);
          this.stateViewport=JSON.stringify(all);
          if(count){
            const start=this.stateCursor%all.length;
            const batch=Array.from({length:count},(_,index)=>all[(start+index)%all.length]);
            this.stateCursor=(start+count)%all.length;
            this.scheduleCardPresentations(true);
            await this.loadHomeCards(batch);
          }
        }
        this.stateDelay=10_000;
      }catch{this.stateDelay=Math.min(30000,this.stateDelay*2);}
      finally{this.scheduleVisibleState();}
    },Math.min(2_147_483_647,Math.max(delay,this.homeRetryAt-Date.now())));
  }

  private resourcePaused=false;private workPaused=false;private resourceCardsPending=false;private resourceRevisions=new ResourceRevisions();
  private peripheralChangesPending=false;
  private resourceScenesPending=false;
  private resourceRenderPending?:'device'|'workspace';
  private resourceInventoryPending?:HomeSnapshot;
  private nativeMonitorBackground?:boolean;
  private acceptResourceState(state:ResourceState):void{if(!this.resourceRevisions.accept(state))return;this.resourcePaused=!state.visible;this.nativeMonitorBackground=state.monitorBackground;this.syncWindowPolling();}
  private backgroundPaused():boolean{return this.resourcePaused||this.monitorMinimized||document.hidden||this.inBackground;}
  private monitorBackground():boolean{return monitorInBackground(this.nativeMonitorBackground,this.monitorMinimized,this.inBackground);}
  private idleReported:boolean|undefined;
  private idleHeartbeat?:ReturnType<typeof setTimeout>;
  private publishFrontendIdle():void{
    if(this.disposed)return;
    const monitorBackground=this.monitorBackground();
    this.monitorWall?.setPaused(monitorBackground,this.resourcePaused||document.hidden);
    if(!isTauri())return;
    if(this.workPaused)this.cameraPlayer?.backgroundPause();
    const background=this.monitorWall?.active?monitorBackground:this.backgroundPaused();
    const idle=background&&![...(this.templateCards?.sessions.values()??[])].some(session=>session.pendingCount)&&!this.homeBusy&&!this.panelLoading&&!this.controlBusy&&!this.pendingDeviceSends&&!this.propertyOps.pendingCount&&!this.homeCardOps.pendingCount&&!this.preferences.pendingCount&&!this.scenes.pending&&!this.cameraPlayer?.blocksSuspension&&!this.cameraGallery?.blocksSuspension&&!this.monitorWall?.blocksSuspension&&!this._washerCommands?.pending&&!this._washerRuntimeCommands?.pending&&!this._fridgeCommands?.pending&&!this._airerCommands?.pending&&!this._dispenserCommands?.pending&&!this._dispenserSelfCheck?.pending&&!this._dispenserSterilization?.pending&&!this._fryer?.pending;
    if(background||this.idleReported!==idle){this.idleReported=idle;void invoke('desktop_frontend_idle',{idle}).catch(()=>{if(this.idleReported===idle)this.idleReported=undefined;});}
    clearTimeout(this.idleHeartbeat);this.idleHeartbeat=undefined;
    if(background)this.idleHeartbeat=setTimeout(()=>this.publishFrontendIdle(),idle?2500:1000);
  }
  private syncWindowPolling():void{
    const paused=this.backgroundPaused();
    if(paused)this.feedbackGuide?.interrupt();
    else this.feedbackGuide?.refresh();
    if(paused!==this.workPaused){
      this.workPaused=paused;setVisualWorkPaused(this.root,paused);backgroundWork.setPaused(paused);
      this.scheduleCardPresentations();this.scheduleCameraCards();
      this.cameraGallery?.setPaused(paused);
      this.scenes.setResourcePaused(paused);this._fryer?.setResourcePaused(paused);
      if(paused){
        this.plugins.setPaused(true);
        this.cameraPlayer?.backgroundPause();
        clearTimeout(this.homeRefreshTimer);clearTimeout(this.panelRefreshTimer);clearTimeout(this.stateTimer);
        this.homeRefreshTimer=this.panelRefreshTimer=this.stateTimer=undefined;
      }else{
        this.syncPluginView();
        this.plugins.setPaused(false);
        this.cameraPlayer?.backgroundResume();
        if(this.profileRefreshPending)this.updateAccountProfile();
        this.applyDeferredUpdates();
        void this.verifySessionExpiry();
        this.scheduleVisibleState(this.homeCardsRequest?this.stateDelay:remainingRefreshDelay(this.homeCardsReadAt,this.stateDelay));
        this.scheduleHomeRefresh(true);this.schedulePanelRefresh(true);
      }
    }
    this.publishFrontendIdle();
  }

  private settingsEditing():boolean{
    return !!this.monitorSettingsReorder?.engaged||hasOpenDropdown()||!!document.activeElement?.closest('.settings-page input:not([type=checkbox])');
  }

  private applicationChanged():void{
    if(this.disposed)return;
    this.feedbackGuide?.refresh();
    this.syncMonitorOrderAccount();
    if(this.monitorWall?.active)this.monitorWall.setSplitLenses(this.application.data?.desktopOptions.monitorSplitLenses===true);
    if(!this.settingsOpen)return;
    this.settingsRefreshPending=true;
    this.applyDeferredUpdates();
  }

  private syncMonitorOrderAccount():void{
    const scope=this.session?.loggedIn?this.application.data?.scope??undefined:undefined;
    this.monitorOrdering.account(scope);this.monitorCatalog.setAccount(scope??null);
    const preferences=this.preferences.view;
    if(scope&&preferences)this.monitorOrdering.reconcilePreferences(scope,preferences,this.snapshot?.homeId,
      update=>this.adoptMonitorOrder(update));
  }
  private adoptMonitorOrder(update:MonitorOrderUpdate):void{
    this.preferences.adoptMonitorOrder(update,this.snapshot?.homeId);
    adoptCatalogOrder(this.monitorCatalog.data,update);
    adoptCatalogOrder(this.monitorHome?.catalog,update);
  }
  private currentMonitorOrder():MonitorOrderContext|undefined{
    const snapshot=this.snapshot,preferences=this.preferences.view;
    if(!snapshot||!preferences)return;
    return snapshotOrderContext(this.application.data?.scope??undefined,preferences.monitorOrderGeneration,snapshot.homeId,
      snapshot.generation,snapshot.devices,preferences.monitor?.deviceOrder,preferences.monitor?.orderRevision);
  }
  private settingsMonitorOrder():MonitorOrderContext|undefined{
    if(!this.preferences.view?.monitorAllHomes)return this.currentMonitorOrder();
    const catalog=this.monitorCatalog.data;
    return catalog?catalogOrderContext(catalog,null):undefined;
  }
  private wallOrdering(context:MonitorOrderContext|undefined){
    if(!context)return;
    return {ids:this.monitorOrdering.order(context),commit:this.monitorOrdering.busy(context)?undefined:
      (before:readonly string[],after:readonly string[])=>{void this.monitorOrdering.reorder(context,before,after);}};
  }
  private monitorSettingsSorting(){
    const current=this.settingsMonitorOrder();
    if(!current)return;
    const split=this.application.data?.desktopOptions.monitorSplitLenses===true;
    const visible=(context:MonitorOrderContext)=>this.monitorOrdering.order(context).filter(id=>split||!id.startsWith('@lens:'));
    return {ids:visible(current),enabled:!this.monitorOrdering.busy(current),
      mounted:(gesture:MonitorReorder)=>{this.monitorSettingsReorder=gesture;},
      ended:()=>{if(this.settingsRefreshPending)requestAnimationFrame(()=>this.applyDeferredUpdates());},
      commit:(before:readonly string[],from:string,to:string)=>{
        const latest=this.settingsMonitorOrder();
        if(split!==(this.application.data?.desktopOptions.monitorSplitLenses===true)||
          !latest||latest.scope!==current.scope||latest.generation!==current.generation||
          latest.homeId!==current.homeId||latest.homeGeneration!==current.homeGeneration)return;
        const ids=visible(latest),original=new Set(before);
        if(ids.length!==original.size||ids.some(id=>!original.has(id)))return;
        const next=moveDeviceIds(ids,from,to);
        if(next)void this.monitorOrdering.reorder(latest,ids,next);
      }};
  }
  private monitorCatalogChanged():void{
    if(this.cameraGallery||this.monitorWall?.active){this.render();return;}
    if(this.settingsOpen&&this.settingsView.category==='monitor'){
      this.settingsRefreshPending=true;
      this.applyDeferredUpdates();
      return;
    }
    if(this.snapshot&&this.preferences.view?.cameraGroupAllHomes){
      this.resourceInventoryPending??=this.snapshot;
      queueMicrotask(()=>this.applyDeferredUpdates());
    }
  }

  private homeMountScope():string{
    return JSON.stringify([this.session?.region,this.session?.userId,this.session?.loggedIn,this.homeEpoch,
      this.selectedHomeId,this.snapshot?.generation,this.roomId,this.deviceRoomOpen,this.usingOverview]);
  }

  private applyResourceRender():void{
    const pending=this.resourceRenderPending;
    if(!pending||this.settingsOpen&&this.settingsEditing()&&this.root.querySelector('.settings-page'))return;
    const home=this.root.querySelector<HTMLElement>('.app-shell > .home-screen');
    const sameHome=home&&!home.inert&&home.dataset.mountScope===this.homeMountScope()&&!this.starting&&
      !this.root.querySelector('.app-shell > .device-stage,.account-dialog')&&
      !this.settingsOpen&&!this.accountOpen&&!this.context&&!this.pluginDeviceId&&!this.monitorRunning&&!this.cameraGallery;
    if(sameHome&&this.snapshot&&this.preferences.view){
      if(this.homeContentLoading||this.arrangement||this.drag.tracking||this.sceneDrag.tracking||this.editing(true)||
        home.querySelector('.room-tabs[data-tab-gesture]'))return;
      this.resourceRenderPending=undefined;
      const previous=this.resourceInventoryPending??this.snapshot;
      if(this.refreshHomeInventory(previous))this.resourceInventoryPending=undefined;
      this.syncHomeFeedback(home);
      this.updateHomeCardSizes();
      this.updateHomeScenes();
      this.updateCardPresentationViews();
      this.peripheralChangesPending=true;
      return;
    }
    const sameDetail=this.renderedContext&&sameContext(this.renderedContext,this.context)&&
      home?.dataset.mountScope===this.homeMountScope()&&!this.settingsOpen&&!this.accountOpen&&!this.monitorRunning;
    if(sameDetail&&this.editing(true))return;
    this.resourceRenderPending=undefined;
    this.render(pending==='device'||!!sameDetail);
  }

  private applyDeferredUpdates():void{
    if(this.disposed||this.workPaused)return;
    this.applyResourceRender();
    if(this.settingsRefreshPending){
      if(!this.settingsOpen)this.settingsRefreshPending=false;
      else if(!this.settingsEditing())this.render();
    }
    const previous=this.resourceInventoryPending;
    if(previous&&this.refreshHomeInventory(previous)){
      this.resourceInventoryPending=undefined;
      this.resourceCardsPending=false;
    }
    if(this.resourceCardsPending&&!this.resourceInventoryPending){
      this.resourceCardsPending=false;
      this.homeCardChanged();
      this.updateCardPresentationViews();
    }
    this.applyPeripheralChanges();
    if(this.resourceScenesPending){this.resourceScenesPending=false;this.updateHomeScenes();}
  }

  private observingSterilization():boolean {
    return this.currentDevice()?.model===dispenserModel&&this.dispenserView.page==='sterilization'&&!this._dispenserSterilization?.blocked&&!this._dispenserSterilization?.confirming&&!this._dispenserCommands?.pending&&!this.controlBusy&&this.propertyOps.pendingCount===0;
  }
  private observingSelfCheck():boolean{return this.currentDevice()?.model===dispenserModel&&this.dispenserView.page==='selfcheck'&&!this._dispenserSelfCheck?.blocked&&!this._dispenserSelfCheck?.confirming&&!this._dispenserCommands?.pending&&!this.controlBusy&&this.propertyOps.pendingCount===0;}
  private followBedMotion(context:DeviceContext,epoch:number):void {
    if(!cachedDetailViews||epoch!==this.panelEpoch||!sameContext(context,this.context)||!this.panel||
      !cachedDetailViews.bedControls(this.panel).axes.length)return;
    this.bedMotion=new cachedDetailViews.BedPositionWatch();
    this.schedulePanelRefresh();
  }
  private schedulePanelRefresh(resumed=false): void {
    if(this.disposed)return;
    if (this.panelRefreshTimer) clearTimeout(this.panelRefreshTimer);
    const bedDelay=this.bedMotion?.delay();
    if(bedDelay===undefined)this.bedMotion=undefined;
    if (this.backgroundPaused() || this.openingDevice || this.detailViewsFailed || !this.context || this.settingsOpen || this.accountOpen || this.monitorWall?.active) return;
    const device=this.currentDevice();
    if (device && routerPageEligible(device, this.panel) && this._router) {
      if (this._router.error?.retryable === false) return;
      const context = this.context;
      const epoch = this.panelEpoch;
      this.panelRefreshTimer = setTimeout(async () => {
        if (epoch !== this.panelEpoch || !sameContext(context, this.context) || this.backgroundPaused() || this.settingsOpen || this.accountOpen || this.monitorWall?.active) return;
        const current = this.currentDevice();
        if (current && routerPageEligible(current, this.panel)) await this.loadRouter(current, context);
        if (epoch === this.panelEpoch && sameContext(context, this.context)) this.schedulePanelRefresh();
      }, resumed ? remainingRefreshDelay(this._router.readAt, routerRefreshInterval) : routerRefreshInterval);
      return;
    }
    if (!this.panel) return;
    if(vacuumPageEligible(device,this.panel)||airerPageEligible(device,this.panel))return;
    if(device?.model!==fryerModel&&this._cooking?.actual&&cookingCategory(this.panel.specType))return;
    const purifierStatus=!!device&&applianceDetailCategory(device,this.panel)==='water-purifier';
    const ordinary=purifierStatus||!!device&&!dedicatedPage(device.model)&&!washerPageEligible(device,this.panel)&&!cameraPageEligible(device);
    // Keep reading late motor updates after the fast polling window. A focused
    // mode button isn't a draft, but an active slider interaction still is.
    const posture=['bed','mattress'].includes(capabilityCategory(this.panel.specType)??'');
    const passiveFocus=posture||this.panelIsCached&&steamFryerModel(this.panel)||this.kitchenCycleView==='runtime';
    const interval=bedDelay??(this.curtainMotion.moving||[...this.windowOpenerMotions.values()].some(motion=>motion.moving)
      ||this.observingSelfCheck()||this.observingSterilization()&&this.panel?.dispenser?.status===4?2_000:purifierStatus?3_000:ordinary?5_000:10_000);
    this.panelRefreshTimer = setTimeout(() => {
      if (this.settingsOpen||this.accountOpen||this.monitorWall?.active||this.editing(passiveFocus)&&!this.observingSterilization()&&!this.observingSelfCheck() || this._washerRuntimeCommands?.pending || this.washerRuntimeConfirmation || this.panelLoading || !this.currentDevice()?.online) this.schedulePanelRefresh();
      else void this.readProperties(true,ordinary||posture);
    }, resumed?remainingRefreshDelay(this.panelReadAt,interval):interval);
  }

  private async refreshDevices(automatic = false, manual = !automatic): Promise<void> {
    if (automatic&&this.backgroundPaused() || !this.snapshot || this.homeBusy) return;
    const { homeId, generation } = this.snapshot;
    const epoch = this.homeEpoch;
    this.homeBusy = true;
    try {
      const snapshot = await this.transport.refreshDevices(homeId, generation, manual);
      if (epoch !== this.homeEpoch || this.snapshot?.homeId !== homeId || this.snapshot.generation !== generation) return;
      if (snapshot.homeId !== homeId || snapshot.generation !== generation) throw new Error('家庭数据已变化，请重新选择家庭。');
      const previous=this.snapshot;this.snapshot = snapshot; this.homeBusy = false;
      if(snapshot.cloudPause)this.inventoryFailed(snapshot.cloudPause,false,automatic);
      else if(this.homeError){
        this.homeError=undefined;this.homeRetryAt=0;this.retryDirectory=false;
        this.syncInventoryRetry();
      }
      if(!automatic&&!snapshot.cloudPause&&snapshot.orderNotice)showToast(document.body,snapshot.orderNotice,false);
      if (this._router && this.context) {
        const activeDevice = this.currentDevice();
        if (activeDevice && routerPageEligible(activeDevice, this.panel)) {
          const prior = previous.devices.find(device => device.did === activeDevice.did);
          if (prior?.online !== activeDevice.online || prior?.sharedReadOnly !== activeDevice.sharedReadOnly
              || prior?.model !== activeDevice.model || prior?.specType !== activeDevice.specType) {
            this._router.close();
            this.schedulePanelRefresh(true);
          }
        }
      }
      const sharedRoomRemoved=this.roomId===SHARED_DEVICES_ROOM_ID&&!this.hasSharedRoom();
      if(sharedRoomRemoved)this.roomId='*';
      this.homeInventoryReadAt=Date.now();
      if(!snapshot.cloudPause){
        if(snapshot.devices.length&&(!automatic||this.preferences.view?.splitSwitches&&snapshot.devices.some(device=>device.controlServiceId!=null)))
          void this.loadHomeCards();
        void this.scenes.load();if(this.roomId==='@scenes')void this.scenes.loadEnvironment(this.sceneDevices());
      }
      if(this.context&&!snapshot.devices.some(device=>device.did===this.context?.did)){
        this.clearPanel();this.render();
      }else if(sharedRoomRemoved||this.settingsOpen)this.render();
      else{
        if(this.context&&this.renderedPanelDevice!==this.panelDeviceSignature()){
          if(this.workPaused||this.editing(true))this.resourceRenderPending??='device';
          else this.render(true);
        }
        this.resourceInventoryPending??=previous;
        this.applyDeferredUpdates();
      }
    } catch (error) {
      if (epoch !== this.homeEpoch) return;
      this.homeBusy=false;
      const failure=normalizeError(error);
      if(!automatic||cloudPaused(failure))this.inventoryFailed(failure,false,automatic);
      else this.handleSessionError(failure);
    } finally {
      if (epoch === this.homeEpoch) this.scheduleHomeRefresh();
    }
  }

  /** Background inventory reads keep unchanged cards, images and pointer owners mounted.
   * Changed device metadata rebinds that card so permissions/callbacks cannot go stale. */
  private refreshHomeInventory(previous:HomeSnapshot):boolean {
    const snapshot=this.snapshot;
    if(!snapshot||previous.homeId!==snapshot.homeId||previous.generation!==snapshot.generation)return true;
    if(this.deviceRoomOpen)return true;
    if(this.workPaused||this.context||this.pluginDeviceId||this.editing(true))return false;
    this.refreshGalleryDirectory();
    if(this.cameraGallery||this.monitorWall?.active){this.render();return true;}
    const home=this.root.querySelector<HTMLElement>('.home-screen');
    const content=home?.querySelector<HTMLElement>('.home-content');
    if(!home||!content||!this.preferences.view||this.homeContentLoading)return false;
    this.updateRoomTabs(home);
    // The scene dashboard has no device grid. Keep its charts mounted during
    // the inventory poll too, rather than falling back to a full workspace render.
    if(this.roomId==='@scenes'){this.homeCardChanged();return true;}
    let grid=content.querySelector<HTMLElement>(':scope > .device-grid');
    const empty=content.querySelector('.home-devices-empty');
    const devices=this.filteredDevices(),cameraCount=this.homeMonitorCount();
    this.chooseOverviewCards(devices);
    const peripheralIds=grid?this.gridCardIds(grid).filter(isPeripheralCardId):[];
    if(!devices.length&&cameraCount===undefined&&!peripheralIds.length){
      if(grid){
        const hadFocus=grid.contains(document.activeElement);
        grid.replaceWith(this.homeDevicesEmpty());
        if(hadFocus)content.focus({preventScroll:true});
      }else if(!empty)content.append(this.homeDevicesEmpty());
      if(this.usingOverview)this.syncOverview(home);
      return true;
    }
    if(!grid){grid=element('div',this.usingOverview?'device-grid overview-grid':'device-grid');if(empty)empty.replaceWith(grid);else content.append(grid);}
    const scrollTop=home.scrollTop;
    const active=document.activeElement instanceof HTMLElement&&grid.contains(document.activeElement)?document.activeElement:undefined;
    const focusedCard=active?.closest<HTMLElement>(deviceGridCardSelector),focusedDid=focusedCard&&deviceGridCardId(focusedCard);
    const focusedShortcut=active?.classList.contains('device-shortcut');
    let shortcut=grid.querySelector<HTMLElement>('.home-monitor-card');
    if(cameraCount!==undefined){if(!shortcut){shortcut=this.renderHomeMonitorCard(cameraCount);grid.prepend(shortcut);}else{
      const caption=shortcut.querySelector('.device-room'),text=this.homeMonitorCaption(cameraCount);
      if(caption&&caption.textContent!==text)caption.textContent=text;
    }}
    else{shortcut?.remove();shortcut=null;}
    const old=new Map([...grid.querySelectorAll<HTMLElement>(`:scope > ${deviceGridCardSelector}`)].map(node=>[deviceGridCardId(node),node]));
    const retained=new Map<string,HTMLElement>(peripheralIds.map(id=>[id,old.get(id)!]));
    if(shortcut)retained.set(homeMonitorCardId,shortcut);
    for(const device of devices){
      const previous=old.get(device.did),signature=JSON.stringify(device);
      const node=previous&&this.homeCardBindings.get(previous)===signature?previous:this.renderDeviceCard(device);
      if(previous&&node!==previous)preserveDeviceArtwork(previous,node);
      retained.set(device.did,node);
    }
    const kept=new Set(retained.values());
    for(const node of [...grid.children])if(!kept.has(node as HTMLElement)&&!node.classList.contains('overview-section'))node.remove();
    const order=this.homeGridOrder(devices.map(d=>d.did),peripheralIds);
    for(const node of retained.values())if(node.parentElement!==grid)grid.append(node);
    sizeDeviceGrid(grid,order);
    if(home.scrollTop!==scrollTop)home.scrollTop=scrollTop;
    if(active){
      const card=focusedDid?retained.get(focusedDid):undefined;
      const replacement=card?.matches('.home-monitor-card')?card:
        (focusedShortcut?card?.querySelector<HTMLElement>('.device-shortcut:not(:disabled)'):undefined)??card?.querySelector<HTMLElement>('.device-card-open');
      const target=active.isConnected?active:replacement??grid.parentElement;
      if(target&&document.activeElement!==target)target.focus({preventScroll:true});
    }
    this.homeCardChanged();return true;
  }

  private hasSharedRoom():boolean {
    return !!this.snapshot?.devices.some(device=>device.roomId===SHARED_DEVICES_ROOM_ID);
  }

  private homeRooms():{id:string;name:string}[]{
    const rooms=this.currentHome()?.rooms??[];
    return this.hasSharedRoom()?[...rooms,{id:SHARED_DEVICES_ROOM_ID,name:SHARED_DEVICES_ROOM_NAME}]:rooms;
  }

  private roomChoices():{id:string;name:string}[]{
    const local=this.peripheralPluginsInRoom(deviceTabId).size?[{id:deviceTabId,name:deviceTabName}]:[];
    if(!this.session?.loggedIn)return local;
    const key=roomTabOrderKey(this.session,this.selectedHomeId);
    const homeRooms=this.homeRooms(),rooms=orderedRooms(homeRooms.filter(room=>room.id!==SHARED_DEVICES_ROOM_ID),this.snapshot?.order);
    const devices=visibleHomeDevices(this.snapshot?.devices??[],!!this.preferences.view?.splitSwitches);
    const unassigned=this.roomId==='?'||devices.some(device=>!device.roomId||!homeRooms.some(room=>room.id===device.roomId));
    return this.roomTabOrder.project([{id:sceneTabId,name:'场景'},...local,{id:'*',name:'全屋'},...rooms,
      ...(unassigned?[{id:'?',name:'未分配'}]:[]),
      ...(this.hasSharedRoom()?[{id:SHARED_DEVICES_ROOM_ID,name:SHARED_DEVICES_ROOM_NAME}]:[])],key)
      .filter(room=>!this.roomTabOrder.isHidden(key,room.id));
  }

  private hiddenRooms(key?:string){
    const rooms=this.homeRooms();
    return [{id:deviceTabId,name:deviceTabName},...rooms,{id:'?',name:'未分配'}].filter(room=>this.roomTabOrder.isHidden(key,room.id));
  }

  private setRoomHidden(key:string|undefined,id:string,hidden:boolean):void{
    if(!key||key!==roomTabOrderKey(this.session,this.selectedHomeId)||!canHideRoomTab(id))return;
    this.closeDeviceMenu();
    this.roomTabOrder.setHidden(key,id,hidden);
    if(hidden&&(this.deviceRoomOpen?id===deviceTabId:id===this.roomId)){
      this.deviceRoomOpen=false;this.pluginDeviceId=undefined;this.roomId='*';
    }
    this.render();
    if(hidden)this.root.querySelector<HTMLElement>('.room-tab.active')?.focus({preventScroll:true});
  }

  private selectRoomTab(id:string):void{
    this.closeDeviceMenu();
    if(id===deviceTabId){this.openDevices();return;}
    this.deviceRoomOpen=false;this.pluginDeviceId=undefined;
    const changed=this.roomId!==id;
    this.roomId=id;this.render();
    if(changed&&this.usingOverview)this.root.querySelector<HTMLElement>('.home-overview')?.scrollTo(0,0);
    if(id===sceneTabId){void this.scenes.load();void this.scenes.loadEnvironment(this.sceneDevices());void this.refreshVisibleState();}
  }

  private bindRoomSwipe(main:HTMLElement,rooms:HTMLElement):void{
    const idle=()=>this.session?.loggedIn&&!this.disposed&&!this.logoutBusy&&!this.workPaused&&
      !this.context&&!this.pluginDeviceId&&!this.openingDevice&&!this.settingsOpen&&!this.cameraGallery&&
      !this.accountOpen&&!this.accountMenuOpen&&!this.homeMenuOpen&&!this.deviceMenu&&!this.feedback&&
      !this.monitorRunning&&!this.arrangement&&!this.drag.active&&!this.sceneDrag.active&&
      !rooms.hasAttribute('data-tab-gesture')&&!hasOpenDropdown()&&!document.fullscreenElement&&
      !document.querySelector('[aria-modal="true"],dialog[open]');
    bindHorizontalSwipe(main,target=>{
      if(!idle()||target.closest('.home-topbar,.room-tabs')||
        (target!==main&&!target.closest('.home-content')))return;
      const current=rooms.querySelector<HTMLElement>('.room-tab.active');
      if(!current)return;
      const epoch=this.loginEpoch,home=this.selectedHomeId;
      return delta=>{
        if(!idle()||epoch!==this.loginEpoch||home!==this.selectedHomeId||
           !rooms.contains(current)||!current.classList.contains('active'))return;
        const next=delta>0?current.nextElementSibling:current.previousElementSibling;
        const id=next instanceof HTMLElement?next.dataset.roomId:undefined;
        if(!id||!this.roomChoices().some(room=>room.id===id))return;
        if(this.startupMonitorTicket)this.cancelStartupMonitor();
        this.selectRoomTab(id);
        const active=this.root.querySelector<HTMLElement>('.room-tab.active');
        if(!active||active.dataset.roomId!==id)return;
        const strip=active.parentElement!;
        const tab=active.getBoundingClientRect(),box=strip.getBoundingClientRect();
        const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
        const offset=Math.min(0,tab.left-box.left)+Math.max(0,tab.right-box.right);
        if(offset)strip.scrollBy({left:offset,behavior:reduced?'instant':'smooth'});
        const content=this.root.querySelector<HTMLElement>('.home-content');
        if(content&&!reduced)content.animate([{translate:delta*24+'px 0',opacity:.82},{translate:'none',opacity:1}],
          {duration:200,easing:'cubic-bezier(.2,0,0,1)'});
      };
    });
  }

  private renderRoomTab(id:string,name:string):HTMLButtonElement{
    const tab=button(name,'room-tab',()=>this.selectRoomTab(id));
    const selected=id===deviceTabId?this.deviceRoomOpen:!this.deviceRoomOpen&&this.roomId===id;
    tab.dataset.roomId=id;tab.classList.toggle('active',selected);
    tab.dataset.focusKey='room-tab-'+id;
    const key=roomTabOrderKey(this.session,this.selectedHomeId);
    if(id!==sceneTabId&&key&&!this.usingOverview){
      tab.dataset.reorderable='true';
      tab.setAttribute('aria-keyshortcuts','Alt+ArrowLeft Alt+ArrowRight');
    }
    if(key&&canHideRoomTab(id)){
      tab.setAttribute('aria-haspopup','menu');
      tab.setAttribute('aria-expanded',String(this.deviceMenu?.kind==='room'&&this.deviceMenu.did===id));
      tab.addEventListener('contextmenu',event=>{
        event.preventDefault();this.openRoomMenu(id,event.clientX,event.clientY);
      });
      tab.addEventListener('keydown',event=>{
        if(event.key!=='ContextMenu'&&!(event.shiftKey&&event.key==='F10'))return;
        event.preventDefault();
        const {left,bottom}=tab.getBoundingClientRect();this.openRoomMenu(id,left,bottom);
      });
    }
    if(selected)tab.setAttribute('aria-current','true');
    return tab;
  }

  private updateRoomTabs(home:HTMLElement):void{
    const strip=home.querySelector<HTMLElement>('.room-tabs');if(!strip)return;
    const scroll=strip.scrollLeft,focused=document.activeElement instanceof HTMLElement&&strip.contains(document.activeElement)?document.activeElement:undefined;
    const old=new Map(Array.from(strip.querySelectorAll<HTMLElement>('.room-tab'),tab=>[tab.dataset.roomId,tab]));
    let anchor=strip.firstElementChild;
    for(const {id,name} of this.roomChoices()){
      const tab=old.get(id)??this.renderRoomTab(id,name);
      old.delete(id);
      if(tab.textContent!==name)tab.textContent=name;
      if(tab!==anchor)strip.insertBefore(tab,anchor);
      anchor=tab.nextElementSibling;
    }
    for(const tab of old.values())tab.remove();
    if(strip.scrollLeft!==scroll)strip.scrollLeft=scroll;
    if(focused&&document.activeElement!==focused)(focused.isConnected?focused:strip.querySelector<HTMLElement>('.room-tab.active'))?.focus({preventScroll:true});
  }

  private homeDevicesEmpty():HTMLElement{
    const empty=emptyState('暂无设备','可切换房间，或在设置中查看隐藏的设备。',null);
    empty.classList.add('home-devices-empty');return empty;
  }

  private pendingSettingsPage(): HTMLElement {
    const view=this.settingsView;
    const failed=this.failedSettingsView===view;
    if(!failed&&!this.renderingSettings){
      this.renderingSettings=loadSettingsModule().then(
        ()=>{},
        ()=>{this.failedSettingsView=view;},
      ).finally(()=>{
        this.renderingSettings=undefined;
        if(this.settingsOpen&&!this.disposed)this.render();
      });
    }
    const back=button('返回','settings-back',()=>{this.settingsOpen=false;this.render();},'back');
    back.setAttribute('aria-label','返回家庭');
    const content=failed
      ?element('div','settings-content',element('p','settings-empty','设置暂不可用'),
        button('重试','settings-action',()=>{this.failedSettingsView=undefined;this.render();}))
      :deviceLoading('设置',true);
    return element('main','settings-page',element('div','settings-layout',
      element('nav','settings-sidebar',back),element('div','settings-scroll',content)));
  }

  private renderWorkspace(): HTMLElement {
    this.scenesView.dispose();
    const orderKey=roomTabOrderKey(this.session,this.selectedHomeId);
    if(this.settingsOpen){
      if(!settingsRenderer)return this.pendingSettingsPage();
      const loading=this.homesLoading||this.homeContentLoading||this.homeBusy&&!this.snapshot||this.preferencesLoading;
      const homeAvailable=!!this.session?.loggedIn&&(loading||this.homes.length>0||!!this.homeError);
      const error=this.preferencesError||this.preferences.error;
      return settingsRenderer.settingsPage({plugins:this.plugins,pluginDeviceRooms:this.pluginDeviceRoomSettings(),application:{card:(category,view)=>this.application.card(category,view,this.homes,this.selectedHomeId)},homeAvailable,changed:()=>this.render(),view:this.settingsView,homeName:this.currentHome()?.name??'',devices:this.snapshot?.devices??[],monitorCatalog:this.monitorCatalog,monitorOrder:this.settingsView.category==='monitor'?this.monitorSettingsSorting():undefined,preferences:this.preferences.view?{...this.preferences.view,monitor:{...this.preferences.view.monitor,enabled:this.monitorRunning||!!this.detachedMonitor,excludedDeviceIds:this.preferences.view.monitor?.excludedDeviceIds??[]}}:undefined,loading,pending:this.preferences.pendingCount>0,error,homeRetry:!this.snapshot&&!!this.homeError,
      hiddenRooms:this.settingsView.category==='hidden'?this.hiddenRooms(orderKey):undefined,restoreRoom:id=>this.setRoomHidden(orderKey,id,false),
      monitorWindow:this.application.data?{separate:this.application.data.desktopOptions.monitorSeparateWindow,
        splitLenses:this.application.data.desktopOptions.monitorSplitLenses,opening:this.detachedMonitorBusy,saving:this.application.saving,
        change:value=>this.application.changeDesktopOption('monitorSeparateWindow',value),
        changeSplitLenses:value=>this.application.changeDesktopOption('monitorSplitLenses',value)}:undefined,
      back:()=>{this.clearMonitorSettingsReorder();leave(this.root.querySelector('.settings-page'),()=>{++this.monitorStartEpoch;this.settingsOpen=false;this.render();});},retry:()=>this.retryHomeSettings(),change:change=>this.changePreferences(change),artwork:device=>this.deviceArtwork(device)});
    }
    const main = element('main', 'home-screen');
    let afterScroll:ReturnType<typeof setTimeout>|undefined;
    main.addEventListener('scroll',()=>{
      clearTimeout(afterScroll);
      afterScroll=setTimeout(()=>{
        if(main.isConnected&&!this.deviceRoomOpen&&!this.context&&!this.drag.active&&!this.sceneDrag.active)void this.refreshVisibleState(true);
      },180);
    },{passive:true});
    main.dataset.homeCardsReady=String(!!this.homeCards);main.dataset.quickPending=String(this.homeCardOps.pendingCount+this.propertyOps.pendingCount);
    main.dataset.mountScope=this.homeMountScope();
    main.inert=!!this.context||!!this.pluginDeviceId;
    main.dataset.localPending=String(this.preferences.pendingCount);main.dataset.localPreferencesReady=String(!!this.preferences.view);
    const top = element('div', 'home-topbar');
    const account = button('', 'home-account', () => { this.accountMenuOpen = !this.accountMenuOpen; this.homeMenuOpen=false;this.deviceMenu=undefined;this.render();if(this.accountMenuOpen)this.root.querySelector<HTMLButtonElement>('.account-menu button')?.focus({preventScroll:true}); });
    account.setAttribute('aria-label', '小米账号');
    account.setAttribute('aria-haspopup','menu');account.setAttribute('aria-expanded',String(this.accountMenuOpen));if(this.accountMenuOpen)account.setAttribute('aria-controls','account-actions-menu');
    if(this.profileError)account.setAttribute('aria-description','账号资料暂时不可用');
    account.append(this.accountAvatar('home-account-avatar'));
    const picker = button(this.currentHome()?.name ?? (this.homesLoading ? '正在加载家庭' : '我的家庭'), 'home-title', () => { this.homeMenuOpen = !this.homeMenuOpen; this.render();if(this.homeMenuOpen)this.root.querySelector<HTMLButtonElement>('.home-menu .chosen,.home-menu button')?.focus({preventScroll:true}); });
    picker.append(officialIcon('home:dropdown'));picker.setAttribute('aria-haspopup','menu'); picker.setAttribute('aria-expanded', String(this.homeMenuOpen));if(this.homeMenuOpen)picker.setAttribute('aria-controls','home-switcher-menu');
    for(const [trigger,selector]of [[picker,'.home-menu'],[account,'.account-menu']]as const)trigger.addEventListener('keydown',event=>{if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();event.stopPropagation();if(trigger.getAttribute('aria-expanded')!=='true')trigger.click();this.root.querySelector<HTMLButtonElement>(`${selector} .chosen,${selector} button`)?.focus({preventScroll:true});}});
    if(this.session?.loggedIn){
      top.append(picker);
      if(this.snapshot&&this.homeError&&!this.deviceRoomOpen)top.append(this.inventoryRetryButton());
      top.append(account);
    }
    else top.append(element('h1','home-title peripheral-room-title',deviceTabName),
      button('返回登录','button button-small button-secondary',()=>this.leaveDevices()));
    main.append(top);
    if(this.accountMenuOpen)main.append(dropdownMenu({
      label:'账号菜单',className:'account-menu',id:'account-actions-menu',
      items:[
        {value:'settings',label:'设置',className:'account-menu-item',focusKey:'account-menu-settings'},
        {value:'profile',label:'个人信息',className:'account-menu-item',focusKey:'account-menu-profile'},
        {value:'theme',label:document.documentElement.dataset.theme==='dark'?'切换浅色模式':'切换深色模式',className:'account-menu-item',focusKey:'overview-theme'}
      ],
      choose:value=>{
        this.accountMenuOpen=false;
        if(value==='theme'){
          selectAppearance(document.documentElement.dataset.theme==='dark'?'light':'dark');
          main.querySelector('.account-menu')?.remove();
          account.setAttribute('aria-expanded','false');account.removeAttribute('aria-controls');
          account.focus({preventScroll:true});return;
        }
        if(value==='settings'){this.settingsView=createSettingsViewState();this.monitorSettingsReturn=undefined;this.settingsOpen=true;}
        else this.accountOpen=true;
        this.render();
      },
      dismiss:()=>{this.accountMenuOpen=false;this.render();this.root.querySelector<HTMLButtonElement>('.home-account')?.focus({preventScroll:true});}
    }));
    if(this.homeMenuOpen)main.append(dropdownMenu({label:'切换家庭',className:'home-menu',id:'home-switcher-menu',selection:true,items:this.homes.map(home=>({value:home.id,label:homeChoiceLabel(home),selected:home.id===this.selectedHomeId,className:'home-choice',focusKey:`home-choice-${home.id}`})),choose:value=>{this.homeMenuOpen=false;void this.selectHome(value,true);},dismiss:()=>{this.homeMenuOpen=false;this.render();this.root.querySelector<HTMLButtonElement>('.home-title')?.focus({preventScroll:true});}}));
    const rooms = element('nav', 'room-tabs'); rooms.setAttribute('aria-label', '房间');
    rooms.append(...this.roomChoices().map(({id,name})=>this.renderRoomTab(id,name)));
    if(!this.usingOverview)bindScrollStrip(rooms,orderKey?{
      menu:(id,x,y)=>this.openRoomMenu(id,x,y),
      save:ids=>{
        if(rooms.isConnected&&roomTabOrderKey(this.session,this.selectedHomeId)===orderKey)this.roomTabOrder.save(orderKey,ids);
      },
      ended:()=>{
        if(this.pendingRoomTabRender===rooms){this.pendingRoomTabRender=undefined;if(rooms.isConnected)this.render();}
        else this.applyDeferredUpdates();
      },
    }:undefined);
    main.append(rooms);
    this.bindRoomSwipe(main,rooms);
    const content = element('div', 'home-content');
    content.tabIndex=0;
    const peripherals=this.peripheralPluginsInRoom();
    if(this.deviceRoomOpen){
      content.setAttribute('aria-label','设备列表');
      const cards=this.renderPeripheralCards(peripherals);
      if(cards.length)content.append(element('div','device-grid peripheral-grid',...cards));
      else if(peripherals.size&&!this.plugins.scanned&&!this.plugins.error)content.append(deviceLoading('设备',true));
      main.append(content);return main;
    }
    content.setAttribute('aria-label',this.roomId==='@scenes'?'家庭场景':'设备列表');
    if(this.snapshot&&this.roomId!==SHARED_DEVICES_ROOM_ID&&this.preferences.view&&!this.homeContentLoading)content.append(this.renderSceneShortcuts());
    content.append(...this.homeFeedback());
    if (this.homeContentLoading || (!this.snapshot&&(this.homesLoading||this.homeBusy)) || this.preferencesLoading) content.append(loading(this.homesLoading?'正在获取家庭…':this.homeContentLoading?'正在加载家庭…':this.preferencesLoading?'正在读取本地设置…':'正在获取设备…'));
    else if (!this.homes.length && !this.homeError) {
      const empty = emptyState('暂无可访问的家庭', '请确认米家 App 中同一账号的家庭和共享权限。', 'home'); empty.append(button('重新获取', 'button button-secondary', () => { void this.loadHomes(undefined,true); }, 'refresh')); content.append(empty);
    } else if (!this.snapshot && this.homeError) {
      content.append(element('div','empty-state',button('重试','button button-secondary',()=>this.retryInventory(),'refresh')));
    } else if (!this.preferences.view && this.snapshot) {
      if(!this.preferencesError)content.append(loading('正在读取本地设置…'));
    }
    else if(this.roomId==='@scenes')content.append(this.renderHomeScenes());
    else {
      const devices=this.filteredDevices();
      this.chooseOverviewCards(devices);
      const cameraCount=this.homeMonitorCount();
      const peripheralCards=this.renderPeripheralCards(peripherals);
      if(devices.length||cameraCount!==undefined||peripheralCards.length){
        const cards=new Map(devices.map(device=>[device.did,this.renderDeviceCard(device)]));
        for(const card of peripheralCards)cards.set(deviceGridCardId(card),card);
        if(cameraCount!==undefined)cards.set(homeMonitorCardId,this.renderHomeMonitorCard(cameraCount));
        const order=this.homeGridOrder(devices.map(device=>device.did),peripheralCards.map(deviceGridCardId));
        content.append(element('div','device-grid',...order.map(id=>cards.get(id))));
      }else content.append(this.homeDevicesEmpty());
    }
    main.append(content);
    if(this.session?.loggedIn&&this.snapshot&&this.preferences.view&&!this.homeContentLoading&&!this.preferencesLoading){
      const layout=overviewButton('layout',this.usingOverview?'切换到自由排列':'切换到全屋概览',()=>this.switchHomeLayout());
      if(this.usingOverview){
        mountOverview(main,top,content,rooms,picker,account,layout,()=>{
          this.accountMenuOpen=false;this.homeMenuOpen=false;
          this.settingsView=createSettingsViewState();this.monitorSettingsReturn=undefined;this.settingsOpen=true;this.render();
        });
        this.syncOverview(main);
      }else top.insertBefore(layout,account);
    }
    return main;
  }

  private homeFeedback():HTMLElement[]{
    const items:HTMLElement[]=[];
    if (this.uiNotice) items.push(notice(this.uiNotice));
    const preferenceError=this.preferencesError??this.preferences.error;
    if(preferenceError)items.push(button('重试','button button-small button-secondary',()=>{void this.loadPreferences();}));
    for(const item of items)item.dataset.homeFeedback='';
    return items;
  }

  private syncHomeFeedback(home:HTMLElement):void{
    const content=home.querySelector('.home-content');
    if(!content||this.deviceRoomOpen)return;
    home.dataset.localPending=String(this.preferences.pendingCount);
    home.dataset.localPreferencesReady=String(!!this.preferences.view);
    const previous=[...content.querySelectorAll(':scope > [data-home-feedback]')];
    const next=this.homeFeedback();
    if(previous.length===next.length&&previous.every((node,index)=>node.isEqualNode(next[index])))return;
    const anchor=content.querySelector(':scope > :is(.device-grid,.home-devices-empty,.scene-dashboard)');
    for(const node of previous)node.remove();
    for(const node of next)content.insertBefore(node,anchor);
  }

  private renderAccount(): HTMLElement {
    const box = element('section', 'account-dialog'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '小米账号');
    const close = button('', 'icon-button', () => leave(box,()=>{this.accountOpen = false; this.render();}), 'close');
    close.dataset.focusKey='account-close';
    const logout = button(this.logoutBusy ? '正在退出…' : '退出登录', 'button button-primary', () => { this.accountOpen = false; void this.logout(); }, 'logout'); logout.disabled = this.logoutBusy;
    logout.dataset.focusKey='account-logout';
    box.append(element('div', 'account-heading', element('h2', '', '小米账号'), close), this.accountAvatar('account-avatar'), element('p','account-display-name',this.accountProfile?.displayName??'小米用户'),element('p', '', this.session?.userId ? `ID ${this.session.userId}` : '已登录'), element('p', 'field-help', `地区：${regions.find(([value]) => value === this.session?.region)?.[1] ?? this.session?.region}`), logout);
    const backdrop=element('div','modal-backdrop',box);dismissOnBackdrop(backdrop,()=>{if(!this.logoutBusy){this.accountOpen=false;this.render();this.root.querySelector<HTMLButtonElement>('.home-account')?.focus({preventScroll:true});}});
    return backdrop;
  }
  private clearMonitorSettingsReorder():void{
    const reorder=this.monitorSettingsReorder;this.monitorSettingsReorder=undefined;
    reorder?.cancel();
  }
  private retryHomeSettings():void{
    if(this.snapshot)void this.loadPreferences();
    else if(this.homeError)this.retryInventory();
    else if(this.selectedHomeId)void this.selectHome(this.selectedHomeId);
    else void this.loadHomes();
  }
  private resetLocalView(preserveSettings=false):void{
    this.clearMonitorSettingsReorder();
    this.closeDeviceMenu();
    this.deviceRoomOpen=false;this.pluginDeviceId=undefined;
    this.cameraGallery?.dispose();this.cameraGallery=undefined;
    this.disposeCardPresentations();
    this.homeContentLoading=false;
    this.scenePicker?.close();this.scenePicker=undefined;this.sceneDrag.cancel();
    this.scenes.reset();this.scenesView.dispose();
    this.devicePreviewCache.clear();
    this.monitorWall?.close();this.monitorRunning=false;++this.monitorStartEpoch;this.monitorExitLatch=false;
    this.monitorHome=undefined;this.monitorHomeSwitching=false;
    this.propertyOps.reset();this.propertyContexts.clear();this.deviceSends.clear();this.confirmedPanels.clear();this.confirmedPanelVersions.clear();this.recentPanel.values.clear();for(const motion of this.curtainMotions.values())motion.reset();this.curtainMotions.clear();this.curtainMotion.reset();this.homeCardsPropertyReadVersion=0;this.operationNoticeRevision=0;
    this.homeCards=undefined;this.homeCardsRequest=undefined;this.homeCardOps.reset();this.homeCardsReadVersion=0;
    this.homeCardsReadAt=0;this.homeInventoryReadAt=0;this.resourceInventoryPending=undefined;
    this.arrangement=undefined;document.body.classList.remove('home-is-arranging');
    this.drag.cancel();this.deferredRender=false;this.preferences.reset();this.preferencesLoading=false;this.preferencesError=undefined;
    if(!preserveSettings){
      this.settingsOpen=false;this.settingsView=createSettingsViewState();this.monitorSettingsReturn=undefined;
    }
    this.accountMenuOpen=false;this.deviceMenu=undefined;
  }
  private async loadPreferences():Promise<void>{
    const snapshot=this.snapshot,epoch=this.homeEpoch;
    if(!snapshot||this.preferences.pendingCount)return;
    this.preferences.reset();this.preferencesLoading=true;this.preferencesError=undefined;this.render();
    try{
      const view=await this.transport.homePreferences(snapshot.homeId,snapshot.generation);
      if(epoch!==this.homeEpoch||snapshot.homeId!==this.snapshot?.homeId||snapshot.generation!==this.snapshot?.generation)return;
      this.preferences.reset(view);
    }catch(error){
      if(epoch!==this.homeEpoch||snapshot.homeId!==this.snapshot?.homeId||snapshot.generation!==this.snapshot?.generation)return;
      this.preferencesError=normalizeError(error);
      if(isSessionError(this.preferencesError))this.handleSessionError(this.preferencesError);
      else if(this.preferencesError.kind!=='staleContext')showToast(document.body,this.preferencesError.message,false);
    }finally{if(epoch===this.homeEpoch&&snapshot.homeId===this.snapshot?.homeId&&snapshot.generation===this.snapshot?.generation){this.preferencesLoading=false;this.render();}}
  }
  private preferenceChanged(change?:PreferenceChange):void{
    if(change?.operation==='setCardSize'){
      if(change.roomId!==this.roomId&&!this.preferences.error)return;
      if(this.arrangement?.roomId===change.roomId&&this.snapshot?.homeId===this.arrangement.homeId&&this.snapshot.generation===this.arrangement.generation)this.arrangement.sizes[change.did]=cardSizeForRoom(this.preferences.view,change.roomId,change.did);
      const updated=this.updateHomeCardSizes();if(updated&&!this.preferences.error)return;
    }
    this.render();
  }
  /** Size saves update existing cards. Acknowledgements leave their animations intact. */
  private updateHomeCardSizes():boolean{
    const view=this.preferences.view,grid=this.root.querySelector<HTMLElement>('.home-content > .device-grid:not(.peripheral-grid)');
    if(!view||!grid||!this.snapshot||this.renderedHomeId!==this.snapshot.homeId||this.context||this.settingsOpen||this.accountOpen||this.workPaused||this.drag.active||this.sceneDrag.active||!this.arrangement&&this.root.querySelector('.home-screen .notice-error'))return false;
    const changes=new Map<HTMLElement,CardSize>();
    for(const card of grid.querySelectorAll<HTMLElement>(':scope > .device-card:not(.peripheral-card)')){
      const size=this.visibleCardSize(card.dataset.deviceId!,view);
      if(card.dataset.cardSize!==size)changes.set(card,size);
    }
    if(changes.size){
      if(!grid.clientWidth)return false;
      for(const [card,size] of changes){
        if(size!=='large'||!this.templateCards)continue;
        const device=this.deviceIndex.find(this.snapshot.devices,card.dataset.deviceId);
        if(device&&!monitorEligible(device))expectCardTemplate(card);
      }
      sizeDeviceGrid(grid,this.arrangement?.order,changes);
      this.scheduleCameraCards();
      const state=this.templateCards;
      if(state){
        clearTimeout(state.timer);
        // Resolve camera ownership first, without the scroll observer's debounce.
        queueMicrotask(()=>void this.refreshCardPresentations(state));
      }
    }
    return true;
  }
  private async refreshDetachedMonitor():Promise<void>{
    const request=++this.detachedMonitorRequest;
    try{
      const label=await api.detachedMonitorStatus();
      if(this.disposed||request!==this.detachedMonitorRequest||label===this.detachedMonitor)return;
      if(!label&&this.detachedMonitor)this.cancelStartupMonitor();
      this.detachedMonitor=label;
      this.feedbackGuide?.refresh();
      if(this.settingsOpen&&this.settingsView.category==='monitor')this.render();
    }catch{/* A failed status read leaves the last confirmed window state visible. */}
  }
  private refreshGalleryDirectory():void{
    if(this.snapshot&&this.preferences.view?.cameraGroupAllHomes&&!this.preferences.view.homeMonitorHidden&&this.roomId==='*'&&!this.accountOpen&&!this.settingsOpen&&!this.monitorRunning)
      this.monitorCatalog.loadIfDue();
  }
  private galleryMembers(allHomes:boolean):GalleryCamera[]{
    const snapshot=this.snapshot,home=this.currentHome();
    if(!home||!snapshot)return [];
    if(!allHomes)return snapshot.devices.filter(monitorEligible).map(device=>({device,home,context:{homeId:home.id,generation:snapshot.generation,did:device.did}}));
    const view=this.monitorCatalog.data;
    if(!view)return [];
    return cameraGroupMembers(view).map(({home,device})=>({home,device,catalogScope:view.scope,
      context:{homeId:home.id,generation:view.generation,did:device.did}}));
  }
  private homeMonitorCount():number|undefined {
    if(this.roomId!=='*'||!this.preferences.view||this.preferences.view.homeMonitorHidden||!this.snapshot)return;
    if(this.preferences.view.cameraGroupAllHomes){
      const data=this.monitorCatalog.data;
      if(!data)return 0;
      const count=cameraGroupMembers(data).length;
      return (count>0||data.incomplete)?count:undefined;
    }
    return this.snapshot.devices.filter(monitorEligible).length||undefined;
  }
  private homeGridOrder(deviceIds:readonly string[]=this.filteredDevices().map(device=>device.did),peripheralIds:readonly string[]=[]):string[]{
    const view=this.preferences.view;
    const saved=view?.roomOrders[this.roomId]??[];
    const inventory=this.snapshot?.devices??[],split=view?.splitSwitches??false;
    const order=mergeRoomCardOrder(deviceIds,peripheralIds,peripheralIds.length?projectDeviceOrder(saved,inventory,split):[]);
    if(!view||this.homeMonitorCount()===undefined)return order;
    const position=view.homeMonitorPosition??0;
    if(position===0)return [homeMonitorCardId,...order];
    // The saved index counts all devices, including filtered cards. Project the
    // preceding IDs through the same group and split rules as the device order.
    const preceding=new Set(projectDeviceOrder(saved.slice(0,position),inventory,split));
    const index=order.findIndex(id=>!preceding.has(id));
    order.splice(index<0?order.length:index,0,homeMonitorCardId);
    return order;
  }
  private homeMonitorCaption(count:number):string {
    return this.preferences.view?.cameraGroupAllHomes&&(!this.monitorCatalog.data||this.monitorCatalog.data.incomplete)
      ?'全部摄像机':'全部摄像机('+count+')';
  }
  private renderHomeMonitorCard(count:number):HTMLElement {
    const card=button('','home-monitor-card',()=>{
      if(this.arrangement){this.toggleArrangementCard(homeMonitorCardId);return;}
      const home=card.closest<HTMLElement>('.home-screen');
      if(!home||this.homeMonitorCount()===undefined||this.cameraGallery)return;
      this.homeScrollTop=this.root.querySelector('.home-screen')?.scrollTop??0;
      this.roomsScrollLeft=this.root.querySelector('.room-tabs')?.scrollLeft??0;
      this.cameraGallery=new CameraGallery(home,!!this.preferences.view?.cameraGroupAllHomes,
        ()=>this.closeCameraGallery(),()=>{void this.monitorCatalog.load(true);},()=>this.openGalleryMonitor());
      this.render();
    });
    card.dataset.focusKey='home-monitor-card';
    card.dataset.cardSize='medium';
    card.append(element('span','device-card-content',
      element('span','device-card-top',element('span','device-artwork',officialIcon('home:camera-group'))),
      element('span','device-card-label',
        element('strong','home-monitor-card-title',this.preferences.view?.cameraGroupAllHomes?'全屋监控':'摄像机'),element('small','device-room',this.homeMonitorCaption(count)))));
    const selected=element('span','device-select-indicator',officialIcon('home:selected'));
    selected.setAttribute('aria-hidden','true');card.append(selected);
    this.cardPress.bind(card,homeMonitorCardId);
    const menu=(x:number,y:number)=>{
      if(this.arrangement)return;
      this.closeDeviceMenu();
      this.deviceMenu={kind:'home-monitor',did:'',x:Math.max(8,Math.min(x,innerWidth-188)),y};
      const menu=this.renderDeviceMenu();this.root.append(menu);
      menu.style.top=Math.max(8,Math.min(y,innerHeight-menu.getBoundingClientRect().height-8))+'px';
      this.root.querySelector<HTMLButtonElement>('.device-context-menu button')?.focus({preventScroll:true});
    };
    this.drag.bind(card,homeMonitorCardId,this.preferences.view?.dragLocked!==false,menu);
    card.addEventListener('contextmenu',event=>{event.preventDefault();menu(event.clientX,event.clientY);});
    card.addEventListener('keydown',event=>{
      if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){
        event.preventDefault();const bounds=card.getBoundingClientRect();menu(bounds.left+bounds.width/2,bounds.top+bounds.height/2);
      }else this.moveHomeCardByKey(event,card);
    });
    return card;
  }
  private closeCameraGallery():void{
    this.cameraGallery?.dispose();
    this.cameraGallery=undefined;
    this.render();
    this.root.querySelector<HTMLElement>('.home-monitor-card')?.focus({preventScroll:true});
  }
  private async openGalleryMonitor():Promise<void>{
    const gallery=this.cameraGallery,snapshot=this.snapshot,scope=this.application.data?.scope;
    if(!gallery||!snapshot||!this.session?.loggedIn)return;
    this.cancelStartupMonitor();
    const unavailable=()=>showToast(document.body,'无法打开监控窗口，请重试。',false);
    if(!scope){unavailable();return;}
    const target:StartupMonitorTarget=gallery.allHomes?{scope,allHomes:true}:{scope,homeId:snapshot.homeId};
    const result=await this.launchDetachedMonitor(target,true);
    if(this.cameraGallery!==gallery)return;
    if(result==='opened')this.closeCameraGallery();
    else if(result==='unavailable')unavailable();
  }
  private async launchDetachedMonitor(target:StartupMonitorTarget,explicitTarget=false,ticket?:string):Promise<'opened'|'unavailable'|'handled'>{
    if(this.detachedMonitorBusy)return 'handled';
    this.detachedMonitorBusy=true;
    this.feedbackGuide?.interrupt();
    if(this.settingsOpen)this.render();
    try{
      const opened=await api.openDetachedMonitor(target,explicitTarget,ticket);
      if(ticket&&this.startupMonitorTicket!==ticket)return 'handled';
      if(opened)await this.refreshDetachedMonitor();
      return opened?'opened':'unavailable';
    }catch(error){
      const failure=normalizeError(error);
      if(isSessionError(failure))void this.verifySessionExpiry();
      else if(!this.disposed&&failure.kind!=='staleContext')showToast(document.body,failure.message,false);
      return 'handled';
    }finally{
      this.detachedMonitorBusy=false;
      this.feedbackGuide?.refresh();
      if(!this.disposed&&this.settingsOpen)this.render();
    }
  }
  private async stopDetachedMonitor(label:string):Promise<void>{
    this.cancelStartupMonitor();
    if(this.detachedMonitorBusy)return;
    this.detachedMonitorBusy=true;this.render();
    try{await api.closeDetachedMonitor(label);}
    catch(error){if(!this.disposed)showToast(document.body,normalizeError(error).message,false);}
    finally{this.detachedMonitorBusy=false;if(!this.disposed&&this.settingsOpen)this.render();}
  }
  private async beginMonitor(allHomes=this.preferences.view?.monitorAllHomes??false,
    {ticket,fullscreen=false,explicitTarget=false}:{ticket?:string;fullscreen?:boolean;explicitTarget?:boolean}={}):Promise<void>{
    this.feedbackGuide?.interrupt();
    if(!ticket)this.cancelStartupMonitor();
    const epoch=++this.monitorStartEpoch;
    const session=this.session;
    const current=()=>!this.disposed&&epoch===this.monitorStartEpoch&&this.session===session&&!!session?.loggedIn&&(!ticket||this.startupMonitorTicket===ticket);
    const scope=this.application.data?.scope,homeId=this.snapshot?.homeId;
    if(!ticket&&scope&&session?.loggedIn&&!this.monitorWall?.active&&(this.application.data?.desktopOptions.monitorSeparateWindow||this.detachedMonitor)){
      const target=allHomes?{scope,allHomes:true}as const:homeId?{scope,homeId}:undefined;
      if(target&&(await this.launchDetachedMonitor(target,explicitTarget))!=='unavailable')return;
      if(!current())return;
    }
    if(allHomes){
      this.syncMonitorOrderAccount();await this.monitorCatalog.load();
      const split=this.application.data?.desktopOptions.monitorSplitLenses===true;
      if(epoch!==this.monitorStartEpoch||!this.monitorCatalog.data||
        !selectedMonitorMembers(this.monitorCatalog.data,undefined,undefined,split).length)return;
    }else{
      const preferences=this.preferences.view,split=this.application.data?.desktopOptions.monitorSplitLenses===true;
      const excluded=preferences?.monitor?.excludedDeviceIds??[];
      if(!preferences||!this.snapshot?.devices.some(device=>monitorEligible(device)&&monitorCameraSelected(device,excluded,split)))return;
    }
    if(!current())return;
    try{this.monitorModule??=await import('./ui/monitor-wall');}catch{if(epoch===this.monitorStartEpoch){this.uiNotice={tone:'error',title:'监控暂时无法加载，请重试。'};this.render();}return;}
    if(!current())return;
    if(ticket&&(!await invoke<boolean>('desktop_claim_startup_monitor',{ticket}).catch(()=>false)||!current()))return;
    this.monitorWall??=new this.monitorModule.MonitorWall(()=>this.exitMonitor(),error=>{
      const failure=normalizeError(error);
      if(failure.kind==='monitorWindowOpen'){this.exitMonitor();void this.refreshDetachedMonitor();}
      else if(failure.kind==='startupMonitorCancelled'&&this.monitorRunning){this.monitorRunning=false;this.monitorWall?.close();this.render();}
      else if(isSessionError(failure))void this.verifySessionExpiry();
    });
    this.monitorWall.setStartupTicket(ticket);
    this.monitorWall.setPaused(this.monitorBackground(),this.resourcePaused||document.hidden);
    this.monitorHome=undefined;this.monitorHomeSwitching=false;
    this.monitorExitLatch=false;this.monitorAllActive=allHomes;this.monitorRunning=true;
    if(this.settingsOpen){captureSettingsView(this.root,this.settingsView);this.monitorSettingsReturn=this.settingsView;}else this.monitorSettingsReturn=undefined;
    this.settingsOpen=false;this.clearPanel();this.render();
    if(fullscreen){
      await this.monitorModule.settleMonitorWindow();
      if(current()&&this.monitorWall.active)await setNativeFullscreen(true).catch(()=>{});
    }
  }
  private async switchMonitorHome(homeId:string|null):Promise<void>{
    const wall=this.monitorWall,epoch=this.monitorStartEpoch,account=this.application.data?.scope;
    if(!account||!wall?.active||!wall.canSwitchHome||this.monitorHomeSwitching||
      (homeId===null?!this.monitorAllActive:!this.homes.some(home=>home.id===homeId)))return;
    const current=()=>epoch===this.monitorStartEpoch&&wall.active&&this.application.data?.scope===account;
    this.monitorHomeSwitching=true;this.render();
    try{
      const catalog=await readMonitorCatalog(false,homeId??undefined);
      if(current()&&wall.canSwitchHome&&catalog.scope===account&&this.monitorOrdering.reconcile(catalog))this.monitorHome={id:homeId,catalog};
    }catch(error){
      if(!current())return;
      const failure=normalizeError(error);
      if(isSessionError(failure))void this.verifySessionExpiry();
      else showToast(this.root,failure.message,false);
    }finally{
      if(epoch===this.monitorStartEpoch){this.monitorHomeSwitching=false;this.render();}
    }
  }
  private changePreferences(change:PreferenceChange):void{
    if(change.operation==='setMonitorEnabled'){
      if(change.value)void this.beginMonitor();
      else if(this.detachedMonitor)void this.stopDetachedMonitor(this.detachedMonitor);
      else{this.cancelStartupMonitor();++this.monitorStartEpoch;this.monitorRunning=false;this.monitorExitLatch=true;this.monitorWall?.close();}
      this.render();return;
    }
    if(change.operation==='setMonitorAllHomes'){++this.monitorStartEpoch;if(change.value)this.monitorCatalog.data=undefined;}
    this.preferencesError=undefined;this.deviceMenu=undefined;this.preferences.change(change);
  }
  private exitMonitor(returnToSettings=true):void {
    const refreshCatalog=this.monitorAllActive||this.preferences.view?.monitorAllHomes;
    this.cancelStartupMonitor();++this.monitorStartEpoch;this.monitorRunning=false;this.monitorAllActive=false;
    this.monitorHome=undefined;this.monitorHomeSwitching=false;
    void setNativeFullscreen(false);this.monitorExitLatch=true;this.monitorWall?.close();
    if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
    if(!returnToSettings){this.monitorSettingsReturn=undefined;return;}
    this.settingsView=this.monitorSettingsReturn??createSettingsViewState('monitor');
    this.monitorSettingsReturn=undefined;this.settingsOpen=true;
    void this.loadPreferences();if(refreshCatalog)void this.monitorCatalog.load();
    this.render();
  }
  private beginArrangement(id:string,sceneId?:string,pointerDrag=false):boolean{
    if(this.usingOverview)return false;
    const view=this.preferences.view,snapshot=this.snapshot;
    if(view?.dragLocked||this.preferences.pendingCount||this.context||this.pluginDeviceId||this.settingsOpen||this.sceneDrag.active)return false;
    if(!this.arrangement){
      const grid=this.root.querySelector<HTMLElement>('.home-content > .device-grid');
      const visible=grid?this.gridCardIds(grid):[];
      if(!sceneId&&!visible.includes(id))return false;
      const roomId=this.deviceRoomOpen?deviceTabId:this.roomId;
      const localOrderKey=this.deviceRoomOpen?this.peripheralOrderKey():undefined;
      let all:string[],sizes:Record<string,CardSize>={},sceneOriginal:string[]=[],sceneHidden:string[]=[];
      if(localOrderKey){
        if(sceneId)return false;
        all=[...new Set([...this.readPeripheralOrder(localOrderKey),...visible])];
      }else{
        if(!view||!snapshot)return false;
        const peripherals=[...new Set([...visible.filter(isPeripheralCardId),...(view.roomOrders[roomId]??[]).filter(isPeripheralCardId)])];
        const devices=localDevices(snapshot.devices,snapshot.order,this.homeRooms(),roomId,view,true);
        all=this.homeGridOrder(devices.map(device=>device.did),peripherals);
        sizes=Object.fromEntries(devices.map(({did})=>[did,cardSizeForRoom(view,roomId,did)]));
        sceneOriginal=this.visibleSceneTasks().map(scene=>scene.id);
        sceneHidden=[...(view.sceneShortcuts?.[roomId]?.hiddenSceneIds??[])];
      }
      this.arrangement={sizes,homeId:snapshot?.homeId??'',generation:snapshot?.generation??0,roomId,original:visible,order:[...visible],all,selected:new Set(),sceneOriginal,sceneOrder:[...sceneOriginal],sceneHidden,sceneSelected:new Set(),localOrderKey};
    }
    if(sceneId){if(!this.arrangement.sceneOrder.includes(sceneId))return false;this.arrangement.sceneSelected.add(sceneId);}
    else{if(!this.arrangement.order.includes(id))return false;this.arrangement.selected.add(id);}
    this.homeMenuOpen=false;this.accountMenuOpen=false;this.deviceMenu=undefined;this.updateArrangementChrome(pointerDrag);return true;
  }
  private toggleArrangementCard(id:string):void{
    const selection=this.arrangement?.selected;
    if(!selection||!this.arrangement?.order.includes(id))return;
    if(selection.has(id))selection.delete(id);else selection.add(id);
    this.updateArrangementChrome();
  }
  private moveHomeCardByKey(event:KeyboardEvent,card:HTMLElement):void{
    if(card.dataset.dragLocked!=='false'||!event.altKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();
    const grid=card.closest('.device-grid');
    if(!grid)return;
    const cards=[...grid.querySelectorAll<HTMLElement>(`:scope > ${deviceGridCardSelector}`)];
    cards.sort((left,right)=>Number(left.dataset.visualOrder)-Number(right.dataset.visualOrder));
    const target=cards[cards.indexOf(card)+(event.key==='ArrowLeft'?-1:1)];
    if(!target)return;
    this.drag.moveByKeyboard(card,deviceGridCardId(target));
  }
  private bindWorkspaceCard(card:HTMLElement,id:string,open:()=>void,peripheral=false):void{
    this.cardPress.bind(card,id);
    const locked=this.usingOverview||(this.deviceRoomOpen?this.preferences.view?.dragLocked===true:this.preferences.view?.dragLocked!==false);
    this.drag.bind(card,id,locked,(x,y)=>this.openDeviceMenu(id,x,y,peripheral));
    card.addEventListener('contextmenu',event=>{event.preventDefault();this.openDeviceMenu(id,event.clientX,event.clientY,peripheral);});
    card.addEventListener('keydown',event=>{
      if(event.target===card&&['Enter',' '].includes(event.key)){event.preventDefault();open();return;}
      if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){
        event.preventDefault();const rect=card.getBoundingClientRect();this.openDeviceMenu(id,rect.x+rect.width/2,rect.y+rect.height/2,peripheral);
      }else this.moveHomeCardByKey(event,card);
    });
  }
  private beginSceneArrangement(id:string):boolean{return !this.drag.active&&this.visibleSceneTasks().some(s=>s.id===id)&&this.beginArrangement('',id);}
  private sceneShortcutLayout():SceneShortcutLayout{
    if(this.arrangement)return {sceneIds:this.arrangement.sceneOrder,hiddenSceneIds:this.arrangement.sceneHidden};
    const saved=this.preferences.view?.sceneShortcuts?.[this.roomId];
    return this.usingOverview?overviewScenes(this.scenes.scenes,this.roomId,saved):saved??{sceneIds:[],hiddenSceneIds:[]};
  }
  private visibleSceneTasks(){return visibleSceneShortcuts(this.scenes.scenes,this.roomId,this.sceneShortcutLayout());}
  private readonly sceneShortcutBindings=new WeakMap<Element,string>();
  private sceneShortcutSignature():string{
    const tasks=this.visibleSceneTasks();
    if(!tasks.length&&!this.usingOverview&&(this.roomId==='*'||this.roomId==='@scenes'))return this.roomId;
    return JSON.stringify([this.roomId,this.usingOverview&&this.scenes.scenes.length>tasks.length,this.preferences.view?.dragLocked!==false,this.scenes.error?.message,
      tasks.map(scene=>[scene,!!this.scenes.taskStates.get(scene.id)?.pending])]);
  }
  private saveSceneShortcutLayout(layout:SceneShortcutLayout):void{
    if(this.arrangement){this.arrangement.sceneOrder=visibleSceneShortcuts(this.scenes.scenes,this.roomId,layout).map(s=>s.id);this.arrangement.sceneHidden=layout.hiddenSceneIds;this.arrangement.sceneSelected.clear();this.refreshSceneShortcuts();this.updateArrangementChrome();}
    else this.changePreferences({operation:'setSceneShortcuts',roomId:this.roomId,...layout});
  }
  private renderSceneShortcuts():HTMLElement{
    const state=this.arrangement,locked=this.usingOverview||this.preferences.view?.dragLocked!==false;
    const host=sceneShortcuts(this.scenes,this.roomId,{layout:this.sceneShortcutLayout(),order:state?.sceneOrder,arranging:!!state,selected:state?.sceneSelected,
      activate:scene=>{if(this.arrangement){const selected=this.arrangement.sceneSelected;selected.has(scene.id)?selected.delete(scene.id):selected.add(scene.id);this.updateArrangementChrome();}else void this.scenes.run(scene);},
      bind:(card,scene)=>{this.sceneDrag.bind(card,scene.id,locked,(x,y)=>this.openSceneMenu(scene.id,x,y));card.addEventListener('contextmenu',event=>{event.preventDefault();this.openSceneMenu(scene.id,event.clientX,event.clientY);});card.addEventListener('keydown',event=>{if(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10'){event.preventDefault();const r=card.getBoundingClientRect();this.openSceneMenu(scene.id,r.x+r.width/2,r.y+r.height/2);}else if(!locked&&event.altKey&&['ArrowLeft','ArrowRight'].includes(event.key)){event.preventDefault();const ids=this.arrangement?.sceneOrder??this.visibleSceneTasks().map(s=>s.id),index=ids.indexOf(scene.id),target=ids[index+(event.key==='ArrowLeft'?-1:1)];if(target)this.sceneDrag.moveByKeyboard(card,target);}});},
      add:state?()=>this.openScenePicker():undefined
    });
    if(this.usingOverview&&this.roomId!==sceneTabId)
      decorateScenes(host,this.scenes.scenes.length>this.visibleSceneTasks().length,()=>this.openScenePicker());
    if(!state)this.sceneShortcutBindings.set(host,this.sceneShortcutSignature());
    return host;
  }
  private refreshSceneShortcuts():void{const host=this.root.querySelector('.home-screen .scene-shortcuts');if(host&&!this.sceneDrag.active)host.replaceWith(this.renderSceneShortcuts());}
  private openSceneMenu(id:string,x:number,y:number):void{
    if(this.arrangement||!this.visibleSceneTasks().some(s=>s.id===id))return;this.drag.cancel();this.sceneDrag.cancel();this.closeDeviceMenu();this.accountMenuOpen=false;this.homeMenuOpen=false;
    this.root.querySelector('.account-menu')?.remove();this.root.querySelector('.home-menu')?.remove();
    this.deviceMenu={kind:'scene',did:id,x:Math.max(8,Math.min(x,innerWidth-188)),y:Math.max(8,Math.min(y,innerHeight-65))};this.root.append(this.renderDeviceMenu());this.root.querySelector<HTMLButtonElement>('.device-context-menu button:not(:disabled)')?.focus({preventScroll:true});
  }
  private openScenePicker():void{
    const snapshot=this.snapshot;if(!snapshot||this.scenePicker?.open||!this.sceneDrag.settleLanding()||!this.drag.settleLanding())return;
    const roomId=this.roomId,epoch=this.homeEpoch,visible=this.visibleSceneTasks().map(s=>s.id),ids=new Set(visible);
    const picker=sceneShortcutPicker(this.scenes.scenes.filter(s=>!ids.has(s.id)),orderedRooms(this.currentHome()?.rooms??[],this.snapshot?.order),added=>{if(epoch!==this.homeEpoch||this.snapshot?.homeId!==snapshot.homeId||this.snapshot.generation!==snapshot.generation||roomId!==this.roomId)return;this.saveSceneShortcutLayout(addSceneShortcuts(this.sceneShortcutLayout(),this.visibleSceneTasks().map(s=>s.id),added));},()=>{if(this.scenePicker===picker)this.scenePicker=undefined;if(this.deferredRender&&!this.arrangement){this.deferredRender=false;this.render();}},this.scenes.loading);
    this.scenePicker=picker;this.root.append(picker);picker.showModal();
  }
  private deferArrangeShortcuts=false;
  private updateArrangementChrome(pointerDrag=false):void{
    this.updateCardPresentationViews();
    this.syncCameraCards();
    const state=this.arrangement;if(!state)return;
    document.body.classList.add('home-is-arranging');
    const home=this.root.querySelector('.home-screen');home?.classList.add('is-arranging');
    for(const button of this.root.querySelectorAll<HTMLButtonElement>('.home-topbar button,.room-tabs button'))button.disabled=true;
    for(const card of this.root.querySelectorAll<HTMLElement>(`.home-content > .device-grid > ${deviceGridCardSelector}`)){
      const selected=state.selected.has(deviceGridCardId(card));card.classList.toggle('arrange-selected',selected);card.setAttribute('aria-pressed',String(selected));
      card.setAttribute('aria-label',`${card.querySelector('h3,.home-monitor-card-title')?.textContent??'设备'}，${selected?'已选中':'未选中'}`);
    }
    const shortcuts=state.localOrderKey?null:this.root.querySelector<HTMLElement>('.scene-shortcuts');
    // Keep the held task mounted: replacing its section would lose pointer capture.
    this.deferArrangeShortcuts=!!shortcuts&&(pointerDrag||this.drag.active)&&!shortcuts.querySelector('.scene-add');
    if(shortcuts&&!this.deferArrangeShortcuts){
      if(!shortcuts.querySelector('.scene-add')){const add=this.renderSceneShortcuts().querySelector('.scene-add');if(add)shortcuts.append(add);}
      shortcuts.hidden=false;shortcuts.classList.add('scene-shortcuts-arranging');sizeSceneShortcuts(shortcuts);
      for(const card of shortcuts.querySelectorAll<HTMLElement>('.scene-task')){const selected=state.sceneSelected.has(card.dataset.sceneId!);card.classList.toggle('arrange-selected',selected);const button=card.querySelector<HTMLButtonElement>('.scene-task-open');if(button){button.disabled=false;button.setAttribute('aria-pressed',String(selected));}}
    }
    let toolbar=this.root.querySelector<HTMLElement>('.home-arrange-toolbar');
    if(!toolbar){
      const cancel=button('','arrange-toolbar-button',()=>this.finishArrangement(false));cancel.append(officialIcon('home:arrange-cancel'));cancel.setAttribute('aria-label','取消排列');
      const done=button('','arrange-toolbar-button',()=>this.finishArrangement(true));done.append(officialIcon('home:arrange-done'));done.setAttribute('aria-label','完成排列');
      const count=element('span','arrange-selection-count');count.setAttribute('aria-live','polite');
      toolbar=element('div','home-arrange-toolbar',cancel,count,done);toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','设备排列');this.root.append(toolbar);
    }
    toolbar.querySelector('.arrange-selection-count')!.textContent=`已选择${state.selected.size+state.sceneSelected.size}`;
  }
  private finishArrangement(save:boolean):void{
    const state=this.arrangement;if(!state)return;
    const ids=save&&this.arrangementIsCurrent(state)?mergeVisibleOrder(state.all,state.original,state.order):undefined;
    const sceneChanged=JSON.stringify({sceneIds:state.sceneOrder,hiddenSceneIds:state.sceneHidden})!==JSON.stringify({sceneIds:state.sceneOriginal,hiddenSceneIds:this.preferences.view?.sceneShortcuts?.[state.roomId]?.hiddenSceneIds??[]});

    this.arrangement=undefined;document.body.classList.remove('home-is-arranging');this.drag.cancel();this.sceneDrag.cancel();this.root.querySelector('.home-arrange-toolbar')?.remove();
    if(state.localOrderKey){
      if(ids){
        this.peripheralOrders.set(state.localOrderKey,ids);
        try{localStorage.setItem(state.localOrderKey,JSON.stringify(ids));}catch{/* Keep the order for this session. */}
      }
      this.render();
      return;
    }
    const view=this.preferences.view;
    const sizes=Object.fromEntries(Object.entries(state.sizes).filter(([id,size])=>size!==cardSizeForRoom(view,state.roomId,id)));
    if(ids&&(Object.keys(sizes).length||state.order.some((id,index)=>id!==state.original[index])||sceneChanged)){
      const monitorPosition=ids.indexOf(homeMonitorCardId);
      this.changePreferences({
        operation:'setCardLayout',roomId:state.roomId,deviceIds:ids.filter(id=>id!==homeMonitorCardId),cardSizes:sizes,
        ...(monitorPosition>=0?{homeMonitorPosition:monitorPosition}:{}),
        ...(sceneChanged?{scenes:{sceneIds:state.sceneOrder,hiddenSceneIds:state.sceneHidden}}:{})
      });
    }
    this.render();
  }
  private openDeviceMenu(did:string,x:number,y:number,peripheral=false):void{
    if(!this.drag.settleLanding()||!this.sceneDrag.settleLanding())return;
    if(peripheral){
      if(this.arrangement||!isPeripheralCardId(did)||!this.widgetSupport.supported||!this.snapshot)return;
    }else if(!this.preferences.view||!this.filteredDevices().some(d=>d.did===did))return;
    this.drag.cancel();this.closeWorkspaceMenus();
    this.deviceMenu={did,kind:peripheral?'peripheral':undefined,x:Math.max(8,Math.min(x,innerWidth-188)),y:Math.max(8,y)};
    this.root.append(this.renderDeviceMenu());
    const menu=this.root.querySelector<HTMLElement>('.device-context-menu')!;menu.style.top=`${Math.max(8,Math.min(y,innerHeight-menu.getBoundingClientRect().height-8))}px`;
    this.root.querySelector<HTMLButtonElement>('.device-context-menu button:not(:disabled):not([hidden])')?.focus({preventScroll:true});
    const current=this.deviceMenu,snapshot=this.snapshot;
    if(!this.usingOverview&&!peripheral&&snapshot&&this.visibleCardSize(did)!=='large'){
      void this.transport.homeCardLargeAvailable(snapshot.homeId,snapshot.generation,did).then(available=>{
        if(this.deviceMenu!==current||this.snapshot?.homeId!==snapshot.homeId||this.snapshot?.generation!==snapshot.generation)return;
        current.large=available;
        const active=this.root.querySelector<HTMLElement>('.device-context-menu');if(!active)return;
        showLargeCardChoice(active,available);active.style.top=`${Math.max(8,Math.min(y,innerHeight-active.getBoundingClientRect().height-8))}px`;
      }).catch(()=>{});
    }
  }
  private closeWorkspaceMenus():void{
    this.closeDeviceMenu();this.accountMenuOpen=false;this.homeMenuOpen=false;
    this.root.querySelector('.account-menu')?.remove();this.root.querySelector('.home-menu')?.remove();
    for(const toggle of this.root.querySelectorAll('.home-account,.home-title'))toggle.setAttribute('aria-expanded','false');
  }
  private roomTab(id:string){return this.root.querySelector<HTMLButtonElement>(`.room-tab[data-room-id="${CSS.escape(id)}"]`);}
  private openRoomMenu(id:string,x:number,y:number):void{
    if(this.arrangement||this.root.querySelector('.room-tabs[data-tab-gesture]')||!roomTabOrderKey(this.session,this.selectedHomeId)||
      !canHideRoomTab(id)||!this.roomChoices().some(room=>room.id===id))return;
    this.closeWorkspaceMenus();
    this.deviceMenu={kind:'room',did:id,x:Math.max(8,Math.min(x,innerWidth-188)),y:Math.max(8,y)};
    const menu=this.renderDeviceMenu();this.root.append(menu);
    menu.style.top=`${Math.max(8,Math.min(y,innerHeight-menu.getBoundingClientRect().height-8))}px`;
    this.roomTab(id)?.setAttribute('aria-expanded','true');
    menu.querySelector('button')?.focus({preventScroll:true});
  }
  private closeDeviceMenu(restoreFocus=false):void{
    const wasOpen=!!this.deviceMenu;
    if(this.deviceMenu?.kind==='room'){
      const tab=this.roomTab(this.deviceMenu.did);
      tab?.setAttribute('aria-expanded','false');
      if(restoreFocus)tab?.focus({preventScroll:true});
    }
    if(restoreFocus&&this.deviceMenu?.kind==='peripheral'){
      this.root.querySelector<HTMLElement>(`.peripheral-card[data-layout-id="${CSS.escape(this.deviceMenu.did)}"] .device-card-open`)?.focus({preventScroll:true});
    }
    if(restoreFocus&&this.deviceMenu?.kind==='home-monitor')this.root.querySelector<HTMLButtonElement>('.home-monitor-card')?.focus({preventScroll:true});
    this.deviceMenu=undefined;this.root.querySelector('.device-context-menu')?.remove();
    if(wasOpen)this.feedbackGuide?.refresh();
  }
  private renderDeviceMenu():HTMLElement{
    const current=this.deviceMenu!,menu=element('div','device-context-menu');menu.setAttribute('role','menu');menu.setAttribute('aria-label','设备选项');
    menu.style.left=`${current.x}px`;menu.style.top=`${current.y}px`;cardMenuKeys(menu,()=>this.closeDeviceMenu(true));
    if(current.kind==='room'){
      const key=roomTabOrderKey(this.session,this.selectedHomeId);
      menu.setAttribute('aria-label','房间选项');
      const hide=button('隐藏房间','account-menu-item',()=>this.setRoomHidden(key,current.did,true));
      hide.dataset.focusKey='hide-room';hide.setAttribute('role','menuitem');menu.append(hide);return menu;
    }
    if(current.kind==='home-monitor'){
      const all=!!this.preferences.view?.cameraGroupAllHomes;
      menu.setAttribute('aria-label',all?'全屋监控选项':'摄像机选项');
      const monitor=button('监控模式','account-menu-item',()=>{
        this.closeDeviceMenu();
        void this.beginMonitor(all,{explicitTarget:true});
      });
      monitor.setAttribute('role','menuitem');menu.append(monitor);
      const toggle=button(all?'切换到当前家庭':'切换到全屋监控','account-menu-item',()=>this.changePreferences({operation:'setCameraGroupAllHomes',value:!all}));
      toggle.setAttribute('role','menuitem');menu.append(toggle);
      const hide=button('仅在全屋隐藏','account-menu-item',()=>this.changePreferences({operation:'setHomeMonitorHidden',value:true}));
      hide.setAttribute('role','menuitem');menu.append(hide);return menu;
    }
    if(current.kind==='scene'){menu.setAttribute('aria-label','自动化选项');const hide=button('隐藏','account-menu-item',()=>{const layout=removeSceneShortcuts(this.sceneShortcutLayout(),[current.did]);this.closeDeviceMenu();this.saveSceneShortcutLayout(layout);});hide.setAttribute('role','menuitem');menu.append(hide);return menu;}
    if(current.kind==='peripheral'){this.appendDesktopPinAction(menu,current.did);return menu;}
    if(this.usingOverview){
      const edit=button('切换到自由排列','account-menu-item',()=>this.switchHomeLayout(current.did));
      edit.setAttribute('role','menuitem');menu.append(edit);
    }else{
      const roomId=this.roomId,selected=this.visibleCardSize(current.did);
      menu.append(cardSizeMenu(selected,size=>{
        this.closeDeviceMenu();if(this.roomId!==roomId||size===selected)return;
        this.changePreferences({operation:'setCardSize',roomId,did:current.did,size});
      },undefined,current.large));
    }
    if(this.arrangement)return menu;
    const homeHidden=this.preferences.view?.homeHiddenDeviceIds?.includes(current.did)??false;
    const home=button(homeHidden?'在全屋中显示':'仅在全屋隐藏','account-menu-item',()=>this.changePreferences({operation:'setHomeHidden',did:current.did,hidden:!homeHidden}));home.setAttribute('role','menuitem');
    const hide=button('隐藏设备','account-menu-item',()=>this.changePreferences({operation:'setHidden',did:current.did,hidden:true}));hide.setAttribute('role','menuitem');menu.append(home,hide);
    this.appendDesktopPinAction(menu,current.did);
    return menu;
  }
  private appendDesktopPinAction(menu:HTMLElement,did:string){
    if(this.widgetSupport.supported){
      const pinned=this.widgetSupport.pins.find(p=>p.did===did&&(isPeripheralCardId(did)||p.homeId===this.snapshot?.homeId));
      const pin=button(pinned?'取消固定到桌面':'固定到桌面','account-menu-item',()=>{
        const snapshot=this.snapshot;this.closeDeviceMenu();if(!snapshot)return;
        void (pinned?desktopWidgets.unpin(pinned.id):desktopWidgets.pin({homeId:snapshot.homeId,generation:snapshot.generation,did})).then(()=>this.refreshWidgetSupport()).catch(error=>{if(this.snapshot===snapshot)showToast(document.body,normalizeError(error).message,false);});
      });pin.setAttribute('role','menuitem');pin.disabled=!pinned&&this.widgetSupport.enabledDisplays===0;menu.append(pin);
    }
  }
  private filteredDevices(): Device[] {
    const preferences=this.preferences.view;
    return preferences?localDevices(this.snapshot?.devices??[],this.snapshot?.order,this.homeRooms(),this.roomId,preferences,false,this.homeCards?.cards):[];
  }
  private sceneDevices(cards=this.homeCards?.cards):Device[]{
    const preferences=this.preferences.view;
    return preferences?localDevices((this.snapshot?.devices??[]).filter(device=>device.roomId!==SHARED_DEVICES_ROOM_ID),this.snapshot?.order,this.currentHome()?.rooms??[],'*',{...preferences,splitSwitches:true},false,cards):[];
  }
  private renderHomeScenes():HTMLElement{
    const devices=this.sceneDevices(),cards=devices.map(d=>this.displayedHomeCard(d)).filter((c):c is HomeCardEntry=>!!c);
    return this.scenesView.render({devices,rooms:orderedRooms(this.currentHome()?.rooms??[],this.snapshot?.order),cards,state:this.scenes});
  }
  private updateHomeScenes():void{
    if(!this.snapshot||this.settingsOpen||this.homeContentLoading)return;
    if(this.workPaused){this.resourceScenesPending=true;return;}
    if(this.usingOverview)this.syncOverview(this.root.querySelector('.home-overview'));
    if(this.scenePicker?.open){const visible=new Set(this.visibleSceneTasks().map(scene=>scene.id));updateSceneShortcutPicker(this.scenePicker,this.scenes.scenes.filter(scene=>!visible.has(scene.id)),orderedRooms(this.currentHome()?.rooms??[],this.snapshot.order),this.scenes.loading);}
    if(this.arrangement){
      if(!this.sceneDrag.active){this.arrangement.sceneOrder=this.visibleSceneTasks().map(scene=>scene.id);this.refreshSceneShortcuts();}
      this.updateArrangementChrome();return;
    }
    if(this.sceneDrag.active||this.scenePicker?.open)return;
    const active=document.activeElement instanceof HTMLElement?document.activeElement:undefined;
    const focusKey=active?.closest<HTMLElement>('[data-focus-key]')?.dataset.focusKey;
    const shortcuts=this.root.querySelector('.home-screen .scene-shortcuts');
    if(shortcuts&&this.sceneShortcutBindings.get(shortcuts)!==this.sceneShortcutSignature())shortcuts.replaceWith(this.renderSceneShortcuts());
    const page=this.root.querySelector('.home-screen .scene-dashboard');
    if(page&&this.roomId==='@scenes'){const next=this.renderHomeScenes();if(next!==page)page.replaceWith(next);}
    if(active&&!active.isConnected&&focusKey)this.root.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(focusKey)}"]:not(:disabled)`)?.focus({preventScroll:true});
  }
  private writeSceneDevice(device:Device,intent:HomeCardIntent):void{
    this.activateHomeCard(device,intent);
  }

  private async loadHomeCards(idsToRefresh?:string[]):Promise<void>{
    const snapshot=this.snapshot;if(!snapshot)return;
    const epoch=this.homeEpoch;
    const current=()=>epoch===this.homeEpoch&&this.snapshot?.homeId===snapshot.homeId&&this.snapshot.generation===snapshot.generation;
    // A viewport batch cannot stand in for a manual refresh or a different room.
    while(this.homeCardsRequest?.homeId===snapshot.homeId&&this.homeCardsRequest.generation===snapshot.generation){
      const active=this.homeCardsRequest;
      if(!active.ids||idsToRefresh?.every(id=>active.ids!.has(id)))return active.promise;
      try{await active.promise;}catch(error){
        const failure=normalizeError(error);
        if(cloudPaused(failure)||isSessionError(failure))return;
      }
      if(!current()||this.disposed)return;
    }
    if(!idsToRefresh)this.scheduleCardPresentations(true);
    const version=this.homeCardOps.version,propertyVersion=this.propertyOps.version;
    const request={homeId:snapshot.homeId,generation:snapshot.generation,ids:idsToRefresh&&new Set(idsToRefresh),promise:Promise.resolve()};
    this.homeCardsRequest=request;
    request.promise=(async()=>{
      try{
        const report=await this.transport.homeCards(snapshot.homeId,snapshot.generation,idsToRefresh);
        if(!current())return;
        if(report.homeId!==snapshot.homeId||report.generation!==snapshot.generation)throw Error('快捷状态与当前家庭不匹配。');
        const devices=this.snapshot!.devices,ids=new Set(devices.map(device=>device.did));
        const superseded=(did:string)=>{const op=this.homeCardOps.get(did);return !!op&&(op.pending||op.settledRevision>version);};
        const statuses=new Map((this.homeCards?.statuses??[]).filter(status=>ids.has(status.did)).map(status=>[status.did,status]));
        const cards=new Map((this.homeCards?.cards??[]).filter(card=>ids.has(card.did)).map(card=>[card.did,card]));
        const latest=new Set<string>();
        for(const status of report.statuses??[]){const old=statuses.get(status.did);if(ids.has(status.did)&&!superseded(status.did)&&(status.revision??0)>=(old?.revision??0)){statuses.set(status.did,retainConfirmedStatus(old,status));latest.add(status.did);}}
        const reported=new Set(report.cards.map(card=>card.did));
        const statusesByDid=new Map(report.statuses?.map(status=>[status.did,status]));
        for(const did of latest)if(!reported.has(did)){cards.delete(did);this.switchGroups.get(did)?.dispose();this.switchGroups.delete(did);}
        for(const card of report.cards){
          const old=cards.get(card.did),status=statusesByDid.get(card.did);
          if(ids.has(card.did)&&!superseded(card.did)&&(!status||latest.has(card.did))&&(card.group?.revision??Infinity)>=(old?.group?.revision??0)){cards.set(card.did,card);latest.add(card.did);}
        }
        for(const device of devices)if(!device.online){if(statuses.delete(device.did)||cards.has(device.did))latest.add(device.did);cards.delete(device.did);}
        this.homeCards={...report,cards:[...cards.values()],statuses:[...statuses.values()]};this.homeCardsReadVersion=version;this.homeCardsPropertyReadVersion=propertyVersion;
        if(this.usingOverview&&this.roomId!==sceneTabId){
          this.chooseOverviewCards(this.filteredDevices());
          this.updateHomeCardSizes();
        }
        this.homeCardsReadAt=Date.now();
        this.homeCardChanged(latest,true);
      }catch(error){
        if(!current())return;
        const failure=normalizeError(error);
        if(cloudPaused(failure)&&!this.homeBusy&&!this.homeError){
          this.inventoryFailed(failure,false,true);
          this.scheduleHomeRefresh();
        }else this.handleSessionError(failure);
        if(idsToRefresh)throw error;
      }
      finally{if(this.homeCardsRequest===request)this.homeCardsRequest=undefined;}
    })();
    return request.promise;
  }
  private displayedHomeCard(device:Device):HomeCardEntry|undefined{
    const card=this.cardIndex.find(this.homeCards?.cards,device.did);if(!card)return;
    if(card.group)return this.switchGroupSession(card)?.display;
    const external=this.widgetIntents.get(device.did);if(external&&!this.homeCardOps.get(device.did)?.pending&&!this.propertyOps.get(this.operationKey(device.did,card.binding.siid,card.binding.piid))?.pending)return cardDisplay(card,device,external,true);
    if(card.kind==='power'){const key=this.operationKey(device.did,card.binding.siid,card.binding.piid),op=this.propertyOps.get(key);if(op){const state=this.propertyOps.display(key,card.selected,this.homeCardsPropertyReadVersion);return cardDisplay(card,device,state.value===true?'on':state.value===false?'off':undefined,!!state.phase);}}
    if(card.kind==='curtain'&&device.model==='xiaomi.curtain.acn009'){const op=this.propertyOps.get(this.operationKey(device.did,2,5));if(op?.pending)return {...card,selected:Number(op.target)>0,action:'pause'};}
    const state=this.homeCardOps.display(card.did,cardReportedIntent(card),this.homeCardsReadVersion);
    return cardDisplay(card,device,state.value,!!state.phase);
  }
  private activateHomeCard(device:Device,intent:HomeCardIntent):void{
    const card=this.displayedHomeCard(device);
    if(!card?.enabled||this.arrangement||this.context||!this.snapshot)return;
    this.uiNotice=undefined;
    if(card.group){if(intent==='on'||intent==='off')this.switchGroupSession(card)?.write(intent==='on');return;}
    if(card.kind==='power'){
      if(!['on','off'].includes(intent))return;
      const key=this.operationKey(device.did,card.binding.siid,card.binding.piid);
      this.propertyContexts.set(key,{context:{homeId:this.snapshot.homeId,generation:this.snapshot.generation,did:device.did},homeEpoch:this.homeEpoch,homePower:true,homeCamera:cameraPageEligible(device)&&!isCloudDoorbell(device.model)});
      this.propertyOps.setActive(true);this.propertyOps.write(key,intent==='on',this.cardIndex.find(this.homeCards?.cards,device.did)?.selected??false);return;
    }
    if(card.kind==='curtain'&&device.model==='xiaomi.curtain.acn009'){const key=this.operationKey(device.did,2,5);if(intent==='pause'){this.curtainMotions.get(JSON.stringify({homeId:this.snapshot.homeId,generation:this.snapshot.generation,did:device.did}))?.pause();this.propertyOps.cancel(key,false);this.homeCardOps.write(device.did,'pause',null);}else{this.propertyContexts.set(key,{context:{homeId:this.snapshot.homeId,generation:this.snapshot.generation,did:device.did},homeEpoch:this.homeEpoch,homeCurtain:true});const actual=numericValue(findProperty(this.confirmedPanels.get(device.did),['curtain'],['current-position']));this.propertyOps.write(key,intent==='open'?100:0,actual??(card.selected?100:0));const c={homeId:this.snapshot.homeId,generation:this.snapshot.generation,did:device.did},motionKey=JSON.stringify(c),motion=this.curtainMotions.get(motionKey)??new CurtainMotion();this.curtainMotions.set(motionKey,motion);motion.update(motionKey,{position:actual??(card.selected?100:0),target:intent==='open'?100:0,journey:numericValue(findProperty(this.confirmedPanels.get(device.did),['curtain'],['whole-journey-time'])),pending:true,revision:this.propertyOps.get(key)?.revision});return;}}
    this.homeCardOps.write(device.did,intent,cardReportedIntent(card));
  }

  private homeCardChanged(affected?:ReadonlySet<string>,refreshed=false):void{
    // Card-only broadcasts cannot change settings or account UI. In particular,
    // waking a widget must not replace an unsubmitted settings input.
    if(this.settingsOpen||this.accountOpen||this.deviceRoomOpen)return;
    if(this.workPaused){this.resourceCardsPending=true;return;}
    if(this.homeContentLoading)return;
    if(this.drag.active||this.sceneDrag.active){this.deferredRender=true;return;}
    if(this.roomId!=='@scenes'&&this.preferences.view?.splitSwitches&&!this.context&&!this.settingsOpen&&!this.arrangement){
      const grid=this.root.querySelector('.home-content > .device-grid:not(.peripheral-grid)');
      if(grid){
        const current=[...grid.querySelectorAll<HTMLElement>(':scope > .device-card:not(.peripheral-card)')].map(card=>card.dataset.deviceId).sort();
        const next=this.filteredDevices().map(device=>device.did).sort();
        if(current.length!==next.length||current.some((id,index)=>id!==next[index])){
          this.resourceInventoryPending??=this.snapshot;this.applyDeferredUpdates();return;
        }
      }else if(this.filteredDevices().length&&this.root.querySelector('.home-screen')){
        this.resourceInventoryPending??=this.snapshot;this.applyDeferredUpdates();return;
      }
    }
    let regroup=false;
    const settled=this.homeCardOps.lastSettled;
    if(settled&&settled.settledRevision>this.homeCardNoticeRevision){
      this.homeCardNoticeRevision=settled.settledRevision;
      if(settled.outcome==='rejected')this.uiNotice=undefined;
    }
    for(const card of this.root.querySelectorAll<HTMLElement>('.device-grid > .device-card:not(.peripheral-card)')){
      if(affected&&!affected.has(card.dataset.deviceId??''))continue;
      const device=this.deviceIndex.find(this.snapshot?.devices,card.dataset.deviceId);if(!device)continue;
      const state=this.displayedHomeCard(device),operation=this.homeCardOps.get(device.did);
      updateDeviceCaption(card,this.deviceCardCaption(device));
      if(card.classList.contains('has-template-readings')||card.dataset.overviewKind==='curtain'&&card.classList.contains('has-card-template')){
        const session=this.templateCards?.sessions.get(device.did);
        updateCardControls(card,session?.presentation,(id,value)=>session?.write(id,value),!this.arrangement,
          this.statusIndex.find(this.homeCards?.statuses,device.did));
      }
      card.classList.toggle('is-active',cardActive(state,device));
      card.dataset.shortcutPending=String(!!operation?.pending);
      if(this.usingOverview&&updateOverviewCard(card,device,state))regroup=true;
      const old=card.querySelector('.device-status');
      if(old)updateHomeShortcut(old,device,state,!!operation?.pending||!!(state?.kind==='power'&&this.propertyOps.get(this.operationKey(device.did,state.binding.siid,state.binding.piid))?.pending),intent=>this.activateHomeCard(device,intent));
    }
    const home=this.root.querySelector<HTMLElement>('.home-screen');
    if(home){home.dataset.homeCardsReady=String(!!this.homeCards);home.dataset.quickPending=String(this.homeCardOps.pendingCount+this.propertyOps.pendingCount);}
    if(this.usingOverview&&this.roomId!==sceneTabId){
      if(regroup||refreshed||!affected)this.syncOverview(home,regroup);
    }else this.updateHomeScenes();
  }
  private async homeCardRequest(did:string,value:Json,read:boolean):Promise<PropertyReply>{
    const snapshot=this.snapshot,epoch=this.homeEpoch;
    if(!snapshot)throw {kind:'staleContext',message:'家庭已经切换。'};
    const context={homeId:snapshot.homeId,generation:snapshot.generation,did};
    const current=()=>epoch===this.homeEpoch&&this.snapshot?.homeId===context.homeId&&this.snapshot.generation===context.generation;
    try{
      const result=await(read?this.transport.confirmHomeCard(context,value as HomeCardIntent):this.transport.changeHomeCard(context,value as HomeCardIntent));
      if(!current())throw {kind:'staleContext',message:'家庭已经切换。'};
      if(result.card&&result.card.did!==did)throw {kind:'protocol',message:'快捷控制返回的设备不匹配。'};
      if(result.status&&result.status.did!==did)throw {kind:'protocol',message:'设备状态返回的设备不匹配。'};
      if(result.card&&this.homeCards)this.homeCards={...this.homeCards,cards:this.homeCards.cards.map(card=>card.did===did?result.card!:card)};
      if(this.homeCards&&result.status!==undefined)this.homeCards={...this.homeCards,statuses:[...(this.homeCards.statuses??[]).filter(status=>status.did!==did),...(result.status?[result.status]:[])]};
      return {outcome:result.verified?'confirmed':'pending',actual:result.actual??undefined,message:result.message};
    }catch(error){
      const failure=normalizeError(error);if(current())this.handleSessionError(failure);
      if(['unavailable','busy'].includes(failure.kind))return {outcome:'rejected',message:failure.message};
      throw failure;
    }
  }

  private deviceCardCaption(device:Device) {
    const status=this.statusIndex.find(this.homeCards?.statuses,device.did),intents:DisplayIntent[]=this.cardPropertyIntents(device.did);
    const template=this.templateCards?.sessions.get(device.did);
    intents.push(...this.switchGroups?.get(device.did)?.displayIntents??[],...template?.confirmedCaption(status?.revision)??[],...template?.displayIntents??[]);
    const room=device.roomName||this.currentHome()?.rooms.find(room=>room.id===device.roomId)?.name||'未分配房间';
    const caption=cardCaption(device,room,status?[status]:[],projectCardStatus(status,intents));
    return this.usingOverview&&typeof caption==='string'?caption.replaceAll(' | ',' · '):caption;
  }
  private cardPropertyIntents(did:string):DisplayIntent[]{const prefix=did+'\n',out:DisplayIntent[]=[];for(const [key,op] of this.propertyOps?.entries()??[]){if(!op.pending||!key.startsWith(prefix))continue;const[,siid,piid]=parseOperationKey(key);if(key.slice(0,key.lastIndexOf('\n',key.lastIndexOf('\n')-1))===did)out.push({fieldId:`${siid}:${piid}`,value:op.target,order:op.displayOrder??0});}return out;}
  private visibleCardSize(did:string,view=this.preferences.view):CardSize{
    if(this.usingOverview&&this.overviewFeatured.has(did)&&
      !Object.hasOwn(view?.roomCardSizes?.[this.roomId]??{},did)&&!Object.hasOwn(view?.cardSizes??{},did))return 'large';
    const draft=this.arrangement?.roomId===this.roomId?this.arrangement.sizes:undefined;
    return (draft&&Object.hasOwn(draft,did)?draft[did]:undefined)??cardSizeForRoom(view,this.roomId,did);
  }
  private renderDeviceCard(device: Device): HTMLElement {
    const shortcut=this.displayedHomeCard(device);
    const open=()=>{
      if(this.arrangement){this.toggleArrangementCard(device.did);return;}
      const snapshot=this.snapshot;if(!snapshot)return;
      this.cardPress.activate(card,device.did,()=>{
        if(this.snapshot?.homeId!==snapshot.homeId||this.snapshot?.generation!==snapshot.generation||this.context||this.settingsOpen||this.accountOpen||this.arrangement)return;
        void this.openPanel(device);
      });
    };
    const session=this.templateSession(device);
    const artwork=this.usingOverview?overviewArtwork(device):this.deviceArtwork(device);
    const card=deviceCardView({size:this.visibleCardSize(device.did),device,shortcut,pending:!!this.homeCardOps.get(device.did)?.pending,artwork,caption:this.deviceCardCaption(device),selected:this.context?.did===device.did,open,activate:intent=>this.activateHomeCard(device,intent),presentation:session?.presentation,status:this.statusIndex.find(this.homeCards?.statuses,device.did),activateControl:(id,value)=>{if(!this.arrangement&&!this.drag.active)session?.write(id,value);}});
    if(this.usingOverview){
      updateOverviewCard(card,device,shortcut);
      keepOverviewPosition(card);
    }
    this.trackCardPresentation(card);
    this.homeCardBindings.set(card,JSON.stringify(device));
    this.bindWorkspaceCard(card,device.did,open);
    return card;
  }

  private deviceArtwork(device: Device, className = '', switchCount = 3,product=false): HTMLElement {
    return renderDeviceArtwork(device,className,switchCount,product);
  }

  private clearPanel(): void {
    this.bedMotion=undefined;
    this.exitWidgetCameraFullscreen();
    this.toiletSetting=undefined;
    this._bathHeater?.close();
    this._ceilingFan?.close();
    this._fryer?.close();this.fryerView={};
    this._cooking?.close();this.cookingView=undefined;this.cookingEditor={};
    this.kitchenCycleView=undefined;this.kitchenCycleReadAt=undefined;
    this._vacuum?.close();
    this._specVacuum?.close();
    this._doorbell?.close();
    this.doorbellPlayer?.dispose();
    this._irRemote?.close();
    this._scaleHistory?.close();
    this.scaleReportReturn=undefined;
    this._fridgeCommands?.close();
    this._dispenserCommands?.close();this.dispenserView={page:'home'};
    this._dispenserSelfCheck?.close();this._dispenserSterilization?.close();
    this._dispenserReminders?.close();this.dispenserReminderView={page:'settings'};
    this._airerCommands?.close();this.airerView={page:'home'};
    this._specAirerCommands?.close();
    this._router?.close();


    this.openingDevice=false;
    this.detailViewsFailed=false;
    this._washerRuntimeCommands?.close();
    this._washerCommands?.reset();this.washerReservationOpen=false;
    this.washerRuntimeConfirmation=undefined;clearTimeout(this.washerRuntimeExitTimer);this.washerRuntimeExitTimer=undefined;
    this.washerConfig=undefined;this.washerLoading=false;this.washerReadAt=undefined;
    this.washerView='home';this.washerProgramBack='home';this.washerDraft=undefined;this.washerSelectedProgram=undefined;
    this.washerDrum=undefined;
    this.deviceMenu=undefined;
    this.lightTabs.clear();
    if (this.panelRefreshTimer) clearTimeout(this.panelRefreshTimer);
    if (this.uiResourcesRefreshTimer) clearTimeout(this.uiResourcesRefreshTimer);
    this.uiResourcesRefreshTimer = undefined; this.uiResourcesRequest = undefined;
    this.uiResources = undefined; this.uiResourcesError = undefined; this.uiResourcesRefreshAttempts = 0;
    this.panelDrafts.clear();
    this.linkedPanels.clear(); this.linkedErrors.clear();
    this.sensorHistory = undefined; this.historyLoading = false; this.historyError = undefined; this.historyReadAt = 0;
    this.energyData=undefined;this.energyLoading=false;this.energyError=undefined;this.energyReadAt=0;++this.energyEpoch;
    this.presentationRoute.reset();
    this.deviceDataPresented=false;
    this.cameraPlayer?.dispose();
    this.prepareOpeningCameraHandoff=undefined;
    this.cameraHandoff?.discard();this.cameraHandoff=undefined;
    ++this.panelEpoch; this.context = undefined; this.panel = undefined; this.panelError = undefined;
    this.panelReadAt=0;
    this.panelNotice = undefined; this.panelLoading = false; this.controlBusy = false;
    this.panelIsCached=false;this.panelCachedAt=null;this.panelHasCachedState=false;
    this._speaker?.close();
    this.curtainMotion.detach();
    for(const motion of this.windowOpenerMotions.values())motion.detach();
    this.windowOpenerMotions.clear();
  }

  private closePanel(): void { const did=this.context?.did;this.clearPanel(); this.render();void this.loadHomeCards();queueMicrotask(()=>{const card=[...this.root.querySelectorAll<HTMLElement>('.device-card')].find(node=>node.dataset.deviceId===did);(card?.querySelector<HTMLButtonElement>('.camera-card-preview:not([hidden]) .camera-card-entry')??card?.querySelector<HTMLButtonElement>('.device-card-open'))?.focus({preventScroll:true});}); }
  private backFromWasherRuntime():void{
    this.washerView='home';this.washerRuntimeConfirmation=undefined;
    clearTimeout(this.washerRuntimeExitTimer);this.washerRuntimeExitTimer=undefined;this.render(true);
    this.root.querySelector<HTMLElement>('[data-focus-key=washer-runtime-entry]')?.focus({preventScroll:true});
  }
  private backFromWasherFunctions():void{
    const program=this.washerView==='program',name=this.washerDraft?.program;
    this.washerView=program?this.washerProgramBack:'home';
    this.washerDraft=undefined;this.washerSelectedProgram=undefined;this._washerCommands?.reset();this.washerReservationOpen=false;this.render(true);
    const selector=program&&name?`[data-program="${CSS.escape(name)}"]`:'[data-focus-key=washer-more-entry]';
    this.root.querySelector<HTMLElement>(selector)?.focus({preventScroll:true});
  }

  private deviceCacheKey(device:Device,context:DeviceContext):string{return JSON.stringify([PRESENTATION_VERSION,this.session?.region,this.session?.userId,context.homeId,context.generation,context.did,device.model,device.specType,device.controlGroup,device.controlServiceId,device.unsupportedReason]);}
  private rememberDevice(panel:DevicePanel):void{
    const device=this.deviceIndex.find(this.snapshot?.devices,panel.did);if(!device||!this.context)return;
    const key=this.deviceCacheKey(device,{...this.context,did:panel.did}),previous=this.devicePreviewCache.get(key);
    this.devicePreviewCache.delete(key);this.devicePreviewCache.set(key,{panel,cachedAt:Date.now()/1000,hasCachedState:panel.services.some(s=>s.properties.some(p=>isReadableValue(p)||!!p.lastReported)),washerConfig:panel.did===this.context.did?this.washerConfig:previous?.washerConfig,at:Date.now()});
    if(this.devicePreviewCache.size>64)this.devicePreviewCache.delete(this.devicePreviewCache.keys().next().value!);
  }
  private async restoreDevicePreview(device:Device,context:DeviceContext,current:()=>boolean):Promise<void>{
    const cached=this.devicePreviewCache.get(this.deviceCacheKey(device,context));
    const memory=cached?.hasCachedState&&Date.now()-cached.at<300000?cached:undefined;
    const preview=memory??await this.transport.devicePreview(context).catch(()=>undefined);
    if(!current()||!preview?.hasCachedState||!matchingPanel(device,preview.panel))return;
    this.panel=this.projectPanel(preview.panel,-1);
    this.linkedPanels.set(context.did,this.panel);
    this.panelIsCached=true;this.panelCachedAt=preview.cachedAt;this.panelHasCachedState=preview.hasCachedState;
    this.washerConfig??=memory?.washerConfig;
  }

  private async openPanel(device: Device,prepareHandoff?:()=>CameraCardHandoff|undefined): Promise<void> {
    if (!this.snapshot) return;
    this.deviceRoomOpen=false;this.pluginDeviceId=undefined;
    this.clearPanel();
    this.prepareOpeningCameraHandoff=prepareHandoff;
    this.cameraOpenGesture=cameraPageEligible(device);
    const context = { homeId: this.snapshot.homeId, generation: this.snapshot.generation, did: device.did };
    const epoch = this.panelEpoch;
    const readVersion=this.propertyOps.version;
    const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context)&&!this.disposed;
    const scope=JSON.stringify([this.session?.region,this.session?.userId]);
    this.context=context;
    this.propertyOps.setActive(true);
    const detail=applianceDetailCategory(device);
    if(unavailableApplianceDetail(detail,device.model)&&!meterOnlyCandidate(detail,device.model)){this.render();return;}
    this.openingDevice=this.panelLoading=true;
    const viewsReady=ensureDetailViews().then(() => true, () => false);
    this.render();
    try {
      if(routerPageEligible(device)){await this.loadRouter(device,context);return;}
      if(detail==='scale'){await this.scaleHistory.open(context,device.model);return;}
      if(hasDedicatedCeilingFan(device)){this.ceilingFan.bind(context,scope);await this.ceilingFan.read();return;}
      if(isIrRemote(device.model)){this.irRemote.bind(context,device.model,scope);await this.irRemote.read();return;}
      if(device.model===vacuumModel){this.vacuum.bind(context,scope);await this.vacuum.read();return;}

      const freshRequest=this.transport.devicePanel(context);
      const reports:Promise<void>[]=[];
      if(speakerMetadataSupported(device.model)&&device.online){this.speaker.bind(context,scope);reports.push(this.speaker.read());}
      if(device.model===bathHeaterModel){this.bathHeater.bind(context,scope);reports.push(this.bathHeater.read());}
      if(device.model===fryerModel){this.fryer.bind(context,scope);reports.push(this.fryer.read());}
      if(isCloudDoorbell(device.model)){this.doorbell.bind(context,scope);reports.push(this.doorbell.read());}
      else if(cameraPageEligible(device))reports.push(this.prepareCameraDetail(device,context,current));
      if(device.model==='midjd8.washer.42')reports.push(this.loadWasherConfig(context,epoch));
      const initialReports=Promise.allSettled(reports);
      // Artwork and optional layout metadata contain no device state.
      void this.loadDeviceUiResources(context,epoch);

      let panel:DevicePanel;
      try{
        panel=await freshRequest;
        if(!current())return;
        if(!matchingPanel(device,panel))throw new Error('设备返回数据不匹配，请重新打开设备。');
      }catch(error){
        if(!current())return;
        this.panelError=normalizeError(error);this.handleSessionError(this.panelError);
        if(current())await Promise.allSettled([initialReports,this.restoreDevicePreview(device,context,current)]);
        return;
      }
      this.acceptPanel(panel,readVersion,false,Date.now());
      if(routerPageEligible(device,panel)){await this.loadRouter(device,context);return;}
      if(vacuumPageEligible(device,panel))this.specVacuum.bind(context,scope,panel,
        device.online&&(specVacuumMapEligible(panel)));
      if(device.model!==airerModel&&airerPageEligible(device,panel))this.specAirerCommands.bind(device,context,scope,panel);
      const panelReads=[initialReports,this.loadLinkedPanels(context,epoch)];
      if(device.model!=='midjd8.washer.42'&&washerPageEligible(device,panel)&&!isDryerPanel(panel)&&!washerDrums(panel).length)panelReads.push(this.loadWasherConfig(context,epoch));
      if(panelLayout(device,panel)==='temperature-humidity-sensor')void this.loadSensorHistory(context,epoch);
      const energy = detailEnergySelection(device, panel);
      if (energy) void this.loadEnergy(energy, energy.period === 'currentMonth');
      await Promise.allSettled(panelReads);
    }catch(error){
      if(current()){this.panelError=normalizeError(error);this.handleSessionError(this.panelError);}
    }finally{
      const loaded=await viewsReady;
      if(current()){
        this.detailViewsFailed=!loaded;
        if(loaded)this.cameraHandoff=this.prepareOpeningCameraHandoff?.();
        else this.cameraPlayer?.dispose();
        this.prepareOpeningCameraHandoff=undefined;
        this.openingDevice=this.panelLoading=false;
        this.render(true);
        if(loaded)this.schedulePanelRefresh();
      }
    }
  }

  private loadDeviceUiResources(context: DeviceContext, epoch: number): Promise<void> {
    if (this.uiResourcesRequest?.epoch === epoch) return this.uiResourcesRequest.promise;
    const current = (): boolean => epoch === this.panelEpoch && sameContext(context, this.context);
    if (!current()) return Promise.resolve();
    if (this.uiResourcesRefreshTimer) clearTimeout(this.uiResourcesRefreshTimer);
    this.uiResourcesRefreshTimer = undefined;
    let retry = false;
    const promise = this.transport.deviceUiResources(context).then(resources => {
      if (!current()) return;
      if (resources.did !== context.did || resources.model !== this.currentDevice()?.model) {
        this.uiResourcesError = '页面资源与当前设备不匹配，已忽略。'; return;
      }
      this.uiResources = resources; this.uiResourcesError = undefined;
      retry = resources.cacheState === 'stale';
      if (!this.editing()) this.render(true);
    }).catch(error => {
      if (!current()) return;
      const failure = normalizeError(error);
      if (failure.kind === 'authExpired') { this.handleSessionError(failure); return; }
      this.uiResourcesError = `页面配置暂未更新：${failure.message}`;
      retry = failure.retryable;
      // A layout failure does not remove a working device panel or show a new
      // blocking dialog. The existing capability/visual adapter remains usable.
      if (!this.editing()) this.render(true);
    }).finally(() => {
      if (!current()) return;
      this.uiResourcesRequest = undefined;
      if (retry && this.uiResourcesRefreshAttempts < 3) {
        const delay = [750, 2000, 5000][this.uiResourcesRefreshAttempts++];
        this.uiResourcesRefreshTimer = setTimeout(() => {
          this.uiResourcesRefreshTimer = undefined;
          if (current()) void this.loadDeviceUiResources(context, epoch);
        }, delay);
      }
    });
    this.uiResourcesRequest = { epoch, promise };
    return promise;
  }

  private async loadWasherConfig(context:DeviceContext,epoch:number):Promise<void>{
    const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context)&&!!this.currentDevice()?.model.includes('.washer.');
    if(!current()||this.washerLoading)return;this.washerLoading=true;
    try{
      const report=await this.transport.washerConfig(context);if(!current())return;
      const device=this.currentDevice();
      if(!device||report.did!==context.did||report.model!==device.model)throw Error('洗涤程序与设备不匹配。');
      this.washerConfig=report;
      const cached=this.devicePreviewCache.get(this.deviceCacheKey(device,context));
      if(cached)cached.washerConfig=report;
    }catch(error){if(current())this.handleSessionError(normalizeError(error));}
    finally{if(current()){this.washerLoading=false;if(!this.editing())this.render(true);}}
  }
  private closeWasherOrder():void{
    this.washerReservationOpen=false;this.render(true);
    this.root.querySelector<HTMLElement>('[data-focus-key=washer-program-order]')?.focus({preventScroll:true});
  }

  private renderedPanelDevice?:string;

  private panelDeviceSignature():string|undefined{
    const device=this.currentDevice();
    return device&&JSON.stringify(device);
  }

  private panelReadAt=0;
  private panelSecondaryReadAt=0;
  private async readProperties(automatic = false, stateOnly = false): Promise<void> {
    if (automatic&&this.backgroundPaused() || !this.context || this.panelLoading || this.controlBusy) return;
    const context = { ...this.context }; const epoch = this.panelEpoch;
    const motion=this.bedMotion;
    const washerReadVersion=this._washerRuntimeCommands?.version??0;
    const fridgeReadVersion=this._fridgeCommands?.version??0,airerReadVersion=this._airerCommands?.version??0;
    const dispenserReadVersion=this._dispenserCommands?.version??0;
    const sterilizationReadVersion=this._dispenserSterilization?.version??0;
    const selfCheckReadVersion=this._dispenserSelfCheck?.version??0;
    const reminderReadVersion=this._dispenserReminders?.version??0;
    if (!automatic && (!this.uiResources || this.uiResources.cacheState === 'stale')) void this.loadDeviceUiResources(context, epoch);
    const readVersion=this.propertyOps.version;
    this.panelLoading = true;
    if (!automatic) { this.panelError=undefined;this.panelNotice = undefined; this.render(true); }
    try {
      const panel = await (stateOnly&&!motion?this.transport.observeProperties(context):this.transport.readProperties(context));
      if (epoch !== this.panelEpoch || !sameContext(context, this.context)) return;
      if (panel.did !== context.did) throw new Error('设备返回数据不匹配，请重新打开设备。');
      this.panelLoading = false;
      if(motion!==this.bedMotion)return;
      if(washerPageEligible(this.currentDevice(),panel)&&washerReadVersion!==(this._washerRuntimeCommands?.version??0)){if(!automatic)this.render(true);return;}
      if(this.currentDevice()?.model===airerModel&&airerReadVersion!==(this._airerCommands?.version??0)||this.currentDevice()?.model===fridgeModel&&fridgeReadVersion!==(this._fridgeCommands?.version??0)){if(!automatic)this.render(true);return;}
      if(this.currentDevice()?.model===dispenserModel&&(dispenserReadVersion!==(this._dispenserCommands?.version??0)||sterilizationReadVersion!==(this._dispenserSterilization?.version??0)||selfCheckReadVersion!==(this._dispenserSelfCheck?.version??0)||reminderReadVersion!==(this._dispenserReminders?.version??0))){if(!automatic)this.render(true);return;}
      if (!automatic || !this.editing(stateOnly) || this.observingSterilization() || this.observingSelfCheck()) {
        const previous=this.panel,refreshChrome=!!this.panelError||this.panelIsCached||this.panelHasCachedState||
          this.renderedPanelDevice!==this.panelDeviceSignature();
        this.acceptPanel(panel,readVersion,stateOnly,Date.now());
        if(motion&&this.panel)motion.observe(this.panel);
        this.panelError=undefined;this.panelIsCached=false;this.panelHasCachedState=false;this.propertyOps.resume();
        if(!automatic||refreshChrome||!panelDisplayEqual(previous,this.panel)){
          const device=this.currentDevice();
          const stableSensor=automatic&&!refreshChrome&&device&&panelLayout(device,previous)==='temperature-humidity-sensor'&&panelLayout(device,this.panel)==='temperature-humidity-sensor';
          if(!stableSensor||!this.updateTemperatureHumidityReadings(device))this.render(true);
        }
        if(motion||automatic&&this.workPaused)return;
        if(stateOnly&&Date.now()-this.panelSecondaryReadAt<10_000)return;
        this.panelSecondaryReadAt=Date.now();
        await this.loadLinkedPanels(context,epoch,automatic);
        if(epoch!==this.panelEpoch||!sameContext(context,this.context)||automatic&&this.workPaused)return;
        const device = this.currentDevice();
        if (device && panelLayout(device, panel) === 'temperature-humidity-sensor' && this.historyError?.retryable !== false && Date.now() - this.historyReadAt >= 300000) void this.loadSensorHistory(context,epoch,automatic);
        const energy = device && detailEnergySelection(device, panel);
        const periodChanged = energy && this.energyData && (energy.date !== this.energyData.selection.date || energy.period !== this.energyData.selection.period);
        if (energy && !this.energyLoading && (periodChanged || Date.now() - this.energyReadAt >= 300_000)) {
          void this.loadEnergy(energy, automatic);
        }
      }
    } catch (error) {
      if (epoch !== this.panelEpoch || !sameContext(context, this.context)) return;
      this.panelLoading = false;
      const failure=normalizeError(error);this.handleSessionError(failure);
      if(isSessionError(failure))return;
      const device=this.currentDevice();
      // A failed refresh invalidates the station's live watts until the next successful read.
      if(!device||!isChargingStation(device,this.panel)){
        if(automatic||stateOnly&&(!device||applianceDetailCategory(device,this.panel)!=='water-purifier'))return;
      }else if(automatic&&this.panelError)return;
      this.panelError=failure;this.render(true);
    } finally {
      if (epoch === this.panelEpoch && sameContext(context, this.context)) this.schedulePanelRefresh();
    }
  }

  private updateTemperatureHumidityReadings(device:Device):boolean {
    if(this.workPaused)return false;
    const page=this.root.querySelector<HTMLElement>('.device-stage .page-temperature-humidity-sensor');
    const content=page?.querySelector('.sensor-page-content');
    if(!page||!content)return false;
    const current=content.querySelector('.sensor-hero');
    const next=detailViews().sharedDeviceViews.renderTemperatureHumidityReadings.call(this.presenterHost(),device);
    if(!next)current?.remove();
    else if(!current)content.prepend(next);
    else if(!current.isEqualNode(next))current.replaceWith(next);
    this.updatePanelReadMetadata(page);
    return true;
  }

  private async loadSensorHistory(context: DeviceContext, epoch: number, automatic=false): Promise<void> {
    if (this.historyLoading || epoch !== this.panelEpoch || !sameContext(context, this.context)) return;
    this.historyLoading=true;this.historyReadAt=Date.now();
    let changed=!automatic;
    if(!automatic){this.historyError=undefined;this.render(true);}
    try {
      const data = await this.transport.sensorHistory(context);
      if (epoch !== this.panelEpoch || !sameContext(context, this.context)) return;
      if (data.did !== context.did || data.model !== this.currentDevice()?.model) throw new Error('历史记录与当前设备不匹配，请重新打开设备。');
      const previous=this.sensorHistory;
      changed||=!!this.historyError||!previous||JSON.stringify({...previous,fetchedAt:0})!==JSON.stringify({...data,fetchedAt:0});
      this.sensorHistory=data;this.historyError=undefined;
    } catch (error) {
      if (epoch !== this.panelEpoch || !sameContext(context, this.context)) return;
      const failure=normalizeError(error);this.handleSessionError(failure);
      if(!automatic)this.historyError=failure;
    } finally {
      if(epoch===this.panelEpoch&&sameContext(context,this.context)){
        this.historyLoading=false;
        if(changed){
          if(!automatic||this.workPaused)this.render(true);
          else{
            const device=this.currentDevice(),history=this.root.querySelector('.sensor-history-card');
            if(device&&history&&panelLayout(device,this.panel)==='temperature-humidity-sensor'){
              const next=detailViews().sharedDeviceViews.renderTemperatureHumidityHistory.call(this.presenterHost());
              disposeHistoryCharts(history);
              history.replaceWith(next);
            }
          }
        }
      }
    }
  }

  private async loadEnergy(selection:EnergySelection,automatic=false):Promise<void> {
    if(!this.context)return;
    this.energyLoading=true;this.energyReadAt=Date.now();
    const request=++this.energyEpoch,epoch=this.panelEpoch,context={...this.context};
    const current=()=>request===this.energyEpoch&&epoch===this.panelEpoch&&sameContext(context,this.context);
    const periodChanged = this.energyData && (selection.date !== this.energyData.selection.date || selection.period !== this.energyData.selection.period);
    let changed=!automatic;
    if(!automatic || periodChanged){this.energyData=undefined;this.energyError=undefined;this.render(true);}
    try{
      const data=await this.transport.outletEnergy(context,selection);if(!current())return;
      if(data.did!==context.did||data.model!==this.currentDevice()?.model||data.selection.period!==selection.period||data.selection.date!==selection.date)throw Error('统计记录与当前设备或周期不匹配，请重试。');
      const previous=this.energyData;
      changed||=!!this.energyError||!previous||JSON.stringify({...previous,fetchedAt:0})!==JSON.stringify({...data,fetchedAt:0});
      this.energyData=data;this.energyError=undefined;
    }catch(error){if(!current())return;const failure=normalizeError(error);this.handleSessionError(failure);if(!automatic)this.energyError=failure;}
    finally{
      if(current()){
        this.energyLoading=false;
        if(changed || selection.period === 'currentMonth'){
          if(!automatic||this.workPaused)this.render(true);
          else{
            const card=this.root.querySelector('.device-stage .outlet-energy-card[data-history-available=true]');
            if(card){
              const next=detailViews().energyEntrance(this.energyData,this.panel,true,false);
              if(!card.isEqualNode(next))card.replaceWith(next);
              this.root.querySelector('.device-stage .outlet-energy-warning')?.remove();
            }
          }
        }
      }
    }
  }

  private async loadLinkedPanels(context: DeviceContext, epoch: number, automatic=false): Promise<void> {
    const readVersion=this.propertyOps.version;
    const device = this.currentDevice();
    if (!device) return;
    const layout = panelLayout(device, this.panel);
    if (layout !== 'switch' && layout !== 'light-group') return;
    const devices = this.snapshot?.devices ?? [];
    const children = layout === 'switch' ? splitChildren(devices, device) : layout === 'light-group' ? [...new Set(device.groupMembers ?? [])].flatMap(did => {
      const member = devices.find(item => item.did === did);
      return member ? [member] : [];
    }) : [];
    const targets = children.filter(item => item.did !== context.did);
    const results: { child: Device; panel?: DevicePanel; error?: AppError }[] = [];
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(4, targets.length) }, async () => {
      while (next < targets.length) {
        if (epoch !== this.panelEpoch || !sameContext(context, this.context)) return;
        const index = next++; const child = targets[index];
        try { results[index] = { child, panel: await this.transport.devicePanel({ ...context, did: child.did }) }; }
        catch (error) {
          const appError = normalizeError(error); results[index] = { child, error: appError };
          if (isSessionError(appError) && epoch === this.panelEpoch && sameContext(context, this.context)) { this.handleSessionError(appError); return; }
        }
      }
    }));
    if (epoch !== this.panelEpoch || !sameContext(context, this.context)) return;
    let changed=false;
    for (const result of results) {
      if (result.error && isSessionError(result.error)) { this.handleSessionError(result.error); return; }
      const panel=matchingPanel(result.child,result.panel);
      const did=result.child.did;
      if(panel){
        const previous=this.linkedPanels.get(did);
        this.acceptPanel(panel,readVersion);
        if(this.linkedErrors.delete(did)||!panelDisplayEqual(previous,this.linkedPanels.get(did)))changed=true;
      }else if(!automatic){
        this.linkedPanels.delete(did);this.linkedErrors.set(did,result.error?.message??'返回的设备标识不匹配。');changed=true;
      }
    }
    if(changed&&!this.editing(automatic))this.render(true);
  }


  private _irRemote?: IrRemoteState;
  private get irRemote(): IrRemoteState {
    return this._irRemote ??= new IrRemoteState({ read: this.transport.irRemote, send: this.transport.sendIrKey }, () => this.render(true), e => this.handleSessionError(e));
  }
  private _scaleHistory?: ScaleHistoryState;
  private get scaleHistory(): ScaleHistoryState {
    return this._scaleHistory ??= new ScaleHistoryState(this.transport.scaleHistory, () => this.render(true), e => this.handleSessionError(e),
      this.transport.changeScalePending);
  }
  private renderDrawer(previous?:HTMLElement|null): HTMLElement {
    const washer=this.currentDevice();
    if(this.openingDevice)return deviceOpeningStage(washer?.name??'设备',()=>this.closePanel());
    const panel=washer?matchingPanel(washer,this.panel):undefined;
    const appliance=washer&&applianceDetailCategory(washer,panel);
    if(washer&&isChargingStation(washer,panel))
      return this.withUiResourceMetadata(chargingStationPage(washer,this.panelIsCached||this.panelError?undefined:panel,()=>this.closePanel()));
    if(washer&&unavailableApplianceDetail(appliance,washer.model))
      return this.withUiResourceMetadata(deviceUnavailablePage(washer,()=>this.closePanel()));
    if(this.detailViewsFailed)
      return deviceUnavailableStage(washer?.name??'设备','设备详情加载失败。请关闭详情后重新打开，若仍无法加载，请重启软件。',()=>this.closePanel(),'返回家庭');
    if(!cachedDetailViews)return deviceOpeningStage(washer?.name??'设备',()=>this.closePanel());
    const {
      sharedDeviceViews, renderCategoryPage, irRemotePage, televisionPage, vacuumPage, speakerPage,
      bathHeaterPage, bathroomHeatingPage, standardBathHeaterPage, toiletPage, fryerPage,
      ceilingFanPage, standardCeilingFanPage, doorbellPage, routerPage, washerPage, washerRuntimePage,
      purifierPage, airerPage, standardAirerPage, scalePage, fridgePage, standardFridgePage,
      windowOpenerPage, livingDetailPage, cookingPage, waterHeatingPage, hoodPage, kitchenCyclePage,
      dispenserPage, dispenserTemperaturePage, dispenserRemindersPage, dispenserSelfCheckPage, dispenserSterilizationPage,
    } = cachedDetailViews;
    const dedicated=washer?dedicatedPage(washer.model):undefined;
    if(this._doorbell?.view!=='cloud'||!isCloudDoorbell(washer?.model??''))this.doorbellPlayer?.dispose();
    const artwork=()=>washer?this.deviceArtwork(washer):element('span','device-artwork',icon('device'));
    if(washer&&routerPageEligible(washer,panel))
      return this.withUiResourceMetadata(routerPage({device:washer,state:this.router,back:()=>this.closePanel()}));
    if(washer&&this.panelError&&!panel&&!cameraPageEligible(washer)&&!isCloudDoorbell(washer.model))
      return deviceUnavailableStage(washer.name,this.panelError.message,()=>this.closePanel(),'返回家庭');
    const environment=washer&&environmentCategory(washer,panel);
    if(washer&&appliance==='scale'){
      const account=this.session?.userId&&this.accountProfile
        ?{id:this.session.userId,profile:this.accountProfile}:undefined;
      const page=scalePage(washer,this.scaleHistory,artwork,()=>this.closePanel(),account);
      return this.withUiResourceMetadata(element('div','device-stage',page));
    }
    if(washer&&hasDedicatedCeilingFan(washer))
      return this.withUiResourceMetadata(ceilingFanPage({device:washer,state:this.ceilingFan,back:()=>this.closePanel()}));
    if(washer&&(appliance==='bed'||appliance==='mattress')){
      const {bedPage,bedControls,bedCommandAvailable}=cachedDetailViews;
      const epoch=this.panelEpoch,context=this.context&&{...this.context};
      const current=()=>!!context&&epoch===this.panelEpoch&&sameContext(context,this.context)&&!this.panelIsCached&&
        !this.presentationRoute.changed&&!this.controlBusy&&!!this.currentDevice()?.online&&!this.currentDevice()?.sharedReadOnly&&
        !!matchingPanel(washer,this.panel)&&panel?.specType===this.panel?.specType;
      return this.withUiResourceMetadata(bedPage({device:washer,panel,category:appliance,artwork:()=>this.deviceArtwork(washer,'',3,true),
        back:()=>this.closePanel(),disabled:!current(),
        control:node=>this.control(node,washer,property=>{
          const controls=bedControls(this.panel);
          return current()&&controls.ready&&controls.axes.some(a=>a.property.siid===property.siid&&
            a.property.piid===property.piid&&a.property.name===property.name&&a.property.code===0);
        }),
        send:command=>{
          const allowed=()=>current()&&bedCommandAvailable(bedControls(this.panel),command);
          if(!context||!allowed())return;
          if('property' in command&&!command.momentary)void this.setBoundProperty(command.property,command.value,washer.did);
          else void this.submitDirectAction(context,epoch,command,allowed);
        }}));
    }
    if(washer&&panel&&panel.did===washer.did&&panel.model===washer.model&&
      !this.panelLoading&&!this.panelError&&
      (panel.unsupportedReason||!panel.services.some(s=>s.name!=='device-information'&&(s.properties.length||s.actions.length||s.events?.length)))&&
      !dedicated&&!cameraPageEligible(washer)&&!isIrRemote(washer.model)&&washer.model!==vacuumModel&&!speakerMetadataSupported(washer.model))
      return this.withUiResourceMetadata(deviceUnavailablePage(washer,()=>this.closePanel()));
    const sensor=washer&&sensorDetailCategory(washer,this.panel);
    if(washer&&sensor==='temperature-humidity-sensor'){
      const back=button('','page-icon-button',()=>this.closePanel(),'back');
      back.setAttribute('aria-label','返回家庭');
      const page=element('section','device-page page-temperature-humidity-sensor');
      page.dataset.presentationTemplate=sensor;page.dataset.visualAdapter=sensor;
      const content=sharedDeviceViews.renderTemperatureHumidityPage.call(this.presenterHost(),washer);
      page.append(element('header','device-page-header',back,element('div','device-page-title',element('h2','',washer.name))),
        element('div','device-page-scroll',content));
      return this.withUiResourceMetadata(element('div','device-stage',page));
    }
    if(washer&&sensor)
      return this.withUiResourceMetadata(sharedDeviceViews.renderStatusReadingsPage.call(this.presenterHost(),washer,'sensor-readings',
        sensorDetailReadings(sensor,this.panel),()=>this.closePanel()));
    const security=washer&&securityCategory(washer);
    if(washer&&security){
      const panel=washer.online&&!this.panelIsCached&&this.panel?.did===washer.did&&this.panel.model===washer.model&&!this.panel.unsupportedReason?this.panel:undefined;
      const readings=securityReadings(security,panel).map(({metric,label,value,property,showReportedSource})=>({
        metric,label,property,unit:metric==='battery'?'%':undefined,
        displayValue:value,showReportedSource,
      }));
      return this.withUiResourceMetadata(sharedDeviceViews.renderStatusReadingsPage.call(this.presenterHost(),washer,'security-readings',readings,()=>this.closePanel()));
    }
    if(washer&&batteryOnlyCleaner(washer)){
      const property=this.panel?.did===washer.did&&this.panel.model===washer.model?cleanerBattery(this.panel):undefined;
      const value=washer.online&&!this.panelIsCached?currentCleanerBattery(property):undefined;
      const readings=property?[{metric:'battery',property:value===undefined?undefined:property,label:'当前电量',
        unit:'%',displayValue:value===undefined?undefined:String(value)}]:[];
      return this.withUiResourceMetadata(sharedDeviceViews.renderStatusReadingsPage.call(this.presenterHost(),washer,'cleaner-battery',readings,()=>this.closePanel(),
        property?undefined:this.panelError?.message));
    }
    const remoteExtrasOpen=previous?.querySelector<HTMLDetailsElement>('.ir-extra-keys')?.open;
    if(washer&&isIrRemote(washer.model))return irRemotePage({device:washer,state:this.irRemote,back:()=>this.closePanel(),extrasOpen:remoteExtrasOpen});
    if(washer){
      if(washer.model===vacuumModel)return vacuumPage({device:washer,state:this.vacuum,back:()=>this.closePanel(),previous,mapSupported:true});
      if(this.panel&&vacuumPageEligible(washer,this.panel))return vacuumPage({device:washer,state:this.specVacuum,back:()=>this.closePanel(),previous,
        mapSupported:specVacuumMapEligible(this.panel),error:this.panelError?.message,retry:()=>void this.openPanel(washer)});
    }
    if(washer&&this.context&&isCloudDoorbell(washer.model)&&this.doorbell.view==='cloud'&&this.doorbell.selectedEvent)return this.doorbellPlayer?this.withUiResourceMetadata(this.doorbellPlayer.update({...this.context},washer,this.doorbell.date,this.doorbell.selectedEvent,this.doorbell.report?.events,id=>this.doorbell.thumbnail(id),id=>this.doorbell.play(id))):this.loadMediaDrawer('doorbell',washer);
    if(washer&&this.context&&isCloudDoorbell(washer.model)&&this.doorbell.view==='events')return this.withUiResourceMetadata(doorbellPage({device:washer,state:this.doorbell,battery:doorbellBattery(this.panel),back:()=>this.closePanel(),live:()=>{this.doorbell.view='live';this.render(true);}}));
    if(washer&&this.context&&cameraPageEligible(washer)){
      if(!this.cameraPlayer)return this.loadMediaDrawer('camera',washer);
      this.cameraPlayer.setWidgetFullscreen(this.widgetCameraFullscreen?()=>this.exitWidgetCameraFullscreen():undefined);
      return this.withUiResourceMetadata(this.cameraPlayer.update({...this.context},washer,{
        openMini:monitorEligible(washer)?(context,sessionId,quality,listening,lensId)=>invoke<void>('open_camera_mini',{homeId:context.homeId,generation:context.generation,did:context.did,sessionId,quality,listening,lensId}):undefined,
        takeGesture:()=>{const gesture=this.cameraOpenGesture;this.cameraOpenGesture=false;return gesture;},panel:this.panel,loading:!this.cameraHandoff&&this.panelLoading&&!presentationReady(washer,this.panel),handoff:this.cameraHandoff,cached:this.panelIsCached,busy:this.controlBusy,error:this.panelNotice?.tone==='error'?this.panelNotice.title:this.panelError?.message}));
    }
    const pinnedLayout=this.presentationRoute.choose(washer,this.panel);
    if(this.presentationRoute.changed){
      const stage=element('div','device-stage'),page=element('section',`device-page page-${dedicated??pinnedLayout}`);
      page.dataset.presentationTemplate=dedicated??pinnedLayout;
      page.append(element('header','device-page-header',button('','page-icon-button',()=>this.closePanel(),'back'),element('div','device-page-title',element('h2','',washer?.name??'设备'))),element('div','device-page-scroll',notice({tone:'warning',title:'设备能力描述已更新',message:'请返回后重新打开设备，以加载新的控制绑定。'})));
      stage.append(page);return this.withUiResourceMetadata(stage);
    }
    if(washer&&environment&&pinnedLayout==='generic'&&!this.panelLoading&&!this.panelError)
      return this.withUiResourceMetadata(deviceUnavailablePage(washer,()=>this.closePanel()));
    if(washer&&this.context){
      const back=()=>this.closePanel();
      if(washer.model===dispenserModel&&this.dispenserView.page==='home')
        return this.withUiResourceMetadata(dispenserTemperaturePage(washer,this.panelIsCached||this.panelError?undefined:panel,back));
      if(panel&&audioDetailEligible(washer,panel)){
        const context={...this.context},epoch=this.panelEpoch;
        const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context)&&!this.presentationRoute.changed;
        return this.withUiResourceMetadata(speakerPage({device:washer,panel,state:this.speaker,back,artwork,
          busy:this.controlBusy,cached:this.panelIsCached,
          write:(property,value)=>{if(current())void this.setBoundProperty(property,value,washer.did);},
          error:error=>{if(current())this.handleSessionError(normalizeError(error));},
          interactionEnded:()=>{if(current())this.render(true);},
          play:track=>{if(current())void this.submitDirectAction(context,epoch,track);},
          pending:track=>this.directActions.has(this.directActionKey(context,epoch,track)),
          setPlayback:(property,value)=>{
            if(!current()||this.panelIsCached||!washer.online||washer.sharedReadOnly)return;
            const key=this.operationKey(washer.did,property.siid,property.piid);
            const confirmed=this.confirmedPanels.get(washer.did)?.services.find(s=>s.siid===property.siid)?.properties.find(p=>p.piid===property.piid);
            if(!isReadableValue(confirmed))return;
            this.propertyContexts.set(key,{context,homeEpoch:this.homeEpoch,playbackEpoch:epoch});
            this.propertyOps.write(key,value,confirmed.value);
          },
        }));
      }
      if(simpleLivingDetail(appliance)&&panel)
        return this.withUiResourceMetadata(livingDetailPage({device:washer,panel,category:appliance,back,
          artwork:()=>this.deviceArtwork(washer,'',3,true),control:node=>this.control(node,washer)}));
      if(appliance==='window-opener'&&panel){
        const context={...this.context},epoch=this.panelEpoch;
        return this.withUiResourceMetadata(windowOpenerPage({device:washer,panel,back,locked:this.controlBusy||this.panelIsCached,
          confirmed:this.confirmedPanels.get(washer.did),motions:this.windowOpenerMotions,
          operation:property=>property&&this.propertyOps.get(this.operationKey(washer.did,property.siid,property.piid)),
          control:node=>this.control(node,washer),write:(property,value)=>{
            if(epoch!==this.panelEpoch||!sameContext(context,this.context))return;
            void this.setProperty(property,value);this.schedulePanelRefresh();
          }}));
      }
      if(appliance==='curtain'&&panel){
        const content=this.renderCurtainPage(washer);
        if(!content.querySelector('.native-card'))return this.withUiResourceMetadata(deviceUnavailablePage(washer,back));
        const goBack=button('','page-icon-button',back,'back');goBack.setAttribute('aria-label','返回家庭');
        const page=element('section','device-page page-curtain',
          element('header','device-page-header',goBack,element('div','device-page-title',element('h2','',washer.name))),
          element('div','device-page-scroll',content));
        page.dataset.presentationTemplate='curtain';
        return this.withUiResourceMetadata(element('div','device-stage',page));
      }
      const kitchenProps={device:washer,panel,back,artwork:()=>this.deviceArtwork(washer,'',3,true),control:(node:ControlNode)=>this.control(node,washer)};
      if(appliance==='kettle'||appliance==='health-pot'||appliance==='teabar'||appliance==='water-dispenser'&&washer.model!==dispenserModel){
        const context={...this.context},epoch=this.panelEpoch;
        return this.withUiResourceMetadata(waterHeatingPage({...kitchenProps,category:appliance,
          cancel:this.panelIsCached?undefined:action=>{
            if(epoch===this.panelEpoch&&sameContext(context,this.context))
              void this.submitDirectAction(context,epoch,{action,inputs:[]});
          }}));
      }
      if(appliance==='hood'||appliance==='integrated-stove')return this.withUiResourceMetadata(hoodPage(kitchenProps,appliance));
      if(appliance==='dishwasher'||appliance==='sterilizer'){
        const context={...this.context},epoch=this.panelEpoch;
        const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context)&&!this.presentationRoute.changed;
        return this.withUiResourceMetadata(kitchenCyclePage({...kitchenProps,cached:this.panelIsCached||!!this.panelError,
          view:this.kitchenCycleView,readAt:this.panelIsCached||this.panelError?undefined:this.kitchenCycleReadAt,
          open:view=>{
            if(!current())return;
            const from=this.kitchenCycleView;this.kitchenCycleView=view;this.render();
            if(from==='runtime'&&!view)this.root.querySelector<HTMLElement>('[data-focus-key=washer-runtime-entry]')?.focus({preventScroll:true});
          },
          write:(property,value)=>{
            if(!current()||this.panelIsCached||this.panelError)return;
            const live=kitchenCycleBindings(washer,this.panel,appliance);
            if(live.canSelect&&live.mode?.siid===property.siid&&live.mode.piid===property.piid&&live.choices.some(choice=>choice.value===value))
              void this.setBoundProperty(live.mode,value,washer.did);
          }},appliance));
      }
      if(appliance==='ceiling-fan'&&washer.model!==ceilingFanModel)return this.withUiResourceMetadata(standardCeilingFanPage(kitchenProps));
      if(appliance==='water-softener')return this.withUiResourceMetadata(purifierPage({...kitchenProps,softener:true}));
      const cooking=panel&&cookingCategory(panel.specType);
      if(cooking&&washer.model!==fryerModel){
        const context={...this.context},epoch=this.panelEpoch;
        const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context)&&!this.presentationRoute.changed;
        if(washer.online&&panel&&!this.panelIsCached&&cookingPanel(panel)){
          const opened=this.cooking.bind(context,JSON.stringify([this.session?.region,this.session?.userId]));
          // A reopened fryer can have a newer live panel than its retained report.
          if(opened&&steamFryerModel(panel)&&!this.cooking.pending)this.cooking.observe(panelReadback(panel));
          else this.cooking.seed(panelReadback(panel));
        }else this.cooking.close();
        const display=panel&&this.cooking.actual?panelDisplay(this.cooking.actual,panel):this.cooking.actual??panel;
        const editor=this.cookingEditor;
        const retryNetwork=!!display&&steamFryerModel(display)&&this.cooking.error?.kind==='network'&&this.cooking.error.retryable;
        return this.withUiResourceMetadata(cookingPage({...kitchenProps,panel:display,category:cooking,view:this.cookingView,
          busy:this.panelIsCached||this.cooking.pending||!!this.cooking.error||editor.checkingRecipe===true,
          retryNetwork:retryNetwork&&!this.panelIsCached&&!this.cooking.pending&&!editor.checkingRecipe,
          actionBusy:panel?.services.some(service=>service.properties.some(property=>!!property.pending)),
          animationOwner:this.cooking,back,editor:this.cookingEditor,changed:()=>{if(current())this.render(true);},
          write:(property,value)=>{
            if(!current()||this.panelIsCached||this.cooking.pending||this.cooking.error)return;
            const live=cookingPanel(this.cooking.actual??this.panel);
            const field=[live?.target,live?.duration,live?.warm,live?.modeSetting].find(item=>item?.siid===property.siid&&item.piid===property.piid);
            if(live?.phase==='ready'&&field)void this.setBoundProperty(field,value,washer.did);
          },
          select:view=>{if(current()){this.cookingView=view;this.cookingEditor={};this.render();}},
          recheckRecipe:async(mode,settings,finishAt)=>{
            const active=()=>current()&&this.cookingEditor===editor&&this.cookingView&&'mode' in this.cookingView&&
              this.cookingView.mode===mode&&!this.panelIsCached&&!this.cooking.pending&&
              this.currentDevice()?.online&&!this.currentDevice()?.sharedReadOnly&&
              !this.panel?.services.some(s=>s.properties.some(p=>!!p.pending));
            if(!active()||editor.checkingRecipe||this.cooking.error&&!retryNetwork)return;
            const before=this.cooking.actual,started=Date.now();
            editor.checkingRecipe=true;
            this.render(true);
            try{
              await this.cooking.read();
              const fresh=this.cooking.actual;
              if(!active()||this.cooking.error||Date.now()-started>=30000||!fresh||fresh===before||fresh.specType!==before?.specType)return;
              const delay=finishAt===undefined?0:Math.floor(finishAt/60)-Math.floor(Date.now()/60000);
              if(finishAt!==undefined&&delay<=settings.minutes)return;
              const command=cookingPanel(fresh)?.fryerRecipe?.(mode)?.command(settings,delay);
              if(command)await this.cooking.change(command);
            }finally{
              editor.checkingRecipe=false;
              if(current()&&editor===this.cookingEditor)this.render(true);
            }
          },
          execute:command=>{
            if(!current()||this.panelIsCached||!washer.online||washer.sharedReadOnly||this.cooking.pending||this.cooking.error)return;
            void this.cooking.change(command);
          },
        }));
      }
      if(appliance==='card-switch'){
        const power=cardSwitchPower(panel);
        if(!power)return this.withUiResourceMetadata(deviceUnavailablePage(washer,back));
        const buttonBack=button('','page-icon-button',back,'back');buttonBack.setAttribute('aria-label','返回家庭');
        const control=this.control({name:'Power',props:{property:power,label:'开关',openLabel:'开启',closeLabel:'关闭'}},washer);
        const page=element('section','device-page page-card-switch',
          element('header','device-page-header',buttonBack,element('div','device-page-title',element('h2','',washer.name))),
          element('div','device-page-scroll device-controls-region',
            element('div','category-product',this.deviceArtwork(washer,'',3,true),element('h1','',washer.name)),
            element('div','device-card-stack',control)));
        page.dataset.presentationTemplate='card-switch';
        return this.withUiResourceMetadata(element('div','device-stage',page));
      }
      if(appliance==='water-purifier')
        return this.withUiResourceMetadata(purifierPage({device:washer,panel,back,cached:this.panelIsCached||!!this.panelError}));
      if(appliance==='fridge'&&(!panel||!fridgeProfile(panel))){
        const context={...this.context},epoch=this.panelEpoch;
        const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context)&&!this.presentationRoute.changed;
        return this.withUiResourceMetadata(standardFridgePage(washer,panel,{
          device:washer,busy:this.panelIsCached,
          write:(property,value)=>{if(current())void this.setBoundProperty(property,value,washer.did);},
          error:error=>{if(current()){this.panelNotice={tone:'error',title:normalizeError(error).message};this.render(true);}},
          interactionEnded:()=>{if(current())this.render(true);},
        },back));
      }
    }
    const lightType=panel?.specType??washer?.specType;
    if(washer&&panel&&!this.panelLoading&&pinnedLayout==='generic'&&
      lightingCategory(lightType)&&capabilityCategory(lightType)!=='ceiling-fan')
      return this.withUiResourceMetadata(deviceUnavailablePage(washer,()=>this.closePanel()));
    if(washer&&this.panel&&this.context&&televisionPageEligible(washer,this.panel)){
      const context={...this.context},epoch=this.panelEpoch,current=()=>epoch===this.panelEpoch&&sameContext(context,this.context);
      const press=(command:TelevisionCommand)=>{
        if(!current()||this.presentationRoute.changed)return;
        if(command.kind==='action')void this.submitDirectAction(context,epoch,command);
        else void this.setBoundProperty(command.property,command.value,washer.did);
      };
      return this.withUiResourceMetadata(televisionPage({device:washer,panel:this.panel,busy:this.controlBusy,cached:this.panelIsCached,
        back:()=>this.closePanel(),press:(_role,command)=>press(command),pressExtra:press,extrasOpen:remoteExtrasOpen,
        pending:command=>this.directActions.has(this.directActionKey(context,epoch,command))}));
    }
    const hasGenericDescriptor=!dedicated&&!this.panelLoading&&!this.panelError&&!!this.panel?.specType&&!this.panel.unsupportedReason
      &&this.panel.did===washer?.did&&this.panel.model===washer?.model;
    const dataReady=presentationReady(washer,this.panel)||hasGenericDescriptor||pinnedLayout==='light'||pinnedLayout==='light-group';
    if(dataReady)this.deviceDataPresented=true;
    if(!this.deviceDataPresented){
      const stage=element('div','device-stage'),page=element('section',`device-page page-${dedicated??pinnedLayout} device-page-loading`),body=element('div','device-page-scroll');
      page.dataset.presentationVersion=String(PRESENTATION_VERSION);page.dataset.presentationTemplate=dedicated??pinnedLayout;
      page.append(element('header','device-page-header',button('','page-icon-button',()=>this.closePanel(),'back'),element('div','device-page-title',element('h2','',washer?.name??'设备'))),body);
      const pending=this.panelLoading||(washer?.model==='midjd8.washer.42'&&this.washerLoading);
      if(!pending)body.append(notice({tone:'warning',title:!washer?.online?'设备离线':this.panelError?.message??this.panel?.unsupportedReason??this._router?.error?.message??'暂未取得设备状态',message:!washer?.online?'设备恢复在线后会自动更新。':'本次读取未返回可用状态，恢复后将自动显示。'}));
      else body.append(deviceLoading(washer?.name??'设备'));
      page.querySelector('button')?.setAttribute('aria-label','返回家庭');stage.append(page);return this.withUiResourceMetadata(stage);
    }
    if(washer?.model===bathHeaterModel&&this.panel)return this.withUiResourceMetadata(bathHeaterPage({device:washer,state:this.bathHeater,back:()=>this.closePanel()}));
    const bathroom=bathroomCategory(washer,this.panel);
    if(bathroom&&washer&&this.panel&&this.context){
      const panel=this.panel,context={...this.context},epoch=this.panelEpoch;
      const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context);
      const back=()=>this.closePanel();
      const props={
        device:washer,panel,back,disabled:this.panelIsCached||!washer.online||!!washer.sharedReadOnly,
        control:(node:ControlNode)=>this.control(node,washer),
        execute:(command:BathroomCommand)=>{
          if(!current())return;
          if('property' in command)void this.setBoundProperty(command.property,command.value,washer.did);
          else void this.submitDirectAction(context,epoch,command);
        },
        actionPending:(command:BathroomCommand)=>'action' in command&&
          this.directActions.has(this.directActionKey(context,epoch,command)),
      };
      if(bathroom==='toilet')return this.withUiResourceMetadata(toiletPage({...props,setting:this.toiletSetting,select:setting=>{
        if(current()){this.toiletSetting=setting;this.render(true);}
      }}));
      if(bathroom==='bath-heater')return this.withUiResourceMetadata(standardBathHeaterPage(props));
      if(bathroom==='water-heater'||bathroom==='boiler'||bathroom==='towel-rack')return this.withUiResourceMetadata(bathroomHeatingPage({
        ...props,category:bathroom,artwork:()=>this.deviceArtwork(washer,'',3,true),
      }));
      const temperature=bathroomTemperature(panel,bathroom==='shower'?'shower.water-temperature':'water-faucet.temperature');
      const battery=bathroomBattery(panel);
      const unit=temperature?.unit==='kelvin'?'K':temperature?.unit==='fahrenheit'?'℉':'℃';
      const readings=[
        ...(temperature?[{metric:'temperature',label:'当前温度',property:temperature,unit}]:[]),
        ...(battery?[{metric:'battery',label:'当前电量',property:battery,unit:'%'}]:[]),
      ];
      return this.withUiResourceMetadata(sharedDeviceViews.renderStatusReadingsPage.call(this.presenterHost(),washer,bathroom,readings,back));
    }
    if(washer?.model===fryerModel&&this.panel)return this.withUiResourceMetadata(fryerPage({device:washer,state:this.fryer,view:this.fryerView,changed:()=>this.render(true),back:()=>this.closePanel()}));
    if(washer?.model===dispenserModel&&this.panel&&dispenserProfile(this.panel)){
      const context={...this.context!},epoch=this.panelEpoch,current=()=>epoch===this.panelEpoch&&sameContext(context,this.context);this.dispenserCommands.bind(context,JSON.stringify([this.session?.region,this.session?.userId]));
      this.dispenserSterilization.bind(context,JSON.stringify([this.session?.region,this.session?.userId]));
      this.dispenserSelfCheck.bind(context,JSON.stringify([this.session?.region,this.session?.userId]));
      if(this.dispenserView.page==='selfcheck'||this.dispenserView.page==='selfcheck-history'||this.dispenserView.page==='selfcheck-report'){return this.withUiResourceMetadata(dispenserSelfCheckPage({device:washer,panel:this.panel,commands:this.dispenserSelfCheck,view:this.dispenserView.page,cached:this.panelIsCached,busy:this.controlBusy||this.dispenserCommands.pending||this.dispenserSterilization.pending,artwork,back:()=>{if(current()){this.dispenserSelfCheck.confirming=false;if(this.dispenserView.page==='selfcheck')this.dispenserSelfCheck.checked=false;this.dispenserView={page:this.dispenserView.page==='selfcheck'||this.dispenserView.page==='selfcheck-report'&&this.dispenserSelfCheck.selected?.time===0?'settings':this.dispenserView.page==='selfcheck-history'?'selfcheck':'selfcheck-history'};this.dispenserSelfCheck.selected=undefined;this.render(true);this.schedulePanelRefresh();}},changed:()=>{if(current())this.render(true);},history:()=>{if(current()){this.dispenserView={page:'selfcheck-history'};this.render(true);void this.dispenserSelfCheck.loadHistory(context);}},report:()=>{if(current()){this.dispenserView={page:'selfcheck-report'};this.render(true);}},run:(operation,expected)=>{if(current())void this.dispenserSelfCheck.run(context,operation,expected).finally(()=>{if(current())this.schedulePanelRefresh();});}}));}
      this.dispenserReminders.bind(context,JSON.stringify([this.session?.region,this.session?.userId]));
      if(this.dispenserView.page==='reminders')return this.withUiResourceMetadata(dispenserRemindersPage({state:this.dispenserReminders,view:this.dispenserReminderView,busy:this.controlBusy||this.dispenserSterilization.pending,artwork,back:()=>{if(current()){this.dispenserReminderView={page:'settings'};this.dispenserView={page:'settings'};this.render(true);}},changed:()=>{if(current())this.render(true);},navigate:view=>{if(current()){this.dispenserReminderView=view;this.render(true);}},save:(update,revision)=>current()?this.dispenserReminders.save(context,update,revision):Promise.resolve(false),read:()=>{if(current())void this.dispenserReminders.read(context).then(()=>{if(current()&&!this.dispenserReminders.error&&this.dispenserReminderView.page==='edit'){this.dispenserReminderView={page:'list'};this.render(true);}});}}));
      if(this.dispenserView.page==='sterilization'){
        const run=(operation:'start'|'stop')=>{if(!current()||!this.panel)return;const status=sterilizationState(this.panel).status;if(status===null)return;void this.dispenserSterilization.run(context,{operation,expectedStatus:status}).finally(()=>{if(current())this.schedulePanelRefresh();});};
        return this.withUiResourceMetadata(dispenserSterilizationPage({device:washer,panel:this.panel,commands:this.dispenserSterilization,cached:this.panelIsCached,busy:this.controlBusy||this.dispenserCommands.pending,artwork,back:()=>{if(current()){this.dispenserSterilization.confirming=false;this.dispenserView={page:'settings'};this.render(true);this.schedulePanelRefresh();}},changed:()=>{if(current())this.render(true);},start:()=>run('start'),stop:()=>run('stop'),refresh:()=>{if(current())void this.dispenserSterilization.refresh(context).finally(()=>{if(current())this.schedulePanelRefresh();});},error:this.panelError?.message}));
      }
      if(this.dispenserView.page==='compatibility'){
        const panel={...this.panel,services:this.panel.services.filter(s=>s.name!=='no-disturb').map(s=>({...s,actions:s.siid===2?s.actions.filter(a=>![2,3,4].includes(a.aiid)):s.siid===7?s.actions.filter(a=>![1,2].includes(a.aiid)):s.actions,properties:s.properties.map(p=>[[2,7],[2,6],[3,1],[4,1],[2,9],[2,10],[2,11],[2,12]].some(([siid,piid])=>p.siid===siid&&p.piid===piid)?{...p,access:p.access.filter(a=>a!=='write')}:p)}))};const document=compilePanelDocument({device:washer,panel,resources:this.uiResources,includeModelFallback:true});const stage=element('div','device-stage'),page=element('section','device-page page-generic');page.append(element('header','device-page-header',button('','page-icon-button',()=>{this.dispenserView={page:'settings'};this.render(true);},'back'),element('div','device-page-title',element('h2','','其他设备功能'))),element('div','device-page-scroll',this.renderGenericFunctions(washer,true,document)));stage.append(page);return this.withUiResourceMetadata(stage,document);
      }
      return this.withUiResourceMetadata(dispenserPage({device:washer,panel:this.panel,view:this.dispenserView,commands:this.dispenserCommands,cached:this.panelIsCached,busy:this.controlBusy||this.dispenserSterilization.pending||this.dispenserReminders.pending,artwork,back:()=>this.closePanel(),navigate:view=>{if(current()){this.dispenserView=view;this.render(true);if(view.page==='sterilization'||view.page==='selfcheck')void this.readProperties();if(view.page==='reminders'){this.dispenserReminderView={page:'settings'};void this.dispenserReminders.read(context);}}},changed:()=>{if(current())this.render(true);},change:change=>current()?this.dispenserCommands.change(context,change):Promise.resolve(false),refresh:()=>{if(current())void this.dispenserCommands.refresh(context);},compatibility:()=>{if(current()){this.dispenserView={page:'compatibility'};this.render(true);}},error:this.panelError?.message}));
    }
    if(washer?.model===fridgeModel&&this.panel&&fridgeProfile(this.panel)){
      const context={...this.context!},epoch=this.panelEpoch,current=()=>epoch===this.panelEpoch&&sameContext(context,this.context);
      this.fridgeCommands.bind(context,JSON.stringify([this.session?.region,this.session?.userId]));
      return this.withUiResourceMetadata(fridgePage({
        device:washer,panel:this.panel,commands:this.fridgeCommands,cached:this.panelIsCached,busy:this.controlBusy,
        back:()=>this.closePanel(),changed:()=>{if(current())this.render(true);},error:this.panelError?.message,
        write:(field,value)=>{
          if(!current()||!this.panel)return;
          const expected=fridgeCurrent(this.panel,field);
          if(expected!==undefined)void this.fridgeCommands.change(context,{field,expected,value});
        },
      }));
    }
    if(washer?.model===airerModel&&this.panel&&airerProfile(this.panel)){
      const context={...this.context!},epoch=this.panelEpoch,current=()=>epoch===this.panelEpoch&&sameContext(context,this.context),home=()=>{if(current()){this.airerView={page:'home'};this.render(true);}};this.airerCommands.bind(context,JSON.stringify([this.session?.region,this.session?.userId]));
      if(this.airerView.page==='compatibility'){const panel={...this.panel,services:this.panel.services.map(s=>({...s,actions:s.siid===4?s.actions.filter(a=>a.aiid>5):s.actions,properties:s.properties.map(p=>(p.siid===2&&[2,6].includes(p.piid)||p.siid===4&&([1,2,3,4,5,6,9].includes(p.piid)))?{...p,access:p.access.filter(a=>a!=='write')}:p)}))};const document=compilePanelDocument({device:washer,panel,resources:this.uiResources,includeModelFallback:true});const stage=element('div','device-stage'),page=element('section','device-page page-generic');page.append(element('header','device-page-header',button('','page-icon-button',home,'back'),element('div','device-page-title',element('h2','','其他设备功能'))),element('div','device-page-scroll',this.renderGenericFunctions(washer,true,document)));stage.append(page);return this.withUiResourceMetadata(stage,document);}
      return this.withUiResourceMetadata(airerPage({device:washer,panel:this.panel,view:this.airerView,commands:this.airerCommands,cached:this.panelIsCached,busy:this.controlBusy,artwork,back:()=>this.closePanel(),home,changed:()=>{if(current())this.render(true);},lift:intent=>{const status=airerStatus(this.panel!);if(current()&&status!==undefined)void this.airerCommands.lift(context,{intent,expectedStatus:status});},write:(p,v)=>{if(current())void this.setProperty(p,v);},night:()=>{const night=airerNight(this.panel!);if(current()&&night){this.airerView={page:'night',draft:{expected:{...night},target:{...night}}};this.render(true);}},save:()=>{const draft=this.airerView.draft;if(current()&&draft)void this.airerCommands.night(context,draft).then(saved=>{if(saved&&current())home();});},compatibility:()=>{if(current()){this.airerView={page:'compatibility'};this.render(true);}},refresh:()=>{if(current())void this.airerCommands.refresh(context).then(read=>{if(read&&current()&&this.airerView.page==='night'){const night=airerNight(this.panel!);if(night)this.airerView={page:'night',draft:{expected:{...night},target:{...night}}};this.render(true);}});},error:this.panelError?.message}));
    }
    if(washer&&this.panel&&this.context&&airerPageEligible(washer,this.panel)){
      const context={...this.context},epoch=this.panelEpoch,current=()=>epoch===this.panelEpoch&&sameContext(context,this.context);
      return this.withUiResourceMetadata(standardAirerPage({device:washer,panel:this.panel,commands:this.specAirerCommands,cached:this.panelIsCached,busy:this.controlBusy,
        artwork:()=>this.deviceArtwork(washer,'',3,true),back:()=>this.closePanel(),write:(p,v)=>{if(current())void this.setProperty(p,v);},changed:()=>{if(current())this.render(true);}}));
    }
    if(washer&&this.panel&&this.context&&washerPageEligible(washer,this.panel)){
      const panel=this.panel,context={...this.context},epoch=this.panelEpoch;
      const drums=washerDrums(panel);
      if(drums.length&&!drums.some(d=>d.siid===this.washerDrum))this.washerDrum=drums[0].siid;
      const drum=drums.length?this.washerDrum:undefined;
      const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context);
      const forDrum=(devicePanel:DevicePanel,siid:number|undefined)=>siid===undefined?devicePanel:{...devicePanel,washerRuntime:devicePanel.washerDrums?.find(d=>d.serviceId===siid)};
      const catalog=washerProgramCatalog(this.washerConfig,panel,drum),pinned=this.washerSelectedProgram;
      const programs=pinned&&this.washerView==='program'&&!catalog.some(program=>program.name===pinned.name)?[...catalog,pinned]:catalog;
      this.washerRuntimeCommands.bind(context,JSON.stringify([this.session?.region,this.session?.userId]),washer.model);
      const selectedPanel=forDrum(panel,drum);
      const runtime=washer.online&&!this.panelIsCached?this.washerRuntimeCommands.display(selectedPanel).washerRuntime:undefined;
      const runtimeReadAt=selectedPanel.washerRuntime?.state===runtime?.state?this.washerReadAt:undefined;
      const canOpenRuntime=!!runtime&&washerRuntimeHasDetail(runtime,!!washer.sharedReadOnly);
      const power=clothesDryerPower(panel);
      const modeOnly=appliance==='clothes-dryer'&&!panel.services.some(s=>s.name==='clothes-dryer'&&s.actions.some(a=>a.name==='start-drying'));
      const modeBinding=this.washerSelectedProgram?.published;
      const modeValue=this.washerSelectedProgram?.value;
      const adjustableMode=modeOnly&&modeBinding&&panel.services.find(s=>s.siid===modeBinding.siid&&s.name==='clothes-dryer')
        ?.properties.find(p=>p.name==='mode'&&p.piid===modeBinding.piid&&p.access.includes('write')&&
          isReadableValue(p)&&validChoices(p)&&p.valueList?.some(option=>option.value===modeValue));
      if(appliance==='clothes-dryer'&&!programs.length&&!power&&!runtime?.active&&!canOpenRuntime)
        return this.withUiResourceMetadata(deviceUnavailablePage(washer,()=>this.closePanel()));
      const powerControl=power?this.control({name:'Power',props:{...power,label:'电源',openLabel:'开启',closeLabel:'关闭'}},washer):undefined;
      const maySelect=()=>{
        const device=this.currentDevice();
        const latest=this.panel&&this.washerRuntimeCommands.display(forDrum(this.panel,drum)).washerRuntime;
        return current()&&!!device?.online&&!device.sharedReadOnly&&(drum===undefined||drum===this.washerDrum)&&!washerProgramsLocked(latest)&&!this.washerCommands.pending;
      };
      const enabledControl=(wanted:WasherRuntimeControl)=>{
        const device=this.currentDevice();
        if(!current()||!this.panel||this.panelIsCached||!device?.online||device.sharedReadOnly||this.controlBusy||this.washerCommands.pending)return;
        return this.washerRuntimeCommands.display(forDrum(this.panel,drum)).washerRuntime?.controls.find(control=>
          control.key!=='lock'&&control.enabled&&control.key===wanted.key&&control.siid===wanted.siid&&control.aiid===wanted.aiid&&control.piid===wanted.piid&&control.value===wanted.value);
      };
      if(drum===undefined&&this.washerView==='runtime'&&runtime?.stage==='blowing and shaking'&&!runtime.cleaning)this.washerView='home';
      if(this.washerView==='runtime'){
        if(runtime?.active||this.washerRuntimeCommands.projecting){clearTimeout(this.washerRuntimeExitTimer);this.washerRuntimeExitTimer=undefined;}
        else if(runtime&&['off','idle'].includes(runtime.state)&&!this.washerRuntimeExitTimer){
          this.washerRuntimeExitTimer=setTimeout(()=>{this.washerRuntimeExitTimer=undefined;if(current()&&this.washerView==='runtime')this.backFromWasherRuntime();},1000);
        }
        return this.withUiResourceMetadata(washerRuntimePage({device:washer,panel:runtime?selectedPanel:{...panel,washerRuntime:undefined},programs,drum:drums.find(d=>d.siid===drum)?.label,commands:this.washerRuntimeCommands,cached:this.panelIsCached||this.controlBusy||this.washerCommands.pending,readAt:runtimeReadAt,confirmation:this.washerRuntimeConfirmation,
          back:()=>{if(current())this.backFromWasherRuntime();},refresh:()=>{if(current())void this.washerRuntimeCommands.refresh(context);},
          choose:wanted=>{const control=enabledControl(wanted);if(!control)return;if(control.confirmation){this.washerRuntimeConfirmation=control;this.render(true);}else void this.washerRuntimeCommands.execute(context,control,drum!==undefined);},
          cancel:()=>{if(current()){this.washerRuntimeConfirmation=undefined;this.render(true);}},
          submit:()=>{if(!current())return;const wanted=this.washerRuntimeConfirmation;this.washerRuntimeConfirmation=undefined;const control=wanted&&enabledControl(wanted);if(control)void this.washerRuntimeCommands.execute(context,control,drum!==undefined);else this.render(true);}}));
      }
      return this.withUiResourceMetadata(washerPage({device:washer,panel,report:this.washerConfig,programs,draft:this.washerDraft,view:this.washerView,loading:this.washerLoading,commands:this.washerCommands,reservationOpen:this.washerReservationOpen,artwork,runtime:runtime??undefined,runtimeReadAt,
        powerControl,modeOnly,modeSetting:adjustableMode&&modeValue!==undefined?{
          selected:adjustableMode.value===modeValue,
          disabled:this.panelIsCached,
          apply:()=>{if(maySelect()&&!this.panelIsCached)void this.setBoundProperty(adjustableMode,modeValue,washer.did);},
        }:undefined,
        drums:drums.length?drums.map(d=>{
          const snapshot=washer.online&&!this.panelIsCached?this.washerRuntimeCommands.display(forDrum(panel,d.siid)).washerRuntime:undefined;
          const status=snapshot?.active?washerHomeStatus(snapshot):snapshot?.state==='off'?'关机':snapshot?.state==='idle'?'待机':snapshot?.state==='fault'?'故障':undefined;
          return {...d,status,selected:d.siid===drum,select:()=>{if(current()&&d.siid!==drum){this.washerDrum=d.siid;this.washerCommands.reset();this.render(true);}}};
        }):undefined,
        openRuntime:canOpenRuntime?()=>{if(current()){this.washerView='runtime';this.render(true);}}:undefined,
        back:()=>this.closePanel(),home:()=>{if(current())this.backFromWasherFunctions();},
        more:()=>{if(maySelect()&&programs.length>6){this.washerView='more';this.render(true);}},
        select:program=>{
          if(!maySelect())return;
          this.washerProgramBack=this.washerView==='more'?'more':'home';this.washerCommands.reset();
          this.washerSelectedProgram=program;
          this.washerDraft=newWasherDraft(this.washerConfig,program,panel);this.washerView='program';
          if(!modeOnly)this.washerCommands.edit(context,this.washerDraft);
          this.render(true);
        },
        change:draft=>{
          if(modeOnly||!maySelect()||!this.washerDraft||!this.panel||this.washerCommands.locked)return;
          const program=programs.find(p=>p.name===draft.program);if(!program)return;
          const changed=Object.keys(draft.values).find(key=>draft.values[key]!==this.washerDraft!.values[key]);
          this.washerDraft=changed?changeWasherDraft(this.washerConfig,program,this.panel,this.washerDraft,changed,draft.values[changed]):{...this.washerDraft,selector:draft.selector};
          if(changed)this.washerCommands.edit(context,this.washerDraft);
          this.render(true);
        },refresh:()=>{if(!current())return;if(this.washerDraft&&!modeOnly)void this.washerCommands.refresh(context,this.washerDraft);else void this.loadWasherConfig(context,epoch);},
        order:()=>{if(maySelect()&&this.washerDraft&&this.washerSelectedProgram?.isOrder&&this.washerCommands.canStart){this.washerReservationOpen=true;this.render(true);}},
        reserve:at=>{if(maySelect()&&this.washerReservationOpen&&this.washerDraft&&this.washerSelectedProgram?.isOrder&&this.washerCommands.canStart){this.washerReservationOpen=false;void this.washerCommands.start(context,this.washerDraft,at);}},
        cancelOrder:()=>{if(current())this.closeWasherOrder();},
        start:()=>{if(maySelect()&&this.washerDraft)void this.washerCommands.start(context,this.washerDraft);},confirm:()=>{if(current()&&this.washerDraft)void this.washerCommands.confirm(context,this.washerDraft);}}));
    }
    const device = this.currentDevice();
    const layout = this.presentationRoute.choose(device, this.panel);
    const document = this.panel && device ? compilePanelDocument({ device, panel: this.panel, resources: this.uiResources, includeModelFallback: layout === 'generic' }) : undefined;
    const stage = element('div', 'device-stage');
    const page = element('section', `device-page page-${layout}`);
    page.dataset.presentationVersion=String(PRESENTATION_VERSION);page.dataset.presentationTemplate=layout;
    const initialLoading=this.panelLoading&&!this.panel;
    page.classList.toggle('device-page-loading',initialLoading);
    page.dataset.pendingOperations=String(this.propertyOps.pendingCount);
    page.dataset.uncertainOperations=String(this.propertyOps.uncertainCount);
    page.setAttribute('aria-busy',String(!!(this.panelLoading||this.controlBusy||this.propertyOps.pendingCount>0)));
    page.setAttribute('aria-label', `${device?.name ?? '设备'}控制`);
    const back = button('', 'page-icon-button', () => this.closePanel(), 'back'); back.setAttribute('aria-label','返回家庭');
    if(this.panelIsCached&&this.panel)page.setAttribute('aria-description',`上次状态${this.panelCachedAt?` · ${new Date(this.panelCachedAt*1000).toLocaleString()}`:''}${this.panelLoading?' · 更新中':''}`);
    const title = layout === 'outlet' ? '' : device?.name ?? '设备';
    page.append(element('header', 'device-page-header', back, element('div', 'device-page-title', element('h2', '', title), layout === 'light-group' ? element('p', '', device?.online ? '已连接' : '设备离线') : null)));
    const body = element('div', 'device-page-scroll');
    if (!device?.online) body.append(notice({ tone: 'warning', title: '设备离线', message: '设备恢复在线后可读取和控制。' }));
    if (this.panelError) body.append(notice({ tone: 'error', title: this.panelError.message }));
    if(this.panelNotice)page.setAttribute('aria-description',[page.getAttribute('aria-description'),this.panelNotice.title,this.panelNotice.message].filter(Boolean).join(' · '));
    if (initialLoading) body.append(deviceLoading(device?.name??'设备'));
    else if (this.panel && device) {
      if (this.panel.unsupportedReason) body.append(notice({ tone: 'warning', title: '此设备功能受限', message: this.panel.unsupportedReason }));
      const adapter = simpleClimateCategory(layout)?
        (target:Device)=>sharedDeviceViews.renderSimpleClimatePage.call(this.presenterHost(),target,layout):this.deviceVisualAdapters[layout];
      if (adapter && document) {
        const content = adapter(device);
        if(content.dataset.lightTheme==='rgb')page.classList.add('page-yeelight-strip');
        if(content.dataset.lightTint)page.style.setProperty('--light-tint',content.dataset.lightTint);
        if(content.dataset.headerStatus){const title=page.querySelector('.device-page-title');title?.querySelector('p')?.remove();title?.append(element('p','device-header-status',content.dataset.headerStatus));}
        if(layout!=='light'&&layout!=='light-group'&&!environment){
          this.applyOfficialCustomItems(content, document, device);
        }
        body.append(content);
        page.dataset.visualAdapter = layout;
      } else if (hasCapabilityCategory(capabilityCategory(this.panel.specType))||resolveDeviceCapabilities(this.panel).privateFeatures.length>0) {
        const context=this.context?{...this.context}:undefined,epoch=this.panelEpoch;
        const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context)&&!this.presentationRoute.changed&&!this.panelIsCached;
        const content=renderCategoryPage({device,panel:this.panel,busy:this.controlBusy,cached:this.panelIsCached,
          artwork:()=>this.deviceArtwork(device),
          write:(property,value)=>{if(current())void this.setBoundProperty(property,value,device.did);},
          error:error=>{if(current()){this.panelNotice={tone:'error',title:normalizeError(error).message};this.render();}},
          action:action=>{if(context&&current())void this.submitDirectAction(context,epoch,{action,inputs:[]});},
          interactionEnded:()=>{if(current())this.render(true);}});
        body.append(content.querySelector('[data-capability-role]')
          ?content:deviceUnavailableContent(device));
        page.dataset.visualAdapter='standard-capability';
        page.dataset.capabilityCategory=resolveDeviceCapabilities(this.panel).category??'unknown';
      } else if (document) body.append(this.renderGenericFunctions(device, true, document));
      page.dataset.layoutCompared=String(hasObservedDeviceLayout(device.model));
    }
    page.append(body);
    stage.append(page); return this.withUiResourceMetadata(stage, document);
  }

  private withUiResourceMetadata(stage: HTMLElement, document?: PanelDocument): HTMLElement {
    const page = stage.querySelector<HTMLElement>('.device-page');
    if (!page) return stage;
    const device=this.currentDevice();
    if (device && cachedDetailViews && !page.classList.contains('page-charging-station') && !page.querySelector('.outlet-energy-card') && hasMeter(device,this.panel)) {
      const scroll=page.querySelector('.device-page-scroll');
      const empty=scroll?.querySelector('.device-unavailable-card');
      const stack=scroll?.querySelector('.device-card-stack') ?? scroll?.querySelector('.device-controls-region') ?? scroll;
      if (stack) {
        const history=!!detailEnergySelection(device,this.panel);
        const card=cachedDetailViews.energyEntrance(this.energyData,this.panel,history,history && this.energyLoading);
        if (empty) empty.replaceWith(card);
        else stack.append(card);
      }
    }
    this.updatePanelReadMetadata(page);
    page.dataset.uiResourcesRoute = this.uiResources?.route.kind ?? 'unknown';
    page.dataset.uiResourcesSource = page.dataset.visualAdapter ? (document?.source === 'official-standard' ? 'local-adapter+official-standard' : 'local-adapter') : document?.source ?? 'local-adapter';
    page.dataset.uiResourcesCache = this.uiResources?.cacheState ?? 'missing';
    const diagnostics = [...new Set([...(this.uiResources?.diagnostics ?? []), ...(document?.diagnostics ?? []), this.uiResourcesError].filter((value): value is string => !!value))];
    page.dataset.uiDiagnostics = String(diagnostics.length);
    if (diagnostics.length) page.setAttribute('aria-description', [page.getAttribute('aria-description'), ...diagnostics].filter(Boolean).join(' · '));
    return deviceSurfaces(stage);
  }

  private updatePanelReadMetadata(page:HTMLElement):void {
    page.dataset.panelRefreshing=String(this.panelLoading);
    page.dataset.deviceCategory=capabilityCategory(this.panel?.specType)??'';
    page.dataset.stateSource=this.panelIsCached?(this.panelHasCachedState?'previous':'definition'):this.panel?'current':'definition';
    const readable=this.panel?.services.flatMap(service=>service.properties).filter(property=>property.access.includes('read'))??[];
    page.dataset.readableProperties=String(readable.length);
    page.dataset.successfulProperties=String(readable.filter(property=>property.code===0&&property.value!==undefined&&property.value!==null).length);
  }

  private renderUiDocument(document: PanelDocument, device: Device): HTMLElement {
    const context=this.context?{...this.context}:undefined,epoch=this.panelEpoch,panel=this.panel!;
    const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context)&&
      this.panel?.did===device.did&&!this.presentationRoute.changed&&!this.panelIsCached;
    return detailViews().renderPanelDocument(document, {
      device,panel,busy:this.panelIsCached||this.controlBusy,
      write:(property,value)=>{if(current())void this.setBoundProperty(property,value,device.did);},
      error:error=>{if(current()){this.panelNotice={tone:'error',title:normalizeError(error).message};this.render();}},
      propertyEditor:(property,service,label)=>this.renderPropertyEditor(property,service,device,label,current),
      action:action=>{if(context&&current())void this.submitDirectAction(context,epoch,{action,inputs:[]});},
      interactionEnded:()=>{if(current())this.render(true);},
    });
  }

  private applyOfficialCustomItems(content: HTMLElement, document: PanelDocument, device: Device): void {
    const siblingOrders = new Map<HTMLElement, HTMLElement[]>();
    for (const item of document.items) {
      if (!('binding' in item.props)) continue;
      const binding = item.props.binding;
      const matches = [...content.querySelectorAll<HTMLElement>('[data-control]')].filter(control => control.dataset.siid === String(binding.siid) && control.dataset.piid === String(binding.piid) && (control.closest<HTMLElement>('[data-bound-device-id]')?.dataset.boundDeviceId ?? device.did) === device.did);
      // Metadata can order and label existing slots, never introduce another control.
      if (!matches.length) continue;
      if (matches.length !== 1 || matches[0].dataset.control !== item.name) {
        document.diagnostics.push(`${binding.siid}.${binding.piid} 保留已验证专属控件的复合操作语义，不重复生成控件。`); continue;
      }
      const control = matches[0], label = item.props.label;
      if (control.closest('.detail-power-card') || control.classList.contains('climate-socket-relay') || control.closest('.outlet-channel.is-climate-relay')) continue;
      // Reuse the compared visual node. Only its known title slot changes;
      // callbacks, dependency rules and surrounding cards remain the adapter's.
      const title = control.querySelector<HTMLElement>('.native-slider-heading strong,.air-temperature-heading strong,.air-choices-title,h3 strong,h3')
        ?? (control.classList.contains('native-power') ? control.closest('.switch-key-row')?.querySelector<HTMLElement>('.switch-key-label strong') : null);
      if (title) title.textContent = label;
      const named = [control, ...control.querySelectorAll<HTMLElement>('[aria-label]')].filter(node => node.hasAttribute('aria-label'));
      for (const node of named) { const previous = node.getAttribute('aria-label')!; const colon = previous.indexOf('：'); node.setAttribute('aria-label', `${label}${colon < 0 ? '' : previous.slice(colon)}`); }
      control.dataset.uiConfigTitle = label;
      const wrapper = control.closest<HTMLElement>('.switch-key-row') ?? control.closest<HTMLElement>('.native-card') ?? control;
      const parent = wrapper.parentElement;
      if (parent && (parent === content || content.contains(parent))) {
        const ordered = siblingOrders.get(parent) ?? [];
        if (!ordered.includes(wrapper)) ordered.push(wrapper);
        siblingOrders.set(parent, ordered);
      }
    }
    // Official order takes precedence within one existing card/container.
    // Cross-container rearrangement would dismantle compared visual layouts,
    // so independent adapter sections retain their own category structure.
    for (const [parent, order] of siblingOrders) {
      if (order.length < 2) continue;
      const targets = [...parent.children].filter((node): node is HTMLElement => node instanceof HTMLElement && order.includes(node));
      const markers = targets.map(node => { const marker = window.document.createComment('ui-config-order'); node.replaceWith(marker); return marker; });
      markers.forEach((marker, index) => marker.replaceWith(order[index]));
    }
    if (siblingOrders.size > 1) document.diagnostics.push('官方自定义顺序在同一容器内生效；跨卡片保持已验证的品类布局。');
  }

  private renderGenericFunctions(device: Device, unverifiedLayout: boolean, document: PanelDocument): HTMLElement {
    if(!document.items.length)return deviceUnavailableContent(device);
    const view = controlRegion();
    view.classList.add('generic-functions');
    const stack = cardStack('generic-content');
    view.append(stack);
    view.dataset.referenceKind=unverifiedLayout?'capability':'observed';
    stack.append(element('div', 'generic-heading', element('span', '', '设备功能')));
    const draftStatus = element('div', 'draft-status', element('span', '', '自动刷新已暂停，保留未提交输入。'), button('放弃编辑', 'button button-small button-quiet', () => { this.panelDrafts.clear(); this.render(); this.schedulePanelRefresh(); })); draftStatus.id = 'draft-status'; draftStatus.hidden = this.panelDrafts.size === 0; stack.append(draftStatus);
    const controls=this.renderUiDocument(document,device);
    if(!controls.childElementCount)return deviceUnavailableContent(device);
    stack.append(controls);
    return view;
  }

  private renderSwitchPage(device: Device): HTMLElement {
    return detailViews().sharedDeviceViews.renderSwitchPage.call(this.presenterHost(), device);
  }

  private presenterHost():DevicePresenterHost {
    const app=this;
    return {
      get panel(){return app.panel;},
      get context(){return app.context;},
      get panelEpoch(){return app.panelEpoch;},
      get controlBusy(){return app.controlBusy;},
      get panelIsCached(){return app.panelIsCached;},
      get snapshot(){return app.snapshot;},
      get linkedPanels(){return app.linkedPanels;},
      get linkedErrors(){return app.linkedErrors;},
      get sensorHistory(){return app.sensorHistory;},
      get historyLoading(){return app.historyLoading;},
      get historyError(){return app.historyError;},
      get energyData(){return app.energyData;},
      get energyLoading(){return app.energyLoading;},
      get energyError(){return app.energyError;},
      get panelNotice(){return app.panelNotice;},
      set panelNotice(value){app.panelNotice=value;},
      control:(...args)=>app.control(...args),
      deviceArtwork:(...args)=>app.deviceArtwork(...args),
      nativeSlider:(...args)=>app.nativeSlider(...args),
      nativeClimateChoices:(...args)=>app.nativeClimateChoices(...args),
      lightTab:siid=>app.lightTabs.get(siid),
      selectLightTab:(siid,tab)=>{app.lightTabs.set(siid,tab);},
      render:(...args)=>app.render(...args),
      setBoundProperty:(...args)=>app.setBoundProperty(...args),
      setProperty:(...args)=>app.setProperty(...args),
    };
  }

  private renderLightPage(device: Device, group: boolean): HTMLElement {
    return detailViews().sharedDeviceViews.renderLightPage.call(this.presenterHost(), device, group);
  }

  private nativeSlider(property: Property | undefined, label: string, unit: string, device: Device, disabledByPower = false, theme = '', valueProperty?: Property): HTMLElement {
    return this.control({ name: 'Slider', props: { property, label, unit, theme, valueProperty, disabledReason: disabledByPower ? '设备开启后可调节。' : undefined } }, device);
  }

  private renderCurtainPage(device: Device): HTMLElement {
    const context=this.context!,epoch=this.panelEpoch,motionKey=JSON.stringify(context);
    const currentContext=()=>epoch===this.panelEpoch&&sameContext(context,this.context)&&!this.presentationRoute.changed;
    const bindings=curtainBindings(this.panel,device.controlServiceId);
    const target=bindings?.target,position=bindings?.position,motor=bindings?.motor;
    const operationFor=(property:Property|undefined)=>property&&this.propertyOps.get(this.operationKey(device.did,property.siid,property.piid));
    const targetOp=operationFor(target),motorOp=operationFor(motor);
    const fromMotor=!!motorOp&&motorOp.revision>(targetOp?.revision??-1);
    const operation=fromMotor?motorOp:targetOp;
    const meaning=fromMotor&&motor?curtainMotorMeaning(motor,motorOp.target):undefined;
    const raw=curtainBindings(this.confirmedPanels.get(device.did)??this.panel,device.controlServiceId);
    const rawPosition=numericValue(raw?.position);
    const status=curtainStatus(raw?.status);
    const motion=this.curtainMotions.get(motionKey)??new CurtainMotion();
    this.curtainMotion=motion;this.curtainMotions.set(motionKey,motion);
    const requestedPosition=typeof targetOp?.target==='number'?targetOp.target:undefined;
    const delta=requestedPosition!==undefined&&rawPosition!==undefined?requestedPosition-rawPosition:0;
    const intent=fromMotor?meaning:requestedPosition===100||delta>0?'open':requestedPosition===0||delta<0?'close':undefined;
    const active=motion.selectCommand(device.online&&!device.sharedReadOnly&&!this.panelIsCached?{
      intent,position:rawPosition,status,explicitlyPaused:curtainExplicitlyPaused(raw?.status),
      revision:operation?.revision,pending:operation?.pending,outcome:operation?.outcome,
    }:undefined);
    const {view,backdrop}=detailViews().curtainView({device,panel:this.panel,busy:this.controlBusy,cached:this.panelIsCached,active,write:(endpoint,desired)=>{
      if(!currentContext())return;
      void this.setProperty(endpoint,desired);
      this.schedulePanelRefresh();
    }});
    const projected=operation?.pending&&meaning!=='pause'
      ?fromMotor?(meaning==='open'?100:meaning==='close'?0:undefined):requestedPosition:undefined;
    const sliderProperty=target?.access.includes('write')?target:position??target;
    const showingTarget=projected!==undefined&&projected!==rawPosition||rawPosition===undefined&&!!target;
    const slider=sliderProperty&&this.control({name:'Slider',props:{
      property:sliderProperty,label:showingTarget?'目标开度':'窗帘开合',unit:'%',theme:'curtain',curtainOpening:bindings?.opening,
      valueProperty:targetOp?.pending&&target?.access.includes('read')?target:position??target,
      liveReadout:projected??rawPosition,previewLabel:'目标开度',
    }},device);
    if(slider)view.append(slider);
    if(!bindings)return view;
    const setting=bindings.openingProperty;
    const styles=curtainOpeningChoices(setting);
    const options=new Map(styles.map(({choice,opening})=>[choice.description,opening]));
    if(setting?.access.includes('write')&&styles.length>1&&options.size===styles.length&&new Set(options.values()).size===styles.length){
      view.append(this.control({name:'Selector',props:{
        property:setting,label:'开合方式',
        choiceOrder:choice=>styles.findIndex(option=>option.choice===choice),
        choiceLabel:description=>curtainOpeningLabels[options.get(description)!],
        choiceIcon:description=>options.get(description)==='double'?'curtain-open':options.get(description)==='single-left'?'back':'arrow',
      }},device));
    }
    motion.attach(backdrop,motionKey,{position:rawPosition??numericValue(raw?.target),
      target:projected??curtainReportedTarget(raw,rawPosition,status),
      status,journey:curtainJourney(raw?.journey),pending:operation?.pending,paused:meaning==='pause',
      revision:operation?.revision,outcome:operation?.outcome},undefined,()=>{if(currentContext())void this.readProperties(true);});
    return view;
  }

  private renderFanPage(device: Device): HTMLElement {
    return detailViews().sharedDeviceViews.renderFanPage.call(this.presenterHost(), device);
  }

  private renderAirConditionerPage(device: Device): HTMLElement {
    return detailViews().sharedDeviceViews.renderAirConditionerPage.call(this.presenterHost(), device);
  }

  private nativeClimateChoices(property: Property | undefined, title: string, device: Device, disabledByPower: boolean): HTMLElement {
    return detailViews().sharedDeviceViews.nativeClimateChoices.call(this.presenterHost(), property, title, device, disabledByPower);
  }

  private renderPropertyEditor(property: Property, service: Service, device: Device, title:string, current:()=>boolean): HTMLElement {
      title=devicePropertyLabel(property,title);
      // The schema's explicit-input slot retains the previous advanced form,
      // including write-only/string values and unbounded numeric properties.
      const row = element('div', 'native-card device-control-unit property-row');
      row.dataset.control = 'PropertyEditor'; row.dataset.siid = String(property.siid); row.dataset.piid = String(property.piid); row.dataset.boundDeviceId = device.did;
      const label = element('label', 'property-label', title);
      const reading=propertyReading(property),recent=reading.source==='recent';
      const text = displayValue(recent?{...property,code:0,value:reading.value}:property);
      const value = element('span', `property-value${text===missingReadingText?' reading-unavailable':!recent&&property.code != null && property.code !== 0 ? ' value-error' : ''}`, text);
      row.append(element('div', 'property-heading', label, value));
      const reported = recent?'最近一次读取':reportedValueText(property);
      if (reported) {row.setAttribute('aria-description',reported);row.dataset.readingSource=recent?'recent':'reported';}
      if (property.access.includes('write')) {
        const reason = writeUnsupportedReason(property);
        if (reason) row.setAttribute('aria-description', [reported, reason].filter(Boolean).join(' · '));
        else {
          const input = this.propertyInput(property,current, `property-${service.siid}-${property.piid}`);
          label.htmlFor = input.id;
          const allowed=()=>current()&&!this.controlBusy&&!!this.currentDevice()?.online&&!this.currentDevice()?.sharedReadOnly;
          input.disabled=!allowed();
          const save = footerButton('应用', () => {
            if(!allowed())return;
            try { const value = coercePropertyInput(property, input.value); void this.setBoundProperty(property, value, device.did); }
            catch (error) { this.panelNotice = { tone: 'error', title: normalizeError(error).message }; this.render(); }
          },'primary');
          save.disabled=input.disabled;
          const editor=actionFooter('property-editor',save);
          editor.prepend(input);
          row.append(editor);
          if (!property.access.includes('read')) input.setAttribute('aria-description', '此属性仅支持写入，无法回读确认；请观察设备实际反馈。');
          if (property.valueRange) row.append(element('p', 'field-help', `范围 ${property.valueRange[0]}–${property.valueRange[1]} · 步长 ${property.valueRange[2]}`));
        }
      } else row.append(element('span', 'read-only-label', '只读'));
      return row;
  }

  private propertyInput(property: Property, current:()=>boolean, id: string): HTMLInputElement | HTMLButtonElement {
    return propertyEditorInput(property,id,this.panelDrafts.get(id),value=>{
      if(!current())return;
      this.panelDrafts.set(id,value);
      const draftStatus=document.getElementById('draft-status');
      if(draftStatus)draftStatus.hidden=false;
    });
  }

  private operationKey(did:string,siid:number,piid:number):string{return `${did}\n${siid}\n${piid}`;}
  private propertyDependencies(did:string,property:Property):{key:string;revision:number}[]{
    const panel=this.confirmedPanels.get(did)??(this.context?.did===did?this.panel:this.linkedPanels.get(did));
    if(!panel||property.name==='on')return [];
    const device=this.deviceIndex.find(this.snapshot?.devices,did);
    const category=device&&environmentCategory(device,panel),appliance=device&&applianceDetailCategory(device,panel);
    const same=(field:Property|undefined)=>field?.siid===property.siid&&field.piid===property.piid;
    const prerequisites:Property[]=[];
    if(device&&category==='fan'){
      const {on,mode,gear,continuous,horizontal,vertical,horizontalAngle,verticalAngle}=fanDetailBindings(device,panel);
      if(on&&[mode,gear,continuous,horizontal,vertical,horizontalAngle,verticalAngle].some(same))prerequisites.push(on);
      if(horizontal&&same(horizontalAngle))prerequisites.push(horizontal);
      if(vertical&&same(verticalAngle))prerequisites.push(vertical);
    }else if(device&&simpleClimateCategory(category)){
      const {on,mode,target,fan}=simpleClimateBindings(device,panel,category);
      if(on&&[mode,target,fan].some(same))prerequisites.push(on);
    }else if(device&&category==='air-purifier'){
      const bindings=airPurifierBindings(device,panel);
      if(bindings?.on&&[bindings.mode,bindings.fan,bindings.uv?.property,bindings.anion?.property,bindings.plasma?.property].some(same))
        prerequisites.push(bindings.on.property);
      if(bindings?.favorite&&bindings.mode&&same(bindings.fan))prerequisites.push(bindings.mode);
    }else if(device&&(category==='air-conditioner'||category==='air-condition-outlet')){
      const bindings=climateBindings(panel,undefined,device.controlServiceId);
      if(bindings&&[bindings.mode,bindings.target,bindings.fan,bindings.horizontal,bindings.vertical].some(same))
        prerequisites.push(bindings.on);
    }else if(device&&(appliance==='hood'||appliance==='integrated-stove'||appliance==='ceiling-fan')){
        const bindings=kitchenFanBindings(device,panel,appliance);
        if(bindings.on&&[bindings.mode,bindings.speed,bindings.swing?.property].some(same))prerequisites.push(bindings.on.property);
    }else{
      prerequisites.push(...panel.services.flatMap(s=>s.properties).filter(p=>p.siid===property.siid&&p.name==='on'));
    }
    return prerequisites.flatMap(p=>{
      const key=this.operationKey(did,p.siid,p.piid),op=this.propertyOps.get(key);
      return op?.pending?[{key,revision:op.revision}]:[];
    });
  }
  private startOptimisticProperty(property:Property,value:Json,did:string):boolean{
    if(!this.context)return false;
    const panel=did===this.context.did?this.panel:this.linkedPanels.get(did);
    const device=this.deviceIndex.find(this.snapshot?.devices,did);
    if(property.name==='color'&&!lightChannelBindings(panel,panel?.specType??device?.specType).some(({color})=>
      color?.siid===property.siid&&color.piid===property.piid))return false;
    const actual=(this.confirmedPanels.get(did)??panel)?.services.flatMap(s=>s.properties).find(p=>p.siid===property.siid&&p.piid===property.piid)??property;
    if(!panel||!device?.online||device.sharedReadOnly||!actual.access.includes('write')||
      writeUnsupportedReason(actual)&&!(typeof value==='boolean'&&lightPowerWithoutReading(panel,actual)))return false;
    const opener=windowOpenerRails(panel,device.controlServiceId).find(rail=>rail.siid===actual.siid&&
      (rail.motor?.piid===actual.piid||rail.target?.piid===actual.piid));
    const key=this.operationKey(did,property.siid,property.piid);
    this.propertyContexts.set(key,{context:{...this.context,did},homeEpoch:this.homeEpoch,windowOpener:!!opener});
    if(opener||actual.name==='motor-control'||actual.name==='target-position'){
      const curtain=curtainBindings(panel,actual.siid);
      const movement=opener??curtain;
      const alternate=actual.piid===movement?.motor?.piid?movement?.target:movement?.motor;
      if(alternate){
        const alternateKey=this.operationKey(did,alternate.siid,alternate.piid);
        if(this.propertyOps.get(alternateKey)?.pending)this.propertyOps.cancel(alternateKey,false);
      }
    }
    const dependencies=this.propertyDependencies(did,actual);
    this.panelNotice=undefined;this.propertyOps.write(key,value,actual.value??null,dependencies);return true;
  }
  private recentPanel={epoch:-1,values:new Map<string,NonNullable<Property['recentObservation']>>()};
  private acceptPanel(panel:DevicePanel,readVersion:number,passive=false,observedAt?:number):void{
    if(observedAt!==undefined&&this.context?.did===panel.did){
      this.panelReadAt=observedAt;
      const device=this.currentDevice();
      if(washerPageEligible(device,panel)){
        const live=panel.washerDrums?.some(drum=>drum.state!=='unknown')
          ||panel.washerRuntime?.state&&panel.washerRuntime.state!=='unknown';
        this.washerReadAt=live?observedAt:undefined;
      }
      const category=device&&applianceDetailCategory(device,panel);
      if(category==='dishwasher'||category==='sterilizer')this.kitchenCycleReadAt=observedAt;
    }
    const previous=this.confirmedPanels.get(panel.did);
    const carried=new Set<Property>();
    const openerRails=windowOpenerRails(panel);
    panel={...panel,services:panel.services.map(s=>{
      const opener=openerRails.find(rail=>rail.siid===s.siid);
      const motionRevision=opener?Math.max(-1,...[opener.motor,opener.target].flatMap(p=>p?
        [this.propertyOps.get(this.operationKey(panel.did,p.siid,p.piid))?.revision??-1]:[])):
        s.name==='curtain'?Math.max(-1,...s.properties.filter(p=>p.name==='motor-control'||p.name==='target-position')
        .map(p=>this.propertyOps.get(this.operationKey(panel.did,p.siid,p.piid))?.revision??-1)):-1;
      return {...s,properties:s.properties.map(p=>{
        const op=this.propertyOps.get(this.operationKey(panel.did,p.siid,p.piid));
        const motionReport=p.piid===opener?.position?.piid||['current-position','status'].includes(p.name);
        if(previous&&(op&&op.revision>readVersion||motionReport&&motionRevision>readVersion)){
          const old=previous.services.find(s=>s.siid===p.siid)?.properties.find(q=>q.piid===p.piid);
          if(old){carried.add(old);return old;}
        }
        return p;
      })};
    })};
    this.confirmedPanels.set(panel.did,panel);
    this.confirmedPanelVersions.set(panel.did,readVersion);
    if(panel.did===this.context?.did&&this._cooking?.actual&&!this._cooking.pending&&
      cookingCategory(panel.specType)&&!this.presentationRoute.changed)this.cooking.observe(panel);
    this.rememberDevice(panel);
    let display=panel;
    if(this.context?.did===panel.did){
      if(this.recentPanel.epoch!==this.panelEpoch)this.recentPanel={epoch:this.panelEpoch,values:new Map()};
      const device=this.currentDevice(),now=Date.now(),values=this.recentPanel.values;
      for(const [key,entry] of values)if(entry.expiresAt<=now)values.delete(key);
      if(!device?.online||device.sharedReadOnly)values.clear();
      else display={...panel,services:panel.services.map(s=>({...s,properties:s.properties.map(p=>{
        const key=JSON.stringify([panel.did,panel.model,panel.specType,s.name,p.siid,p.piid,p.name,p.unit,p.format,
          p.valueRange,p.valueList,p.access,p.unsupportedReason]),old=values.get(key);
        if(isReadableValue(p)){if(!carried.has(p))values.set(key,{value:p.value!,expiresAt:now+30000});return p;}
        if(p.code===-704042011||p.code===-704010000||!passive||old&&old.expiresAt<=now){values.delete(key);return p;}
        return old?{...p,recentObservation:old}:p;
      })}))};
    }
    const merged=this.projectPanel(display,readVersion);
    this.linkedPanels.set(panel.did,merged);if(panel.did===this.context?.did)this.panel=merged;
  }
  private projectPanel(panel:DevicePanel,readVersion:number):DevicePanel{return {...panel,services:panel.services.map(service=>({...service,properties:service.properties.map(property=>{
      const key=this.operationKey(panel.did,property.siid,property.piid),view=this.propertyOps.display(key,property.value,readVersion);
      if(view.phase)return{...property,value:view.value,code:0,pending:view.phase};
      if(this.propertyOps.get(key)?.settledRevision&&this.propertyOps.get(key)!.settledRevision>readVersion)return{...property,value:view.value,code:0,pending:undefined};
      return property;
    })}))};}
  private propertyOperationChanged(changedKey?:string):void{
    const update=(panel:DevicePanel)=>({...panel,services:panel.services.map(service=>({...service,properties:service.properties.map(property=>{
      const key=this.operationKey(panel.did,property.siid,property.piid),cell=this.propertyOps.get(key);if(!cell)return property;
      if(cell.pending)return{...property,value:cell.target,code:0,pending:cell.phase};
      return property.pending||cell.settledRevision>(this.confirmedPanelVersions.get(panel.did)??0)?{...property,value:cell.confirmed,pending:undefined}:property;
    })}))});
    if(this.panel)this.panel=update(this.confirmedPanels.get(this.panel.did)??this.panel);for(const[did,panel]of this.linkedPanels)this.linkedPanels.set(did,update(this.confirmedPanels.get(did)??panel));
    const settled=this.propertyOps.lastSettled;if(settled&&settled.settledRevision>this.operationNoticeRevision){this.operationNoticeRevision=settled.settledRevision;if(settled.outcome==='rejected'){this.panelNotice=undefined;this.uiNotice=undefined;}}
    if(this.context)this.render(true);
    this.homeCardChanged(changedKey?new Set([parseOperationKey(changedKey)[0]]):undefined);
  }
  private propertyRequest(key:string,value:Json,read:boolean):Promise<PropertyReply>{
    const revision = this.propertyOps.get(key)?.revision;
    const [did, siid, piid] = parseOperationKey(key);
    const response = read ? this.propertyTransport(key,value,true) :
      this.serializeDevice(did,()=>this.propertyOps.get(key)?.revision!==revision||!this.propertyOps.get(key)?.pending?Promise.resolve({outcome:'pending' as const,message:'已由最新操作替代'}):this.propertyTransport(key,value,false));
    if (value !== true || siid !== 2 || piid !== 1 || revision === undefined ||
      did !== this.context?.did || this.currentDevice()?.model !== 'xiaomi.airc.rr1r00') return response;
    return response.then(reply => {
      if (reply.outcome === 'confirmed') void this.refreshClimateModeAfterPower(key, revision);
      return reply;
    });
  }
  private async refreshClimateModeAfterPower(powerKey: string, revision: number): Promise<void> {
    const context = this.context;
    const device = this.currentDevice();
    if (!context || device?.model !== 'xiaomi.airc.rr1r00' || !device.online || device.sharedReadOnly) return;
    const epoch = this.panelEpoch;
    const current = () => epoch === this.panelEpoch && sameContext(context, this.context) &&
      this.propertyOps.get(powerKey)?.revision === revision && this.propertyOps.get(powerKey)?.outcome !== 'rejected' &&
      !this.panelIsCached && !this.presentationRoute.changed && this.currentDevice()?.online && !this.currentDevice()?.sharedReadOnly;
    const missingMode = () => {
      const bindings = climateBindings(this.panel, undefined, device.controlServiceId);
      const on = bindings?.on, mode = bindings?.mode;
      if (!isReadableValue(on) || on.value !== true || this.operationKey(context.did,on.siid,on.piid) !== powerKey ||
        !mode || mode.pending || mode.code === -704010000 ||
        isReadableValue(mode) && mode.valueList?.some(choice => choice.value === mode.value)) return;
      return mode;
    };
    if (!current() || !missingMode()) return;
    try {
      const fresh = await this.transport.readClimateMode(context);
      if (!current() || !this.panel) return;
      const mode = missingMode(), baseline = this.confirmedPanels.get(context.did);
      if (!mode || !baseline || !isReadableValue(fresh) || fresh.code !== 0 ||
        fresh.siid !== mode.siid || fresh.piid !== mode.piid || fresh.name !== mode.name ||
        !mode.valueList?.some(choice => choice.value === fresh.value)) return;
      const observed = { ...mode, value: fresh.value, code: 0, lastReported: undefined, recentObservation: undefined };
      this.confirmedPanels.set(context.did, updateClimateMode(baseline, observed));
      this.panel = updateClimateMode(this.panel, observed);
      this.linkedPanels.set(context.did, this.panel);
      this.render(true);
    } catch (error) {
      if (current()) this.handleSessionError(normalizeError(error));
    }
  }
  private pendingDeviceSends=0;
  private serializeDevice<T>(did:string,send:()=>Promise<T>):Promise<T>{this.pendingDeviceSends++;const task=(this.deviceSends.get(did)??Promise.resolve()).then(send).finally(()=>{this.pendingDeviceSends--;});this.deviceSends.set(did,task.then(()=>{},()=>{}));return task;}
  private async propertyTransport(key:string,value:Json,read:boolean):Promise<PropertyReply>{
    const panelEpoch=this.panelEpoch;
    const binding=this.propertyContexts.get(key);if(!binding)throw {kind:'staleContext',message:'设备已经关闭。'};
    const[did,siid,piid]=parseOperationKey(key),context={...binding.context},version=this.propertyOps.version;
    const current=()=>binding.homeEpoch===this.homeEpoch&&this.snapshot?.homeId===context.homeId&&this.snapshot.generation===context.generation;
    try{
      if(!current())throw {kind:'staleContext',message:'家庭已经切换，未发送排队操作。'};
      if(binding.homePower){

        const intent=value?'on':'off';const r=await(read?this.transport.confirmHomeCard(context,intent):this.transport.changeHomeCard(context,intent));if(!current())throw {kind:'staleContext',message:'家庭已经切换。'};if(r.card&&this.homeCards)this.homeCards={...this.homeCards,cards:this.homeCards.cards.map(c=>c.did===did?r.card!:c)};return{outcome:r.verified?'confirmed':'pending',actual:r.actual==='on'?true:r.actual==='off'?false:undefined,message:r.message};}
      const confirmed=this.confirmedPanels.get(did);
      if(!read&&binding.playbackEpoch!==undefined){
        const device=this.currentDevice();
        if(binding.playbackEpoch!==this.panelEpoch||!sameContext(context,this.context)||this.presentationRoute.changed||
          this.panelIsCached||!device?.online||device.sharedReadOnly||!confirmed||!audioDetailEligible(device,confirmed))
          throw {kind:'staleContext',message:''};
        const audio=audioBindings(device,confirmed),state=playbackBinding(audio.state);
        const command=state&&state.property.siid===siid&&state.property.piid===piid?
          value===state.playing?audio.play:value===state.paused?audio.pause:undefined:undefined;
        if(!command)throw {kind:'unsupported',message:''};
        if(command===audio.play){
          const availability=this.speaker.playbackStatus(audio);
          if(!availability.resumable&&!(availability.playing&&audio.hasSong!==false))throw {kind:'unavailable',message:''};
        }
        await this.transport.runAction(context,command.action.siid,command.action.aiid,command.inputs);
        return {outcome:'pending',message:''};
      }
      const p=confirmed?.services.find(s=>s.siid===siid)?.properties.find(p=>p.piid===piid);
      const curtain=p?.name==='motor-control'||p?.name==='target-position'?curtainBindings(confirmed,siid):undefined;
      const device=binding.windowOpener?this.deviceIndex.find(this.snapshot?.devices,did):undefined;
      const opener=device&&windowOpenerRails(confirmed,device.controlServiceId).find(rail=>rail.siid===siid&&
        (rail.motor?.piid===piid||rail.target?.piid===piid));
      if(binding.windowOpener&&(!device?.online||device.sharedReadOnly||!opener?.online))
        throw {kind:'unavailable',message:''};
      const movement=opener||curtain;
      const targetPosition=movement?.position;
      const range=targetPosition?.valueRange;
      const position=binding.homeCurtain?{siid:2,piid:4}:
        p===movement?.target&&range&&typeof value==='number'&&value>=range[0]&&value<=range[1]&&
        Math.abs((value-range[0])/range[2]-Math.round((value-range[0])/range[2]))<1e-7?targetPosition:undefined;
      const writeOnlyMotor=p===movement?.motor&&!!p&&!p.access.includes('read');
      const meaning=writeOnlyMotor&&p?curtainMotorMeaning(p,value):undefined;
      const feedback=movement&&meaning?
        (opener?curtainFeedback({position:opener.position},meaning):undefined)??curtainFeedback(movement,meaning):undefined;
      const submitOnly=!!opener&&writeOnlyMotor&&!feedback;
      const expected=feedback?.value??value,observed=feedback?.property??position;
      if(read&&writeOnlyMotor&&!feedback)throw {kind:'readbackFailed',message:''};
      const result=await(read?this.transport.confirmProperty(context,observed?.siid??siid,observed?.piid??piid,expected):
        this.transport.setProperty(context,siid,piid,value));
      if(!current())throw {kind:'staleContext',message:'家庭已经切换。'};
      if(result.panel.did!==did)throw {kind:'protocol',message:'设备回读标识不匹配，仍待确认。'};
      const actual=result.panel.services.find(service=>service.siid===(observed?.siid??siid))?.properties.find(property=>property.piid===(observed?.piid??piid));
      // A confirmation for an adjustment can carry mode metadata from before
      // the focused mode read. Leave power and mode replies on their own path.
      const before = result.panel.model === 'xiaomi.airc.rr1r00' && !(siid === 2 && (piid === 1 || piid === 2))
        ? climateBindings(this.confirmedPanels.get(did))?.mode : undefined;
      const readingId = observed ?? {siid,piid};
      const panel = isReadableValue(before) && (before.siid !== readingId.siid || before.piid !== readingId.piid)
        ? updateClimateMode(result.panel, before) : result.panel;
      this.acceptPanel(panel,version);
      if(!read&&confirmed&&cachedDetailViews&&this.propertyOps.get(key)?.target===value){
        const controls=cachedDetailViews.bedControls(confirmed);
        if(controls.axes.length&&p&&cachedDetailViews.bedCommandAvailable(controls,{property:p,value,momentary:false}))
          this.followBedMotion(context,panelEpoch);
      }
      if(submitOnly)return {outcome:'submitted',message:''};
      if(writeOnlyMotor)return {outcome:read&&actual?.code===0&&actual.value===expected?'confirmed':'pending',actual:undefined,message:result.message};
      return{outcome:(position?actual&&isReadableValue(actual)&&actual.value===value:result.verified)?'confirmed':'pending',actual:actual&&isReadableValue(actual)?actual.value:undefined,message:result.message};
    }catch(error){const failure=normalizeError(error);if(current())this.handleSessionError(failure);throw failure;}
  }
  private async setBoundProperty(property: Property, value: Json, did: string): Promise<void> {
    if (did === this.context?.did) { await this.setProperty(property, value); return; }
    if(this.startOptimisticProperty(property,value,did))return;
    if (!this.context || this.controlBusy) return;
    const device = this.currentDevice();
    const target = device && splitChildren(this.snapshot?.devices ?? [], device).find(item => item.did === did);
    const reason = controlReason(property, !!target?.online, false);
    if (!target || reason) { this.panelNotice = { tone: 'warning', title: reason ?? '设备分组已变化，请重新打开设备。' }; this.render(); return; }
    const context = { ...this.context }; const epoch = this.panelEpoch;
    this.controlBusy = true; this.panelNotice = undefined; this.render();
    try {
      const result = await this.transport.setProperty({ ...context, did }, property.siid, property.piid, value);
      if (epoch !== this.panelEpoch || !sameContext(context, this.context)) return;
      if (result.panel.did !== did) throw new Error('控制回读的按键不匹配，请重新读取状态。');
      this.linkedPanels.set(did, result.panel);
      this.panelNotice = result.verified?undefined:{tone:'warning',title:'设备状态尚未确认',message:result.message};
    } catch (error) {
      if (epoch !== this.panelEpoch || !sameContext(context, this.context)) return;
      const appError = normalizeError(error); this.panelNotice = { tone: 'error', title: appError.message }; this.handleSessionError(appError);
    } finally {
      if (epoch === this.panelEpoch && sameContext(context, this.context)) { this.controlBusy = false; this.render(); this.schedulePanelRefresh(); }
    }
  }

  private async setProperty(property: Property, value: Json): Promise<void> {
    if(this.presentationRoute.changed)return;
    if(this.context&&this.startOptimisticProperty(property,value,this.context.did))return;
    if (!this.context || this.controlBusy) return;
    const unsupportedReason = writeUnsupportedReason(property);
    if (unsupportedReason) { this.panelNotice = { tone: 'warning', title: unsupportedReason }; this.render(); return; }
    const context = { ...this.context }; const epoch = this.panelEpoch;
    this.controlBusy = true; this.panelNotice = undefined; this.render();
    try {
      const result = await this.serializeDevice(context.did,()=>this.transport.setProperty(context, property.siid, property.piid, value));
      if (epoch !== this.panelEpoch || !sameContext(context, this.context)) return;
      if (result.panel.did !== context.did) throw new Error('控制返回的设备不匹配，请重新读取状态。');
      this.acceptPanel(result.panel,this.propertyOps.version);
      this.panelDrafts.delete(`property-${property.siid}-${property.piid}`);
      this.panelNotice = result.verified?undefined:{tone:'warning',title:'设备状态尚未确认',message:result.message};
    } catch (error) {
      if (epoch !== this.panelEpoch || !sameContext(context, this.context)) return;
      const appError = normalizeError(error); this.panelNotice = { tone: 'error', title: appError.message }; this.handleSessionError(appError);
    } finally {
      if (epoch === this.panelEpoch && sameContext(context, this.context)) { this.controlBusy = false; this.render(); }
    }
  }

  private toiletSetting?:string;
  private directActions=new Set<string>();
  private directActionKey(context:DeviceContext,epoch:number,command:DirectCommand):string{
    if('property' in command)return JSON.stringify([epoch,context.homeId,context.generation,context.did,'property',command.property.siid,command.property.piid,command.value]);
    const {action,inputs}=command;
    return JSON.stringify([epoch,context.homeId,context.generation,context.did,action.siid,action.aiid,inputs]);
  }
  private async submitDirectAction(context:DeviceContext,epoch:number,command:DirectCommand,allowed?:()=>boolean):Promise<void>{
    const key=this.directActionKey(context,epoch,command);
    if(this.directActions.has(key))return;
    const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context)&&!this.presentationRoute.changed;
    const queuedAt=Date.now();
    this.directActions.add(key);
    this.render(true);
    try{
      const submitted=await this.serializeDevice(context.did,()=>{
        if(!current()||this.panelIsCached||!this.currentDevice()?.online||this.currentDevice()?.sharedReadOnly||allowed?.()===false||Date.now()-queuedAt>=30000)
          return Promise.resolve(false);
        if('property' in command)return this.transport.setProperty(context,command.property.siid,command.property.piid,command.value).then(()=>true);
        return this.transport.runAction(context,command.action.siid,command.action.aiid,command.inputs).then(()=>true);
      });
      if(submitted&&current()){
        this.followBedMotion(context,epoch);
        if(!this.bedMotion)void this.readProperties();
      }
    }catch(error){if(current())this.handleSessionError(normalizeError(error));}
    finally{
      this.directActions.delete(key);
      if(current())this.render(true);
    }
  }

  private async logout(): Promise<void> {
    if (this.logoutBusy) return;
    this.feedbackGuide?.interrupt();
    this.cancelStartupMonitor();
    this.logoutBusy = true; this.render();
    try {
      await this.transport.logout();
      ++this.loginEpoch; ++this.homeEpoch;
      this.cancelHomeInventoryRead();
      if (this.loginTimer) clearTimeout(this.loginTimer);
      if (this.homeRefreshTimer) clearTimeout(this.homeRefreshTimer);
      this.session = undefined;this.accountProfile=undefined;this.profileError=false;this.homes = []; this.selectedHomeId = ''; this.feedback?.close();clearFeedbackCamera();this.snapshot = undefined;
      this.homeRetryAt=this.loginRetryAt=0;
      this.clearPanel(); this.resetLocalView(); this.homeError = undefined; this.loginState = 'idle'; this.homesLoading = false; this.homeBusy = false;
    } catch (error) { showToast(document.body,normalizeError(error).message,false); }
    this.logoutBusy = false; this.render();
  }
  private control(node: ControlNode, device: Device, allowed?:(property:Property)=>boolean): HTMLElement {
    const context=this.context?{...this.context}:undefined,epoch=this.panelEpoch;
    const current=()=>epoch===this.panelEpoch&&sameContext(context,this.context);
    const control = renderControl(node, { device, busy:this.panelIsCached, write: (property, value) => { if(current()&&allowed?.(property)!==false)void this.setBoundProperty(property, value, device.did); }, error: error => { if(current()){this.panelNotice = { tone: 'error', title: normalizeError(error).message }; this.render();} },interactionEnded:()=>{if(current())this.render(true);} });
    control.dataset.boundDeviceId = device.did;
    return control;
  }


  private renderOutletPage(device: Device): HTMLElement {
    return detailViews().sharedDeviceViews.renderOutletPage.call(this.presenterHost(), device);
  }


}
