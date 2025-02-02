let extract = document.getElementById('extarct')


extract.addEventListener('click' , ()=>{
    console.log('hey');
    chrome.runtime.sendMessage({'state' : 'workNow'})
})
let data = []
chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
    if(message.state == 'newData'){
        data.push({
            'title' : message.name,
            'img' : message.img,
            'phone' : message.phone,
            'address' : message.address
        })
        console.log(data);
        
    }
})  

let downal = document.getElementById('downalod')
downal.addEventListener('click' , ()=>{
    const textContent = data.map(item => 
        `${item.title}--${item.img}--${item.phone}--${item.address}\n`
    ).join("\n");
    // Create a Blob from the text content
    const blob = new Blob([textContent], { type: 'text/plain' });

    // Create a link to download the file
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'data.txt'; // Filename for the downloaded file
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
})