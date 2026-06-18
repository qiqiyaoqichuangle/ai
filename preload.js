const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pomodoroAPI', {
  // 更新托盘图标（dataURL）
  updateTray: (dataURL) => ipcRenderer.send('update-tray', dataURL),

  // 弹出系统通知
  showNotification: (title, body) => ipcRenderer.send('show-notification', { title, body }),

  // 切换窗口置顶
  toggleAlwaysOnTop: (isTop) => ipcRenderer.send('toggle-always-on-top', isTop),

  // 隐藏到托盘
  closeWindow: () => ipcRenderer.send('close-window'),

  // 最小化
  minimizeWindow: () => ipcRenderer.send('minimize-window'),
});
