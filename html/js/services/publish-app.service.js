/**
 * Handle developer.publish.request from a device (market publish / Discord interest).
 */
angular
.module('Cleep')
.service('publishAppService', ['electronService', 'loggerService', 'toastService',
                               'confirmService', 'settingsService', 'modalService', 'ipcLifecycle',
function(electron, logger, toast, confirm, settings, modalService, ipcLifecycle) {
    var self = this;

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
        self.openPublishFlow(moduleName, version);
    };

    /**
     * Open market confirm when a Cleep website API URL is configured,
     * otherwise show the Discord interest info dialog.
     */
    self.openPublishFlow = function(moduleName, version) {
        return settings.get('cleep.apiurl')
            .then(function(apiUrl) {
                var hasWebsite = Boolean(apiUrl && String(apiUrl).trim());
                if (hasWebsite) {
                    return self.openMarketConfirm(moduleName, version);
                }
                return self.openInterestDialog(moduleName);
            })
            .catch(function(error) {
                logger.warn('Unable to read cleep.apiurl, showing interest dialog', error);
                return self.openInterestDialog(moduleName);
            });
    };

    self.openMarketConfirm = function(moduleName, version) {
        var versionBit = version ? (' v' + version) : '';
        var message = 'Publish <strong>' + moduleName + versionBit
            + '</strong> to the Cleep market?';
        return confirm.open(
            'Publish to Cleep market',
            message,
            'Publish',
            'Cancel'
        ).then(function() {
            // Market upload will be wired later.
            logger.info('Market publish confirmed (not connected yet)', {
                module: moduleName,
                version: version,
            });
        }).catch(angular.noop);
    };

    self.openInterestDialog = function(moduleName) {
        return modalService.open(
            'publishInterestDialogController',
            'js/services/publish-interest-dialog.html',
            { moduleName: moduleName || 'application' }
        ).catch(angular.noop);
    };
}]);
