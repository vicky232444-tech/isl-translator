import kagglehub
import shutil
import os

print("Downloading dataset...")
path = kagglehub.dataset_download("rushilverma07/indian-sign-language-alphabet-dataset")
print("Path to dataset files:", path)

dest = "C:\\nexoraproject\\new_dataset_ISL"
if os.path.exists(dest):
    shutil.rmtree(dest)

shutil.copytree(path, dest)
print(f"Copied to {dest}")
