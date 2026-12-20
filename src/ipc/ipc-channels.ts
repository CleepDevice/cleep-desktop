import type { InvokeChannel, ReceiveChannel, SendChannel } from './ipc-contract';

/**
 * Runtime allowlists for the preload bridge.
 * Kept in sync with InvokeContract / SendContract / ReceiveContract via satisfies + exhaustiveness checks.
 */

export const INVOKE_CHANNELS = [
  'bus-get-network-config',
  'bus-set-network-interface',
  'cache-delete-file',
  'cache-get-infos',
  'cache-purge-files',
  'firmware-list',
  'firmware-delete',
  'firmware-unknown',
  'firmware-set-blocking',
  'firmware-download',
  'firmware-scan-pico',
  'firmware-scan-serial',
  'firmware-scan-targets',
  'firmware-check-permissions',
  'firmware-flash-preview',
  'firmware-flash',
  'firmware-cancel-flash',
  'firmware-erase',
  'news-cache-get',
  'news-cache-save',
  'devices-bind-webview',
  'devices-delete-device',
  'devices-get-ui-state',
  'devices-prepare-auth',
  'devices-refresh-remote-url',
  'developer-get-status',
  'developer-list-apps',
  'developer-save-ssh',
  'developer-clear-ssh',
  'developer-sync-now',
  'developer-list-remote-apps',
  'developer-fetch-device-logs',
  'developer-pull-now',
  'developer-install-requirements',
  'get-changelog',
  'get-electron-log-path',
  'iso-get-drives',
  'iso-get-isos',
  'iso-get-wifi-networks',
  'iso-has-wifi',
  'iso-refresh-wifi-networks',
  'open-dialog',
  'settings-filepath',
  'settings-get',
  'settings-get-all',
  'settings-get-selected',
  'settings-set-all',
  'settings.has',
  'update-device-auth',
  'updater-check-for-updates',
  'updater-get-software-versions',
  'vault-change-passphrase',
  'vault-disable',
  'vault-dismiss-unlock',
  'vault-enable',
  'vault-ensure-unlocked',
  'vault-get-status',
  'vault-lock',
  'vault-recover',
  'vault-regenerate-recovery-codes',
  'vault-unlock',
  'vault-unlock-dialog-closed',
  'website-auth-get-api-url',
  'website-auth-get-session',
  'website-auth-load-credentials',
  'website-auth-login',
  'website-auth-logout',
  'website-publish-app',
] as const satisfies readonly InvokeChannel[];

export const SEND_CHANNELS = [
  'download-file',
  'download-file-cancel',
  'iso-cancel-install',
  'iso-start-install',
  'logger-log',
  'open-electron-logs',
  'open-url-in-browser',
  'settings-set',
  'updater-quit-and-install',
] as const satisfies readonly SendChannel[];

export const RECEIVE_CHANNELS = [
  'auth-error',
  'device-auth-updated',
  'devices-message',
  'devices-message-bus-connected',
  'devices-message-bus-error',
  'devices-message-bus-updating',
  'devices-updated',
  'download-file-started',
  'download-file-status',
  'firmware-download-progress',
  'firmware-flash-progress',
  'iso-install-progress',
  'open-modal',
  'open-page',
  'updater-cleepbus-download-progress',
  'updater-cleepbus-update-available',
  'updater-cleepdesktop-download-progress',
  'updater-cleepdesktop-update-available',
  'updater-rpi-imager-download-progress',
  'updater-rpi-imager-update-available',
  'vault-status-changed',
  'vault-unlock-required',
  'developer-status-changed',
  'developer-sync-log',
  'developer-pip-install-log',
  'website-auth-changed',
  'website-publish-progress',
  'webview-http-error',
  'webview-new-window',
] as const satisfies readonly ReceiveChannel[];

/** Fail compilation if a contract key is missing from the runtime allowlist. */
type AssertExhaustive<Contract, List extends readonly string[]> =
  Exclude<keyof Contract, List[number]> extends never ? true : Exclude<keyof Contract, List[number]>;

const _invokeExhaustive: AssertExhaustive<
  import('./ipc-contract').InvokeContract,
  typeof INVOKE_CHANNELS
> = true;
const _sendExhaustive: AssertExhaustive<import('./ipc-contract').SendContract, typeof SEND_CHANNELS> =
  true;
const _receiveExhaustive: AssertExhaustive<
  import('./ipc-contract').ReceiveContract,
  typeof RECEIVE_CHANNELS
> = true;

void _invokeExhaustive;
void _sendExhaustive;
void _receiveExhaustive;

function includesChannel(channels: readonly string[], channel: string): boolean {
  return channels.includes(channel);
}

export function assertInvokeChannel(channel: string): asserts channel is InvokeChannel {
  if (!includesChannel(INVOKE_CHANNELS, channel)) {
    throw new Error(`Blocked IPC invoke channel: ${channel}`);
  }
}

export function assertSendChannel(channel: string): asserts channel is SendChannel {
  if (!includesChannel(SEND_CHANNELS, channel)) {
    throw new Error(`Blocked IPC send channel: ${channel}`);
  }
}

export function assertReceiveChannel(channel: string): asserts channel is ReceiveChannel {
  if (!includesChannel(RECEIVE_CHANNELS, channel)) {
    throw new Error(`Blocked IPC receive channel: ${channel}`);
  }
}

export type { InvokeChannel, ReceiveChannel, SendChannel } from './ipc-contract';
