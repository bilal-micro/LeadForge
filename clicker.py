import asyncio
import websockets
import pyautogui
import json , random , time
# A simple WebSocket handler function
pyautogui.FAILSAFE = False
async def echo(websocket):
    try:
        async for message in websocket:
            print(f"Received message: {message}")
            data = json.loads(message)
            if data['state'] == 'click':
                print(data['x'] , data['y'])
                pyautogui.moveTo(1566 , 250)
                pyautogui.scroll(-100)
                pyautogui.click()
            elif data['state'] == 'scrolldown':
                pyautogui.moveTo(int(data['x']) , int(data['y']))
                pyautogui.scroll(-(random.randint(50 , 100)))
            # Echo the message back to the client
            # await websocket.send(f"Echo: {message}")
    except Exception as e:
        print(f"Error: {e}")

# Start the WebSocket server
async def start_server():
    server = await websockets.serve(echo, "localhost", 8765)
    print("WebSocket server started on ws://localhost:8765")
    await server.wait_closed()

# Run the server
asyncio.run(start_server())
