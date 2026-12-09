import cv2
import os
import matplotlib.pyplot as plt

dataset_dir = "dataset_ISL"
letters = ['a', 'b', 'c', 't']

fig, axes = plt.subplots(1, 4, figsize=(15, 5))

for idx, letter in enumerate(letters):
    folder = os.path.join(dataset_dir, letter)
    img_name = os.listdir(folder)[0]
    img_path = os.path.join(folder, img_name)
    
    img = cv2.imread(img_path)
    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    
    axes[idx].imshow(img)
    axes[idx].set_title(f"Dataset Letter: {letter.upper()}")
    axes[idx].axis('off')

plt.savefig("dataset_montage.png")
