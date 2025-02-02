// Create a new WebSocket connection
const socket = new WebSocket('ws://localhost:8765');

// Event listener for when the connection is established
socket.onopen = function(event) {
    console.log('Connected to WebSocket server');
    
    // Send a message to the WebSocket server
    const message = "Hello, WebSocket from JavaScript!";
}

// Event listener for when a message is received from the server
socket.onmessage = function(event) {
    console.log(`Received from server: ${event.data}`);
};

// Event listener for when the connection is closed
socket.onclose = function(event) {
    console.log('Disconnected from WebSocket server');
};

// Event listener for when an error occurs
socket.onerror = function(error) {
    console.error(`WebSocket error: ${error}`);
};

chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
    if (message.state === "workNow") {
        chrome.tabs.query({url: '*://www.google.com/*'}, async function(tabs) {
            chrome.scripting.executeScript({
                target: {tabId: tabs[0].id},
                function : (socket)=>{
                    alert('hey')
                    let list_items = document.querySelectorAll('[class="m6QErb DxyBCb kA9KIf dS8AEf XiKgde ecceSd"]')[0].querySelectorAll('[class="Nv2PK Q2HXcd THOPZb "]')
                    let i = 0
                    let interval = setInterval(()=>{
                        console.log(list_items[i]);
                        
                        let rect = list_items[i].getBoundingClientRect()
                        let title = list_items[i].getElementsByClassName("fontHeadlineSmall")[0].textContent

                        chrome.runtime.sendMessage({'state' : 'sendTo' , 'x' : rect.left + window.scrollX , 'y' : rect.top + window.scrollY , 'title' : title})
                        
                        if(document.querySelector('[class="m6QErb DxyBCb kA9KIf dS8AEf XiKgde "]') != null){
                            let popup = document.querySelector('[class="m6QErb DxyBCb kA9KIf dS8AEf XiKgde "]')
                            console.log(title , popup.querySelector('[class="DUwDvf lfPIob"]').textContent , title == popup.querySelector('[class="DUwDvf lfPIob"]').textContent);
                            
                            if(title == popup.querySelector('[class="DUwDvf lfPIob"]').textContent){
                                console.log(title);
                                let address ;
                                let plus_code = popup.querySelector('[data-item-id="oloc"]')
                                if(plus_code == null){
                                    address = popup.querySelector('[data-item-id="address"]').textContent
                                }else{address = plus_code.textContent}
                                let phone ;
                                let phone_element = popup.querySelector('[data-tooltip="نسخ رقم الهاتف"]')
                                if(phone_element != null){
                                    phone = phone_element.textContent
                                }
                                let img_src = popup.querySelector('[class="RZ66Rb FgCUCc"]').getElementsByTagName('img')[0].getAttribute('src')
                                chrome.runtime.sendMessage({'state' : 'newData' , 'phone' : phone , 'address' : address , 'name' : title , 'img' : img_src})
                                i++
                                if(i == list_items.length - 1){
                                    clearInterval(interval)
                                }
                            }
                        }
                    } , 3000)
                },
                args : [socket]
            })
        })
        
    }
    else if(message.state == 'sendTo'){
        console.log(message);
        
        socket.send(JSON.stringify({'state' : 'click' , 'x' : message.x + 120 , 'y' : message.y + 90}))

    }
});
