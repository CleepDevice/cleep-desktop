import axios from 'axios';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { BrowserWindow } from 'electron';
import { v4 as uuidv4 } from 'uuid';
import { appAuth } from './app-auth';
import { appDevices } from './app-devices';
import { appLogger } from './app-logger';
import { appWebsiteAuth } from './app-website-auth';
import { handleInvoke, ipcErr, ipcOk, sendToRenderer } from './ipc/ipc-main';
import { insecureHttpsAgent } from './utils/download';

export type WebsitePublishChannel = 'release' | 'release-candidate';

export type WebsitePublishRequest = {
  deviceUuid: string;
  module: string;
  version?: string;
  /** Target Cleep channel. Only `release` is wired today. */
  channel?: WebsitePublishChannel;
};

export type WebsitePublishResult = {
  jobId: string | null;
  application: string;
  filename: string;
};

export type WebsitePublishProgress = {
  stage: 'device-download' | 'website-upload';
  application: string;
  filename?: string;
  bytes?: number;
};

type NestErrorBody = {
  name?: string;
  message?: string;
};

class AppWebsitePublish {
  private busy = false;
  private window: BrowserWindow | null = null;

  public configure(window: BrowserWindow): void {
    this.window = window;
    this.addIpcs();
  }

  public async publish(request: WebsitePublishRequest): Promise<WebsitePublishResult> {
    if (this.busy) {
      throw {
        code: 'WEBSITE_PUBLISH_BUSY',
        message: 'A market publish is already running.',
      };
    }

    const deviceUuid = (request?.deviceUuid || '').trim();
    const moduleName = (request?.module || '').trim().toLowerCase();
    const version = (request?.version || '').trim();
    const channel: WebsitePublishChannel =
      request?.channel === 'release-candidate' ? 'release-candidate' : 'release';
    if (!deviceUuid || !moduleName) {
      throw {
        code: 'WEBSITE_PUBLISH_INVALID_REQUEST',
        message: 'Missing device or application name for publish.',
      };
    }
    if (channel !== 'release') {
      throw {
        code: 'WEBSITE_PUBLISH_CHANNEL_UNAVAILABLE',
        message: 'Cleep release-candidate publish is not available yet.',
      };
    }

    const apiBase = appWebsiteAuth.getApiBaseUrl();
    if (!apiBase) {
      throw {
        code: 'WEBSITE_API_URL_MISSING',
        message: 'Set the Cleep API URL in Preferences -> Network first.',
      };
    }

    const accessToken = appWebsiteAuth.getAccessToken();
    if (!accessToken) {
      throw {
        code: 'WEBSITE_PUBLISH_NOT_SIGNED_IN',
        message: 'Sign in to the Cleep website before publishing.',
      };
    }

    const device = appDevices.getDevice(deviceUuid);
    if (!device?.ip) {
      throw {
        code: 'WEBSITE_PUBLISH_DEVICE_OFFLINE',
        message: 'Device is unreachable. Keep it online and try again.',
      };
    }

    const baseUrl = this.buildDeviceBaseUrl(device);
    this.busy = true;
    let tmpPath: string | null = null;
    try {
      this.emitProgress({ stage: 'device-download', application: moduleName });
      appLogger.info('Market publish: downloading package from device', {
        deviceUuid,
        module: moduleName,
        version,
        channel,
        baseUrl,
      });
      const downloaded = await this.downloadPackageFromDevice(deviceUuid, baseUrl, moduleName, version);
      tmpPath = downloaded.path;

      this.emitProgress({
        stage: 'website-upload',
        application: moduleName,
        filename: downloaded.filename,
        bytes: downloaded.size,
      });
      appLogger.info('Market publish: uploading to website', {
        application: moduleName,
        filename: downloaded.filename,
        bytes: downloaded.size,
      });
      const result = await this.uploadToWebsite(apiBase, accessToken, moduleName, tmpPath, downloaded.filename);
      appLogger.info('Market publish submitted', {
        application: moduleName,
        jobId: result.jobId,
      });
      return result;
    } finally {
      this.busy = false;
      if (tmpPath) {
        try {
          fs.unlinkSync(tmpPath);
        } catch {
          /* ignore cleanup errors */
        }
      }
    }
  }

  private emitProgress(progress: WebsitePublishProgress): void {
    if (!this.window || this.window.isDestroyed()) {
      return;
    }
    sendToRenderer(this.window, 'website-publish-progress', progress);
  }

  private buildDeviceBaseUrl(device: { ip: string; port?: number; ssl?: boolean }): string {
    const ssl = Boolean(device.ssl);
    const port = device.port || (ssl ? 443 : 80);
    return `${ssl ? 'https' : 'http'}://${device.ip}:${port}`;
  }

  private async resolveDeviceAuth(
    deviceUuid: string,
    baseUrl: string,
  ): Promise<{ username: string; password: string } | undefined> {
    try {
      const host = new URL(baseUrl).hostname;
      const auth = await appAuth.resolveAuth(host, deviceUuid);
      if (auth?.account && typeof auth.password === 'string') {
        return { username: auth.account, password: auth.password };
      }
    } catch (error) {
      appLogger.warn('Unable to resolve device auth for market publish download', {
        deviceUuid,
        error,
      });
    }
    const device = appDevices.getDevice(deviceUuid);
    if (device?.auth) {
      throw {
        code: 'WEBSITE_PUBLISH_DEVICE_AUTH',
        message: 'Device authentication required to download the package.',
      };
    }
    return undefined;
  }

  private async downloadPackageFromDevice(
    deviceUuid: string,
    baseUrl: string,
    moduleName: string,
    version: string,
  ): Promise<{ path: string; filename: string; size: number }> {
    const auth = await this.resolveDeviceAuth(deviceUuid, baseUrl);
    const url = `${baseUrl.replace(/\/+$/, '')}/download?command=download_application&to=developer`;
    const response = await axios.get<ArrayBuffer>(url, {
      responseType: 'arraybuffer',
      timeout: 120000,
      auth: auth || undefined,
      httpsAgent: insecureHttpsAgent,
      validateStatus: () => true,
      headers: { Accept: '*/*' },
    });

    const contentType = String(response.headers['content-type'] || '');
    if (response.status < 200 || response.status >= 300) {
      const detail = this.extractDeviceError(response.data, contentType);
      throw {
        code: 'WEBSITE_PUBLISH_DEVICE_DOWNLOAD',
        message: detail || 'Unable to download the package from the device. Build it first.',
      };
    }

    if (contentType.includes('application/json')) {
      const detail = this.extractDeviceError(response.data, contentType);
      throw {
        code: 'WEBSITE_PUBLISH_DEVICE_DOWNLOAD',
        message: detail || 'Device refused the package download. Build the application first.',
      };
    }

    const buffer = Buffer.from(response.data);
    if (!buffer.length) {
      throw {
        code: 'WEBSITE_PUBLISH_DEVICE_DOWNLOAD',
        message: 'Downloaded package is empty.',
      };
    }

    const filename =
      this.filenameFromContentDisposition(String(response.headers['content-disposition'] || '')) ||
      this.fallbackFilename(moduleName, version);
    const tmpPath = path.join(os.tmpdir(), `cleep-publish-${uuidv4()}.zip`);
    await fs.promises.writeFile(tmpPath, buffer);
    return { path: tmpPath, filename, size: buffer.length };
  }

  private async uploadToWebsite(
    apiBase: string,
    accessToken: string,
    application: string,
    filePath: string,
    filename: string,
  ): Promise<WebsitePublishResult> {
    const bytes = await fs.promises.readFile(filePath);
    const form = new FormData();
    form.append('file', new Blob([bytes]), filename);

    const url = `${apiBase}/cleep-ci/my/apps/${encodeURIComponent(application)}/publish`;
    let response: { status: number; data: { job_id?: string } | NestErrorBody };
    try {
      response = await axios.post<{ job_id?: string }>(url, form, {
        timeout: 120000,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
        },
        validateStatus: () => true,
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
      });
    } catch (error) {
      const ax = error as { message?: string; response?: { status?: number; data?: NestErrorBody } };
      if (ax?.response?.status) {
        throw this.mapUploadError(ax.response.status, ax.response.data);
      }
      throw {
        code: 'WEBSITE_PUBLISH_FAILED',
        message: ax?.message || 'Unable to reach the Cleep website to submit the publish.',
      };
    }

    if (response.status < 200 || response.status >= 300) {
      throw this.mapUploadError(response.status, response.data as NestErrorBody);
    }

    const jobId =
      typeof (response.data as { job_id?: string })?.job_id === 'string'
        ? (response.data as { job_id: string }).job_id
        : null;
    return { jobId, application, filename };
  }

  private mapUploadError(status: number, body: NestErrorBody | undefined): { code: string; message: string } {
    const name = body?.name || '';
    const message = (body?.message || '').trim();

    if (name === 'CLEEP_CI_APP' || status === 404) {
      return {
        code: 'WEBSITE_PUBLISH_APP_MISSING',
        message:
          'Application not found on your Cleep account. Create it under Applications on the website first, then publish again.',
      };
    }
    if (name === 'CLEEP_CI_FILE') {
      return {
        code: 'WEBSITE_PUBLISH_FILE',
        message: message || 'Invalid package file.',
      };
    }
    if (name === 'CLEEP_CI_DUMMY_APP') {
      return {
        code: 'WEBSITE_PUBLISH_DUMMY',
        message: message || 'This test application cannot be published.',
      };
    }
    if (
      name === 'CLEEP_CI_UPLOAD_TOO_LARGE' ||
      status === 413 ||
      /413|too large|payload/i.test(message)
    ) {
      return {
        code: 'WEBSITE_PUBLISH_TOO_LARGE',
        message: message || 'Package is too large to publish (maximum 32 MB).',
      };
    }
    if (status === 401) {
      return {
        code: 'WEBSITE_PUBLISH_NOT_SIGNED_IN',
        message: 'Sign in to the Cleep website before publishing.',
      };
    }
    if (status === 403) {
      return {
        code: 'WEBSITE_PUBLISH_FORBIDDEN',
        message: message || 'You are not allowed to publish this application.',
      };
    }
    if (status === 409) {
      return {
        code: 'WEBSITE_PUBLISH_BUSY',
        message: message || 'A publish is already running for this application. Try again shortly.',
      };
    }
    return {
      code: 'WEBSITE_PUBLISH_FAILED',
      message: message || `Cleep website rejected the publish (HTTP ${status}).`,
    };
  }

  private extractDeviceError(data: ArrayBuffer, contentType: string): string {
    if (!contentType.includes('json') && !contentType.includes('text')) {
      return '';
    }
    try {
      const text = Buffer.from(data).toString('utf8');
      const parsed = JSON.parse(text) as { message?: string; error?: boolean };
      if (typeof parsed?.message === 'string' && parsed.message.trim()) {
        return parsed.message.trim();
      }
      return text.slice(0, 200);
    } catch {
      return '';
    }
  }

  private filenameFromContentDisposition(header: string): string | null {
    if (!header) {
      return null;
    }
    const utfMatch = /filename\*=UTF-8''([^;]+)/i.exec(header);
    if (utfMatch?.[1]) {
      try {
        return path.basename(decodeURIComponent(utfMatch[1].trim().replace(/['"]/g, '')));
      } catch {
        /* fall through */
      }
    }
    const plainMatch = /filename="?([^";]+)"?/i.exec(header);
    if (plainMatch?.[1]) {
      return path.basename(plainMatch[1].trim());
    }
    return null;
  }

  private fallbackFilename(moduleName: string, version: string): string {
    const raw = moduleName.startsWith('cleepapp_') ? moduleName : `cleepapp_${moduleName}`;
    if (version) {
      return `${raw}_v${version}.zip`;
    }
    return `${raw}.zip`;
  }

  private addIpcs(): void {
    handleInvoke('website-publish-app', async (_event, request) => {
      try {
        const result = await this.publish(request);
        return ipcOk(result);
      } catch (error) {
        const err = error as { code?: string; message?: string };
        appLogger.warn('website-publish-app failed', {
          code: err?.code,
          message: err?.message,
        });
        return ipcErr(err?.code || 'WEBSITE_PUBLISH_FAILED', err?.message || 'Publish failed');
      }
    });
  }
}

export const appWebsitePublish = new AppWebsitePublish();
