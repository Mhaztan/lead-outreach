// Clicking the toolbar icon opens the side panel. Nothing runs automatically on page load.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);
