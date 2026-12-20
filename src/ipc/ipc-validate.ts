/**
 * Runtime Zod validation for renderer → main IPC payloads.
 * Applied in handleInvoke / onRendererSend before user handlers run.
 */

import { z, type ZodError, type ZodType, type ZodTypeAny } from 'zod';
import type {
  InvokeChannel,
  InvokeRequest,
  SendChannel,
  SendPayload,
} from './ipc-contract';

/** Basename only — blocks path traversal used against cache / install filenames. */
const safeBasename = z
  .string()
  .min(1)
  .refine((value) => !value.includes('\0') && !value.includes('..') && !/[\\/]/.test(value), {
    message: 'must be a basename without path separators',
  });

const nonEmptyString = z.string().min(1);

const httpOrHttpsUrl = z.string().refine(
  (value) => {
    try {
      const protocol = new URL(value).protocol;
      return protocol === 'http:' || protocol === 'https:';
    } catch {
      return false;
    }
  },
  { message: 'must be an http(s) URL' },
);

const isoSourceUrl = z.string().refine(
  (value) => {
    try {
      const protocol = new URL(value).protocol;
      return protocol === 'http:' || protocol === 'https:' || protocol === 'file:';
    } catch {
      return false;
    }
  },
  { message: 'must be an http(s) or file URL' },
);

const sha256OrEmpty = z
  .union([z.string().regex(/^[a-fA-F0-9]{64}$/), z.literal(''), z.undefined()])
  .transform((value) => value ?? '');

type SettingsValueSchema =
  | null
  | boolean
  | string
  | number
  | SettingsValueSchema[]
  | { [key: string]: SettingsValueSchema };

const settingsValue: ZodType<SettingsValueSchema> = z.lazy(() =>
  z.union([
    z.null(),
    z.boolean(),
    z.string(),
    z.number(),
    z.array(settingsValue),
    z.record(z.string(), settingsValue),
  ]),
);

const settingsObject = z.record(z.string(), settingsValue);

const wifiData = z
  .object({
    network: z.string(),
    security: z.string(),
    password: z.string(),
    hidden: z.boolean(),
  })
  .nullable();

const installData = z.object({
  isoUrl: isoSourceUrl,
  isoSha256: sha256OrEmpty,
  isoFilename: safeBasename,
  isoPath: z.string().optional(),
  drivePath: nonEmptyString,
  wifiData,
  firstRunScriptPath: z.string().optional(),
});

const openDialogOptions = z
  .object({
    title: z.string().optional(),
    filters: z
      .array(
        z.object({
          name: z.string(),
          extensions: z.array(z.string()),
        }),
      )
      .optional(),
    properties: z.array(z.string()).optional(),
    // Custom flags historically sent by the Angular ISO dialog
    openFile: z.boolean().optional(),
    openDirectory: z.boolean().optional(),
    multiSelections: z.boolean().optional(),
    showHiddenFiles: z.boolean().optional(),
  })
  .passthrough();

const authEvent = z.object({
  url: nonEmptyString,
  deviceUuid: nonEmptyString,
  account: nonEmptyString,
  password: z.string(),
  saveToVault: z.boolean().optional(),
});

const loggerMessage = z.object({
  level: z.enum(['no', 'debug', 'info', 'warn', 'error']),
  message: z.string(),
  extra: z.unknown().optional(),
});

const keyValue = z.object({
  key: nonEmptyString,
  value: settingsValue,
});

const downloadFileOptions = z.object({
  url: httpOrHttpsUrl,
  title: z.string().optional(),
});

const vaultPassphraseRequest = z.object({
  passphrase: z.string().min(1),
});

const vaultChangePassphraseRequest = z.object({
  currentPassphrase: z.string().min(1),
  nextPassphrase: z.string().min(1),
});

const vaultRecoverRequest = z.object({
  recoveryCode: nonEmptyString,
  newPassphrase: z.string().min(1),
});

type InvokeSchemaMap = {
  [C in InvokeChannel]: [InvokeRequest<C>] extends [void] ? null : ZodTypeAny;
};

type SendSchemaMap = {
  [C in SendChannel]: [SendPayload<C>] extends [void] ? null : ZodTypeAny;
};

/**
 * null = channel has no request payload.
 * Every non-void invoke channel must have a schema (compile-time exhaustiveness).
 */
export const INVOKE_REQUEST_SCHEMAS: InvokeSchemaMap = {
  'bus-get-network-config': null,
  // Empty string means automatic interface selection.
  'bus-set-network-interface': z.string(),
  'cache-delete-file': safeBasename,
  'cache-get-infos': null,
  'cache-purge-files': null,
  'firmware-list': null,
  'firmware-delete': nonEmptyString,
  'firmware-unknown': z.array(nonEmptyString),
  'firmware-set-blocking': z.boolean(),
  'firmware-download': z.object({
    deviceUuid: nonEmptyString,
    module: nonEmptyString,
    baseUrl: httpOrHttpsUrl,
    firmwares: z.array(
      z.object({
        id: nonEmptyString,
        hash: nonEmptyString,
        name: z.string(),
        app: z.string(),
        version: z.string().optional(),
        firmware_version: z.string().optional(),
        kind: z.string(),
        date: z.string(),
        targets: z.array(z.string()).optional(),
        requires_bootsel: z.boolean().optional(),
        description: z.string().nullable().optional(),
        urls: z.object({
          zip: nonEmptyString,
          manifest: nonEmptyString,
        }),
      }),
    ),
  }),
  'firmware-scan-pico': null,
  'firmware-scan-serial': null,
  'firmware-scan-targets': null,
  'firmware-check-permissions': null,
  'firmware-flash-preview': z.object({
    hash: nonEmptyString,
    mountPath: z.string().optional(),
    serialPath: z.string().optional(),
    targetId: z.string().optional(),
    autoPrepare: z.boolean().optional(),
  }),
  'firmware-flash': z.object({
    hash: nonEmptyString,
    mountPath: z.string().optional(),
    serialPath: z.string().optional(),
    targetId: z.string().optional(),
    autoPrepare: z.boolean().optional(),
  }),
  'firmware-cancel-flash': null,
  'firmware-erase': z.object({
    mountPath: z.string().optional(),
    targetId: z.string().optional(),
  }),
  'news-cache-get': null,
  'news-cache-save': z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      slug: nonEmptyString,
      excerpt: z.string(),
      bodyHtml: z.string(),
      publishedAt: z.number().nullable(),
      coverUrl: z.string().nullable(),
    }),
  ),
  'devices-delete-device': nonEmptyString,
  'devices-get-ui-state': null,
  'devices-prepare-auth': z.object({
    url: nonEmptyString,
    deviceUuid: nonEmptyString,
  }),
  'devices-refresh-remote-url': z.object({
    deviceUuid: nonEmptyString,
    app: z.string().optional(),
  }),
  'devices-bind-webview': z.object({
    webContentsId: z.number().int().nonnegative(),
    deviceUuid: nonEmptyString,
    gatewayDeviceUuid: z.string().optional(),
  }),
  'developer-get-status': null,
  'developer-list-apps': null,
  'developer-save-ssh': z.object({
    deviceUuid: nonEmptyString,
    password: z.string().min(1),
    username: z.string().optional(),
  }),
  'developer-clear-ssh': z.object({
    deviceUuid: nonEmptyString,
  }),
  'developer-sync-now': z
    .object({
      folderNames: z.array(z.string()).optional(),
    })
    .optional(),
  'developer-list-remote-apps': null,
  'developer-fetch-device-logs': null,
  'developer-pull-now': z
    .object({
      moduleNames: z.array(z.string()).optional(),
      includeCore: z.boolean().optional(),
    })
    .optional(),
  'developer-install-requirements': z
    .object({
      includeTest: z.boolean().optional(),
      syncCore: z.boolean().optional(),
    })
    .optional(),
  'get-changelog': null,
  'get-electron-log-path': null,
  'iso-get-drives': null,
  'iso-get-isos': z.boolean().optional(),
  'iso-get-wifi-networks': null,
  'iso-has-wifi': null,
  'iso-refresh-wifi-networks': null,
  'open-dialog': openDialogOptions,
  'settings-filepath': null,
  'settings-get': nonEmptyString,
  'settings-get-all': null,
  'settings-get-selected': z.array(nonEmptyString),
  'settings-set-all': settingsObject,
  'settings.has': nonEmptyString,
  'update-device-auth': authEvent,
  'updater-check-for-updates': null,
  'updater-get-software-versions': null,
  'vault-change-passphrase': vaultChangePassphraseRequest,
  'vault-disable': vaultPassphraseRequest,
  'vault-dismiss-unlock': null,
  'vault-enable': vaultPassphraseRequest,
  'vault-ensure-unlocked': null,
  'vault-get-status': null,
  'vault-lock': null,
  'vault-recover': vaultRecoverRequest,
  'vault-regenerate-recovery-codes': vaultPassphraseRequest,
  'vault-unlock': vaultPassphraseRequest,
  'vault-unlock-dialog-closed': null,
  'website-auth-get-api-url': null,
  'website-auth-get-session': null,
  'website-auth-load-credentials': null,
  'website-auth-login': z.object({
    email: nonEmptyString,
    password: z.string().min(1),
  }),
  'website-auth-logout': null,
  'website-publish-app': z.object({
    deviceUuid: nonEmptyString,
    module: nonEmptyString,
    version: z.string().optional(),
    channel: z.enum(['release', 'release-candidate']).optional(),
  }),
};

export const SEND_PAYLOAD_SCHEMAS: SendSchemaMap = {
  'download-file': downloadFileOptions,
  'download-file-cancel': nonEmptyString,
  'iso-cancel-install': null,
  'iso-start-install': installData,
  'logger-log': loggerMessage,
  'open-electron-logs': null,
  'open-url-in-browser': httpOrHttpsUrl,
  'settings-set': keyValue,
  'updater-quit-and-install': null,
};

export function formatZodError(error: ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length ? issue.path.join('.') : '(root)';
      return `${path}: ${issue.message}`;
    })
    .join('; ');
}

export type ParseResult<T> = { ok: true; data: T } | { ok: false; message: string };

export function isParseFailure<T>(result: ParseResult<T>): result is { ok: false; message: string } {
  return result.ok === false;
}

function parseWithSchema<T>(schema: ZodTypeAny | null, raw: unknown): ParseResult<T> {
  if (schema === null) {
    return { ok: true, data: undefined as T };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: formatZodError(parsed.error) };
  }
  return { ok: true, data: parsed.data as T };
}

export function parseInvokeRequest<C extends InvokeChannel>(
  channel: C,
  raw: unknown,
): ParseResult<InvokeRequest<C>> {
  return parseWithSchema(INVOKE_REQUEST_SCHEMAS[channel], raw);
}

export function parseSendPayload<C extends SendChannel>(
  channel: C,
  raw: unknown,
): ParseResult<SendPayload<C>> {
  return parseWithSchema(SEND_PAYLOAD_SCHEMAS[channel], raw);
}

export function invokeChannelHasRequest(channel: InvokeChannel): boolean {
  return INVOKE_REQUEST_SCHEMAS[channel] !== null;
}

export function sendChannelHasPayload(channel: SendChannel): boolean {
  return SEND_PAYLOAD_SCHEMAS[channel] !== null;
}
