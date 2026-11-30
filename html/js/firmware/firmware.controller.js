angular
.module('Cleep')
.controller('firmwareController', ['$scope', '$stateParams', 'firmwareService', 'toastService',
                                   'modalService', 'electronService', 'loggerService', 'confirmService',
function($scope, $stateParams, firmwareService, toast, modalService, electron, logger, confirm) {
    var self = this;
    self.firmwares = [];
    self.selectedFirmware = null;
    self.selectedPico = null;
    self.permissionOk = true;
    self.permissionMessage = '';
    self.flashing = false;
    self.percent = 0;
    self.progressLabel = 'Idle';
    self.progressInfinite = false;
    self.resultType = '';
    self.resultMessage = '';
    self.mismatchWarnings = [];
    self.mismatchErrors = [];
    self._unsub = null;
    self._previewSeq = 0;

    self.firmwareSubtitle = function() {
        if (!self.selectedFirmware) {
            return '';
        }
        var fw = self.selectedFirmware;
        var parts = [fw.name || fw.id];
        if (fw.version || fw.firmware_version) {
            parts.push('v' + (fw.version || fw.firmware_version));
        }
        if (fw.app) {
            parts.push(fw.app);
        }
        return parts.join(' · ');
    };

    self.picoSubtitle = function() {
        if (!self.selectedPico) {
            return '';
        }
        return self.selectedPico.title + ' - ' + (self.selectedPico.subtitle || '');
    };

    self.canFlash = function() {
        return Boolean(
            self.selectedFirmware
            && self.selectedPico
            && self.permissionOk
            && !self.flashing
            && self.selectedPico.accessible !== false
            // MCU family mismatch (RP2040 vs RP2350) - do not allow a dead flash.
            && !(self.mismatchErrors && self.mismatchErrors.length)
        );
    };

    self.refreshList = function() {
        return firmwareService.refreshList()
            .then(function(list) {
                self.firmwares = list || [];
                if (self.selectedFirmware) {
                    var still = self.firmwares.find(function(fw) {
                        return fw.hash === self.selectedFirmware.hash;
                    });
                    self.selectedFirmware = still || null;
                }
                return self.firmwares;
            });
    };

    self.checkPermissions = function() {
        return electron.firmware.checkPermissions()
            .then(function(status) {
                self.permissionOk = !status || status.ok !== false;
                self.permissionMessage = self.permissionOk ? '' : (status.message || 'Flash permissions are insufficient.');
            })
            .catch(function(error) {
                logger.warn('Permission check failed', error);
                self.permissionOk = true;
                self.permissionMessage = '';
            });
    };

    self.openFirmwarePicker = function() {
        return modalService.open(
            'firmwarePickerController',
            'js/firmware/firmware-picker-dialog.html'
        ).then(function(fw) {
            if (!fw) {
                return undefined;
            }
            self.selectedFirmware = fw;
            self.clearResult();
            self.refreshMismatchNotes();
            return self.firmwareSubtitle();
        });
    };

    self.openPicoPicker = function() {
        return modalService.open(
            'picoPickerController',
            'js/firmware/pico-picker-dialog.html'
        ).then(function(target) {
            if (!target) {
                return undefined;
            }
            self.selectedPico = target;
            self.clearResult();
            if (target.accessible === false) {
                self.permissionOk = false;
                self.permissionMessage = target.accessError || self.permissionMessage;
                self.clearMismatchNotes();
            } else {
                self.checkPermissions();
                self.refreshMismatchNotes();
            }
            return self.picoSubtitle();
        });
    };

    self.clearResult = function() {
        self.resultType = '';
        self.resultMessage = '';
    };

    self.clearMismatchNotes = function() {
        self.mismatchWarnings = [];
        self.mismatchErrors = [];
    };

    self.refreshMismatchNotes = function() {
        self.clearMismatchNotes();
        if (!self.selectedFirmware || !self.selectedPico || self.selectedPico.kind !== 'bootsel') {
            return Promise.resolve();
        }

        var seq = ++self._previewSeq;
        var request = {
            hash: self.selectedFirmware.hash,
            targetId: self.selectedPico.id,
            mountPath: self.selectedPico.mountPath,
        };
        return electron.firmware.flashPreview(request)
            .then(function(preview) {
                if (seq !== self._previewSeq) {
                    return;
                }
                self.mismatchWarnings = (preview && preview.warnings) || [];
                self.mismatchErrors = (preview && preview.errors) || [];
            })
            .catch(function(error) {
                if (seq !== self._previewSeq) {
                    return;
                }
                logger.warn('Flash preview failed', error);
                self.clearMismatchNotes();
            });
    };

    self.showBootselGuide = function() {
        if (!self.flashing && self.resultType) {
            return false;
        }
        var label = String(self.progressLabel || '');
        return /bootsel/i.test(label) || /storage mode/i.test(label);
    };

    self.ensureFlashProgressListener = function() {
        if (self._unsub) {
            return;
        }
        self._unsub = electron.firmware.onFlashProgress(function(_event, progress) {
            if (!progress) {
                return;
            }
            self.percent = progress.percent || 0;
            self.progressInfinite = self.percent < 5 && progress.status === 'running';
            if (progress.current) {
                self.progressLabel = progress.current;
            }
            if (progress.status === 'error') {
                self.resultType = 'error';
                self.resultMessage = progress.error || progress.current || 'Flash failed';
                self.progressLabel = self.resultMessage;
                self.percent = 100;
                self.progressInfinite = false;
                self.flashing = false;
            }
            if (progress.status === 'success') {
                self.resultType = 'success';
                self.resultMessage = progress.current || 'Flash completed successfully.';
                self.progressLabel = self.resultMessage;
                self.percent = 100;
                self.progressInfinite = false;
                self.flashing = false;
            }
            if (!$scope.$$phase) {
                $scope.$applyAsync(angular.noop);
            }
        });
    };

    self.cancelFlash = function() {
        if (!self.flashing) {
            return;
        }
        electron.firmware.cancelFlash().catch(function(error) {
            logger.warn('Cancel flash failed', error);
        });
    };

    self.startFlash = function() {
        if (!self.canFlash()) {
            if (!self.selectedFirmware || !self.selectedPico) {
                toast.warning('Select a firmware and a Pico first');
            }
            return;
        }

        self.flashing = true;
        self.percent = 0;
        self.progressInfinite = true;
        self.progressLabel = 'Starting...';
        self.clearResult();
        electron.firmware.setBlocking(true).catch(angular.noop);
        self.ensureFlashProgressListener();

        var request = {
            hash: self.selectedFirmware.hash,
            targetId: self.selectedPico.id,
            autoPrepare: true,
        };
        if (self.selectedPico.kind === 'bootsel') {
            request.mountPath = self.selectedPico.mountPath;
        }
        if (self.selectedPico.kind === 'serial') {
            request.serialPath = self.selectedPico.serialPath;
        }

        electron.firmware.flash(request)
            .then(function() {
                self.resultType = 'success';
                self.resultMessage = self.progressLabel && self.progressLabel !== 'Starting...'
                    ? self.progressLabel
                    : 'Flash completed successfully.';
                self.progressLabel = self.resultMessage;
                self.percent = 100;
                self.progressInfinite = false;
                toast.success('Pico flashed');
            })
            .catch(function(error) {
                var message = (error && error.message) || 'Flash failed';
                var cancelled = /cancelled/i.test(message);
                if (cancelled) {
                    self.resultType = '';
                    self.resultMessage = '';
                    self.progressLabel = 'Flash cancelled';
                    self.percent = 0;
                    self.progressInfinite = false;
                    toast.info('Flash cancelled');
                    return;
                }
                // Main process still busy (e.g. stuck BOOTSEL wait) while UI thought it was idle.
                if (/already running/i.test(message)) {
                    self.resultType = 'error';
                    self.resultMessage =
                        'A previous flash is still running in the background. '
                        + 'It was cancelled for you - click Flash again. '
                        + 'When asked, put the Pico in BOOTSEL (hold the button, plug USB, release).';
                    self.progressLabel = self.resultMessage;
                    self.percent = 0;
                    self.progressInfinite = false;
                    // Always clear main-process flash lock + quit block before asking to retry.
                    return electron.firmware.cancelFlash()
                        .then(function() {
                            toast.warning('Previous flash cancelled - click Flash again');
                        })
                        .catch(function(cancelError) {
                            logger.warn('Cancel stuck flash failed', cancelError);
                            electron.firmware.setBlocking(false).catch(angular.noop);
                            toast.error(
                                'Could not cancel the previous flash. Restart CleepDesktop, then try again.'
                            );
                        });
                }
                logger.error('Flash failed', error);
                self.resultType = 'error';
                self.resultMessage = message;
                self.progressLabel = message;
                self.percent = 100;
                self.progressInfinite = false;
                toast.error(message);
            })
            .finally(function() {
                self.flashing = false;
                electron.firmware.setBlocking(false).catch(angular.noop);
            });
    };

    self.startErase = function() {
        if (self.flashing) {
            return;
        }

        confirm.open(
            'Erase Pico flash',
            'This will <strong>wipe all flash content</strong> on the Pico (firmware and files). '
                + 'The board must be in storage mode (BOOTSEL). Continue?',
            'Erase',
            'Cancel'
        ).then(function() {
            self.flashing = true;
            self.percent = 0;
            self.progressInfinite = true;
            self.progressLabel = 'Preparing erase...';
            self.clearResult();
            electron.firmware.setBlocking(true).catch(angular.noop);
            self.ensureFlashProgressListener();

            var request = {};
            if (self.selectedPico && self.selectedPico.kind === 'bootsel') {
                request.targetId = self.selectedPico.id;
                request.mountPath = self.selectedPico.mountPath;
            }

            return electron.firmware.erase(request);
        }).then(function() {
            self.resultType = 'success';
            self.resultMessage = self.progressLabel && self.progressLabel.indexOf('Preparing') !== 0
                ? self.progressLabel
                : 'Flash erased. The Pico should return to storage mode.';
            self.progressLabel = self.resultMessage;
            self.percent = 100;
            self.progressInfinite = false;
            toast.success('Pico flash erased');
        }).catch(function(error) {
            // Dialog cancel resolves as undefined / falsey
            if (!error) {
                return;
            }
            logger.error('Erase failed', error);
            var message = (error && error.message) || 'Erase failed';
            self.resultType = 'error';
            self.resultMessage = message;
            self.progressLabel = message;
            self.percent = 100;
            self.progressInfinite = false;
            toast.error(message);
        }).finally(function() {
            self.flashing = false;
            electron.firmware.setBlocking(false).catch(angular.noop);
        });
    };

    self.hashMatches = function(fwHash, wanted) {
        if (!fwHash || !wanted) {
            return false;
        }
        return fwHash === wanted
            || fwHash === 'sha256:' + wanted
            || ('sha256:' + fwHash) === wanted;
    };

    /** Apply selection from an already-loaded ``self.firmwares`` list. */
    self.applySelectedHash = function(hash) {
        if (!hash) {
            return null;
        }
        var match = self.firmwares.find(function(fw) {
            return self.hashMatches(fw.hash, hash);
        });
        if (match) {
            self.selectedFirmware = match;
            self.clearResult();
            self.refreshMismatchNotes();
        } else {
            logger.warn('Firmware hash not in cache', { hash: hash });
        }
        return match || null;
    };

    /**
     * Select a cached firmware by hash (device offer / open-page selectedHash).
     * Refreshes the list first so a newly cached package is visible.
     */
    self.selectFirmwareByHash = function(hash) {
        if (!hash) {
            return Promise.resolve(null);
        }
        return self.refreshList().then(function() {
            return self.applySelectedHash(hash);
        });
    };

    var unsubCache = $scope.$on('firmware-cache-changed', function(_event, list) {
        self.firmwares = list || [];
    });

    // Flash Pico already open: device re-offer must force the offered firmware.
    var unsubAlreadyOpen = $scope.$on('page-already-open', function(_event, data) {
        if (!data || data.page !== 'flashPico') {
            return;
        }
        var hash = data.params && data.params.selectedHash;
        if (hash) {
            self.selectFirmwareByHash(hash);
        }
    });

    $scope.$on('$destroy', function() {
        unsubCache();
        unsubAlreadyOpen();
        if (typeof self._unsub === 'function') {
            self._unsub();
            self._unsub = null;
        }
        electron.firmware.setBlocking(false).catch(angular.noop);
    });

    self.checkPermissions();
    self.refreshList().then(function() {
        self.applySelectedHash($stateParams.selectedHash);
    });
}]);
