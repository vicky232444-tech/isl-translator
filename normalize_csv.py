import pandas as pd
import numpy as np

print("Loading raw landmarks dataset...")
df = pd.read_csv("landmarks_dataset_raw.csv")

def normalize_row(row):
    # row contains x0, y0, ... x20, y20
    x_vals = [row[f'x{i}'] for i in range(21)]
    y_vals = [row[f'y{i}'] for i in range(21)]
    
    base_x, base_y = x_vals[0], y_vals[0]
    
    x_shifted = [x - base_x for x in x_vals]
    y_shifted = [y - base_y for y in y_vals]
    
    max_val = max(max(map(abs, x_shifted)), max(map(abs, y_shifted)))
    if max_val == 0:
        max_val = 1
        
    normalized = []
    for i in range(21):
        normalized.extend([x_shifted[i] / max_val, y_shifted[i] / max_val])
        
    return pd.Series(normalized)

print("Normalizing...")
# Exclude label column for apply
features = df.drop(columns=['label'])
normalized_features = features.apply(normalize_row, axis=1)

# Set the original column names
normalized_features.columns = features.columns

# Add label back
normalized_features['label'] = df['label']

normalized_features.to_csv("landmarks_dataset.csv", index=False)
print("Saved normalized landmarks to landmarks_dataset.csv!")
