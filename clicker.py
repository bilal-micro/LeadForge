import asyncio
import websockets
import pyautogui
import json
# A simple WebSocket handler function
pyautogui.FAILSAFE = False
async def echo(websocket):
    try:
        async for message in websocket:
            print(f"Received message: {message}")
            data = json.loads(message)
            print(data['x'] , data['y'])
            pyautogui.moveTo(int(data['x']) , int(data['y']))
            pyautogui.click()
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
