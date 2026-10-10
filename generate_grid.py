import cv2
import os
import matplotlib.pyplot as plt

dataset_dir = "dataset_ISL"
letters = list('abcdefghijklmnopqrstuvwxyz')

fig, axes = plt.subplots(4, 7, figsize=(15, 10))
axes = axes.flatten()

for idx, letter in enumerate(letters):
    folder = os.path.join(dataset_dir, letter)
    img_name = os.listdir(folder)[0]
    img_path = os.path.join(folder, img_name)
    
    img = cv2.imread(img_path)
    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    
    axes[idx].imshow(img)
    axes[idx].set_title(f"{letter.upper()}")
    axes[idx].axis('off')

for i in range(26, 28):
    axes[i].axis('off')

plt.tight_layout()
plt.savefig("c:\\nexoraproject\\static\\true_dataset.png")
