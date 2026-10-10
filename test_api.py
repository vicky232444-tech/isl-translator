import requests
import base64
import cv2

img = cv2.imread(r'dataset_ISL\a\A1.jpg')
_, buffer = cv2.imencode('.jpg', img)
b64 = base64.b64encode(buffer).decode('utf-8')

data = {'image': 'data:image/jpeg;base64,' + b64}
res = requests.post('http://127.0.0.1:5000/predict', json=data)
print(res.json())
