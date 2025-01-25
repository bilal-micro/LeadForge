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
        chrome.tabs.query({url: '*://web.whatsapp.com/*'}, async function(tabs) {
            chrome.scripting.executeScript({
                target: {tabId: tabs[0].id},
                function : (socket)=>{
                    alert('hey')
                    // socket.send(JSON.stringify({'x' : 1446 + 120 , 'y' : 437 + 60}))
                },
                args : [socket]
            })
        })
        
    }
    
});
