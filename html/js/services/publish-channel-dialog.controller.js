angular
.module('Cleep')
.controller('publishChannelDialogController', ['closeModal', 'modalData',
function(closeModal, modalData) {
    var self = this;

    self.moduleName = (modalData && modalData.moduleName) || 'application';
    self.version = (modalData && modalData.version) || '';
    self.versionBit = self.version ? (' v' + self.version) : '';
    // Only release is wired today; release-candidate stays disabled in the template.
    self.channel = 'release';

    self.canConfirm = function() {
        return self.channel === 'release';
    };

    self.cancel = function() {
        closeModal();
    };

    self.confirm = function() {
        if (!self.canConfirm()) {
            return;
        }
        closeModal({
            channel: self.channel,
            moduleName: self.moduleName,
            version: self.version,
        });
    };
}]);
