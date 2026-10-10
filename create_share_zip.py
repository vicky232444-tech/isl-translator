"""
Creates a clean, lightweight ZIP file of the project
excluding heavy virtual environment (venv) and raw image datasets.
"""
import os
import zipfile

ZIP_NAME = "nexora_project_share.zip"
EXCLUDE_DIRS = {'venv', 'env', '__pycache__', 'csv_ISL', 'dataset_ISL', 'new_dataset_ISL', '.git'}
EXCLUDE_FILES = {'cloudflared.exe', ZIP_NAME}

print(f"Packaging project into {ZIP_NAME}...")

with zipfile.ZipFile(ZIP_NAME, 'w', zipfile.ZIP_DEFLATED) as zipf:
    for root, dirs, files in os.walk("."):
        # Prune excluded directories
        dirs[:] = [d for d in dirs if d not in EXCLUDE_DIRS]
        
        for file in files:
            if file in EXCLUDE_FILES or file.endswith('.log') or file.endswith('.pyc'):
                continue
            file_path = os.path.join(root, file)
            arcname = os.path.relpath(file_path, ".")
            zipf.write(file_path, arcname)

size_mb = os.path.getsize(ZIP_NAME) / (1024 * 1024)
print(f"✅ Success! Created {ZIP_NAME} ({size_mb:.2f} MB)")
print("This zip file contains everything needed to run and edit the project.")
