angular
.module('Cleep')
.controller('publishInterestDialogController', ['closeModal', 'modalData', 'electronService',
function(closeModal, modalData, electron) {
    var self = this;
    var DISCORD_URL = 'https://discord.com/channels/1541381052285583380/1574497342407581706';
    var SPONSORS_URL = 'https://github.com/sponsors/CleepDevice';

    self.moduleName = (modalData && modalData.moduleName) || 'application';

    self.close = function() {
        closeModal();
    };

    self._openUrl = function(url) {
        if (electron.shell && electron.shell.openUrl) {
            electron.shell.openUrl(url);
        }
    };

    self.openSponsors = function() {
        self._openUrl(SPONSORS_URL);
        closeModal(true);
    };

    self.openDiscord = function() {
        self._openUrl(DISCORD_URL);
        closeModal(true);
    };
}]);
