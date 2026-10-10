import pandas as pd
import numpy as np
import tensorflow as tf
from tensorflow.keras import layers, models
import json
import os

print("Loading data from CSV...")
train_df = pd.read_csv('csv_ISL/train_ISL.csv')
test_df = pd.read_csv('csv_ISL/test_ISL.csv')

print("Preparing data...")
# First column is Labels
y_train = train_df['Labels'].values
y_test = test_df['Labels'].values

X_train = train_df.drop('Labels', axis=1).values
X_test = test_df.drop('Labels', axis=1).values

# Normalize pixels
X_train = X_train / 255.0
X_test = X_test / 255.0

# Reshape to (batch_size, 100, 100, 1) for CNN
X_train = X_train.reshape(-1, 100, 100, 1)
X_test = X_test.reshape(-1, 100, 100, 1)

# Encode labels (assuming labels are 0-25 for A-Z, wait, we need to check this)
from sklearn.preprocessing import LabelEncoder
le = LabelEncoder()
y_train_encoded = le.fit_transform(y_train)
y_test_encoded = le.transform(y_test)
num_classes = len(le.classes_)

# Save labels mapping
labels_mapping = {int(index): str(label) for index, label in enumerate(le.classes_)}
with open('labels.json', 'w') as f:
    json.dump(labels_mapping, f)

print(f"Classes found: {num_classes}")

print("Building model...")
model = models.Sequential([
    layers.Conv2D(32, (3, 3), activation='relu', input_shape=(100, 100, 1)),
    layers.MaxPooling2D((2, 2)),
    layers.Conv2D(64, (3, 3), activation='relu'),
    layers.MaxPooling2D((2, 2)),
    layers.Conv2D(64, (3, 3), activation='relu'),
    layers.Flatten(),
    layers.Dense(128, activation='relu'),
    layers.Dense(num_classes, activation='softmax')
])

model.compile(optimizer='adam',
              loss='sparse_categorical_crossentropy',
              metrics=['accuracy'])

print("Training model...")
# Using a small number of epochs for quick working stage
history = model.fit(X_train, y_train_encoded, epochs=5, validation_split=0.1, batch_size=32)

print("Evaluating model...")
test_loss, test_acc = model.evaluate(X_test, y_test_encoded)
print(f"Test accuracy: {test_acc:.4f}")

model.save('isl_model.h5')
print("Model saved to isl_model.h5")
