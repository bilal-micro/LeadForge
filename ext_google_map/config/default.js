const startBtn = document.getElementById('startbtn');

startBtn.addEventListener('click', () => {
  chrome.windows.create({
    url: chrome.runtime.getURL('app/popup.html'),
    type: 'popup',
    width: 950,
    height: 850,
    focused: true
  });
  window.close();
});
