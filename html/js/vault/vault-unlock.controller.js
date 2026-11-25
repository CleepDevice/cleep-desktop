angular
.module('Cleep')
.controller('vaultUnlockController', ['$scope', 'toastService', 'electronService', 'closeModal', '$timeout',
function($scope, toast, electron, closeModal, $timeout) {
    var self = this;
    self.panel = 'unlock';
    self.busy = false;
    self.completed = false;
    self.passphrase = '';
    self.recoveryCode = '';
    self.nextPassphrase = '';
    self.passphraseConfirm = '';
    self.recoveryCodesText = '';
    // Ignore paste briefly after open (Linux middle-click primary paste into autofocus).
    self._ignorePasteUntil = Date.now() + 750;

    $scope.$on('$destroy', function() {
        if (!self.completed) {
            electron.vault.dismissUnlock().catch(function() {
                // ignore - main may already have resolved/rejected waiters
            });
        }
    });

    // Focus after middle-click paste window; keep readonly until then (blocks autofill too).
    $timeout(function() {
        var input = document.querySelector('md-dialog input[name="vault-passphrase"]');
        if (!input) {
            return;
        }
        input.removeAttribute('readonly');
        input.focus();
        input.select();
        // Clear any paste that slipped in before we armed ignore.
        if (Date.now() < self._ignorePasteUntil && input.value) {
            input.value = '';
            self.passphrase = '';
        }
    }, 350);

    self.readPassphrase = function() {
        // Prefer live DOM value: browser autofill often fills the input without
        // updating Angular ng-model (so ctl.passphrase stays stale/empty/wrong).
        var input = document.querySelector('md-dialog input[name="vault-passphrase"]')
            || document.querySelector('md-dialog input[type="password"]');
        var fromDom = input && typeof input.value === 'string' ? input.value : '';
        return (fromDom || self.passphrase || '').trim();
    };

    self.onPassphraseKeydown = function($event) {
        if ($event && $event.keyCode === 13) {
            $event.preventDefault();
            self.unlock();
        }
    };

    self.onPassphrasePaste = function($event) {
        if (Date.now() < self._ignorePasteUntil) {
            $event.preventDefault();
        }
    };

    /** Block Linux middle-click paste into the passphrase field. */
    self.onPassphraseMouse = function($event) {
        if ($event && $event.button === 1) {
            $event.preventDefault();
        }
    };

    self.cancel = function() {
        closeModal();
    };

    self.finish = function() {
        self.completed = true;
        closeModal(true);
    };

    self.unlock = function() {
        var passphrase = self.readPassphrase();
        if (!passphrase) {
            toast.warning('Please enter the vault passphrase');
            return;
        }
        self.busy = true;
        electron.vault.unlock(passphrase)
            .then(function() {
                self.completed = true;
                toast.success('Vault unlocked');
                closeModal(true);
            })
            .catch(function(error) {
                toast.warning((error && error.message) || 'Unable to unlock vault');
            })
            .finally(function() {
                self.busy = false;
            });
    };

    self.recover = function() {
        if (!self.recoveryCode) {
            toast.warning('Please enter a recovery code');
            return;
        }
        if (!self.nextPassphrase || self.nextPassphrase.length < 8) {
            toast.warning('Passphrase must be at least 8 characters');
            return;
        }
        if (self.nextPassphrase !== self.passphraseConfirm) {
            toast.warning('Passphrase confirmation does not match');
            return;
        }

        self.busy = true;
        electron.vault.recover(self.recoveryCode, self.nextPassphrase)
            .then(function(result) {
                self.completed = true;
                self.recoveryCodesText = (result.recoveryCodes || []).join('\n');
                self.panel = 'codes';
                toast.success('Vault recovered');
            })
            .catch(function(error) {
                toast.warning((error && error.message) || 'Unable to recover vault');
            })
            .finally(function() {
                self.busy = false;
            });
    };

    self.copyRecoveryCodes = function() {
        var text = self.recoveryCodesText;
        if (!text) {
            return;
        }
        var copyPromise = navigator.clipboard && navigator.clipboard.writeText
            ? navigator.clipboard.writeText(text)
            : Promise.reject(new Error('clipboard unavailable'));
        copyPromise
            .then(function() {
                toast.success('Recovery codes copied');
            })
            .catch(function() {
                toast.warning('Unable to copy recovery codes');
            });
    };
}]);
