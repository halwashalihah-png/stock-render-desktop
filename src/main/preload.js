const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('stockRenderAPI', {
  getPresets: () => ipcRenderer.invoke('get-presets'),
  getDefaultOutputDir: () => ipcRenderer.invoke('get-default-output-dir'),
  selectInputFiles: () => ipcRenderer.invoke('select-input-files'),
  selectInputFolder: () => ipcRenderer.invoke('select-input-folder'),
  selectOutputDir: () => ipcRenderer.invoke('select-output-dir'),
  startBatchRender: (payload) => ipcRenderer.invoke('start-batch-render', payload),
  cancelBatchRender: () => ipcRenderer.invoke('cancel-batch-render'),
  openPath: (targetPath) => ipcRenderer.invoke('open-path', targetPath),
  onRenderProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('render-progress', handler);
    return () => ipcRenderer.removeListener('render-progress', handler);
  },
  onBatchItemUpdate: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('batch-item-update', handler);
    return () => ipcRenderer.removeListener('batch-item-update', handler);
  }
});
