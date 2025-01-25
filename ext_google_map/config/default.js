let startbtn = document.getElementById('startbtn')
startbtn.addEventListener("click" , () => {
    chrome.runtime.sendMessage({state : "AccountSigned" })

    chrome.windows.create({
        url: './app/popup.html',
        type: 'popup',
        width: 750,
        height: 800
    });
})
