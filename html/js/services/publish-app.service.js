/**
 * Handle developer.publish.request from a device (market publish / Discord interest).
 */
angular
.module('Cleep')
.service('publishAppService', ['electronService', 'loggerService', 'toastService',
                               'settingsService', 'modalService', 'ipcLifecycle',
function(electron, logger, toast, settings, modalService, ipcLifecycle) {
    var self = this;
    self.busy = false;
    self._progressUnsub = null;

    self.addIpcs = function() {
        self._unsubscribers.push(
            electron.devices.onMessage(self.onDevicesMessage.bind(self)),
        );
    };

    ipcLifecycle.attach(self, self.addIpcs);

    self.onDevicesMessage = function(_event, payload) {
        var message = payload && payload.message;
        if (!message || message.event !== 'developer.publish.request') {
            return;
        }
        var params = message.params || {};
        var moduleName = params.module || 'application';
        var version = params.version || '';
        var peer = payload.peerInfos || {};
        self.openPublishFlow(moduleName, version, peer);
    };

    /**
     * Open market channel dialog when a Cleep website API URL is configured,
     * otherwise show the Discord interest info dialog.
     */
    self.openPublishFlow = function(moduleName, version, peer) {
        return settings.get('cleep.apiurl')
            .then(function(apiUrl) {
                var hasWebsite = Boolean(apiUrl && String(apiUrl).trim());
                if (hasWebsite) {
                    return self.openMarketChannelDialog(moduleName, version, peer);
                }
                return self.openInterestDialog(moduleName);
            })
            .catch(function(error) {
                logger.warn('Unable to read cleep.apiurl, showing interest dialog', error);
                return self.openInterestDialog(moduleName);
            });
    };

    self.openMarketChannelDialog = function(moduleName, version, peer) {
        return modalService.open(
            'publishChannelDialogController',
            'js/services/publish-channel-dialog.html',
            {
                moduleName: moduleName,
                version: version || '',
            }
        ).then(function(result) {
            if (!result || !result.channel) {
                return;
            }
            return self.runMarketPublish(moduleName, version, peer, result.channel);
        }).catch(angular.noop);
    };

    self.runMarketPublish = function(moduleName, version, peer, channel) {
        if (self.busy) {
            toast.warning('A publish is already running');
            return Promise.resolve();
        }
        if (channel && channel !== 'release') {
            toast.warning('This publish channel is not available yet');
            return Promise.resolve();
        }
        var deviceUuid = peer && peer.uuid;
        if (!deviceUuid) {
            toast.error('Unable to identify the device for package download', 5000);
            return Promise.resolve();
        }

        self.busy = true;
        self._lastPublishStage = null;
        self.attachProgressToasts();
        return electron.website.publishApp({
            deviceUuid: deviceUuid,
            module: moduleName,
            version: version || '',
            channel: channel || 'release',
        })
            .then(function(result) {
                toast.hide();
                var job = result && result.jobId ? (' (job ' + result.jobId + ')') : '';
                toast.success('Submitted to Cleep CI' + job, 4000);
                logger.info('Market publish submitted', result);
            })
            .catch(function(error) {
                toast.hide();
                logger.warn('Market publish failed', error);
                toast.error(self.formatPublishError(error), 7000);
            })
            .finally(function() {
                self.detachProgressToasts();
                self._lastPublishStage = null;
                self.busy = false;
            });
    };

    self.attachProgressToasts = function() {
        self.detachProgressToasts();
        if (!electron.website.onPublishProgress) {
            return;
        }
        self._progressUnsub = electron.website.onPublishProgress(function(_event, progress) {
            if (!progress || !progress.stage || progress.stage === self._lastPublishStage) {
                return;
            }
            self._lastPublishStage = progress.stage;
            if (progress.stage === 'device-download') {
                toast.loading('Downloading package from device...');
                return;
            }
            if (progress.stage === 'website-upload') {
                toast.loading('Uploading package to Cleep...');
            }
        });
    };

    self.detachProgressToasts = function() {
        if (typeof self._progressUnsub === 'function') {
            self._progressUnsub();
        }
        self._progressUnsub = null;
    };

    /**
     * Prefer stage-aware wording so device vs website failures are obvious.
     */
    self.formatPublishError = function(error) {
        var code = (error && error.code) || '';
        var message = (error && error.message) || '';

        if (code === 'WEBSITE_PUBLISH_DEVICE_DOWNLOAD' ||
            code === 'WEBSITE_PUBLISH_DEVICE_AUTH' ||
            code === 'WEBSITE_PUBLISH_DEVICE_OFFLINE') {
            return message || 'Failed to download the package from the device.';
        }
        if (code === 'WEBSITE_PUBLISH_TOO_LARGE') {
            return message || 'Package is too large to publish (maximum 32 MB).';
        }
        if (code === 'WEBSITE_PUBLISH_APP_MISSING' ||
            code === 'WEBSITE_PUBLISH_NOT_SIGNED_IN' ||
            code === 'WEBSITE_PUBLISH_FORBIDDEN' ||
            code === 'WEBSITE_PUBLISH_FILE' ||
            code === 'WEBSITE_PUBLISH_DUMMY' ||
            code === 'WEBSITE_PUBLISH_BUSY' ||
            code === 'WEBSITE_API_URL_MISSING' ||
            code === 'WEBSITE_PUBLISH_FAILED') {
            return message || 'Cleep website rejected the publish.';
        }
        if (code === 'WEBSITE_PUBLISH_CHANNEL_UNAVAILABLE' ||
            code === 'WEBSITE_PUBLISH_INVALID_REQUEST') {
            return message || 'Publish request is invalid.';
        }
        return message || 'Publish failed.';
    };

    self.openInterestDialog = function(moduleName) {
        return modalService.open(
            'publishInterestDialogController',
            'js/services/publish-interest-dialog.html',
            { moduleName: moduleName || 'application' }
        ).catch(angular.noop);
    };
}]);
