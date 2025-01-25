let extract = document.getElementById('extarct')


extract.addEventListener('click' , ()=>{
    console.log('hey');
    chrome.runtime.sendMessage({'state' : 'workNow'})
})
